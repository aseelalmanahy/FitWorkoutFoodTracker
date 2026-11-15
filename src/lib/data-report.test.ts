import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { amountText, EXPORT_META_KEYS, localDay, NOT_RECORDED, recordRange, REPORT_SECTIONS, show, withinRange, type ExportDoc } from "./data-report";

const tz = "America/New_York";
const doc = (): ExportDoc => ({
  format: "x", formatVersion: 1, exportedAt: "2026-11-15T02:00:00.000Z", notes: {}, units: {},
  account: { email: "a@example.test" }, profile: null, customExercises: [], workoutPrograms: [], programPeriods: [], workoutPlans: [], schedule: [],
  workoutSessions: [{ name: "Push", startedAt: "2026-11-14T23:00:00.000Z" }, { name: "Pull", startedAt: "2026-10-22T22:00:00.000Z" }],
  progress: [], customFoods: [],
  foodEntries: [{ date: "2026-11-01", foodName: "Oats", kcal: null }, { date: "2026-11-10", foodName: "Rice", kcal: 200 }],
  nutritionTargets: [], weightLog: [{ date: "2026-11-13", value: 86.1 }], gyms: [], feedback: [],
});

describe("data report", () => {
  it("shows every table the export holds", () => {
    // The export document's own keys, read from where it's built, so a table added there fails here until it's shown.
    const src = readFileSync(join(__dirname, "server/account/export.ts"), "utf8");
    const body = src.slice(src.indexOf("format: EXPORT_FORMAT"), src.indexOf("}, { isolationLevel"));
    const keys = [...body.matchAll(/^ {6}(\w+):/gm)].map((m) => m[1]).filter((k) => !EXPORT_META_KEYS.includes(k));
    expect(keys.length).toBeGreaterThan(10);
    expect([...new Set(keys)].sort()).toEqual(Object.keys(REPORT_SECTIONS).sort());
    expect(Object.keys(doc()).filter((k) => !EXPORT_META_KEYS.includes(k)).sort()).toEqual(Object.keys(REPORT_SECTIONS).sort());
  });
  it("prints a missing value as not recorded, never 0 or blank, and numbers as stored", () => {
    expect(show(null)).toBe(NOT_RECORDED);
    expect(show(undefined)).toBe(NOT_RECORDED);
    expect(show("")).toBe(NOT_RECORDED);
    expect(show(0)).toBe("0");
    expect(show(86.1, "kg")).toBe("86.1 kg");
  });
  it("uses the person's local day for timestamps", () => {
    expect(localDay("2026-11-15T02:00:00.000Z", tz)).toBe("2026-11-14");
    expect(localDay("2026-11-01", tz)).toBe("2026-11-01");
  });
  it("finds the earliest and latest record dates", () => {
    expect(recordRange(doc(), tz)).toEqual({ first: "2026-10-22", last: "2026-11-14" });
    expect(recordRange({ ...doc(), workoutSessions: [], foodEntries: [], weightLog: [] }, tz)).toBeNull();
  });
  it("limits dated records to an inclusive range and keeps everything by default", () => {
    expect(withinRange(doc(), tz, "", "")).toEqual(doc());
    const r = withinRange(doc(), tz, "2026-11-10", "2026-11-14");
    expect((r.workoutSessions as unknown[]).length).toBe(1);
    expect((r.foodEntries as { foodName: string }[]).map((e) => e.foodName)).toEqual(["Rice"]);
    expect((r.weightLog as unknown[]).length).toBe(1);
    expect(r.account).toEqual(doc().account);
  });
  it("describes an amount from what was stored", () => {
    expect(amountText({ quantity: 2, servingLabel: "1 cup", servingAmount: 240, basisUnit: "ML" })).toBe("2 × 1 cup (240 ml each)");
  });
});
