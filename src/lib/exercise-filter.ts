/**
 * Exercise Explorer, step 1: which exercises the picker shows for a search, a muscle, a kind of equipment and a gym, all
 * at once. Pure: the exercises are the ones already loaded, and every match is returned, however many there are.
 */
import type { MuscleGroup } from "@prisma/client";
import { searchExercises, type SearchHit } from "./exercise-search";
import { targetsOf } from "./exercise-targets";
import { MUSCLE_GROUPS, MUSCLE_LABELS } from "./labels";
import { EQUIPMENT_DETAIL } from "./movement-patterns";
import { MUSCLES, MUSCLE_IDS, muscleOf, relationTo, targetName, type Area, type MuscleId, type Target } from "./muscles";

/** A part of the body, one of the app's muscle groups, or one muscle (or an emphasis of it), by the body map's own id. */
export type MuscleFilter = { kind: "all" } | { kind: "area"; area: Area } | { kind: "group"; group: MuscleGroup } | { kind: "muscle"; target: Target };
export const ALL_MUSCLES: MuscleFilter = { kind: "all" };

export type FilterExercise = { id: string; name: string; userId: string | null; primaryMuscle: string; equipment: string };
/** A gym as /api/gyms gives it. A row without a name is a kind of equipment; with one, a machine, perhaps for one exercise. */
export type FilterGym = { id: string; name: string; equipment: { kind: string; name: string | null; exerciseId: string | null }[] };
export type ExerciseFilters = { query: string; muscle: MuscleFilter; equipment: string; gym: FilterGym | null };

export type FilterHit<T> = SearchHit<T> & { /** Equipment a gym's list can't confirm, such as "a Smith machine". */ needs: string | null };
/**
 * `all`: no muscle was chosen. `primary` and `secondary`: the muscle chosen is a main one, or another one it works.
 * `unknown`: the person's own exercises of the same broad group, when a finer muscle was chosen. Which part they work was
 * never recorded, so it's said, not guessed.
 */
export type Section<T> = { key: "all" | "primary" | "secondary" | "unknown"; hits: FilterHit<T>[] };

/** The muscles and emphases a group opens into; none when the group is one muscle, as the group says it all. */
export const PARTS_OF = Object.fromEntries(MUSCLE_GROUPS.map((g) => {
  const parts = MUSCLE_IDS.filter((m) => MUSCLES[m].group === g).flatMap((m) => [m, ...(MUSCLES[m].emphases ?? []).map((e) => `${m}:${e}` as Target)]);
  return [g, parts.length > 1 ? parts : []];
})) as Record<MuscleGroup, Target[]>;

/** A muscle named like its whole group ("Biceps" in Biceps) is shown by its anatomical name, so the two can't be confused. */
export const partLabel = (t: Target) => {
  const m = MUSCLES[muscleOf(t)], name = targetName(t);
  return name === MUSCLE_LABELS[m.group] ? m.plain : name;
};
export const groupLabel = (g: string) => (g === "OTHER" ? "Hips & other" : MUSCLE_LABELS[g]);
export const muscleFilterLabel = (f: MuscleFilter) => (f.kind === "all" ? "All" : f.kind === "area" ? f.area : f.kind === "group" ? groupLabel(f.group) : partLabel(f.target));
/** The group whose parts are open, for a group or one of its muscles. */
export const groupOf = (f: MuscleFilter): MuscleGroup | null => (f.kind === "group" ? f.group : f.kind === "muscle" ? MUSCLES[muscleOf(f.target)].group : null);

/**
 * The filter a muscle on the body map stands for: exactly what its button sets. Where a muscle is its whole group (quads),
 * that's the group, so a person's own quad exercises aren't called "part not recorded".
 */
export const filterForMuscle = (m: MuscleId): MuscleFilter => (PARTS_OF[MUSCLES[m].group].length ? { kind: "muscle", target: m } : { kind: "group", group: MUSCLES[m].group });
/** The muscles to mark on the body map for a filter: one, or every one in a group or area. Full body marks none. */
export const musclesOf = (f: MuscleFilter): MuscleId[] =>
  f.kind === "all" ? [] : f.kind === "muscle" ? [muscleOf(f.target)] : MUSCLE_IDS.filter((m) => (f.kind === "group" ? MUSCLES[m].group === f.group : MUSCLES[m].area === f.area));
