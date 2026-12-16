/**
 * CR-0030 (owner-approved): the read-only catalog of ready-made programs for the guided builder. Versioned and kept in
 * code, so no table or migration: choosing one copies it into the person's own program, and the catalog never changes
 * because of what anyone does with their copy. A later version (v2) never changes copies made from v1.
 *
 * Exercises are named, not referenced by id: the names are built-in library exercises (prisma/seed.ts, checked by a
 * test), resolved to the built-in rows when the builder opens. No weights are given: the person adds their own.
 * No experience levels and no generated exercises (rules-based "Pick for me" is CR-0031).
 */
import { z } from "@/lib/zod";

export type CatalogExercise = { name: string; sets: number; repsMin: number; repsMax: number; rest: number | null };
/** `short`: up to two letters for the week strips (Push and Pull would both be "P"). */
export type CatalogWorkout = { key: string; name: string; short: string; muscles: string; exercises: CatalogExercise[] };
export type ProgramTemplate = {
  id: string;
  version: number;
  name: string;
  summary: string;
  /** The workouts, in the order they're given to the chosen weekdays (repeating when there are more days than workouts). */
  rotation: string[];
  /** How many training days a week it's offered for. */
  fits: number[];
  workouts: CatalogWorkout[];
};

const ex = (name: string, sets: number, repsMin: number, repsMax: number, rest: number | null): CatalogExercise => ({ name, sets, repsMin, repsMax, rest });

const PUSH: CatalogWorkout = { key: "push", name: "Push", short: "Pu", muscles: "Chest, shoulders, triceps", exercises: [
  ex("Barbell Bench Press", 4, 6, 8, 150), ex("Dumbbell Incline Press", 3, 8, 10, 120), ex("Seated Dumbbell Shoulder Press", 3, 8, 10, 120),
  ex("Cable Lateral Raise", 3, 12, 15, 60), ex("Triceps Pushdown", 3, 10, 12, 60),
] };
const PULL: CatalogWorkout = { key: "pull", name: "Pull", short: "Pl", muscles: "Back, biceps", exercises: [
  ex("Deadlift", 3, 5, 5, 180), ex("Lat Pulldown", 3, 8, 10, 120), ex("Seated Cable Row", 3, 8, 10, 120),
  ex("Face Pull", 3, 12, 15, 60), ex("Barbell Curl", 3, 10, 12, 60),
] };
const LEGS: CatalogWorkout = { key: "legs", name: "Legs", short: "Lg", muscles: "Quads, hamstrings, glutes, calves", exercises: [
  ex("Back Squat", 4, 6, 8, 180), ex("Romanian Deadlift", 3, 8, 10, 120), ex("Leg Press", 3, 10, 12, 120),
  ex("Lying Leg Curl", 3, 10, 12, 60), ex("Standing Calf Raise", 4, 12, 15, 60),
] };
const UPPER: CatalogWorkout = { key: "upper", name: "Upper", short: "Up", muscles: "Chest, back, shoulders, arms", exercises: [
  ex("Barbell Bench Press", 4, 6, 8, 150), ex("Barbell Row", 4, 6, 8, 150), ex("Overhead Press", 3, 8, 10, 120),
  ex("Lat Pulldown", 3, 8, 10, 120), ex("Dumbbell Curl", 3, 10, 12, 60), ex("Triceps Pushdown", 3, 10, 12, 60),
] };
const LOWER: CatalogWorkout = { key: "lower", name: "Lower", short: "Lo", muscles: "Quads, hamstrings, glutes, calves", exercises: [
  ex("Back Squat", 4, 6, 8, 180), ex("Romanian Deadlift", 3, 8, 10, 120), ex("Bulgarian Split Squat", 3, 8, 10, 90),
  ex("Seated Leg Curl", 3, 10, 12, 60), ex("Standing Calf Raise", 4, 12, 15, 60), ex("Hanging Leg Raise", 3, 10, 12, 60),
] };

