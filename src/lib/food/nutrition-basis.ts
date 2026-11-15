/**
 * Food Architecture V2.6.1 (nutrition profiles): what a set of nutrient values is "per", kept explicit.
 *
 * Sources report nutrition per 100 g, per 100 ml or per serving. A profile keeps the basis and the values as the
 * source gave them. Conversions are allowed only when they need no assumption:
 *  - per serving → per 100 needs the serving's own metric amount, in the same unit as the basis (a serving "1 cup
 *    (240 ml)" converts to per 100 ml, never to per 100 g: that would need a density nobody gave);
 *  - nothing is filled in: a missing nutrient stays null, never 0.
 * The arithmetic is the app's existing scaling (src/lib/nutrition.ts), so history computed before V2.6.1 stays
 * numerically identical.
 */
import { MAX_SERVING_AMOUNT, NUTRIENT_KEYS, round, scaleNutrients, type NutrientKey, type Nutrients } from "@/lib/nutrition";

export type NutritionBasis = "per_100g" | "per_100ml" | "per_serving";
export type MetricUnit = "g" | "ml";

export interface NutritionProfile {
  basis: NutritionBasis;
  /** As the source gave them; null where it gave none. */
  nutrients: Nutrients;
  /** For a per-serving profile: what one serving is, as printed, and its metric amount when the source states one. */
  serving?: { label: string; amount: number | null; unit: MetricUnit | null } | null;
}

export type ProfileProblem =
  | { field: NutrientKey; problem: "negative" | "not_finite" | "too_large" }
  | { field: "serving"; problem: "missing" | "invalid_amount" | "unit_mismatch" };

/** Upper bounds per 100 g/ml (no food exceeds them); per serving they scale with the serving's amount if known. */
const PER_100_MAX: Record<NutrientKey, number> = { kcal: 900, protein: 100, carbs: 100, fat: 100, fiber: 100 };

export const basisUnit = (basis: NutritionBasis): MetricUnit | null => (basis === "per_100g" ? "g" : basis === "per_100ml" ? "ml" : null);

/** What's wrong with a profile, if anything. An empty list means it can be stored and shown as it is. */
export function profileProblems(p: NutritionProfile): ProfileProblem[] {
  const problems: ProfileProblem[] = [];
  for (const k of NUTRIENT_KEYS) {
    const v = p.nutrients[k];
    if (v === null) continue;
    if (!Number.isFinite(v)) problems.push({ field: k, problem: "not_finite" });
    else if (v < 0) problems.push({ field: k, problem: "negative" });
    else if (p.basis !== "per_serving" && v > PER_100_MAX[k]) problems.push({ field: k, problem: "too_large" });
    else if (p.basis === "per_serving" && p.serving?.amount && v > (PER_100_MAX[k] * p.serving.amount) / 100) problems.push({ field: k, problem: "too_large" });
  }
  if (p.basis === "per_serving") {
    if (!p.serving) problems.push({ field: "serving", problem: "missing" });
    else if (p.serving.amount !== null && !(p.serving.amount > 0 && p.serving.amount <= MAX_SERVING_AMOUNT)) problems.push({ field: "serving", problem: "invalid_amount" });
    else if ((p.serving.amount === null) !== (p.serving.unit === null)) problems.push({ field: "serving", problem: "unit_mismatch" });
  }
  return problems;
}

/** The fields a profile doesn't give. */
export const missingNutrients = (n: Nutrients): NutrientKey[] => NUTRIENT_KEYS.filter((k) => n[k] === null);

/**
 * The same values per 100 g or ml, when that needs no assumption; otherwise null, and the profile stays per serving.
 * `unit` asks for a particular basis: per-100 g values are never turned into per-100 ml or back.
 */
export function toPer100(p: NutritionProfile, unit?: MetricUnit): { unit: MetricUnit; nutrients: Nutrients } | null {
  if (profileProblems(p).length) return null;
  const own = basisUnit(p.basis);
  if (own) return unit && unit !== own ? null : { unit: own, nutrients: { ...p.nutrients } };
  const s = p.serving;
  if (!s || s.amount === null || s.unit === null) return null; // per serving with no metric amount: kept as it is
  if (unit && unit !== s.unit) return null;
  const out = {} as Nutrients;
  // Three decimals, as stored (Decimal(9,3)); the serving's amount is the divisor the source itself printed.
  for (const k of NUTRIENT_KEYS) out[k] = p.nutrients[k] === null ? null : round((p.nutrients[k]! * 100) / s.amount, 3);
  return { unit: s.unit, nutrients: out };
}

/**
 * Nutrients for an amount eaten, from any profile. Per 100: the existing scaleNutrients, so results match history.
 * Per serving: by number of servings, which needs no metric amount at all.
 */
export function nutrientsFor(p: NutritionProfile, amount: { servings: number } | { metric: number; unit: MetricUnit }): Nutrients | null {
  if (profileProblems(p).length) return null;
  if ("servings" in amount) {
    if (p.basis === "per_serving") {
      const out = {} as Nutrients;
      for (const k of NUTRIENT_KEYS) out[k] = p.nutrients[k] === null ? null : round(p.nutrients[k]! * amount.servings, 2);
      return out;
    }
    return null; // "servings" of a per-100 profile needs a serving size: use the metric form
  }
  const per100 = toPer100(p, amount.unit);
  return per100 ? scaleNutrients(per100.nutrients, amount.metric) : null;
}
