/**
 * Nutrition arithmetic. Pure functions, no I/O, shared by client and server.
 *
 * Conventions
 *  - Food nutrition is expressed per 100 basis units (g or ml).
 *  - null = value not reported by the source. It is never treated as 0 for a
 *    single food. In totals it is skipped and the total is flagged incomplete.
 *  - Energy from macros uses Atwater general factors: 4 kcal/g protein and
 *    carbohydrate, 9 kcal/g fat.
 */

export const NUTRIENT_KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Record<NutrientKey, number | null>;
/** Null when entries exist and none of them reports the nutrient. An empty day is 0, as nothing was eaten. */
export type NutrientTotals = Record<NutrientKey, number | null> & { incomplete: NutrientKey[] };
export const NUTRIENT_LABELS_SHORT: Record<NutrientKey, string> = { kcal: "calories", protein: "protein", carbs: "carbs", fat: "fat", fiber: "fiber" };

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"] as const;
export type MealType = (typeof MEAL_TYPES)[number];
export const MEAL_LABELS: Record<MealType, string> = { BREAKFAST: "Breakfast", LUNCH: "Lunch", DINNER: "Dinner", SNACK: "Snacks" };

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export const round = (x: number, decimals = 2) => {
  const f = 10 ** decimals;
  return Math.round((x + Number.EPSILON) * f) / f;
};

/** Total amount (g/ml) consumed: servings × serving size. */
export function consumedAmount(servingAmount: number, quantity: number): number {
  return servingAmount * quantity;
}

/** Scale per-100 values to an absolute amount. Missing values stay missing. */
export function scaleNutrients(per100: Nutrients, amount: number, decimals = 2): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k];
    out[k] = v == null ? null : round((v * amount) / 100, decimals);
  }
  return out;
}

/** Nutrition for `quantity` servings of `servingAmount` g/ml each. */
export function entryNutrients(per100: Nutrients, servingAmount: number, quantity: number): Nutrients {
  return scaleNutrients(per100, consumedAmount(servingAmount, quantity));
}

export function sumNutrients(items: Nutrients[]): NutrientTotals {
  const totals: NutrientTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, incomplete: [] };
  for (const k of NUTRIENT_KEYS) {
    const known = items.map((it) => it[k]).filter((v): v is number => v != null);
    totals[k] = items.length > 0 && known.length === 0 ? null : round(known.reduce((sum, v) => sum + v, 0), 2);
    if (known.length < items.length) totals.incomplete.push(k);
  }
  return totals;
}

/** Remaining vs target. Over-target intake is reported as `over`, never as negative remaining. */
export function remaining(target: number, consumed: number | null): { remaining: number | null; over: number | null } {
  if (consumed === null) return { remaining: null, over: null };
  const diff = target - consumed;
  return diff >= 0 ? { remaining: round(diff, 2), over: 0 } : { remaining: 0, over: round(-diff, 2) };
}

/** Progress fraction for bars. The bar is capped at 1; `ratio` keeps the true value. */
export function progress(consumed: number | null, target: number): { fraction: number | null; ratio: number | null } {
  if (consumed === null) return { fraction: null, ratio: null };
  if (target <= 0) return { fraction: 0, ratio: 0 };
  const ratio = consumed / target;
  return { fraction: Math.min(1, Math.max(0, ratio)), ratio };
}

export const macroKcal = (p: number, c: number, f: number) => p * KCAL_PER_G.protein + c * KCAL_PER_G.carbs + f * KCAL_PER_G.fat;

// ─── Calendar dates (YYYY-MM-DD, time-zone-free) ────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Postgres DATE values arrive as UTC-midnight Date objects. */
export const toIsoDate = (d: Date) => d.toISOString().slice(0, 10);
export const fromIsoDate = (s: string) => new Date(`${s}T00:00:00Z`);

export function addDays(s: string, n: number): string {
  const d = fromIsoDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toIsoDate(d);
}

export function dateRange(start: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(start, i));
}

/** The Sunday on or before the given date: the start of its week (US calendar). */
export function weekStartOf(s: string): string {
  return addDays(s, -fromIsoDate(s).getUTCDay());
}

// ─── Targets ────────────────────────────────────────────────────────────────

/** A stored row. A null kcal means the person stopped using a target from this date. */
export interface TargetRow {
  effectiveFrom: string;
  kcal: number | null;
  /** Null means "not set", and never 0. */
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  source: "SUGGESTED" | "MANUAL";
}

/** A target actually in force: it always has calories, and any macro may be "not set". */
export interface DatedTarget extends TargetRow {
  kcal: number;
}

/**
 * The target in force on `date`: latest effectiveFrom <= date. A stopped row wins like any other and
 * means no target, so every caller's existing no-target handling covers stopped days.
 */
