import { describe, expect, it } from "vitest";
import { fromLocalInput, localParts, localWeekRange, toLocalInput, zonedMidnight } from "./time";

describe("CR-0036: a date and time typed on the person's clocks", () => {
  it("is that time in their zone, whatever the device's is", () => {
    expect(fromLocalInput("2026-11-22T19:15", "America/New_York")?.toISOString()).toBe("2026-11-23T00:15:00.000Z");
    expect(fromLocalInput("2026-11-22T19:15", "Asia/Tokyo")?.toISOString()).toBe("2026-11-22T10:15:00.000Z");
    expect(fromLocalInput("2026-11-22T19:15", "Asia/Kolkata")?.toISOString()).toBe("2026-11-22T13:45:00.000Z");
    expect(toLocalInput(new Date("2026-11-23T00:15:42.900Z"), "America/New_York")).toBe("2026-11-22T19:15");
  });
  it("across daylight saving: right on both sides, and a skipped time is refused", () => {
    expect(fromLocalInput("2026-03-08T01:30", "America/New_York")?.toISOString()).toBe("2026-03-08T06:30:00.000Z");
    expect(fromLocalInput("2026-03-08T03:30", "America/New_York")?.toISOString()).toBe("2026-03-08T07:30:00.000Z");
    expect(fromLocalInput("2026-03-08T02:30", "America/New_York")).toBeNull();
    const twice = fromLocalInput("2026-11-01T01:30", "America/New_York")!; // it happens twice; either is that time
    expect(toLocalInput(twice, "America/New_York")).toBe("2026-11-01T01:30");
  });
  it("a time that comes twice is the first one after the start", () => {
    const zone = "America/New_York", at = (v: string, after?: string) => fromLocalInput(v, zone, after ? new Date(after) : undefined)?.toISOString();
    expect(at("2026-11-01T01:30")).toBe("2026-11-01T05:30:00.000Z");
    expect(at("2026-11-01T01:30", "2026-11-01T05:10:00Z")).toBe("2026-11-01T05:30:00.000Z"); // started 1:10, the first time
    expect(at("2026-11-01T01:20", "2026-11-01T05:50:00Z")).toBe("2026-11-01T06:20:00.000Z"); // started 1:50, so the second 1:20
    expect(at("2026-11-01T01:20", "2026-11-01T07:00:00Z")).toBe("2026-11-01T05:20:00.000Z"); // neither is after: refused later, as any early end
  });
  it("anything else is null", () => {
    for (const bad of ["", "2026-11-22", "2026-13-40T10:00", "2026-11-22T10:00:00Z", "soon"]) expect(fromLocalInput(bad, "UTC")).toBeNull();
  });
});

describe("time helpers", () => {
  it("computes weekday Monday-first", () => {
    // 2026-11-03 is a Tuesday
    expect(localParts(new Date("2026-11-03T12:00:00Z"), "UTC").weekday).toBe(1);
  });
  it("uses the local date, not UTC", () => {
    // 02:00 UTC Tuesday is still Monday evening in New York
    expect(localParts(new Date("2026-11-03T02:00:00Z"), "America/New_York").weekday).toBe(0);
  });
  it("finds local midnight across zones", () => {
    expect(zonedMidnight(2026, 7, 1, "America/New_York").toISOString()).toBe("2026-07-01T04:00:00.000Z");
    expect(zonedMidnight(2026, 1, 1, "Asia/Tokyo").toISOString()).toBe("2025-12-31T15:00:00.000Z");
  });
  it("QA17-23: a day whose midnight clocks skip starts at its first moment, not the evening before", () => {
    for (const [y, m, d, tz] of [[2026, 9, 6, "America/Santiago"], [2026, 3, 8, "America/Havana"], [2026, 3, 29, "Atlantic/Azores"]] as const) {
      const at = zonedMidnight(y, m, d, tz);
      expect(localParts(at, tz)).toMatchObject({ year: y, month: m, day: d });
      expect(localParts(new Date(at.getTime() - 1000), tz).day).not.toBe(d);
    }
  });
  it("is the first moment of every day of the year, in zones that change at different hours", () => {
    for (const tz of ["America/New_York", "America/Santiago", "America/Havana", "Atlantic/Azores", "Europe/London", "Australia/Lord_Howe", "Asia/Kolkata", "Pacific/Kiritimati", "UTC"]) {
      for (let i = 0; i < 365; i++) {
        const t = new Date(Date.UTC(2026, 0, 1 + i)), d = t.getUTCDate();
        const at = zonedMidnight(2026, t.getUTCMonth() + 1, d, tz);
        expect([tz, i, localParts(at, tz).day, localParts(new Date(at.getTime() - 1), tz).day === d]).toEqual([tz, i, d, false]);
      }
    }
  });
  it("week range spans Sunday to Sunday (US calendar)", () => {
    const r = localWeekRange(new Date("2026-11-05T12:00:00Z"), "UTC");
    expect(r.start.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-08T00:00:00.000Z");
  });
  it("handles DST change inside the week (US fall back 2026-11-01)", () => {
    const r = localWeekRange(new Date("2026-11-04T12:00:00Z"), "America/New_York");
    // Sunday Nov 1 starts in daylight time (UTC-4); the next Sunday is in standard time (UTC-5).
    expect(r.start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-08T05:00:00.000Z");
  });
});
