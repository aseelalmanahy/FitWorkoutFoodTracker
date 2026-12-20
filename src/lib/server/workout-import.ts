import "server-only";
import { HttpError } from "./api";
import { prisma } from "./db";
import { idempotentId, isUniqueViolation } from "./idempotency";
import { assertExercisesVisible, sameNameIgnoringCase } from "./workouts";
import type { ImportSave } from "@/lib/workout-import/save-schema";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/lib/labels";

const MAX_SLOTS_PER_WEEKDAY = 3;

/**
 * Saves a confirmed import, all or nothing, as one program (UI-01): the program, and one plan per day, in the
 * order the file gave them, each named after its day (the program carries the program's name). Any new exercises the
 * person named are made too. Nothing existing is changed: the plans and the program are always new rows, and an
 * exercise the person named that they already have (or that's built in) is reused, never duplicated or renamed.
 *
 * The weekly schedule is changed only when the person asked for it (`schedule`), and then only by adding: a weekday
 * that already has three plans keeps them, and that day is left unscheduled and said so.
 * With an idempotency key, a retried save returns what the first one made instead of making it again.
 * CR-0030: `origin` is set only by the server (the guided builder, from its own catalog), never taken from a request.
 */
export async function saveImport(userId: string, input: ImportSave, key: string | null, opts: { origin?: string } = {}) {
  await assertExercisesVisible(userId, input.days.flatMap((d) => d.exercises.flatMap((e) => (e.exerciseId ? [e.exerciseId] : []))));
  const programId = key ? idempotentId("program", userId, key) : undefined;
  const ids = input.days.map((_, i) => (key ? idempotentId("template", userId, `${key}:${i}`) : undefined));
  // WI-D16b (review GR-0007): an exercise this save creates gets an id from the key too, so a retry can tell it from
  // one it reused, and compare its muscle and equipment.
  const exerciseId = (name: string) => (key ? idempotentId("exercise", userId, `${key}:${name.toLowerCase()}`) : undefined);
  try {
    return await prisma.$transaction(async (tx) => {
      // The profile first, as in saving the schedule and activating a program: two saves can't both take a day's last place.
      await tx.$queryRaw`SELECT "userId" FROM "Profile" WHERE "userId" = ${userId} FOR UPDATE`;
      // New exercises: the person's own with the same name (any case) or a built-in one is reused, but only when it
      // has the muscle and equipment the person chose. CR-0022 (review F3): a different one is never put in its place
      // silently; the save stops and says which exercise already has that name.
      const resolved = new Map<string, string>();
      const chosen = new Map<string, { primaryMuscle: string; equipment: string }>();
      for (const e of input.days.flatMap((d) => d.exercises)) {
        if (!e.newExercise) continue;
        const { name, primaryMuscle, equipment } = e.newExercise;
        const k = name.toLowerCase();
        const before = chosen.get(k);
        if (before) {
          if (before.primaryMuscle !== primaryMuscle || before.equipment !== equipment) {
            throw new HttpError(400, `“${name}” is a new exercise in more than one place, with a different muscle or equipment. Choose the same for each, or name them differently.`, { reason: "new_exercise_differs", name });
          }
          continue;
        }
        chosen.set(k, { primaryMuscle, equipment });
        // ILIKE candidates ("_" and "%" are wildcards there), confirmed by the same name ignoring case: the person's own
        // first, then the oldest, so the choice doesn't depend on the database's row order.
        const existing = (await tx.exercise.findMany({ where: { name: { equals: name, mode: "insensitive" }, OR: [{ userId }, { userId: null }] }, orderBy: [{ userId: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }], select: { id: true, name: true, userId: true, primaryMuscle: true, equipment: true } }))
          .find((x) => sameNameIgnoringCase(x.name, name));
        const id = exerciseId(name);
        // One this same save made on an earlier attempt is left to the retry's comparison (earlierSave), which reports it.
        if (existing && existing.id !== id && (existing.primaryMuscle !== primaryMuscle || existing.equipment !== equipment)) {
          throw new HttpError(409, `“${existing.name}” is already ${existing.userId ? "one of your exercises" : "in the exercise library"}, as ${MUSCLE_LABELS[existing.primaryMuscle]} · ${EQUIPMENT_LABELS[existing.equipment]}. Choose it from the library, or give your new exercise another name.`, { reason: "exercise_exists", name: existing.name });
        }
        resolved.set(k, existing?.id ?? (await tx.exercise.create({ data: { ...(id ? { id } : {}), userId, name, primaryMuscle, equipment }, select: { id: true } })).id);
      }
      const program = await tx.workoutProgram.create({ data: { ...(programId ? { id: programId } : {}), userId, name: input.programName, origin: opts.origin ?? (input.source === "hand" ? "manual" : "import") }, select: { id: true, name: true } });
      const templates: { id: string; name: string; weekday: number | null }[] = [];
      for (const [i, day] of input.days.entries()) {
        const t = await tx.workoutTemplate.create({
          data: {
            ...(ids[i] ? { id: ids[i] } : {}),
            userId,
            name: day.name.slice(0, 80),
            notes: day.notes ?? null,
            programId: program.id,
            programPosition: i,
            exercises: {
              create: day.exercises.map((e, position) => ({
                exerciseId: e.exerciseId ?? resolved.get(e.newExercise!.name.toLowerCase())!,
                position,
                targetSets: e.targetSets,
                targetRepsMin: e.targetRepsMin,
                targetRepsMax: e.targetRepsMax,
                targetWeightKg: e.targetWeightKg ?? null,
                restSeconds: e.restSeconds ?? null,
                notes: e.notes ?? null,
              })),
            },
          },
          select: { id: true, name: true },
        });
        templates.push({ ...t, weekday: day.weekday });
      }
      const scheduled: { name: string; weekday: number }[] = [];
      const unscheduled: string[] = [];
      if (input.schedule) {
        for (const t of templates) {
          if (t.weekday === null) continue;
          const taken = await tx.scheduleSlot.count({ where: { userId, weekday: t.weekday } });
          if (taken >= MAX_SLOTS_PER_WEEKDAY) { unscheduled.push(t.name); continue; }
          await tx.scheduleSlot.create({ data: { userId, weekday: t.weekday, templateId: t.id, position: taken } });
          scheduled.push({ name: t.name, weekday: t.weekday });
        }
      }
      return { program, templates: templates.map(({ id, name, weekday }) => ({ id, name, weekday })), scheduled, unscheduled, repeated: false };
    }, { maxWait: 10_000, timeout: 30_000 });
  } catch (err) {
    if (!key || !isUniqueViolation(err)) throw err;
    return earlierSave(userId, input, programId!, ids as string[], exerciseId);
  }
}