export function targetForDate<T extends { effectiveFrom: string; kcal: number | null }>(targets: T[], date: string): (T & { kcal: number }) | null {
  let best: T | null = null;
  for (const t of targets) {
    if (t.effectiveFrom <= date && (!best || t.effectiveFrom > best.effectiveFrom)) best = t;
  }
  return best && best.kcal !== null ? (best as T & { kcal: number }) : null;
}

/** Comparison for one macro. Null when it isn't set, which is different from a target of 0. */
export function macroAgainstTarget(target: number | null, consumed: number | null) {
  return target === null ? null : { target, ...remaining(target, consumed), ...progress(consumed, target) };
}

/** How a macro target reads anywhere it's shown. A null is never displayed as 0. */
export const fmtMacroTarget = (grams: number | null) => (grams === null ? "Not set" : `${grams} g`);

/**
 * Carbohydrate grams from an energy target after protein and fat.
 * Returns null when protein and fat already exceed the energy target.
 */
export function carbsFromRemainder(kcal: number, proteinG: number, fatG: number): number | null {
  const rest = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  if (rest < 0) return null;
  return Math.floor(rest / KCAL_PER_G.carbs);
}

// ─── History ────────────────────────────────────────────────────────────────

export interface DaySummary {
  date: string;
  entries: number;
  totals: NutrientTotals;
  target: DatedTarget | null;
}

export interface PeriodSummary {
  days: number;
  daysLogged: number;
  /** Averages over logged days that report the nutrient. A value is null when none do, and avg is null when nothing was logged. */
  avg: Record<"kcal" | "protein" | "carbs" | "fat", number | null> | null;
  /**
   * The averages that include a day whose total for that nutrient is partial (some foods don't report it). Such an average
   * is a lower bound, as the day's own total is, and must not look complete.
   */
  incompleteAvg: Array<"kcal" | "protein" | "carbs" | "fat">;
  avgTargetKcal: number | null;
  /** Logged days with a protein target where intake reached ≥ 90 % of it. */
  proteinOnTargetDays: number;
  proteinDaysWithTarget: number;
}

export const PROTEIN_ON_TARGET_THRESHOLD = 0.9;

/**
 * How a day's protein compares with its target. Null with no entries or no target above 0. A total missing some foods is
 * a lower bound, so it can show the target was reached, and can't show it was missed.
 */
export function proteinAgainstTarget(day: DaySummary): "on" | "below" | "unknown" | null {
  const target = day.target?.proteinG ?? null;
  if (day.entries === 0 || target === null || target <= 0) return null;
  const protein = day.totals.protein;
  if (protein === null) return "unknown";
  if (protein >= PROTEIN_ON_TARGET_THRESHOLD * target) return "on";
  return day.totals.incomplete.includes("protein") ? "unknown" : "below";
}

export function summarizePeriod(days: DaySummary[]): PeriodSummary {
  const logged = days.filter((d) => d.entries > 0);
  const avgOf = (k: "kcal" | "protein" | "carbs" | "fat") => {
    const known = logged.map((d) => d.totals[k]).filter((v): v is number => v !== null);
    return known.length ? round(known.reduce((s, v) => s + v, 0) / known.length, 1) : null;
  };
  const verdicts = logged.map(proteinAgainstTarget);
  // The target average covers the same days as the calories average.
  const targeted = logged.filter((d) => d.target && d.totals.kcal !== null);
  return {
    days: days.length,
    daysLogged: logged.length,
    avg: logged.length ? { kcal: avgOf("kcal"), protein: avgOf("protein"), carbs: avgOf("carbs"), fat: avgOf("fat") } : null,
    incompleteAvg: (["kcal", "protein", "carbs", "fat"] as const).filter((k) => logged.some((d) => d.totals[k] !== null && d.totals.incomplete.includes(k))),
    avgTargetKcal: targeted.length ? Math.round(targeted.reduce((s, d) => s + d.target!.kcal, 0) / targeted.length) : null,
    proteinOnTargetDays: verdicts.filter((v) => v === "on").length,
    // A day that can't be judged isn't counted either way.
    proteinDaysWithTarget: verdicts.filter((v) => v === "on" || v === "below").length,
  };
}

// ─── Display formatting ─────────────────────────────────────────────────────
export const fmtKcal = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("en-US"));
export const fmtG = (v: number | null | undefined) => (v == null ? "—" : (Math.round(v * 10) / 10).toLocaleString("en-US"));

export function relativeDayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" }).format(fromIsoDate(date));
}

