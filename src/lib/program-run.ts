/**
 * CR-0027: a timed program period. Pure date and counting rules, shared by the active card, the end prompt and the
 * report. Dates are local calendar days as "YYYY-MM-DD", inclusive. Stored weekday: 0 = Monday … 6 = Sunday.
 */
import { addDays, fromIsoDate } from "./nutrition";

export const DURATION_WEEKS = [4, 6, 8, 12] as const;
/** The longest period that can be set, so a typo can't make one that never ends. */
export const MAX_RUN_DAYS = 52 * 7;

/**
 * `sessionIds`: set only when the workout plan is deleted (QA17-3). Deleting a plan clears its workouts' link to it, so
 * the period keeps which workouts were done from it, and the report still counts them.
 */
export type PlanDay = { templateId: string; name: string; weekdays: number[]; sessionIds?: string[] };
export type RunStatus = "ACTIVE" | "COMPLETED" | "EARLY" | "ONGOING" | "SWITCHED";

export const STATUS_TEXT: Record<RunStatus, string> = {
  ACTIVE: "In progress",
  COMPLETED: "Completed",
  EARLY: "Finished early",
  ONGOING: "Changed to ongoing",
  SWITCHED: "Stopped: a program was set as active again",
};

/**
 * The status of a period continued as ongoing. Only the program goes on: a period that had reached its end date, by
 * `until`, was completed, and its report stays (QF-12). One stopped before it is "changed to ongoing".
 */
export const continuedStatus = (until: string, end: string): RunStatus => (until < end ? "ONGOING" : "COMPLETED");

/** Which of the period's plan days a workout was done from: its plan, or, once that's deleted, what was kept of it. */
export const planDayOf = (plan: PlanDay[], s: { id: string; templateId: string | null }) =>
  (s.templateId ? plan.find((p) => p.templateId === s.templateId) : plan.find((p) => p.sessionIds?.includes(s.id)))?.templateId ?? null;

/**
 * One entry per workout and context (an exercise, on a machine or not): the same exercise twice in a workout, as after
 * a swap and back, is one performance, so a workout is never compared with itself.
 */
export function bestByWorkout<E extends { exerciseId: string; sets: { reps: number; weightKg: number; isWarmup: boolean }[] }>(exercises: E[], keyOf: (e: E) => string) {
  const merged = new Map<string, { exercise: E; sets: E["sets"] }>();
  for (const e of exercises) {
    const k = keyOf(e), m = merged.get(k);
    merged.set(k, m ? { ...m, sets: [...m.sets, ...e.sets] } : { exercise: e, sets: e.sets });
  }
  return [...merged].flatMap(([key, m]) => { const best = bestSet(m.sets); return best ? [{ key, exercise: m.exercise, best }] : []; });
}

/** An extension counts from today once the end date has passed, as a new end date can't be in the past. */
export const extendedEnd = (end: string, today: string, weeks: number) => addDays(end > today ? end : today, weeks * 7);

/** Days from a to b (b − a). */
export const daysBetween = (a: string, b: string) => Math.round((fromIsoDate(b).getTime() - fromIsoDate(a).getTime()) / 86400000);
/** The end date of a period of `weeks` weeks starting on `start`. */
export const endForWeeks = (start: string, weeks: number) => addDays(start, weeks * 7 - 1);
/** Stored weekday (0 = Monday) of a date. */
export const weekdayOf = (d: string) => (fromIsoDate(d).getUTCDay() + 6) % 7;

/** A problem with chosen dates, or null. */
export function periodProblem(start: string, end: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || Number.isNaN(fromIsoDate(start).getTime()) || Number.isNaN(fromIsoDate(end).getTime())) return "Choose a start and an end date.";
  if (daysBetween(start, end) < 6) return "A program period needs at least one week.";
  if (daysBetween(start, end) + 1 > MAX_RUN_DAYS) return "Choose a period of up to 52 weeks.";
  if (daysBetween(today, start) > 60) return "The start date can be at most 60 days ahead.";
  if (daysBetween(start, today) > 60) return "The start date can be at most 60 days ago.";
  return null;
}

/** Where today is in the period: week number, weeks in all, days left, and whether it has ended or not started. */
export function runPosition(start: string, end: string, today: string) {
  const weeks = Math.ceil((daysBetween(start, end) + 1) / 7);
  const notStarted = today < start;
  const ended = today > end;
  const week = notStarted ? 0 : ended ? weeks : Math.floor(daysBetween(start, today) / 7) + 1;
  return { weeks, week, daysLeft: ended ? 0 : daysBetween(today, end), notStarted, ended, startsIn: notStarted ? daysBetween(today, start) : 0 };
}

