/**
 * Time-zone aware calendar helpers. Weekday index (as stored): 0 = Monday … 6 = Sunday.
 * Weeks run Sunday to Saturday (US calendar, owner decision): show days in WEEK_ORDER, and use weekPos for "before".
 */
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
/** Stored weekday indexes in the order a week is shown: Sunday first. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;
/** A stored weekday's place in the Sunday-first week (Sunday 0 … Saturday 6). */
export const weekPos = (weekday: number) => (weekday + 1) % 7;

interface LocalParts {
  year: number;
  month: number; // 1–12
  day: number;
  weekday: number; // 0 = Monday
}

const WD: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { year: +get("year"), month: +get("month"), day: +get("day"), weekday: WD[get("weekday")] };
}

/** Offset (ms) of `timeZone` from UTC at instant `date`. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(date);
  const g = (t: string) => +p.find((x) => x.type === t)!.value;
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * UTC instant at which the given local calendar date starts. That's midnight, except where clocks skip it (Santiago,
 * Havana and the Azores change at midnight): the day then starts at 1:00. Where midnight comes twice, it's the first.
 */
export function zonedMidnight(year: number, month: number, day: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day);
  // The offsets a day before and after cover both sides of any change that night. The earlier instant that is on the
  // date asked for is its start.
  const at = [guess - 86400000, guess + 86400000].map((t) => guess - tzOffsetMs(new Date(t), timeZone)).sort((a, b) => a - b);
  const onDate = at.find((t) => { const p = localParts(new Date(t), timeZone); return p.year === year && p.month === month && p.day === day; });
  return new Date(onDate ?? at[1]);
}

/** An instant as a datetime-local input's value, "YYYY-MM-DDTHH:mm", on clocks in `timeZone`. */
export const toLocalInput = (date: Date, timeZone: string): string => new Date(Math.floor(date.getTime() / 1000) * 1000 + tzOffsetMs(date, timeZone)).toISOString().slice(0, 16);

/**
 * The reverse. Null for text that isn't a date and time, and for a time that clocks skip there (daylight saving). A time
 * that comes twice, when clocks go back, is the first one, or the first one later than `after`.
 */
export function fromLocalInput(value: string, timeZone: string, after?: Date): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const guess = Date.parse(`${value}:00Z`);
  if (Number.isNaN(guess)) return null;
  // The offsets a day before and after cover both sides of any change, so both times a clock shows it are found.
  const times = [guess - 86400000, guess + 86400000].map((t) => new Date(guess - tzOffsetMs(new Date(t), timeZone)))
    .filter((t) => toLocalInput(t, timeZone) === value).sort((a, b) => a.getTime() - b.getTime());
  return (after && times.find((t) => t > after)) || times[0] || null;
}

export function startOfLocalDay(date: Date, timeZone: string): Date {
  const p = localParts(date, timeZone);
  return zonedMidnight(p.year, p.month, p.day, timeZone);
}

/** Sunday 00:00 local → following Sunday 00:00 local, as UTC instants. */
export function localWeekRange(date: Date, timeZone: string): { start: Date; end: Date } {
  const p = localParts(date, timeZone);
  const back = weekPos(p.weekday);
  const startUtc = new Date(Date.UTC(p.year, p.month - 1, p.day - back));
  const nextUtc = new Date(Date.UTC(p.year, p.month - 1, p.day - back + 7));
  return {
    start: zonedMidnight(startUtc.getUTCFullYear(), startUtc.getUTCMonth() + 1, startUtc.getUTCDate(), timeZone),
    end: zonedMidnight(nextUtc.getUTCFullYear(), nextUtc.getUTCMonth() + 1, nextUtc.getUTCDate(), timeZone),
  };
}

export function formatLocalDate(date: Date, timeZone: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  return new Intl.DateTimeFormat("en-US", { timeZone, ...opts }).format(date);
}
