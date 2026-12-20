import { describe, expect, it } from "vitest";
import { formatLoad, lbToKg, loadToKg, plannedLoadKg, round, toDisplayLoad, toFeetInches } from "./units";

describe("QA17-4: lifted weights", () => {
  it("shows quarter plates exactly, and anything else to one decimal", () => {
    expect(toDisplayLoad(61.25, "METRIC")).toBe(61.25);
    expect(toDisplayLoad(round(lbToKg(46.25), 4), "IMPERIAL")).toBe(46.25);
    expect(toDisplayLoad(round(lbToKg(135), 4), "IMPERIAL")).toBe(135);
    expect(toDisplayLoad(60, "IMPERIAL")).toBe(132.3);
    expect(formatLoad(1001.25, "METRIC")).toBe("1,001.25 kg");
  });
  it("a weight nobody changed goes back as it's stored, in both units", () => {
    for (const units of ["METRIC", "IMPERIAL"] as const) for (const kg of [61.25, 60, 20.1, 61.37, 43.2123]) {
      expect(loadToKg(toDisplayLoad(kg, units), kg, units)).toBe(kg);
    }
  });
  it("a changed weight is converted from what was typed", () => {
    expect(loadToKg(62.5, 61.25, "METRIC")).toBe(62.5);
    expect(loadToKg(100, 60, "IMPERIAL")).toBe(45.3592);
    expect(loadToKg(100, null, "IMPERIAL")).toBe(45.3592);
    expect(loadToKg(NaN, 60, "METRIC")).toBeNaN();
  });
});

describe("QA17-4: a planned weight in pounds", () => {
  it("is the same weight as those pounds typed in", () => {
    for (const lb of [45, 95, 135, 137.5, 225, 46.25]) {
      const planned = plannedLoadKg(round(lbToKg(lb), 2), "IMPERIAL");
      expect(planned).toBe(loadToKg(lb, null, "IMPERIAL"));
      expect(loadToKg(lb, planned, "IMPERIAL")).toBe(planned);
    }
  });
  it("every quarter kept to 0.01 kg is shown as that quarter", () => {
    for (let lb = 2.5; lb <= 700; lb += 0.25) {
      expect(toDisplayLoad(round(lbToKg(lb), 2), "IMPERIAL")).toBe(lb);
      expect(plannedLoadKg(round(lbToKg(lb), 2), "IMPERIAL")).toBe(round(lbToKg(lb), 4));
    }
  });
  it("a weight planned in kg isn't changed, in either unit", () => {
    for (const kg of [61.25, 60, 100, 0]) for (const units of ["METRIC", "IMPERIAL"] as const) expect(plannedLoadKg(kg, units)).toBe(kg);
    expect(plannedLoadKg(61.23, "METRIC")).toBe(61.23);
  });
});

describe("QA17-29: feet and inches", () => {
  it("never shows 12 inches", () => {
    expect(toFeetInches(182.8)).toEqual({ ft: 6, inch: 0 });
    expect(toFeetInches(177.8)).toEqual({ ft: 5, inch: 10 });
    for (let cm = 100; cm <= 250; cm += 0.1) expect(toFeetInches(cm).inch).toBeLessThan(12);
  });
});
