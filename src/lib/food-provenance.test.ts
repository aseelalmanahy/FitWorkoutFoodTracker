import { describe, expect, it } from "vitest";
import { hasNoNutrition, missingNutrients, missingText, ORIGIN_NOT_RECORDED_TEXT, recordOrigin, SOURCE_NOT_AVAILABLE, staleNotice } from "./food-provenance";

const none = { kcal: null, protein: null, carbs: null, fat: null, fiber: null };
const full = { kcal: 100, protein: 1, carbs: 2, fat: 3, fiber: 4 };

describe("where a record came from", () => {
  it("keeps the three sources distinct", () => {
    const badges = (["USDA", "OPEN_FOOD_FACTS", "CUSTOM"] as const).map((source) => recordOrigin({ source }).badge);
    expect(new Set(badges).size).toBe(3);
  });

  it("names USDA's data type when it's known, and doesn't invent one", () => {
    expect(recordOrigin({ source: "USDA", dataType: "SR Legacy" }).badge).toBe("USDA · SR Legacy");
    expect(recordOrigin({ source: "USDA", dataType: null }).badge).toBe("USDA");
  });

  it.each(["USDA", "OPEN_FOOD_FACTS", "CUSTOM"] as const)("never calls a %s record verified, accurate or lab-tested", (source) => {
    const { badge, detail } = recordOrigin({ source });
    expect(`${badge} ${detail}`).not.toMatch(/verified|accurate|laborator|lab-tested|guarantee/i);
  });

  it("never says a custom food came from a label or scan, as that isn't stored", () => {
    for (const dataType of [null, "Custom", "Label"]) {
      const { badge, detail } = recordOrigin({ source: "CUSTOM", dataType });
      expect(`${badge} ${detail}`).not.toMatch(/label|scan|AI\b/i);
    }
  });

  it("says when the record is gone, rather than guessing what it was", () => {
    expect(SOURCE_NOT_AVAILABLE).toMatch(/no longer available/);
  });

  it("CR-0023 (F6): one added sentence for a person's own food, and nothing else changes", () => {
    expect(ORIGIN_NOT_RECORDED_TEXT).toBe("How each value was entered isn't recorded.");
    // It claims no photo, no label, no check and no trust level.
    expect(ORIGIN_NOT_RECORDED_TEXT).not.toMatch(/verified|photo|label|scan|typed|checked|accurate/i);
    // Badges and details are byte-identical to before CR-0023 (owner decision F-2: nothing about provenance is stored or shown as a class).
    expect(recordOrigin({ source: "CUSTOM", dataType: "Correction:OPEN_FOOD_FACTS:0850036168058" })).toEqual({
      badge: "My corrected version · Open Food Facts 0850036168058",
      detail: "Your version of the Open Food Facts record 0850036168058, with values entered or confirmed in your account. No one has independently checked them, and that record isn't changed.",
    });
    expect(recordOrigin({ source: "CUSTOM", dataType: "Custom" })).toEqual({ badge: "My food", detail: "Values entered or confirmed in your account. No one has independently checked them." });
    // A stored class a later design might add is not read as anything today.
    for (const dataType of ["Correction:OPEN_FOOD_FACTS:0850036168058:label", "Correction:OPEN_FOOD_FACTS:0850036168058:manual", "Label"]) expect(recordOrigin({ source: "CUSTOM", dataType }).badge).toBe("My food");
  });
});

describe("incomplete records", () => {
  it("a complete record has nothing to say", () => {
    expect(missingNutrients(full)).toEqual([]);
    expect(missingText(full)).toBeNull();
  });

  it("names exactly what's missing, and doesn't treat it as 0", () => {
    const values = { ...full, protein: null, fat: null };
    expect(missingNutrients(values)).toEqual(["protein", "fat"]);
    expect(missingText(values)).toBe("Missing: protein, fat. Not counted as 0.");
  });

  it("a reported 0 isn't missing", () => {
    expect(missingNutrients({ ...full, fat: 0, kcal: 0 })).toEqual([]);
  });

  it("missing fiber alone doesn't make a record incomplete", () => {
    expect(missingText({ ...full, fiber: null })).toBeNull();
  });

  it("knows a record with no nutrition at all", () => {
    expect(hasNoNutrition(none)).toBe(true);
    expect(hasNoNutrition({ ...none, fiber: 0 })).toBe(false);
    expect(missingText(none)).toBe("Missing: calories, protein, carbs, fat. Not counted as 0.");
  });
});

describe("CR-0014: a stale provider record is shown with a warning", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  it("says how old it is and asks for a check", () => {
    const t = staleNotice({ source: "OPEN_FOOD_FACTS", stale: true, fetchedAt: "2026-09-26T12:00:00Z" }, now);
    expect(t).toContain("Open Food Facts record may be out of date");
    expect(t).toContain("45 days ago");
    expect(t).toContain("Check the values against the package");
  });
  it("nothing for a current record, or the person's own food", () => {
    expect(staleNotice({ source: "USDA", stale: false, fetchedAt: "2026-11-09T12:00:00Z" }, now)).toBeNull();
    expect(staleNotice({ source: "CUSTOM", stale: true, fetchedAt: null }, now)).toBeNull();
    expect(staleNotice({ source: "USDA" }, now)).toBeNull();
  });
  it("a record with no fetch date still warns, without inventing an age", () => {
    const t = staleNotice({ source: "USDA", stale: true, fetchedAt: null }, now)!;
    expect(t).toContain("USDA record may be out of date");
    expect(t).not.toMatch(/\d+ day/);
  });
});
