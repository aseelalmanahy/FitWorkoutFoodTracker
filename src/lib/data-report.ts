/**
 * CR-0034: the readable report of the person's own data, made from the same export document as "Download my data"
 * (POST /api/account/export), so the two can't drift. Nothing is calculated here beyond what the export holds: values
 * are shown as stored, a missing one reads "not recorded" (never 0 or blank), and nothing is totalled or averaged.
 */

export type ExportDoc = Record<string, unknown> & { exportedAt: string };
type Row = Record<string, unknown>;

export const NOT_RECORDED = "not recorded";

/**
 * Every table the export holds, and the report section that shows it. A test checks this against the export's own keys,
 * so a table added to the export can't be left out of the report.
 */
export const REPORT_SECTIONS: Record<string, string> = {
  account: "Account",
  profile: "Profile",
  workoutSessions: "Workouts",
  progress: "Progress by exercise",
  workoutPrograms: "Programs",
  programPeriods: "Program periods",
  workoutPlans: "Workout plans",
  schedule: "Weekly schedule",
  customExercises: "Your exercises",
  weightLog: "Weight log",
  foodEntries: "Food log",
  nutritionTargets: "Nutrition targets",
  customFoods: "Your foods",
  gyms: "Gyms",
  feedback: "Feedback you sent",
};
/** Keys of the export that are about the file itself, not tables of data. */
export const EXPORT_META_KEYS = ["format", "formatVersion", "exportedAt", "notes", "units"];

/** A stored value as text: null or missing is "not recorded"; numbers as stored, without added precision. */
export function show(v: unknown, unit?: string): string {
  if (v === null || v === undefined || v === "") return NOT_RECORDED;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return unit ? `${v} ${unit}` : String(v);
  return unit ? `${String(v)} ${unit}` : String(v);
}

/** "MUSCLE_GAIN" → "Muscle gain". */
export const words = (v: unknown) => (typeof v === "string" && /^[A-Z_]+$/.test(v) ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ") : show(v));

const rows = (doc: ExportDoc, key: string) => (Array.isArray(doc[key]) ? (doc[key] as Row[]) : []);

/** The calendar day (YYYY-MM-DD) a record belongs to, in the person's time zone for timestamps. */
export function localDay(value: unknown, timeZone: string): string | null {
  if (typeof value !== "string" || !value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p;
}

/** The dated records the range applies to: workouts by start, food by date, weight by date. */
const DATED: [key: string, field: string][] = [["workoutSessions", "startedAt"], ["foodEntries", "date"], ["weightLog", "date"]];

/** Earliest and latest dates among the dated records, or null when there are none. */
export function recordRange(doc: ExportDoc, timeZone: string): { first: string; last: string } | null {
  const days = DATED.flatMap(([k, f]) => rows(doc, k).map((r) => localDay(r[f], timeZone))).filter((d): d is string => Boolean(d)).sort();
  return days.length ? { first: days[0], last: days[days.length - 1] } : null;
}

/** The document with its dated records limited to [from, to] (inclusive, either may be empty). Undated tables are kept whole. */
export function withinRange(doc: ExportDoc, timeZone: string, from: string, to: string): ExportDoc {
  if (!from && !to) return doc;
  const keep = (day: string | null) => day !== null && (!from || day >= from) && (!to || day <= to);
  const out: ExportDoc = { ...doc };
  for (const [k, f] of DATED) out[k] = rows(doc, k).filter((r) => keep(localDay(r[f], timeZone)));
  return out;
}

/** "2 × 1 cup (240 ml each)", from what the entry stored. */
export function amountText(e: Row): string {
  const unit = typeof e.basisUnit === "string" ? e.basisUnit.toLowerCase() : "";
  return `${show(e.quantity)} × ${show(e.servingLabel)} (${show(e.servingAmount)}${unit ? ` ${unit}` : ""} each)`;
}
