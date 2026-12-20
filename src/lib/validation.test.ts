import { describe, expect, it } from "vitest";
import { implausibleNutrients } from "./nutrition";
import { activateProgramSchema, credentialsSchema, customFoodSchema, nutritionTargetSchema, profileSchema, programRunActionSchema } from "./validation";

const profile = {
  name: "Sam", birthDate: "1990-01-01", sex: "MALE", heightCm: 180, currentWeightKg: 80, goalWeightKg: null, goal: "MAINTENANCE",
  activityLevel: "MODERATE", experience: "BEGINNER", workoutDaysPerWeek: 3, unitSystem: "METRIC", timezone: "UTC",
};

describe("program period dates (QF-11)", () => {
  const timed = (start: string, end: string) => activateProgramSchema.safeParse({ weekdays: {}, version: "v", duration: { kind: "timed", start, end } }).success;
  it.each(["2026-13-40", "2026-02-30", "2027-02-29"])("refuses %s, which looks like a date but isn't one", (day) => {
    expect(programRunActionSchema.safeParse({ action: "extend", end: day }).success).toBe(false);
    expect(timed("2026-01-01", day)).toBe(false);
    expect(timed(day, "2027-03-01")).toBe(false);
  });
  it("accepts a real one, with a leap day", () => {
    expect(programRunActionSchema.safeParse({ action: "extend", end: "2028-02-29" }).success).toBe(true);
    expect(timed("2026-12-19", "2028-02-29")).toBe(true);
  });
});

describe("profileSchema", () => {
  it.each(["2000-02-30", "2001-02-29", "1990-1-1", "not a date"])("refuses the malformed date %s", (birthDate) => {
    expect(profileSchema.safeParse({ ...profile, birthDate }).success).toBe(false);
  });
  it("holds no age rule, so an age message can't leak through validation", () => {
    expect(profileSchema.safeParse({ ...profile, birthDate: "2020-01-01" }).success).toBe(true);
  });
  it("T13: drops calorieTargetOverride, so a sent value can't reach the column", () => {
    const parsed = profileSchema.parse({ ...profile, calorieTargetOverride: 800 });
    expect("calorieTargetOverride" in parsed).toBe(false);
  });
  const REQUIRED = { name: "Sam", birthDate: "1990-01-01", unitSystem: "METRIC", timezone: "UTC" };
  const OPTIONAL = ["sex", "heightCm", "currentWeightKg", "goalWeightKg", "goal", "activityLevel", "experience", "workoutDaysPerWeek"];
  it("T45: needs only the four used fields, and adds no value of its own", () => {
    expect(profileSchema.parse(REQUIRED)).toEqual(REQUIRED);
  });
  it.each(Object.keys(REQUIRED))("still requires %s: omitted and null are both refused", (field) => {
    const omitted: Record<string, unknown> = { ...REQUIRED };
    delete omitted[field];
    expect(profileSchema.safeParse(omitted).success).toBe(false);
    expect(profileSchema.safeParse({ ...REQUIRED, [field]: null }).success).toBe(false);
  });
  it.each(OPTIONAL)("keeps %s omitted, null and a value distinct", (field) => {
    const omitted = profileSchema.parse(REQUIRED);
    expect(field in omitted).toBe(false);
    const cleared = profileSchema.parse({ ...REQUIRED, [field]: null }) as Record<string, unknown>;
    expect(field in cleared).toBe(true);
    expect(cleared[field]).toBeNull();
    const value = (profile as Record<string, unknown>)[field] ?? 75;
    expect((profileSchema.parse({ ...REQUIRED, [field]: value }) as Record<string, unknown>)[field]).toBe(value);
  });
  it("keeps a zero as a zero", () => {
    expect(profileSchema.parse({ ...REQUIRED, workoutDaysPerWeek: 0 }).workoutDaysPerWeek).toBe(0);
  });
  it.each([["sex", ""], ["heightCm", 99], ["heightCm", ""], ["currentWeightKg", 301], ["goalWeightKg", 29], ["goal", "NONE"], ["activityLevel", 0], ["experience", ""], ["workoutDaysPerWeek", 8], ["workoutDaysPerWeek", 2.5]])("refuses %s = %j, so a blank never clears", (field, value) => {
    expect(profileSchema.safeParse({ ...REQUIRED, [field]: value }).success).toBe(false);
  });
});

