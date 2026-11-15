import { RECORD_LABELS, type PrDetail } from "./overload";
import { localParts, localWeekRange } from "./time";
import { formatLocalDateParam, type LocalDate } from "./week-days";

export type PrRow = { exercise: string; exerciseId: string; kinds: string[]; date: Date; sessionId: string; sessionName: string; details?: PrDetail[]; machineId?: string | null };
/** One exercise's records within a week: every kind it set, at its latest workout that week. */
export type PrExercise = { exerciseId: string; exercise: string; kinds: string[]; date: Date; sessionId: string; sessionName: string; workouts: number };
export type PrWeekGroup = { key: string; start: LocalDate; end: LocalDate; exercises: PrExercise[] };

/** How many exercises a week shows before "Show more". */
export const PRS_PER_WEEK = 2;

const KIND_ORDER = Object.values(RECORD_LABELS);

/**
 * CR-0028: Today's Recent PRs, grouped by local week (Sunday–Saturday, newest first), then by exercise. An exercise
 * with records in several workouts that week is listed once, with every kind it set and its latest workout; the
 * count of workouts is kept so nothing is silently merged away. Exercises in a week are newest first.
 */
export function groupPrsByWeek(prs: PrRow[], timeZone: string): PrWeekGroup[] {
  const weeks: PrWeekGroup[] = [];
  for (const p of [...prs].sort((a, b) => b.date.getTime() - a.date.getTime())) {
    const { start } = localWeekRange(p.date, timeZone);
    const s = localParts(start, timeZone);
    const key = formatLocalDateParam(s);
    let w = weeks.find((x) => x.key === key);
    if (!w) {
      const e = new Date(Date.UTC(s.year, s.month - 1, s.day + 6));
      weeks.push((w = { key, start: { year: s.year, month: s.month, day: s.day }, end: { year: e.getUTCFullYear(), month: e.getUTCMonth() + 1, day: e.getUTCDate() }, exercises: [] }));
    }
    const x = w.exercises.find((y) => y.exerciseId === p.exerciseId);
    if (!x) w.exercises.push({ exerciseId: p.exerciseId, exercise: p.exercise, kinds: [...p.kinds], date: p.date, sessionId: p.sessionId, sessionName: p.sessionName, workouts: 1 });
    else {
      // Rows arrive newest first, so the first one seen keeps the latest date and workout.
      for (const k of p.kinds) if (!x.kinds.includes(k)) x.kinds.push(k);
      if (p.sessionId !== x.sessionId) x.workouts++;
    }
  }
  for (const w of weeks) for (const x of w.exercises) x.kinds.sort((a, b) => KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b));
  return weeks;
}