// ─── Plausibility limits (per 100 g or 100 ml) ──────────────────────────────
/**
 * Physical bounds used to reject data-entry errors before persistence.
 *  - Energy: pure fat is ≈ 900 kcal/100 g (9 kcal/g × 100 g), the maximum for
 *    any food. A 5 % allowance for label rounding gives 950 kcal.
 *  - Mass nutrients: a 100 g portion can't contain more than 100 g of any
 *    nutrient, or more than 100 g of protein + carbohydrate + fat combined.
 *  - Per 100 ml, mass can exceed 100 g for dense liquids (e.g. honey ≈ 1.4 g/ml),
 *    so 150 g is allowed. Energy keeps the same limit, since oils are < 1 g/ml.
 * These limits also keep every stored value well inside the database's
 * DECIMAL precision.
 */
export const PLAUSIBLE_KCAL_PER_100 = 950;
export const plausibleMassPer100 = (basis: "G" | "ML") => (basis === "ML" ? 150 : 100);
/** Largest serving or consumed amount accepted, in g or ml. */
export const MAX_SERVING_AMOUNT = 5000;
export const MIN_SERVING_AMOUNT = 0.1;
export const MAX_ENTRY_AMOUNT = 100_000;

/** The same amount in another unit, to the 3 decimals that are saved. Too small for that, it's left empty, never 0. */
export function convertedQuantity(amount: number, unitAmount: number): string {
  const q = Math.round((amount / unitAmount) * 1000) / 1000;
  return q > 0 ? String(q) : "";
}

/**
 * The steps a printed value may have been rounded to, largest first (21 CFR 101.9(c)): energy to 5 kcal up to 50 and to
 * 10 above; fat to half a gram below 5 g; other gram values to 1 g. Labels elsewhere use 1 kcal and 0.1 g, and amounts
 * converted to another serving size have up to two decimals here.
 */
const labelSteps = (k: NutrientKey, v: number): number[] =>
  k === "kcal" ? [v > 50 ? 10 : 5, 1, 0.1, 0.01] : [k === "fat" && v < 5 ? 0.5 : 1, 0.1, 0.01];

/** The least true amount that could be printed as `v`: half a step less, for the largest step it's a whole number of. */
function leastPrintedAs(k: NutrientKey, v: number): number {
  const step = labelSteps(k, v).find((s) => Math.abs(v / s - Math.round(v / s)) < 1e-6);
  return v > 0 && step ? v - step / 2 : v;
}

/**
 * Names of nutrients outside physical limits (empty array = plausible), for values per 100 g or ml.
 */
export const implausibleNutrients = (per100: Nutrients, basis: "G" | "ML"): NutrientKey[] => outsideLimits(per100, basis, 100, (_k, v) => v);

/**
 * The same, for the values printed for a serving. Labels round per serving, so a 13.6 g spoon of oil correctly lists 14 g
 * of fat. A value is refused when even the least amount that rounds to it wouldn't fit in the serving: 1 g of fat fits in
 * 1 g, and 1.4 g doesn't, however small the serving (QA17-7).
 */
export const implausibleServingNutrients = (perServing: Nutrients, basis: "G" | "ML", servingAmount: number): NutrientKey[] =>
  outsideLimits(perServing, basis, servingAmount, leastPrintedAs);

function outsideLimits(values: Nutrients, basis: "G" | "ML", amount: number, least: (k: NutrientKey, v: number) => number): NutrientKey[] {
  const out: NutrientKey[] = [];
  // The tiny part is floating point.
  const maxKcal = (PLAUSIBLE_KCAL_PER_100 * amount) / 100 + 1e-6;
  const maxMass = (plausibleMassPer100(basis) * amount) / 100 + 1e-6;
  if (values.kcal != null && (values.kcal < 0 || least("kcal", values.kcal) > maxKcal)) out.push("kcal");
  for (const k of ["protein", "carbs", "fat", "fiber"] as const) {
    const v = values[k];
    if (v != null && (v < 0 || least(k, v) > maxMass)) out.push(k);
  }
  // Sum check over macros that are individually plausible: if those still can't fit
  // in the amount, it can't be told which is wrong, so all of them are rejected.
  const macros = (["protein", "carbs", "fat"] as const).filter((k) => values[k] != null && !out.includes(k));
  if (macros.reduce((sum, k) => sum + least(k, values[k]!), 0) > maxMass) out.push(...macros);
  return out;
}

/**
 * For external data: implausible values are treated as not reported (null),
 * never stored. A macro sum that is impossible makes all three macros unknown,
 * since it can't be told which one is wrong.
 */
export function sanitizePer100(per100: Nutrients, basis: "G" | "ML"): { per100: Nutrients; rejected: NutrientKey[] } {
  const rejected = implausibleNutrients(per100, basis);
  const clean = { ...per100 };
  for (const k of rejected) clean[k] = null;
  return { per100: clean, rejected };
}