/**
 * The same key came back. The first attempt was saved, and its answer may have been lost on the way, so the person
 * pressed Save again. If what they send now is what was saved, it's the same save: its program and plans are returned,
 * and nothing is made or scheduled again. If they changed anything in between (audit D16, 2026-11-10), returning the
 * first save would silently drop those changes, and saving them would make a second program unasked, so neither
 * happens: the answer names the program that was saved, and the person decides.
 */
async function earlierSave(userId: string, input: ImportSave, programId: string, ids: string[], createdId: (name: string) => string | undefined) {
  const program = await prisma.workoutProgram.findFirst({ where: { id: programId, userId }, select: { id: true, name: true } });
  if (!program) throw new HttpError(409, "An earlier attempt saved part of this differently. Check your plans before importing again.");
  const templates = await prisma.workoutTemplate.findMany({
    where: { programId, userId },
    orderBy: { programPosition: "asc" },
    select: {
      id: true, name: true, notes: true,
      slots: { select: { weekday: true } },
      exercises: { orderBy: { position: "asc" }, select: { exerciseId: true, targetSets: true, targetRepsMin: true, targetRepsMax: true, targetWeightKg: true, restSeconds: true, notes: true, exercise: { select: { name: true, primaryMuscle: true, equipment: true } } } },
    },
  });
  const full = new Set<number>();
  if (input.schedule) {
    for (const wd of new Set(input.days.flatMap((d) => (d.weekday === null ? [] : [d.weekday])))) {
      if ((await prisma.scheduleSlot.count({ where: { userId, weekday: wd } })) >= MAX_SLOTS_PER_WEEKDAY) full.add(wd);
    }
  }
  const same = program.name === input.programName && templates.length === input.days.length && input.days.every((day, i) => {
    const t = templates[i];
    const wanted = input.schedule && day.weekday !== null ? day.weekday : null;
    const slots = t.slots.map((x) => x.weekday);
    const scheduleSame = wanted === null ? slots.length === 0 : (slots.length === 1 && slots[0] === wanted) || (slots.length === 0 && full.has(wanted));
    return t.id === ids[i] && t.name === day.name.slice(0, 80) && (t.notes ?? null) === (day.notes ?? null) && scheduleSame
      && t.exercises.length === day.exercises.length
      && day.exercises.every((e, j) => {
        const x = t.exercises[j];
        // A new exercise: the same name, and, if the first save created it (rather than reusing one of the same name,
        // whose muscle and equipment a save never changes), the same muscle and equipment (WI-D16b).
        const created = e.newExercise && x.exerciseId === createdId(e.newExercise.name);
        const exercise = e.exerciseId
          ? x.exerciseId === e.exerciseId
          : x.exercise.name.toLowerCase() === e.newExercise!.name.toLowerCase()
            && (!created || (x.exercise.primaryMuscle === e.newExercise!.primaryMuscle && x.exercise.equipment === e.newExercise!.equipment));
        return exercise && x.targetSets === e.targetSets && x.targetRepsMin === e.targetRepsMin && x.targetRepsMax === e.targetRepsMax
          && (x.targetWeightKg ?? null) === (e.targetWeightKg ?? null) && (x.restSeconds ?? null) === (e.restSeconds ?? null) && (x.notes ?? null) === (e.notes ?? null);
      });
  });
  if (!same) {
    throw new HttpError(409, `Your earlier save already went through as the program “${program.name}”, before the changes you made since. Those changes weren't saved, and nothing was overwritten.`, { reason: "idempotency_conflict", program });
  }
  // The first save's answer, as it was: what it put on the schedule, and what it couldn't.
  const scheduled = templates.flatMap((t) => t.slots.map((x) => ({ name: t.name, weekday: x.weekday })));
  const unscheduled = templates.filter((t, i) => input.schedule && input.days[i].weekday !== null && t.slots.length === 0).map((t) => t.name);
  return { program, templates: templates.map((t, i) => ({ id: t.id, name: t.name, weekday: input.days[i].weekday })), scheduled, unscheduled, repeated: true };
}
