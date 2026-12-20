// CR-0018 P0/P1/P2: a person's own version of a packaged food, and how amounts are shown.
import { describe, expect, it } from "vitest";
import { customPreview, enteredIssues, formFromCustom, isPackagedRecord, keptFromRecord, prefillFrom, recordIssues, recordServing, servingName, withServingSize, type NutrientField } from "./own-version";
import { correctionOf, offProductUrl } from "./correction";
import { recordOrigin } from "@/lib/food-provenance";
import { displayServingLabel, entryAmountText, entryNutrients, flozServing, isFlozServing, ozServing, round, unitServingFor, FLOZ_SERVING_ID, OZ_SERVING_ID } from "@/lib/nutrition";
import type { FoodDto } from "@/lib/server/foods/service";

/** The reported record: Open Food Facts says 1 serving is 85 g at 90 kcal (105.882 per 100 g), with no fibre. */
const record: FoodDto = {
  id: "f1", source: "OPEN_FOOD_FACTS", sourceId: "0858089003050", name: "Light Ice Cream Vanilla Flavored", brand: "Halo Top", barcode: null, dataType: null,
  basisUnit: "G", per100: { kcal: 105.882, protein: 7.059, carbs: 22.353, fat: 2.941, fiber: null },
  servings: [{ id: "s1", label: "1 serving · 1 serving (85 g)", amount: 85, isDefault: true }, { id: "s2", label: "100 g", amount: 100, isDefault: false }],
  isCustom: false, complete: false, revision: "r", fetchedAt: null, stale: false,
};

describe("prefillFrom: the record's own values, nothing invented", () => {
  it("takes the name, brand, barcode and serving, and the per-serving values at the record's serving size", () => {
    expect(prefillFrom(record)).toEqual({
      name: "Light Ice Cream Vanilla Flavored", brand: "Halo Top", barcode: "0858089003050", basisUnit: "G",
      servingLabel: "1 serving", servingAmount: "85", kcal: "90", protein: "6", carbs: "19", fat: "2.5", fiber: "", perContainer: "",
    });
  });
  it("leaves a value the record doesn't have empty, never 0", () => {
    const f = prefillFrom({ ...record, per100: { kcal: 105.882, protein: null, carbs: null, fat: 2.941, fiber: null } });
    expect([f.protein, f.carbs, f.fiber]).toEqual(["", "", ""]);
  });
  it("a record with no serving starts from 100 g (or ml); a USDA record has no barcode to take", () => {
    const f = prefillFrom({ ...record, source: "USDA", sourceId: "123", servings: [{ id: "s", label: "100 ml", amount: 100, isDefault: true }], basisUnit: "ML" });
    expect([f.servingLabel, f.servingAmount, f.barcode, f.kcal]).toEqual(["100 ml", "100", "", "105.9"]);
  });
  it("names the serving without its amount, which is its own field", () => {
    expect(servingName("1 serving · 1 serving (85 g)")).toBe("1 serving");
    expect(servingName("2/3 cup (87 g)")).toBe("2/3 cup");
    expect(servingName("1 pot")).toBe("1 pot");
  });
});

describe("a changed serving size: the record's per-serving values no longer apply (product review)", () => {
  const start = prefillFrom(record);
  it("clears every nutrient the person hasn't typed, and keeps what they typed", () => {
    const typed = new Set<NutrientField>(["kcal"]);
    const v = withServingSize({ ...start, kcal: "100" }, "87", start, typed);
    expect([v.servingAmount, v.kcal, v.protein, v.carbs, v.fat, v.fiber]).toEqual(["87", "100", "", "", "", ""]);
  });
  it("back at the record's size, the record's values return", () => {
    const v = withServingSize(withServingSize(start, "87", start, new Set()), "85", start, new Set());
    expect(v).toEqual(start);
  });
  it("says which values are still the record's", () => {
    expect(keptFromRecord(start, start, new Set())).toEqual(["kcal", "protein", "carbs", "fat"]);
    expect(keptFromRecord({ ...start, kcal: "100" }, start, new Set<NutrientField>(["kcal"]))).toEqual(["protein", "carbs", "fat"]);
  });
  it("is offered for packaged records only", () => {
    expect(isPackagedRecord({ source: "OPEN_FOOD_FACTS", dataType: null })).toBe(true);
    expect(isPackagedRecord({ source: "USDA", dataType: "Branded" })).toBe(true);
    expect(isPackagedRecord({ source: "USDA", dataType: "Foundation" })).toBe(false);
    expect(isPackagedRecord({ source: "CUSTOM", dataType: "Custom" })).toBe(false);
  });
});