/** The one muscle chosen, if it is one. */
export const chosenMuscle = (f: MuscleFilter): MuscleId | null => { const ms = f.kind === "area" ? [] : musclesOf(f); return ms.length === 1 ? ms[0] : null; };

/** Where a person's own exercise belongs, from its group alone. Full body and Other say nothing about the area. */
const GROUP_AREA: Partial<Record<string, Area>> = {
  CHEST: "Upper body", BACK: "Upper body", SHOULDERS: "Upper body", BICEPS: "Upper body", TRICEPS: "Upper body", FOREARMS: "Upper body",
  CORE: "Core", QUADS: "Lower body", HAMSTRINGS: "Lower body", GLUTES: "Lower body", CALVES: "Lower body",
};

function sectionOf(e: FilterExercise, f: MuscleFilter): Section<never>["key"] | null {
  if (f.kind === "all") return "all";
  const t = targetsOf(e);
  if (f.kind === "muscle") return t ? relationTo(t, f.target) : e.primaryMuscle === MUSCLES[muscleOf(f.target)].group ? "unknown" : null;
  if (f.kind === "group") {
    if (e.primaryMuscle === f.group) return "primary"; // the app's own classification, unchanged
    const works = (ts: readonly Target[]) => ts.some((x) => MUSCLES[muscleOf(x)].group === f.group);
    return !t ? null : works(t.primary) ? "primary" : works(t.secondary) ? "secondary" : null;
  }
  if (!t) return GROUP_AREA[e.primaryMuscle] === f.area ? "primary" : e.primaryMuscle === "FULL_BODY" || e.primaryMuscle === "OTHER" ? "unknown" : null;
  const inArea = (ts: readonly Target[]) => ts.some((x) => MUSCLES[muscleOf(x)].area === f.area);
  return inArea(t.primary) ? "primary" : inArea(t.secondary) ? "secondary" : null;
}

/**
 * The same rule as for swapping (movement-patterns.ts): bodyweight is always possible, and anything else needs its kind
 * of equipment at the gym. A gym with nothing set up says nothing, so it hides nothing. Special equipment is shown as
 * needed, never as there, unless the gym has a machine saved for that very exercise.
 */
export function atGym(e: FilterExercise, gym: FilterGym | null): { possible: boolean; needs: string | null } {
  const detail = e.userId === null && Object.hasOwn(EQUIPMENT_DETAIL, e.name) ? EQUIPMENT_DETAIL[e.name] : null;
  if (!gym || gym.equipment.length === 0) return { possible: true, needs: detail };
  if (gym.equipment.some((x) => x.exerciseId === e.id)) return { possible: true, needs: null };
  return { possible: e.equipment === "BODYWEIGHT" || gym.equipment.some((x) => x.kind === e.equipment), needs: detail };
}

/** Every exercise that passes all the filters, once each, in sections, each in the search's own order. Empty ones are left out. */
export function filterExercises<T extends FilterExercise>(list: readonly T[], f: ExerciseFilters): Section<T>[] {
  const by: Record<Section<T>["key"], FilterHit<T>[]> = { all: [], primary: [], secondary: [], unknown: [] };
  for (const hit of searchExercises(f.query, list, { equipment: f.equipment })) {
    const key = sectionOf(hit.exercise, f.muscle);
    if (!key) continue;
    const { possible, needs } = atGym(hit.exercise, f.gym);
    if (possible) by[key].push({ ...hit, needs });
  }
  return (Object.keys(by) as Section<T>["key"][]).filter((k) => by[k].length).map((key) => ({ key, hits: by[key] }));
}

/** The result in words, for the line above the list, which screen readers announce. */
export function countLabel(sections: readonly Section<unknown>[], muscle: MuscleFilter): string {
  const n = (k: string) => sections.find((s) => s.key === k)?.hits.length ?? 0, total = sections.reduce((a, s) => a + s.hits.length, 0);
  const exercises = `${total} ${total === 1 ? "exercise" : "exercises"}`;
  if (muscle.kind === "all" || total === 0) return exercises;
  return `${exercises}: ${[`${n("primary")} mainly`, `${n("secondary")} also`, ...(n("unknown") ? [`${n("unknown")} yours`] : [])].join(", ")}`;
}
