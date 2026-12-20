import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { HttpError, notFound } from "./api";
import { visibleExercises, workoutFinished } from "./workouts";

/**
 * CR-0035: gym-aware starting. A plan started at a gym is set up like the last completed workout of the same plan at
 * that gym: the exercises swapped then are swapped again, and the machines used then are chosen again. Nothing else is
 * copied (no added exercises, targets or weights), the saved plan is never changed, and an entry that no longer
 * matches (plan edited since, machine removed, exercise gone) is left as the plan has it.
 */

type Tx = Prisma.TransactionClient;

/** The workout rows a plan starts with, in plan order, each linked to its entry and keeping its number of sets. */
export const planRows = (t: { exercises: { id: string; exerciseId: string; targetSets: number; restSeconds: number | null; notes: string | null }[] }) =>
  t.exercises.map((e, position) => ({ exerciseId: e.exerciseId, position, restSeconds: e.restSeconds, notes: e.notes, templateExerciseId: e.id, targetSets: e.targetSets }));

/**
 * The rows a repeated workout starts with: what was performed, in order. Each keeps what that workout recorded: its
 * number of sets (none recorded stays none, and today's plan is never put in its place, QA17-9), the plan entry it came
 * from, if the plan still has it, and the exercise it was swapped in for, so it isn't given the replaced one's target
 * weight. If the plan now has this exercise itself, it isn't a swap any more (QA17-10). Repeated at the same gym, it
 * keeps its machine too, if that's still there, as machines aren't comparable.
 */
export async function repeatRows(tx: Tx | typeof prisma, userId: string, src: { gymLocationId: string | null; template: { exercises: { id: string; exerciseId: string }[] } | null; exercises: { exerciseId: string; restSeconds: number | null; templateExerciseId: string | null; plannedExerciseId: string | null; targetSets: number | null; gymEquipmentId: string | null }[] }, gymId: string | null) {
  const machines = gymId && gymId === src.gymLocationId
    ? new Set((await tx.gymEquipment.findMany({ where: { userId, gymId, name: { not: null } }, select: { id: true } })).map((m) => m.id))
    : new Set<string>();
  const plan = src.template?.exercises ?? [];
  return src.exercises.map((e, position) => {
    const entry = plan.find((t) => t.id === e.templateExerciseId) ?? plan.find((t) => t.exerciseId === e.exerciseId);
    return {
      exerciseId: e.exerciseId, position, restSeconds: e.restSeconds, templateExerciseId: e.templateExerciseId, targetSets: e.targetSets,
      plannedExerciseId: entry?.exerciseId === e.exerciseId ? null : e.plannedExerciseId,
      gymEquipmentId: e.gymEquipmentId && machines.has(e.gymEquipmentId) ? e.gymEquipmentId : null,
    };
  });
}

/** The setup's source: the latest completed workout of this plan at this gym, before this one. */
export const setupSource = (tx: Tx | typeof prisma, userId: string, templateId: string, gymId: string, before?: Date) =>
  tx.workoutSession.findFirst({
    where: { userId, templateId, gymLocationId: gymId, status: "COMPLETED", ...(before ? { startedAt: { lt: before } } : {}) },
    orderBy: { startedAt: "desc" },
    select: { id: true, name: true, startedAt: true, exercises: { select: { id: true, exerciseId: true, gymEquipmentId: true, substitutesId: true, plannedExerciseId: true, templateExerciseId: true } } },
  });

