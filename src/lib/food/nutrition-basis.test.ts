import { describe, expect, it } from "vitest";
import { entryNutrients } from "@/lib/nutrition";
import { missingNutrients, nutrientsFor, profileProblems, toPer100, type NutritionProfile } from "./nutrition-basis";

const per100g: NutritionProfile = { basis: "per_100g", nutrients: { kcal: 151.786, protein: 20.536, carbs: 4.464, fat: 5.357, fiber: 0.893 } };
const perServingMetric: NutritionProfile = { basis: "per_serving", nutrients: { kcal: 170, protein: 23, carbs: 5, fat: 6, fiber: 1 }, serving: { label: "4 oz (112 g)", amount: 112, unit: "g" } };
const perServingOnly: NutritionProfile = { basis: "per_serving", nutrients: { kcal: 120, protein: 3, carbs: 20, fat: 3.5, fiber: null }, serving: { label: "1 bar", amount: null, unit: null } };

describe("V2.6.1 nutrition profiles (scenario 3: a source with only per-serving nutrition)", () => {
  it("a per-serving profile with no metric amount stays per serving: nothing per 100 is invented", () => {
    expect(toPer100(perServingOnly)).toBeNull();
    expect(nutrientsFor(perServingOnly, { metric: 100, unit: "g" })).toBeNull();
    expect(nutrientsFor(perServingOnly, { servings: 2 })).toEqual({ kcal: 240, protein: 6, carbs: 40, fat: 7, fiber: null });
  });
  it("converts per serving to per 100 only through the serving's own metric amount and unit", () => {
    expect(toPer100(perServingMetric)).toEqual({ unit: "g", nutrients: { kcal: 151.786, protein: 20.536, carbs: 4.464, fat: 5.357, fiber: 0.893 } });
    expect(toPer100(perServingMetric, "ml")).toBeNull(); // grams to ml would need a density
    expect(toPer100(per100g, "ml")).toBeNull();
  });
  it("missing stays missing: never 0", () => {
    expect(missingNutrients(perServingOnly.nutrients)).toEqual(["fiber"]);
    expect(toPer100({ ...perServingMetric, nutrients: { ...perServingMetric.nutrients, fiber: null } })!.nutrients.fiber).toBeNull();
  });
  it("per 100 g scaling is the existing arithmetic exactly (scenario 15: history unchanged)", () => {
    for (const [amount, qty] of [[112, 1], [28, 2.5], [1, 150], [240, 0.333]] as const) {
      expect(nutrientsFor(per100g, { metric: amount * qty, unit: "g" })).toEqual(entryNutrients(per100g.nutrients, amount, qty));
    }
  });
  it("is deterministic: the same input always gives the same output", () => {
    const a = JSON.stringify(toPer100(perServingMetric)), b = JSON.stringify(toPer100(structuredClone(perServingMetric)));
    expect(a).toBe(b);
  });
  it("refuses profiles that can't be real, rather than storing or converting them", () => {
    expect(profileProblems({ basis: "per_100g", nutrients: { kcal: 950, protein: 10, carbs: 10, fat: 10, fiber: null } })).toEqual([{ field: "kcal", problem: "too_large" }]);
    expect(profileProblems({ basis: "per_100g", nutrients: { kcal: -1, protein: 10, carbs: 10, fat: Number.NaN, fiber: null } })).toEqual([{ field: "kcal", problem: "negative" }, { field: "fat", problem: "not_finite" }]);
    expect(profileProblems({ basis: "per_serving", nutrients: perServingOnly.nutrients })).toEqual([{ field: "serving", problem: "missing" }]);
    expect(profileProblems({ ...perServingMetric, serving: { label: "x", amount: 112, unit: null } })).toEqual([{ field: "serving", problem: "unit_mismatch" }]);
    expect(toPer100({ basis: "per_100g", nutrients: { kcal: 950, protein: 1, carbs: 1, fat: 1, fiber: 1 } })).toBeNull();
  });
});
