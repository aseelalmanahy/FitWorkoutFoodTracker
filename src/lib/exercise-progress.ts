/**
 * CR-0026: one exercise's progress in a workout, from its logged working sets and the set target recorded with it.
 * A set with no reps did nothing, so it isn't counted, as in totals and records.
 * Completed: every prescribed set logged. In progress: some. Not started: none. Performed: some logged, with no target
 * recorded to count them against, so it isn't called completed (QA-1217, decision A).
 * A swapped-out exercise is shown as such and isn't counted: its replacement stands for it.
 */
export type ProgressStatus = "completed" | "in_progress" | "performed" | "not_started" | "swapped_out";

export const STATUS_LABEL: Record<ProgressStatus, string> = {
  completed: "Completed",
  in_progress: "In progress",
  performed: "Target not recorded",
  not_started: "Not started",
  swapped_out: "Swapped out",
};

export function exerciseProgress(sets: { isWarmup: boolean; reps: number }[], target: number | null | undefined, swappedOut = false) {
  const done = sets.filter((s) => !s.isWarmup && s.reps > 0).length;
  const t = target != null && target > 0 ? target : null;
  const status: ProgressStatus = swappedOut ? "swapped_out" : done === 0 ? "not_started" : t === null ? "performed" : done < t ? "in_progress" : "completed";
  return { status, label: STATUS_LABEL[status], done, target: t };
}

/**
 * The exercises of a workout, counted: `completed` of `total` are those with a target, and `performed` of `untargeted`
 * those without one, which never count as completed. Swapped-out exercises aren't counted.
 */
export function progressSummary(items: { status: ProgressStatus; target: number | null }[]) {
  const counted = items.filter((i) => i.status !== "swapped_out");
  const targeted = counted.filter((i) => i.target !== null), untargeted = counted.filter((i) => i.target === null);
  const completed = targeted.filter((i) => i.status === "completed").length, performed = untargeted.filter((i) => i.status === "performed").length;
  return { completed, total: targeted.length, performed, untargeted: untargeted.length, allDone: completed === targeted.length && performed === untargeted.length };
}

/** "2 of 3 exercises completed", and those with no target apart: "1 of 1 performed, target not recorded". */
export function summaryText(s: Pick<ReturnType<typeof progressSummary>, "completed" | "total" | "performed" | "untargeted">, noTarget = "target not recorded") {
  const known = `${s.completed} of ${s.total} exercises completed`;
  if (!s.untargeted) return known;
  return s.total ? `${known} · ${s.performed} of ${s.untargeted} performed, ${noTarget}` : `${s.performed} of ${s.untargeted} exercises performed, ${noTarget}`;
}

/** In a finished workout: the same, saying so when one that wasn't started has no target either (a performed one's label does). */
export const recordedSetsText = (p: { status: ProgressStatus; done: number; target: number | null }) =>
  p.status === "not_started" && p.target === null ? `${setsText(p)} · Target not recorded` : setsText(p);

/** Sets beside an exercise: "2/3 sets", or "2 sets" without a target. */
export const setsText = (p: { done: number; target: number | null }) =>
  p.target != null ? `${p.done}/${p.target} sets` : `${p.done} set${p.done === 1 ? "" : "s"}`;
