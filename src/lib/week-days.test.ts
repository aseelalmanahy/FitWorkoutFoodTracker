import { describe, expect, it } from "vitest";
import { localDayRange, parseLocalDateParam, weekDayLinks } from "./week-days";
import { localWeekRange } from "./time";

const tz = "America/New_York";
// Week of Sunday 2026-11-08 in New York (weeks start on Sunday).
const { start } = localWeekRange(new Date("2026-11-14T18:00:00Z"), tz);

describe("week strip links", () => {
  it("zero workouts: every day is not tappable", () => {
    const days = weekDayLinks([], start, tz);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.count === 0 && d.href === null)).toBe(true);
    expect(days[0].date).toEqual({ year: 2026, month: 11, day: 8 });
    expect(days[6].date).toEqual({ year: 2026, month: 11, day: 14 });
  });
  it("one workout opens that exact session", () => {
    const days = weekDayLinks([{ id: "a", startedAt: new Date("2026-11-12T15:00:00Z") }], start, tz);
    expect(days[4]).toMatchObject({ count: 1, href: "/workouts/history/a" });
    expect(days.filter((d) => d.href)).toHaveLength(1);
  });
  it("several workouts open the latest one's report directly", () => {
    const days = weekDayLinks([
      { id: "a", startedAt: new Date("2026-11-14T13:00:00Z") },
      { id: "b", startedAt: new Date("2026-11-14T22:00:00Z") },
    ], start, tz);
    expect(days[6]).toMatchObject({ count: 2, href: "/workouts/history/b" });
  });
  it("uses the local day, not UTC", () => {
    // 03:00 UTC Friday is Thursday evening in New York.
    const days = weekDayLinks([{ id: "a", startedAt: new Date("2026-11-13T03:00:00Z") }], start, tz);
    expect(days[4].href).toBe("/workouts/history/a");
    expect(days[5].href).toBeNull();
  });
});

describe("history date filter", () => {
  it("accepts real dates only", () => {
    expect(parseLocalDateParam("2026-11-14")).toEqual({ year: 2026, month: 11, day: 14 });
    for (const bad of ["2026-02-30", "2026-13-01", "14-11-2026", "2026-11-14x", "", undefined]) expect(parseLocalDateParam(bad)).toBeNull();
  });
  it("bounds the local day", () => {
    const r = localDayRange({ year: 2026, month: 11, day: 14 }, tz);
    expect(r.start.toISOString()).toBe("2026-11-14T05:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-15T05:00:00.000Z");
  });
});