/** Each week of the period (the last may be short), with its dates and the workouts the plan scheduled in it. */
export function plannedWeeks(plan: PlanDay[], start: string, end: string) {
  const out: { week: number; from: string; to: string; scheduled: Record<string, number>; total: number }[] = [];
  for (let from = start, w = 1; from <= end; from = addDays(from, 7), w++) {
    const to = addDays(from, 6) > end ? end : addDays(from, 6);
    const scheduled: Record<string, number> = {};
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const wd = weekdayOf(d);
      for (const p of plan) if (p.weekdays.includes(wd)) scheduled[p.templateId] = (scheduled[p.templateId] ?? 0) + 1;
    }
    out.push({ week: w, from, to, scheduled, total: Object.values(scheduled).reduce((n, v) => n + v, 0) });
  }
  return out;
}

/** Workouts the plan scheduled from `start` up to and including `upTo`. */
export function scheduledThrough(plan: PlanDay[], start: string, upTo: string) {
  let n = 0;
  for (let d = start; d <= upTo; d = addDays(d, 1)) { const wd = weekdayOf(d); for (const p of plan) if (p.weekdays.includes(wd)) n++; }
  return n;
}

/**
 * Scheduled against done, week by week and per workout. A finished workout counts in the week it was done, toward its
 * own plan day, and never more than was scheduled for that day that week; a shortfall is missed. Nothing is assumed.
 */
export function adherence(plan: PlanDay[], start: string, end: string, done: { templateId: string; date: string }[]) {
  const weeks = plannedWeeks(plan, start, end).map((w) => {
    const doneBy: Record<string, number> = {};
    for (const s of done) if (s.date >= w.from && s.date <= w.to) doneBy[s.templateId] = (doneBy[s.templateId] ?? 0) + 1;
    const counted = Object.fromEntries(plan.map((p) => [p.templateId, Math.min(doneBy[p.templateId] ?? 0, w.scheduled[p.templateId] ?? 0)]));
    const missed = plan.flatMap((p) => { const m = (w.scheduled[p.templateId] ?? 0) - counted[p.templateId]; return m > 0 ? [{ templateId: p.templateId, name: p.name, count: m }] : []; });
    const extra = plan.reduce((n, p) => n + Math.max(0, (doneBy[p.templateId] ?? 0) - (w.scheduled[p.templateId] ?? 0)), 0);
    return { ...w, done: Object.values(doneBy).reduce((n, v) => n + v, 0), counted: Object.values(counted).reduce((n, v) => n + v, 0), missed, extra };
  });
  const scheduled = weeks.reduce((n, w) => n + w.total, 0);
  const counted = weeks.reduce((n, w) => n + w.counted, 0);
  const perDay = plan.map((p) => ({
    templateId: p.templateId, name: p.name, weekdays: p.weekdays,
    planned: weeks.reduce((n, w) => n + (w.scheduled[p.templateId] ?? 0), 0),
    done: done.filter((s) => s.templateId === p.templateId && s.date >= start && s.date <= end).length,
  }));
  return { weeks, scheduled, completed: done.filter((s) => s.date >= start && s.date <= end).length, onSchedule: counted, percent: scheduled ? Math.round((counted / scheduled) * 100) : null, perDay };
}

/** Best working set: heaviest weight, then most reps at it. Null with no working set. */
export function bestSet(sets: { reps: number; weightKg: number; isWarmup: boolean }[]) {
  let best: { reps: number; weightKg: number } | null = null;
  for (const s of sets) if (!s.isWarmup && s.reps > 0 && (!best || s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.reps > best.reps))) best = { reps: s.reps, weightKg: s.weightKg };
  return best;
}

/** Start vs final: the change in weight, else in reps at the same weight. Null when only one session is known. */
export function strengthChange(first: { reps: number; weightKg: number }, last: { reps: number; weightKg: number }, sessions: number) {
  if (sessions < 2) return null;
  const dw = last.weightKg - first.weightKg;
  if (Math.abs(dw) > 1e-6) return { kind: "weight" as const, value: dw };
  return { kind: "reps" as const, value: last.reps - first.reps };
}