describe("customPreview: what will be saved, before it is", () => {
  const pint = { servingAmount: "87", perContainer: "3", kcal: "100", protein: "6", carbs: "20", fat: "2.5", fiber: "" };
  it("3 × 87 g at 100 kcal per serving is exactly 300 kcal, as stored (114.943 per 100 g)", () => {
    const p = customPreview(pint)!;
    expect(p.per100.kcal).toBe(114.943);
    expect(p.one.kcal).toBe(100);
    expect(p.whole).toEqual({ count: 3, amount: 261, n: expect.objectContaining({ kcal: 300 }) });
    // And as the diary entry computes it: 3 servings of 87 g.
    expect(entryNutrients(p.per100, 87, 3).kcal).toBe(300);
    expect(entryNutrients(p.per100, 261, 1).kcal).toBe(300);
  });
  it("keeps a value not entered missing, not 0", () => {
    const p = customPreview(pint)!;
    expect(p.one.fiber).toBeNull();
    expect(customPreview({ ...pint, protein: "" })!.one.protein).toBeNull();
  });
  it("shows no container without its servings, and nothing without a serving size", () => {
    expect(customPreview({ ...pint, perContainer: "" })!.whole).toBeNull();
    expect(customPreview({ ...pint, servingAmount: "" })).toBeNull();
    expect(customPreview({ ...pint, servingAmount: "0" })).toBeNull();
  });
  it("matches the record's own arithmetic: 3 × 85 g at 105.882 per 100 g is 270 kcal (what the diary showed)", () => {
    expect(round(entryNutrients(record.per100, 85, 3).kcal!, 0)).toBe(270);
  });
});

describe("units (P2): weight and volume, never converted into each other", () => {
  it("ounces only for a food measured by weight, fluid ounces only for one measured by volume", () => {
    expect(unitServingFor(OZ_SERVING_ID, "G")).toEqual(ozServing());
    expect(unitServingFor(OZ_SERVING_ID, "ML")).toBeNull();
    expect(unitServingFor(FLOZ_SERVING_ID, "ML")).toEqual({ label: "fl oz (US)", amount: 29.574 });
    expect(unitServingFor(FLOZ_SERVING_ID, "G")).toBeNull();
    expect(isFlozServing(flozServing().label, flozServing().amount)).toBe(true);
  });
  it("names a serving once", () => {
    expect(displayServingLabel("1 serving · 1 serving (85 g)")).toBe("1 serving (85 g)");
    expect(displayServingLabel("1 serving · 30 g")).toBe("1 serving · 30 g");
    expect(displayServingLabel("1 cup (240 g)")).toBe("1 cup (240 g)");
  });
  it("the diary's amount: servings × size = total, and one serving's calories", () => {
    const base = { basisUnit: "G" as const, per100: record.per100 };
    expect(entryAmountText({ ...base, servingLabel: "1 serving · 1 serving (85 g)", servingAmount: 85, quantity: 3, amount: 255 })).toBe("3 × 1 serving (85 g) = 255 g · 90 kcal each");
    expect(entryAmountText({ ...base, servingLabel: "g", servingAmount: 1, quantity: 120, amount: 120 })).toBe("120 g");
    expect(entryAmountText({ ...base, servingLabel: "oz", servingAmount: 28.35, quantity: 2, amount: 56.7 })).toBe("2 oz = 56.7 g");
    expect(entryAmountText({ basisUnit: "ML", per100: record.per100, servingLabel: "fl oz (US)", servingAmount: 29.574, quantity: 8, amount: 236.592 })).toBe("8 fl oz (US) = 236.6 ml");
    // No calories known: said so, never 0.
    expect(entryAmountText({ ...base, per100: { ...record.per100, kcal: null }, servingLabel: "1 bar (40 g)", servingAmount: 40, quantity: 1, amount: 40 })).toBe("1 × 1 bar (40 g) = 40 g · kcal not reported");
  });
});

