import { describe, expect, it } from "vitest";
import { canonicalRevision, REVISION_PATTERN, revisionOf, type RevisionInput } from "./revision";

const food: RevisionInput = {
  source: "USDA", sourceId: "2345678", name: "Greek yogurt, plain", brand: null, basisUnit: "G",
  per100: { kcal: 59, protein: 10.19, carbs: 3.6, fat: 0.39, fiber: null },
  servings: [{ label: "1 container (170 g)", amount: 170 }, { label: "1 cup (245 g)", amount: 245 }],
};

describe("V2.6.1 food revisions (scenarios 1 and 2: a provider refresh changes a serving)", () => {
  it("a changed serving amount is a new revision", () => {
    const refreshed = { ...food, servings: [{ label: "1 container (170 g)", amount: 150 }, food.servings[1]] };
    expect(revisionOf(refreshed)).not.toBe(revisionOf(food));
  });
  it("changed nutrients, basis, name or brand are new revisions; a missing value isn't 0", () => {
    const base = revisionOf(food);
    expect(revisionOf({ ...food, per100: { ...food.per100, protein: 10.2 } })).not.toBe(base);
    expect(revisionOf({ ...food, per100: { ...food.per100, fiber: 0 } })).not.toBe(base);
    expect(revisionOf({ ...food, basisUnit: "ML" })).not.toBe(base);
    expect(revisionOf({ ...food, name: "Greek yogurt" })).not.toBe(base);
    expect(revisionOf({ ...food, brand: "Acme" })).not.toBe(base);
  });
  it("what isn't data keeps the revision: serving order, float noise below the stored precision", () => {
    const base = revisionOf(food);
    expect(revisionOf({ ...food, servings: [...food.servings].reverse() })).toBe(base);
    expect(revisionOf({ ...food, per100: { ...food.per100, kcal: 59.0000001 } })).toBe(base);
  });
  it("is deterministic and has a fixed shape", () => {
    expect(revisionOf(structuredClone(food))).toBe(revisionOf(food));
    expect(revisionOf(food)).toMatch(REVISION_PATTERN);
    expect(canonicalRevision(food)).toContain('"fiber",null');
  });
});

describe("CR-0018 (independent test, bug 3): the person's own food's revision covers its barcode and its link", () => {
  const food = { source: "CUSTOM", sourceId: "x", name: "Labne (mine)", brand: null, basisUnit: "G" as const, per100: { kcal: 200, protein: 6.667, carbs: 6.667, fat: 16.667, fiber: null }, servings: [{ label: "2 tbsp (30 g)", amount: 30 }] };
  it("a barcode or link change is a new revision", () => {
    const base = revisionOf({ ...food, own: { barcode: "12345670", dataType: "Custom" } });
    expect(revisionOf({ ...food, own: { barcode: "96385074", dataType: "Custom" } })).not.toBe(base);
    expect(revisionOf({ ...food, own: { barcode: null, dataType: "Custom" } })).not.toBe(base);
    expect(revisionOf({ ...food, own: { barcode: "12345670", dataType: "Correction:OPEN_FOOD_FACTS:8800000000145" } })).not.toBe(base);
  });
  it("a provider record's revision is exactly what it was (the extra part is only for the person's own foods)", () => {
    expect(canonicalRevision({ ...food, source: "OPEN_FOOD_FACTS" })).not.toContain("own");
    expect(revisionOf({ ...food, source: "OPEN_FOOD_FACTS" })).toBe(revisionOf({ ...food, source: "OPEN_FOOD_FACTS", own: undefined }));
  });
});
