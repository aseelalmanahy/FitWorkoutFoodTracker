/**
 * CR-0036: how long a workout took, and what happens to one left open. One set of rules for the server, the workout
 * screen, Today, Workouts, History and the week's totals. Nothing here changes a date: a workout always belongs to the
 * day it started, and an end nobody knows stays unknown (null), never a guess.
 */
import { formatDuration } from "./units";

const HOUR = 3_600_000;
/** Open for longer than this since it started: "now" can't be assumed to be when it ended. */
export const LEFT_OPEN_AFTER_START_MS = 12 * HOUR;
/** Nothing logged for longer than this: the same, so a workout forgotten overnight isn't an 11-hour one. */
export const LEFT_OPEN_AFTER_LAST_SET_MS = 4 * HOUR;
/** The longest workout that can be recorded. A saved one longer than this is from a forgotten Finish, so its length isn't known. */
export const MAX_WORKOUT_MS = 24 * HOUR;

/** Was this open workout left open, so finishing it has to ask when it ended? */
export function leftOpen(startedAt: Date, lastSetAt: Date | null, now: Date): boolean {
  const lastActivity = Math.max(startedAt.getTime(), lastSetAt?.getTime() ?? 0);
  return now.getTime() - startedAt.getTime() > LEFT_OPEN_AFTER_START_MS || now.getTime() - lastActivity > LEFT_OPEN_AFTER_LAST_SET_MS;
}

/** When its last set was logged, if that can be when this workout ended. It's offered to the person, never applied by itself. */
export function lastSetAsEnd(startedAt: Date, lastSetAt: Date | null): Date | null {
  if (!lastSetAt) return null;
  const ms = lastSetAt.getTime() - startedAt.getTime();
  return ms > 0 && ms <= MAX_WORKOUT_MS ? lastSetAt : null;
}

/** What's wrong with an end the person gave, or null. */
export function endProblem(startedAt: Date, endedAt: Date, now: Date): string | null {
  if (Number.isNaN(endedAt.getTime())) return "Choose when the workout ended.";
  if (endedAt.getTime() <= startedAt.getTime()) return "The end has to be after the workout started.";
  if (endedAt.getTime() > now.getTime()) return "The end can't be in the future.";
  if (endedAt.getTime() - startedAt.getTime() > MAX_WORKOUT_MS) return "A workout can be up to 24 hours long. If you don't know when it ended, save it without a duration.";
  return null;
}

/** Seconds from start to end, or null when that isn't known: no end recorded, or one that can't be a workout's length. */
export function workoutSeconds(s: { startedAt: Date; endedAt: Date | null }): number | null {
  if (!s.endedAt) return null;
  const ms = s.endedAt.getTime() - s.startedAt.getTime();
  return ms >= 0 && ms <= MAX_WORKOUT_MS ? ms / 1000 : null;
}

/** The time for some workouts together: what's known, or null if it isn't known for any of them. */
export function workoutTimeText(sum: { workouts: number; untimed: number; seconds: number }): string | null {
  return sum.workouts > 0 && sum.untimed === sum.workouts ? null : formatDuration(sum.seconds);
}
