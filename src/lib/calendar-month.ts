/** Plain calendar arithmetic for the date range picker. Days are YYYY-MM-DD strings; nothing here depends on a time zone. */

export type YearMonth = { y: number; m: number }; // m is 1–12

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const monthOf = (day: string): YearMonth => ({ y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)) });
export const monthIndex = ({ y, m }: YearMonth) => y * 12 + (m - 1);

export function addMonths(ym: YearMonth, n: number): YearMonth {
  const t = monthIndex(ym) + n;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
}

/** The month's days as a Sunday-first grid; empty cells are null, and the grid is whole weeks. */
export function monthGrid({ y, m }: YearMonth): (string | null)[] {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(ymd(y, m, d));
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const monthTitle = ({ y, m }: YearMonth) => new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
/** "Nov 9, 2026". */
export const dayText = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
/** "Monday, November 9, 2026", for screen readers. */
export const dayLongText = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** The device's own today. */
export function deviceToday(): string {
  const d = new Date();
  return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
