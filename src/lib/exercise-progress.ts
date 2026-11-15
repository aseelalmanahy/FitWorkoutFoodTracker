/**
 * CR-0026: one exercise's progress in a workout, from its logged working sets and the plan's set target.
 * Completed: every prescribed set logged (without a target, any working set). In progress: some. Not started: none.
 * A swapped-out exercise is shown as such and isn't counted: its replacement stands for it.
 */
export type ProgressStatus = "completed" | "in_progress" | "not_started" | "swapped_out";

export const STATUS_LABEL: Record<ProgressStatus, string> = {
  completed: "Completed",
  in_progress: "In progress",
  not_started: "Not started",
  swapped_out: "Swapped out",
};

export function exerciseProgress(sets: { isWarmup: boolean }[], target: number | null | undefined, swappedOut = false) {
  const done = sets.filter((s) => !s.isWarmup).length;
  const t = target != null && target > 0 ? target : null;
  const status: ProgressStatus = swappedOut ? "swapped_out" : done === 0 ? "not_started" : t != null && done < t ? "in_progress" : "completed";
  return { status, label: STATUS_LABEL[status], done, target: t };
}

/** "X of Y exercises completed": swapped-out exercises aren't counted. */
export function progressSummary(items: { status: ProgressStatus }[]) {
  const counted = items.filter((i) => i.status !== "swapped_out");
  return { completed: counted.filter((i) => i.status === "completed").length, total: counted.length };
}

/** Sets beside an exercise: "2/3 sets", or "2 sets" without a target. */
export const setsText = (p: { done: number; target: number | null }) =>
  p.target != null ? `${p.done}/${p.target} sets` : `${p.done} set${p.done === 1 ? "" : "s"}`;

/** The plan entry an exercise came from (by its link, else by exercise), for its set target. */
export function planTarget(
  e: { templateExerciseId: string | null; plannedExerciseId: string | null; exerciseId: string },
  template: { exercises: { id: string; exerciseId: string; targetSets: number }[] } | null | undefined,
) {
  const t = template?.exercises.find((x) => x.id === e.templateExerciseId)
    ?? template?.exercises.find((x) => x.exerciseId === (e.plannedExerciseId ?? e.exerciseId));
  return t?.targetSets ?? null;
}