/** Applies the source's swaps and machines to a just-started workout. Returns the source when anything was applied. */
export async function restoreGymSetup(tx: Tx, userId: string, sessionId: string, templateId: string, gymId: string) {
  const src = await setupSource(tx, userId, templateId, gymId);
  if (!src) return null;
  const machines = await tx.gymEquipment.findMany({ where: { userId, gymId, name: { not: null } }, select: { id: true, exerciseId: true } });
  const machineFor = (machineId: string | null, exerciseId: string) =>
    machineId && machines.some((m) => m.id === machineId && (!m.exerciseId || m.exerciseId === exerciseId)) ? machineId : null;
  const rows = await tx.sessionExercise.findMany({ where: { sessionId }, orderBy: { position: "asc" } });
  let applied = false;
  // Last to first, so moving later rows along for a swap doesn't disturb rows still to do.
  for (const row of [...rows].reverse()) {
    const was = src.exercises.find((e) => e.templateExerciseId === row.templateExerciseId && e.substitutesId === null && e.exerciseId === row.exerciseId);
    if (!row.templateExerciseId) continue;
    // What it was swapped for in the end: a swap of a swap is followed to its last. A repeated workout keeps only the
    // exercise that was done and what it stood in for.
    let last = was;
    for (let next = was; next; next = src.exercises.find((e) => e.substitutesId === next!.id)) last = next;
    const swap = last !== was ? last : src.exercises.find((e) => e.substitutesId === null && e.templateExerciseId === row.templateExerciseId && e.plannedExerciseId === row.exerciseId && e.exerciseId !== row.exerciseId);
    const back = swap?.exerciseId === row.exerciseId ? swap : was; // swapped, and then back to the planned one
    const machine = back ? machineFor(back.gymEquipmentId, row.exerciseId) : null;
    if (machine) { await tx.sessionExercise.update({ where: { id: row.id }, data: { gymEquipmentId: machine } }); applied = true; }
    if (!swap || swap.exerciseId === row.exerciseId || !(await tx.exercise.findFirst({ where: { id: swap.exerciseId, ...visibleExercises(userId) }, select: { id: true } }))) continue;
    await tx.sessionExercise.updateMany({ where: { sessionId, position: { gt: row.position } }, data: { position: { increment: 1 } } });
    await tx.sessionExercise.create({
      data: {
        sessionId, exerciseId: swap.exerciseId, position: row.position + 1, restSeconds: row.restSeconds, notes: row.notes,
        gymEquipmentId: machineFor(swap.gymEquipmentId, swap.exerciseId), substitutesId: row.id, plannedExerciseId: row.exerciseId, templateExerciseId: row.templateExerciseId, targetSets: row.targetSets,
      },
    });
    applied = true;
  }
  return applied ? { id: src.id, startedAt: src.startedAt } : null;
}

/** "Use plan as written": the workout's exercises go back to the plan's, while nothing has been logged yet. */
export async function resetToPlan(userId: string, sessionId: string) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ status: string; templateId: string | null }[]>`SELECT status::text AS status, "templateId" FROM "WorkoutSession" WHERE id = ${sessionId} AND "userId" = ${userId} FOR UPDATE`;
    if (!rows.length) throw notFound("Workout");
    if (rows[0].status !== "IN_PROGRESS") throw workoutFinished();
    if (await tx.setEntry.count({ where: { sessionExercise: { sessionId } } })) throw new HttpError(409, "Sets are already logged, so the setup stays. You can swap single exercises back instead.");
    // Held while its entries are copied, as in startWorkout, and before any exercise row, as saving the plan takes them.
    if (rows[0].templateId) await tx.$queryRaw`SELECT id FROM "WorkoutTemplate" WHERE id = ${rows[0].templateId} FOR SHARE`;
    const t = rows[0].templateId ? await tx.workoutTemplate.findFirst({ where: { id: rows[0].templateId, userId }, include: { exercises: { orderBy: { position: "asc" } } } }) : null;
    if (!t) throw new HttpError(409, "This workout's plan no longer exists.");
    // Replacements first: a planned row can't go while a replacement still points at it.
    await tx.sessionExercise.deleteMany({ where: { sessionId, substitutesId: { not: null } } });
    await tx.sessionExercise.deleteMany({ where: { sessionId } });
    await tx.sessionExercise.createMany({ data: planRows(t).map((r) => ({ ...r, sessionId })) });
    return { reset: true };
  }, { maxWait: 5_000, timeout: 15_000 });
}

/** The person's gyms for the start prompt: the one asked for first (Repeat: that workout's), then most recently used. */
export async function gymsForStart(userId: string, preferId?: string | null) {
  const [gyms, used] = await Promise.all([
    prisma.gymLocation.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.workoutSession.groupBy({ by: ["gymLocationId"], where: { userId, gymLocationId: { not: null } }, _max: { startedAt: true } }),
  ]);
  const last = new Map(used.map((u) => [u.gymLocationId, u._max.startedAt?.getTime() ?? 0]));
  return gyms.sort((a, b) => Number(b.id === preferId) - Number(a.id === preferId) || (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0));
}
