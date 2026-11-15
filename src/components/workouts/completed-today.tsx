import Link from "next/link";
import { Card, cx } from "@/components/ui";
import { exerciseProgress, planTarget, progressSummary, setsText } from "@/lib/exercise-progress";
import { STATUS_TONE } from "./status-tone";

type Session = {
  id: string;
  name: string;
  template: { exercises: { id: string; exerciseId: string; targetSets: number }[] } | null;
  exercises: {
    id: string;
    exerciseId: string;
    templateExerciseId: string | null;
    plannedExerciseId: string | null;
    exercise: { name: string };
    sets: { isWarmup: boolean }[];
    substitutedBy: { id: string }[];
  }[];
};

/**
 * CR-0025/CR-0026: a finished workout on Today, with each exercise's status taken from the sets logged in Workouts,
 * by the same rules as the workout screen and History.
 */
export function exerciseStatus(e: Session["exercises"][number], template: Session["template"]) {
  return exerciseProgress(e.sets, planTarget(e, template), e.substitutedBy.length > 0);
}

export function CompletedToday({ sessions }: { sessions: Session[] }) {
  return (
    <Card className="rounded-3xl p-5" data-testid="today-completed">
      <p className="text-xs font-semibold uppercase tracking-wide text-up">Completed today</p>
      {sessions.map((s) => {
        const rows = s.exercises.map((e) => exerciseStatus(e, s.template));
        const sum = progressSummary(rows);
        return (
          <div key={s.id} className="mt-1">
            <Link href={`/workouts/history/${s.id}`} className="block text-xl font-bold break-words [overflow-wrap:anywhere]">{s.name}</Link>
            {/* The exercises fold out, closed to start; a swapped-out exercise isn't listed, as its replacement is. */}
            <details className="group" data-testid="today-completed-exercises">
              <summary className="-mx-2 mt-0.5 flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-lg px-2 text-sm text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                <span className="flex-1" data-testid="today-summary">{sum.completed} of {sum.total} exercises completed</span>
                <span className="flex items-center gap-1 text-xs font-medium text-accent-ink"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span>
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" /></svg></span>
              </summary>
              <ul className="mt-1 divide-y divide-line rounded-xl bg-surface-2 px-3">
                {s.exercises.map((e, i) => {
                  const st = rows[i];
                  if (st.status === "swapped_out") return null;
                  return (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm" data-testid="today-exercise" data-status={st.status}>
                      <span className="min-w-0 truncate">{e.exercise.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="num text-xs text-muted">{setsText(st)}</span>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_TONE[st.status])}>{st.label}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </details>
            <Link href={`/workouts/history/${s.id}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink" data-testid="today-report">See the full report</Link>
          </div>
        );
      })}
    </Card>
  );
}
