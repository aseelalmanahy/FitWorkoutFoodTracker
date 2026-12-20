import type { ProgressStatus } from "@/lib/exercise-progress";

/** CR-0026: one look for each exercise status, on the workout screen, Today and History. */
export const STATUS_TONE: Record<ProgressStatus, string> = {
  completed: "bg-up/12 text-up",
  in_progress: "bg-accent-soft text-accent-ink",
  performed: "bg-surface-2 text-fg",
  not_started: "bg-surface-2 text-muted",
  swapped_out: "bg-surface-2 text-muted",
};

/** The status word on a Full workout row. */
export const STATUS_TEXT: Record<ProgressStatus, string> = {
  completed: "text-up",
  in_progress: "text-accent-ink",
  performed: "text-fg",
  not_started: "text-muted",
  swapped_out: "text-muted",
};

/** A numbered step in One exercise: green done, blue started (or done with no target to count against), outlined not started. */
export const STEP_TONE: Record<ProgressStatus, string> = {
  completed: "bg-up text-bg",
  in_progress: "bg-accent text-accent-fg",
  performed: "bg-accent text-accent-fg",
  not_started: "border-2 border-line-strong bg-bg text-fg",
  swapped_out: "border-2 border-dashed border-line-strong bg-bg text-muted",
};
