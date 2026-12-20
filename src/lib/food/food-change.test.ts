import { describe, expect, it } from "vitest";
import { describeFoodChange } from "./food-change";

const before = { name: "Greek yogurt", basisUnit: "G" as const, per100: { kcal: 59, protein: 10.2, carbs: 3.6, fat: 0.4, fiber: null }, servings: [{ id: "s1", label: "1 container", amount: 170 }, { id: "s2", label: "1 cup", amount: 245 }] };

describe("V2.6.1: what changed, in plain words, when a save is refused for a changed food", () => {
  it("the chosen serving's new amount, and changed or missing nutrients", () => {
    const after = { ...before, per100: { ...before.per100, protein: null, kcal: 61 }, servings: [{ id: "s1", label: "1 container", amount: 150 }, before.servings[1]] };
    const r = describeFoodChange(before, after, "s1");
    expect(r.servingGone).toBe(false);
    expect(r.changes).toEqual([
      "1 container: was 170 g, now 150 g.",
      "Calories per 100 g: was 59 kcal, now 61 kcal.",
      "Protein per 100 g: was 10.2 g, now not reported.",
    ]);
  });
  it("a change to a serving the person didn't choose isn't listed", () => {
    const after = { ...before, servings: [before.servings[0], { id: "s2", label: "1 cup", amount: 250 }] };
    expect(describeFoodChange(before, after, "s1").changes).toEqual([]);
  });
  it("a chosen serving that's gone is said so, for the person to choose another", () => {
    const r = describeFoodChange(before, { ...before, servings: [before.servings[1]] }, "s1");
    expect(r).toEqual({ servingGone: true, changes: ["The serving you chose (1 container) is no longer offered: choose another."] });
  });
});

describe("BH-1219: ounces are a unit, not one of the food's servings", () => {
  it("stay chosen when only the values changed", () => {
    const r = describeFoodChange(before, { ...before, per100: { ...before.per100, kcal: 61 } }, "unit:oz");
    expect(r).toEqual({ servingGone: false, changes: ["Calories per 100 g: was 59 kcal, now 61 kcal."] });
  });
  it("go when the food is now measured in ml", () => {
    const r = describeFoodChange(before, { ...before, basisUnit: "ML" }, "unit:oz");
    expect(r.servingGone).toBe(true);
    expect(r.changes).toContain("The unit you chose is no longer offered: enter the amount again.");
  });
});