/**
 * UI-12: logging by ounces. An ounce is a unit of weight, so it's offered only for foods measured by weight (basis g);
 * a food measured in ml keeps ml, as no density is known and none is invented. 1 oz = 28.349523125 g, stored as
 * 28.35 g (the entry's 3-decimal serving size), which is the precision the label states. The entry is stored like any
 * serving ("oz", 28.35 g, quantity = ounces), so the food's own source data is never changed.
 */
export const OZ_SERVING_ID = "unit:oz";
export const GRAMS_PER_OZ = 28.35;
export const ozServing = () => ({ label: "oz", amount: GRAMS_PER_OZ });
export const isOzServing = (label: string, amount: number) => label === "oz" && amount === GRAMS_PER_OZ;

/**
 * CR-0018 P2: logging by US fluid ounces, only for foods measured by volume (basis ml); never converted to grams, as no
 * density is known and none is invented. 1 US fl oz = 29.5735295625 ml, stored as 29.574 ml (the entry's 3-decimal
 * serving size). Stored like ounces: a serving ("fl oz", 29.574 ml, quantity = fluid ounces); the food is untouched.
 */
export const FLOZ_SERVING_ID = "unit:floz";
export const ML_PER_FLOZ = 29.574;
// Labelled US (product review): the UK imperial fluid ounce is 28.41 ml, so "fl oz" alone could be read either way.
export const flozServing = () => ({ label: "fl oz (US)", amount: ML_PER_FLOZ });
export const isFlozServing = (label: string, amount: number) => label === "fl oz (US)" && amount === ML_PER_FLOZ;
/** A unit serving (oz or fl oz) for this basis, or null when that unit doesn't measure it. */
export function unitServingFor(id: string, basis: "G" | "ML"): { label: string; amount: number } | null {
  if (id === OZ_SERVING_ID) return basis === "G" ? ozServing() : null;
  if (id === FLOZ_SERVING_ID) return basis === "ML" ? flozServing() : null;
  return null;
}
export const isUnitServingId = (id: string | null) => id === OZ_SERVING_ID || id === FLOZ_SERVING_ID;

/**
 * CR-0018 P2: a serving's name as shown. Open Food Facts' own serving text often already starts with "1 serving", so the
 * stored name read "1 serving · 1 serving (85 g)". Shown once; the stored name is never changed (entries keep theirs).
 */
export function displayServingLabel(label: string): string {
  const m = /^1 serving · (1 serving\b.*)$/i.exec(label);
  return m ? m[1] : label;
}

/**
 * CR-0018 P2: an entry's amount as the diary shows it, each part distinct: how many servings, of what size, the total,
 * and the calories of one serving. "3 × 1 serving (85 g) = 255 g · 90 kcal each"; "120 g"; "2 oz = 56.7 g";
 * "8 fl oz (US) = 236.6 ml". Calories per serving are from the entry's own per-100 values; missing is said, never 0.
 */
export function entryAmountText(e: { servingLabel: string; servingAmount: number; quantity: number; amount: number; basisUnit: "G" | "ML"; per100: Nutrients }): string {
  const u = e.basisUnit === "ML" ? "ml" : "g";
  const g = (v: number) => (Math.round(v * 10) / 10).toLocaleString("en-US");
  // As stored, to three decimals: a quarter cup shown as "0.3 ×" contradicts the grams beside it.
  const times = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 3 });
  if (e.servingAmount === 1 && (e.servingLabel === "g" || e.servingLabel === "ml")) return `${g(e.quantity)} ${e.servingLabel}`;
  if (isOzServing(e.servingLabel, e.servingAmount) || isFlozServing(e.servingLabel, e.servingAmount)) return `${times(e.quantity)} ${e.servingLabel} = ${g(e.amount)} ${u}`;
  const each = e.per100.kcal == null ? null : (e.per100.kcal * e.servingAmount) / 100;
  return `${times(e.quantity)} × ${displayServingLabel(e.servingLabel)} = ${g(e.amount)} ${u} · ${each == null ? "kcal not reported" : `${Math.round(each).toLocaleString("en-US")} kcal each`}`;
}

/**
 * A custom food's serving name as stored: the name, then its metric amount ("1 pot (125 g)"). L5 (audit, 2026-11-10):
 * when the name already is that amount ("100 g", "100g"), it isn't repeated: "Use 100 g as the serving" saved
 * "100 g (100 g)". Only the stored name changes; the amount and every value stay as entered.
 */
export function customServingLabel(label: string, amount: number, unit: "g" | "ml"): string {
  const same = label.replace(/\s+/g, "").toLowerCase() === `${amount}${unit}`;
  return same ? `${amount} ${unit}` : `${label} (${amount} ${unit})`;
}