describe("nutritionTargetSchema", () => {
  it("keeps its data range unchanged", () => {
    for (const kcal of [800, 8000]) expect(nutritionTargetSchema.safeParse({ kcal, proteinG: 0, fatG: 0 }).success).toBe(true);
    for (const kcal of [799, 8001]) expect(nutritionTargetSchema.safeParse({ kcal, proteinG: 0, fatG: 0 }).success).toBe(false);
  });
  it("T30: an omitted macro key is refused, and never becomes 0", () => {
    expect(nutritionTargetSchema.safeParse({ kcal: 2000, proteinG: 100 }).success).toBe(false);
    expect(nutritionTargetSchema.safeParse({ kcal: 2000, fatG: 50 }).success).toBe(false);
    expect(nutritionTargetSchema.safeParse({ kcal: 2000 }).success).toBe(false);
  });
  it("T41: null means not set, and zero stays zero", () => {
    expect(nutritionTargetSchema.parse({ kcal: 2000, proteinG: null, fatG: null })).toEqual({ kcal: 2000, proteinG: null, fatG: null });
    expect(nutritionTargetSchema.parse({ kcal: 2000, proteinG: 0, fatG: null })).toEqual({ kcal: 2000, proteinG: 0, fatG: null });
  });
  it("T41: calories can't be null, so a form or client bug can't stop a target", () => {
    expect(nutritionTargetSchema.safeParse({ kcal: null, proteinG: null, fatG: null }).success).toBe(false);
    expect(nutritionTargetSchema.safeParse({ proteinG: null, fatG: null }).success).toBe(false);
  });
});

describe("QA17-7: labels round per serving", () => {
  const food = (servingAmount: number, kcal: number, protein: number, carbs: number, fat: number) =>
    customFoodSchema.safeParse({ name: "F", basisUnit: "G", servingLabel: "1 serving", servingAmount, perServing: { kcal, protein, carbs, fat, fiber: null } }).success;
  it("accepts what correct labels print", () => {
    expect(food(11, 44, 0, 11, 0)).toBe(true); // dextrose: 100.00000000000001 g per 100 g
    expect(food(13.6, 120, 0, 0, 14)).toBe(true); // a tablespoon of oil
    expect(food(1.9, 5, 0, 2, 0)).toBe(true); // a stick of gum
    expect(food(1, 10, 0, 0, 1)).toBe(true); // a fish oil capsule
  });
  it("still refuses what can't be true", () => {
    expect(food(40, 900, 100, 0, 0)).toBe(false);
    expect(food(40, 400, 41, 0, 0)).toBe(false);
    expect(food(30, 300, 12, 12, 12)).toBe(false);
    expect(food(100, 960, 0, 0, 100)).toBe(false);
  });
  it("a small serving gets no more than rounding can explain", () => {
    expect(food(1, 10, 0, 0, 1.4)).toBe(false); // the reported case
    expect(food(1, 10, 0, 0, 1.5)).toBe(false);
    expect(food(1, 5, 0, 2, 0)).toBe(false);
    expect(food(1, 10, 1, 1, 1)).toBe(false); // each could be, but not together
    expect(food(0.1, 5.9, 0, 0, 0)).toBe(false);
    expect(food(0.1, 5, 0, 0, 0)).toBe(false);
    expect(food(1, 15, 0, 0, 1)).toBe(false);
    expect(food(0.5, 5, 0, 0, 1)).toBe(false);
  });
  it("at the boundary of each rounding step", () => {
    expect([food(1.5, 5, 0, 2, 0), food(1.49, 5, 0, 2, 0)]).toEqual([true, false]); // carbs to 1 g
    expect([food(1.25, 10, 0, 0, 1.5), food(1.24, 10, 0, 0, 1.5)]).toEqual([true, false]); // fat under 5 g to half a gram
    expect([food(13.5, 120, 0, 0, 14), food(13.49, 120, 0, 0, 14)]).toEqual([true, false]); // and to 1 g from there
    expect([food(13.6, 120, 0, 0, 14.1), food(100, 950, 0, 0, 100), food(100, 955, 0, 0, 100)]).toEqual([false, true, false]);
  });
  it("accepts more labels as printed, and values converted to another size", () => {
    expect(food(0.25, 0, 0, 0, 0)).toBe(true); // cooking spray
    expect(food(1, 0, 0, 1, 0)).toBe(true); // a sweetener packet
    expect(food(2.7, 10, 0, 2, 0)).toBe(true); // gum
    expect(food(7, 25, 6, 0, 0)).toBe(true); // gelatin
    expect(food(14, 100, 0, 0, 11)).toBe(true); // butter
    expect(food(4.5, 40, 0, 0, 4.5)).toBe(true); // a teaspoon of oil
    expect(food(5, 20, 0, 5, 0)).toBe(true); // a teaspoon of sugar
    expect(food(28, 100, 24, 3, 1)).toBe(true); // whey isolate: exactly full
    expect(food(1.236, 4.78, 0, 1.24, 0)).toBe(true);
    expect(food(1.25, 4.8, 0, 1.3, 0)).toBe(true);
  });
  it("a provider's per-100 values get no such allowance", () => {
    expect(implausibleNutrients({ kcal: 900, protein: 0, carbs: 0, fat: 100.4, fiber: null }, "G")).toContain("fat");
  });
});

describe("QA17-24: sign-in checks only that there is a password", () => {
  it("a short one reaches the comparison", () => {
    expect(credentialsSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(true);
    expect(credentialsSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});
