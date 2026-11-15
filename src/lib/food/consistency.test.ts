// CR-0018 (reconciliation): self-contradicting nutrition is flagged; legitimate foods and label rounding aren't.
import { describe, expect, it } from "vitest";
import { consistencyIssues, describeIssue, hasSevere } from "./consistency";
import { normalizeOffProduct } from "@/lib/server/foods/openfoodfacts";
import { scaleNutrients, type Nutrients } from "@/lib/nutrition";

const n = (kcal: number | null, protein: number | null, carbs: number | null, fat: number | null, fiber: number | null = null): Nutrients => ({ kcal, protein, carbs, fat, fiber });

/** Open Food Facts 0603608000931 as the provider sends it (fetched 2026-11-10; docs/qa-evidence/CR-0018/labne). */
const LABNE_OFF = {
  code: "0603608000931", product_name: "Labne Kefir Cheese", quantity: "16 oz",
  nutriments: { "energy-kcal_100g": 6.6666666666667, energy_100g: 27, proteins_100g: 3.3333333333333, carbohydrates_100g: 6.6666666666667, fat_100g: 20, fiber_100g: 0 },
};

describe("the Labne record (CR-0018)", () => {
  it("is stored exactly as the provider sends it: the contradiction isn't introduced by our normalization", () => {
    const food = normalizeOffProduct(LABNE_OFF)!;
    // The provider's numbers, unchanged (the database column then keeps 3 decimals: 6.667, as found in the cache).
    expect(food.per100).toEqual({ kcal: 6.6666666666667, protein: 3.3333333333333, carbs: 6.6666666666667, fat: 20, fiber: 0 });
    // What the iPhone showed for 30 g: 2 kcal, 1 g protein, 2 g carbs, 6 g fat. The scaling is faithful too.
    expect(scaleNutrients(food.per100, 30)).toMatchObject({ kcal: 2, protein: 1, carbs: 2, fat: 6 });
  });
  it("is flagged as severe, judged per 100 g (whatever portion is chosen), in words that don't overstate", () => {
    const per100 = consistencyIssues(n(6.667, 3.333, 6.667, 20, 0));
    expect(per100).toEqual([{ level: "severe", kind: "energy-too-low", kcal: 6.667, about: 193 }]);
    expect(describeIssue(per100[0], "per 100 g")).toBe("Per 100 g this lists 7 kcal, but its protein and fat alone usually supply about 193. One of these is probably wrong: check the package.");
    expect(hasSevere(consistencyIssues(n(2, 1, 2, 6)))).toBe(true); // the 30 g the iPhone showed
  });
});

describe("legitimate foods and label rounding are never flagged as severe", () => {
  it.each([
    ["butter, 1 tbsp (14 g)", n(102, 0.1, 0, 11.5)],
    ["diet soda, 330 ml", n(1, 0, 0, 0)],
    ["pure erythritol, 100 g: 100 g of carbohydrate at 0 kcal (EU rules)", n(0, 0, 100, 0)],
    ["allulose syrup, 100 ml", n(20, 0, 70, 0)],
    ["a keto bar whose carbs are mostly sugar alcohol", n(190, 20, 23, 7, 12)],
    ["whey powder, 30 g", n(120, 24, 3, 1.5)],
    ["honey, 15 ml", n(64, 0.1, 17.3, 0)],
    ["the reported ice cream record, per 100 g", n(105.882, 7.059, 22.353, 2.941)],
    ["the ice cream package, per serving (87 g)", n(100, 6, 20, 2.5)],
    ["0 kcal cooking spray, 0 g fat (rounded)", n(0, 0, 0, 0)],
    ["a small serving with rounded protein", n(5, 1, 0, 0)],
    ["olive oil, 100 ml", n(884, 0, 0, 100)],
    ["a spirit, 100 ml (alcohol supplies the energy)", n(231, 0, 0, 0)],
  ])("%s", (_label, values) => {
    expect(hasSevere(consistencyIssues(values))).toBe(false);
  });

  it.each([
    ["calories missing", n(null, 10, 10, 10)],
    ["protein missing", n(5, null, 10, 20)],
    ["fat missing", n(5, 20, 10, null)],
  ])("no check runs with %s: a missing value is never read as 0", (_label, values) => {
    expect(consistencyIssues(values, { notes: true })).toEqual([]);
  });

  it("calories far above the listed nutrients are only a note, and only when asked for (the entry form), never severe", () => {
    const wine = n(125, 0.1, 4, 0);
    expect(consistencyIssues(wine)).toEqual([]);
    expect(consistencyIssues(wine, { notes: true })).toEqual([{ level: "note", kind: "energy-too-high", kcal: 125, about: 16 }]);
  });
});

describe("other contradictions", () => {
  it("zero calories with real fat", () => {
    expect(hasSevere(consistencyIssues(n(0, 0, 0, 10)))).toBe(true);
  });
  it("a protein figure typed into calories", () => {
    expect(hasSevere(consistencyIssues(n(25, 25, 3, 2)))).toBe(true);
  });
});