export const PROGRAM_TEMPLATES: readonly ProgramTemplate[] = [
  {
    id: "full-body-3", version: 1, name: "Full Body", summary: "Every muscle group each session, three versions",
    rotation: ["a", "b", "c"], fits: [1, 2, 3, 4, 7],
    workouts: [
      { key: "a", name: "Full Body A", short: "A", muscles: "Legs, chest, back, shoulders", exercises: [
        ex("Back Squat", 3, 6, 8, 180), ex("Barbell Bench Press", 3, 6, 8, 150), ex("Barbell Row", 3, 8, 10, 120),
        ex("Seated Dumbbell Shoulder Press", 3, 8, 10, 90), ex("Hanging Leg Raise", 3, 10, 12, 60),
      ] },
      { key: "b", name: "Full Body B", short: "B", muscles: "Hamstrings, chest, back, arms", exercises: [
        ex("Romanian Deadlift", 3, 8, 10, 150), ex("Dumbbell Incline Press", 3, 8, 10, 120), ex("Lat Pulldown", 3, 8, 10, 120),
        ex("Walking Lunge", 3, 10, 12, 90), ex("Dumbbell Curl", 3, 10, 12, 60),
      ] },
      { key: "c", name: "Full Body C", short: "C", muscles: "Legs, shoulders, back, arms", exercises: [
        ex("Leg Press", 3, 10, 12, 120), ex("Overhead Press", 3, 6, 8, 150), ex("Seated Cable Row", 3, 8, 10, 120),
        ex("Hip Thrust", 3, 8, 10, 120), ex("Triceps Pushdown", 3, 10, 12, 60),
      ] },
    ],
  },
  {
    id: "upper-lower-4", version: 1, name: "Upper / Lower", summary: "Upper body and lower body, each twice a week",
    rotation: ["upper", "lower"], fits: [4], workouts: [UPPER, LOWER],
  },
  {
    id: "upper-lower-ppl-5", version: 1, name: "Upper / Lower + Push / Pull / Legs", summary: "Upper and lower, then push, pull and legs",
    rotation: ["upper", "lower", "push", "pull", "legs"], fits: [5], workouts: [UPPER, LOWER, PUSH, PULL, LEGS],
  },
  {
    id: "ppl-6", version: 1, name: "Push / Pull / Legs", summary: "Chest, shoulders, triceps · back, biceps · legs",
    rotation: ["push", "pull", "legs"], fits: [3, 6, 7], workouts: [PUSH, PULL, LEGS],
  },
];

export const findTemplate = (id: string, version: number) => PROGRAM_TEMPLATES.find((t) => t.id === id && t.version === version) ?? null;
export const templatesFor = (days: number) => PROGRAM_TEMPLATES.filter((t) => t.fits.includes(days));
/** The provenance saved on the program: where it was first made from, not a claim that it still matches. */
export const templateOrigin = (t: { id: string; version: number }) => `template:${t.id}@${t.version}`;

/**
 * The chosen weekdays (0 = Monday), in week order, each given the rotation's next workout. Returns weekdays per
 * workout key; a workout the rotation doesn't reach for this many days is left out.
 */
export function assignWeek(t: ProgramTemplate, weekdays: number[]): { key: string; weekdays: number[] }[] {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  const by = new Map<string, number[]>();
  days.forEach((d, i) => { const k = t.rotation[i % t.rotation.length]; by.set(k, [...(by.get(k) ?? []), d]); });
  return t.rotation.filter((k, i, a) => a.indexOf(k) === i && by.has(k)).map((key) => ({ key, weekdays: by.get(key)! }));
}

/** Two similar workouts on back-to-back days (same name or same muscles): a note, never a block. */
export function adjacentSimilar(week: { name: string; muscles: string; weekdays: number[] }[]): { first: number; second: number; name: string }[] {
  const at = new Map<number, { name: string; muscles: string }>();
  for (const w of week) for (const d of w.weekdays) at.set(d, w);
  const out: { first: number; second: number; name: string }[] = [];
  for (let d = 0; d < 7; d++) {
    const a = at.get(d), b = at.get((d + 1) % 7);
    if (a && b && (a === b || a.muscles === b.muscles)) out.push({ first: d, second: (d + 1) % 7, name: b.name });
  }
  return out;
}

