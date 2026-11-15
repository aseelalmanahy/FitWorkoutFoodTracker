import { localParts, zonedMidnight } from "./time";

/** A local calendar date as YYYY-MM-DD. */
export type LocalDate = { year: number; month: number; day: number };

const pad = (n: number) => String(n).padStart(2, "0");
export const formatLocalDateParam = (d: LocalDate) => `${d.year}-${pad(d.month)}-${pad(d.day)}`;

/** Parses YYYY-MM-DD into a real calendar date, or null for anything else (no rollover: 2026-02-30 is refused). */
export function parseLocalDateParam(value: string | undefined | null): LocalDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const [year, month, day] = [+m[1], +m[2], +m[3]];
  const t = new Date(Date.UTC(year, month - 1, day));
  if (t.getUTCFullYear() !== year || t.getUTCMonth() !== month - 1 || t.getUTCDate() !== day) return null;
  return { year, month, day };
}

/** The UTC instants bounding one local calendar day: [start, end). */
export function localDayRange(d: LocalDate, timeZone: string): { start: Date; end: Date } {
  const next = new Date(Date.UTC(d.year, d.month - 1, d.day + 1));
  return {
    start: zonedMidnight(d.year, d.month, d.day, timeZone),
    end: zonedMidnight(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), timeZone),
  };
}

export type WeekDayLink = { date: LocalDate; count: number; href: string | null };

/**
 * Today's week strip: for each day Monday → Sunday of the week starting at weekStart, the completed workouts that day
 * (by local startedAt, as the week's progress counts them) and where a tap goes: straight to that day's workout report
 * (the owner's decision: with several, the latest of them); a day with none isn't tappable.
 */
export function weekDayLinks(sessions: { id: string; startedAt: Date }[], weekStart: Date, timeZone: string): WeekDayLink[] {
  const s = localParts(weekStart, timeZone);
  return Array.from({ length: 7 }, (_, i) => {
    const t = new Date(Date.UTC(s.year, s.month - 1, s.day + i));
    const date = { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
    const ids = sessions.filter((x) => {
      const p = localParts(x.startedAt, timeZone);
      return p.year === date.year && p.month === date.month && p.day === date.day;
    }).map((x) => x.id);
    const href = ids.length > 0 ? `/workouts/history/${ids[ids.length - 1]}` : null;
    return { date, count: ids.length, href };
  });
}
