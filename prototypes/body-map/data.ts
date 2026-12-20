/** PROTOTYPE. Joins the app's real built-in exercises to the muscle mapping, by name, as the app does for patterns. */
import type { Equipment, MuscleGroup } from "@prisma/client";
import { BUILT_IN_PATTERNS, EQUIPMENT_DETAIL, PATTERNS, findAlternatives } from "@/lib/movement-patterns";
import library from "./library.json";
import { EXERCISE_TARGETS as targets } from "@/lib/exercise-targets";
import proposedRaw from "./proposed-exercises.json";
import { MUSCLES, emphasisOf, muscleOf, type ExerciseTargets, type MuscleId, type Target } from "./muscles";
import { MOVEMENT_CUES } from "./movement-cues";
import { figure, type View } from "./figure";

export type Proposed = {
  name: string; aliases: string[]; group: MuscleGroup; equipment: Equipment; equipmentDetail: string | null; pattern: string | null; difficulty: string; targets: ExerciseTargets;
  instructions: string[]; mistakes: string[]; safety: string[]; alternatives: string[]; sources: { title: string; url: string }[]; decision: "add" | "needs-decision"; reason: string;
};
export type Entry = ExerciseTargets & {
  key: string; id: string | null; name: string; group: MuscleGroup | null; equipment: Equipment; needs: string | null; pattern: string | null;
  steps: string[]; mistake: string | null; alternatives: string[]; proposed: boolean; aliases: string[];
};

const rows = library as { id: string; name: string; primaryMuscle: MuscleGroup; equipment: Equipment }[];
const candidates = rows.map((e) => ({ ...e, userId: null }));
export const ENTRIES: Entry[] = rows.map((e) => {
  const p = BUILT_IN_PATTERNS[e.name] ?? null;
  return {
    key: e.id, id: e.id, name: e.name, group: e.primaryMuscle, equipment: e.equipment, needs: EQUIPMENT_DETAIL[e.name] ?? null, pattern: p && PATTERNS[p],
    primary: targets[e.name]?.primary ?? [], secondary: targets[e.name]?.secondary ?? [],
    steps: p ? MOVEMENT_CUES[p].steps : [], mistake: p ? MOVEMENT_CUES[p].mistake : null,
    alternatives: findAlternatives({ id: e.id, name: e.name, userId: null }, candidates, { equipment: null }).map((a) => a.name), proposed: false, aliases: [],
  };
});
/** "new:wrist_flexion" is a pattern the app doesn't have yet; any other is one of the app's own. */
const patternLabel = (p: string | null) => (p === null ? null : p in PATTERNS ? PATTERNS[p as keyof typeof PATTERNS] : p.replace("new:", "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()));
export const PROPOSED: Entry[] = (proposedRaw as unknown as Proposed[]).filter((p) => p.decision === "add").map((p) => ({
  key: `proposed:${p.name}`, id: null, name: p.name, group: null, equipment: p.equipment, needs: p.equipmentDetail, pattern: patternLabel(p.pattern), primary: p.targets.primary, secondary: p.targets.secondary,
  steps: p.instructions, mistake: p.mistakes[0] ?? null, alternatives: p.alternatives, proposed: true, aliases: p.aliases,
}));

export { muscleOf, emphasisOf };
export const targetLabel = (t: Target) => { const e = emphasisOf(t), m = MUSCLES[muscleOf(t)]; return e ? `${m.label} (${e} emphasis)` : m.label; };
export type Relation = "primary" | "secondary";
/** How an exercise relates to a muscle. With an emphasis chosen, only exercises that lean towards that part count. */
export function relation(e: ExerciseTargets, muscle: MuscleId, emphasis: string | null): Relation | null {
  const hit = (ts: Target[]) => ts.some((t) => muscleOf(t) === muscle && (!emphasis || emphasisOf(t) === emphasis));
  return hit(e.primary) ? "primary" : hit(e.secondary) ? "secondary" : null;
}
/** Where each muscle is drawn, from the drawing itself. It's the same for both figures. */
export const VIEWS_OF = Object.fromEntries(Object.keys(MUSCLES).map((m) => [m, (["front", "back"] as View[]).filter((v) => figure("male", v).shapes.some((s) => s.muscle === m))])) as Record<MuscleId, View[]>;

/** Sample gyms, to show the filter. The app would use the person's own gyms and their equipment. */
export const GYMS: { id: string; label: string; equipment: Equipment[] | null }[] = [
  { id: "any", label: "Any gym", equipment: null },
  { id: "full", label: "Sample: full gym", equipment: ["BARBELL", "DUMBBELL", "MACHINE", "CABLE", "KETTLEBELL", "BAND", "BODYWEIGHT"] },
  { id: "home", label: "Sample: home, dumbbells", equipment: ["DUMBBELL", "BODYWEIGHT"] },
  { id: "none", label: "Sample: no equipment", equipment: ["BODYWEIGHT"] },
];
/** The app's own rule: a special item ("needs a Smith machine") is never assumed to be there. */
export const inGym = (e: Entry, gym: string) => { const g = GYMS.find((x) => x.id === gym)?.equipment ?? null; return g === null || (e.needs === null && g.includes(e.equipment)); };