/** CR-0030: inline − / + moves the whole rep range by one, keeping its width; never below 1, never above the save limit. */
export function shiftReps(min: number, max: number, by: 1 | -1, ceiling = 100): { min: number; max: number } {
  if (by < 0 && min <= 1) return { min, max };
  if (by > 0 && max >= ceiling) return { min, max };
  return { min: min + by, max: max + by };
}
export const BUILDER_LIMITS = { sets: { min: 1, max: 20, warnAbove: 8 }, reps: { min: 1, max: 100, warnAbove: 30 } } as const;

const weekday = z.number().int().min(0).max(6);
export const builderExerciseSchema = z.strictObject({
  exerciseId: z.string().min(1).max(40),
  targetSets: z.number().int().min(BUILDER_LIMITS.sets.min).max(BUILDER_LIMITS.sets.max),
  targetRepsMin: z.number().int().min(BUILDER_LIMITS.reps.min).max(BUILDER_LIMITS.reps.max),
  targetRepsMax: z.number().int().min(BUILDER_LIMITS.reps.min).max(BUILDER_LIMITS.reps.max),
  targetWeightKg: z.number().min(0).max(1000).nullable().optional(),
  restSeconds: z.number().int().min(0).max(1800).nullable().optional(),
}).refine((e) => e.targetRepsMax >= e.targetRepsMin, { message: "Max reps must be ≥ min reps", path: ["targetRepsMax"] });

/**
 * The builder's save: its own contract, so the import and hand-built saves are unchanged. One workout may be on
 * several weekdays (`weekdays`); a weekday has at most one workout. Saving never touches the weekly schedule: the
 * weekdays come back with the answer, for the activation preview the person may choose next.
 */
export const builderSaveSchema = z.strictObject({
  template: z.strictObject({ id: z.string().min(1).max(40), version: z.number().int().min(1).max(1000) }),
  programName: z.string().trim().min(1).max(60),
  days: z.array(z.strictObject({
    name: z.string().trim().min(1).max(80),
    weekdays: z.array(weekday).max(7),
    exercises: z.array(builderExerciseSchema).min(1).max(30),
  })).min(1).max(14),
}).refine((s) => { const all = s.days.flatMap((d) => d.weekdays); return new Set(all).size === all.length; }, { message: "A weekday can have only one workout", path: ["days"] });
export type BuilderSave = z.infer<typeof builderSaveSchema>;

/**
 * CR-0030: the weekdays chosen in the builder, carried to the activation preview in its address (Save → Activate),
 * since an inactive program has no stored weekdays. Only the program's own workouts and weekdays 0–6 are read back;
 * anything else is ignored and the preview suggests days as usual.
 */
export const encodeWeekdays = (days: { id: string; weekdays: number[] }[]) =>
  days.filter((d) => d.weekdays.length).map((d) => `${d.id}:${d.weekdays.join(".")}`).join(",");
export function parseWeekdays(param: string | undefined, dayIds: string[]): Record<string, number[]> | null {
  if (!param || param.length > 2000) return null;
  const out: Record<string, number[]> = {};
  const seen = new Set<number>();
  for (const part of param.split(",")) {
    const [id, list] = part.split(":");
    if (!id || !list || !dayIds.includes(id) || out[id]) return null;
    const wds = list.split(".").map(Number);
    if (wds.some((w) => !Number.isInteger(w) || w < 0 || w > 6 || seen.has(w))) return null;
    wds.forEach((w) => seen.add(w));
    out[id] = [...wds].sort((a, b) => a - b);
  }
  return Object.keys(out).length ? Object.fromEntries(dayIds.map((id) => [id, out[id] ?? []])) : null;
}