describe("CR-0018 (reconciliation): only trustworthy values are prefilled", () => {
  // Open Food Facts 0603608000931 as cached: no serving, and 6.667 kcal per 100 g against 20 g of fat.
  const labne: FoodDto = { ...record, sourceId: "0603608000931", name: "Labne Kefir Cheese", brand: null, per100: { kcal: 6.667, protein: 3.333, carbs: 6.667, fat: 20, fiber: 0 }, servings: [{ id: "h", label: "100 g", amount: 100, isDefault: true }] };
  it("a record whose calories contradict its macros prefills no nutrient, not even its 0 g fibre; size and identity still come from it", () => {
    const f = prefillFrom(labne);
    expect([f.kcal, f.protein, f.carbs, f.fat, f.fiber]).toEqual(["", "", "", "", ""]);
    expect([f.servingAmount, f.servingLabel, f.barcode, f.name]).toEqual(["100", "100 g", "0603608000931", "Labne Kefir Cheese"]);
    expect(recordIssues(labne).map((i) => i.kind)).toEqual(["energy-too-low"]);
    // The record's own values are still there to show as a reference.
    expect(recordServing(labne)).toEqual({ label: "100 g", amount: 100, per: { kcal: 6.667, protein: 3.333, carbs: 6.667, fat: 20, fiber: 0 } });
  });
  it("a consistent record is prefilled as before", () => {
    expect(prefillFrom(record).kcal).toBe("90");
    expect(recordIssues(record)).toEqual([]);
  });
  it("what the person enters is checked for their serving", () => {
    const form = { ...prefillFrom(labne), servingAmount: "30" };
    expect(enteredIssues({ ...form, kcal: "2", protein: "1", carbs: "2", fat: "6" }).map((i) => i.level)).toEqual(["severe"]);
    expect(enteredIssues({ ...form, kcal: "60", protein: "2", carbs: "2", fat: "5" })).toEqual([]);
    expect(enteredIssues({ ...form, servingAmount: "" , kcal: "2", fat: "6" })).toEqual([]);
  });
});

describe("CR-0018 (reconciliation): editing the person's own food starts from exactly what's stored", () => {
  const mine: FoodDto = {
    ...record, source: "CUSTOM", sourceId: "x", isCustom: true, dataType: "Correction:OPEN_FOOD_FACTS:0603608000931", name: "Labne (my label)", brand: null, barcode: "0603608000931",
    per100: { kcal: 200, protein: 6.667, carbs: 6.667, fat: 16.667, fiber: null },
    servings: [{ id: "d", label: "2 tbsp (30 g)", amount: 30, isDefault: true }, { id: "c", label: "1 container (450 g)", amount: 450, isDefault: false }, { id: "h", label: "100 g", amount: 100, isDefault: false }],
  };
  it("serving name without its amount, values per serving to 3 decimals, servings per container from the container", () => {
    expect(formFromCustom(mine)).toEqual({
      name: "Labne (my label)", brand: "", barcode: "0603608000931", basisUnit: "G", servingLabel: "2 tbsp", servingAmount: "30",
      kcal: "60", protein: "2", carbs: "2", fat: "5", fiber: "", perContainer: "15",
    });
  });
  it("a correction is labelled with the record it corrects", () => {
    expect(correctionOf(mine.dataType)).toEqual({ source: "OPEN_FOOD_FACTS", sourceId: "0603608000931" });
    expect(recordOrigin(mine).badge).toBe("My corrected version · Open Food Facts 0603608000931");
    expect(recordOrigin({ ...mine, dataType: "Custom" }).badge).toBe("My food");
    expect(correctionOf("Correction:EVIL:1; drop")).toBeNull();
  });
});

describe("CR-0018 (product review): what's offered and linked", () => {
  it("a link to openfoodfacts.org only for a record from the real Open Food Facts", () => {
    expect(offProductUrl({ source: "OPEN_FOOD_FACTS", sourceId: "0603608000931", origin: "world.openfoodfacts.org" })).toBe("https://world.openfoodfacts.org/product/0603608000931");
    expect(offProductUrl({ source: "OPEN_FOOD_FACTS", sourceId: "8800000000145", origin: "localhost:4010" })).toBeNull();
    expect(offProductUrl({ source: "USDA", sourceId: "12345", origin: "api.nal.usda.gov" })).toBeNull();
    expect(offProductUrl({ source: "CUSTOM", sourceId: "x", origin: null })).toBeNull();
  });
  it("a version's label is read only from the strict form the server writes", () => {
    expect(correctionOf("Correction:USDA:171705")).toEqual({ source: "USDA", sourceId: "171705" });
    for (const forged of ["Correction:USDA:abc", "Correction:OPEN_FOOD_FACTS:123<script>", "correction:USDA:1", "Custom", "", null]) expect(correctionOf(forged)).toBeNull();
  });
});

describe("BH-1219: an amount agrees with its total", () => {
  it.each([[0.25, 60, "0.25 × 1 cup (240 g) = 60 g"], [1.25, 300, "1.25 × 1 cup (240 g) = 300 g"], [0.04, 9.6, "0.04 × 1 cup (240 g) = 9.6 g"]])("%d servings", (quantity, amount, text) => {
    expect(entryAmountText({ basisUnit: "G", per100: { kcal: 100, protein: 1, carbs: 1, fat: 1, fiber: null }, servingLabel: "1 cup (240 g)", servingAmount: 240, quantity, amount })).toContain(text);
  });
});
