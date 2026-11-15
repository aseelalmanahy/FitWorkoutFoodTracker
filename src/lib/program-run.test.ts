import { describe, expect, it } from "vitest";
import { adherence, bestSet, endForWeeks, periodProblem, plannedWeeks, runPosition, scheduledThrough, strengthChange, weekdayOf } from "./program-run";

// Push Mon (0), Full Body Sun (6) and Tue (1).
const plan = [{ templateId: "push", name: "Push", weekdays: [0] }, { templateId: "fb", name: "Full Body", weekdays: [6, 1] }];

describe("program period dates", () => {
  it("six weeks from Sunday Nov 15 ends Saturday Dec 26", () => {
    expect(endForWeeks("2026-11-15", 6)).toBe("2026-12-26");
    expect(weekdayOf("2026-11-15")).toBe(6);
  });
  it("position: week, days left, ended, not started", () => {
    expect(runPosition("2026-11-15", "2026-12-26", "2026-11-29")).toMatchObject({ weeks: 6, week: 3, daysLeft: 27, ended: false });
    expect(runPosition("2026-11-15", "2026-12-26", "2026-12-26")).toMatchObject({ week: 6, daysLeft: 0, ended: false });
    expect(runPosition("2026-11-15", "2026-12-26", "2026-12-27")).toMatchObject({ ended: true, daysLeft: 0 });
    expect(runPosition("2026-11-15", "2026-12-26", "2026-11-13")).toMatchObject({ notStarted: true, week: 0, startsIn: 2 });
  });
  it("custom periods are checked", () => {
    expect(periodProblem("2026-11-15", "2026-11-18", "2026-11-15")).toMatch(/at least one week/);
    expect(periodProblem("2026-11-15", "2028-01-01", "2026-11-15")).toMatch(/52 weeks/);
    expect(periodProblem("2026-11-15", "2027-01-10", "2026-11-15")).toBeNull();
    expect(periodProblem("bad", "2027-01-10", "2026-11-15")).toMatch(/Choose/);
  });
});

describe("scheduled vs done", () => {
  it("counts the plan's days per week, the last week short", () => {
    const w = plannedWeeks(plan, "2026-11-15", "2026-11-23"); // week 2 is Sun + Mon only
    expect(w.map((x) => x.total)).toEqual([3, 2]);
    expect(scheduledThrough(plan, "2026-11-15", "2026-11-16")).toBe(2);
  });
  it("never marks a missed workout done, and an extra one doesn't cover another", () => {
    const done = [
      { templateId: "fb", date: "2026-11-15" }, { templateId: "push", date: "2026-11-16" }, // week 1: Tue Full Body missed
      { templateId: "push", date: "2026-11-23" }, { templateId: "push", date: "2026-11-24" }, // week 2: extra Push, no Full Body
    ];
    const a = adherence(plan, "2026-11-15", "2026-11-28", done);
    expect(a.scheduled).toBe(6);
    expect(a.completed).toBe(4);
    expect(a.onSchedule).toBe(3);
    expect(a.percent).toBe(50);
    expect(a.weeks[0].missed).toEqual([{ templateId: "fb", name: "Full Body", count: 1 }]);
    expect(a.weeks[1].missed).toEqual([{ templateId: "fb", name: "Full Body", count: 2 }]);
    expect(a.weeks[1].extra).toBe(1);
    expect(a.perDay).toEqual([
      { templateId: "push", name: "Push", weekdays: [0], planned: 2, done: 3 },
      { templateId: "fb", name: "Full Body", weekdays: [6, 1], planned: 4, done: 1 },
    ]);
  });
  it("no schedule: no percentage rather than 0", () => {
    expect(adherence([], "2026-11-15", "2026-11-28", []).percent).toBeNull();
  });
});

describe("strength", () => {
  it("best working set, ignoring warm-ups", () => {
    expect(bestSet([{ reps: 10, weightKg: 50, isWarmup: true }, { reps: 8, weightKg: 40, isWarmup: false }, { reps: 10, weightKg: 40, isWarmup: false }])).toEqual({ reps: 10, weightKg: 40 });
    expect(bestSet([])).toBeNull();
  });
  it("change in weight, else reps; none from one session", () => {
    expect(strengthChange({ reps: 8, weightKg: 80 }, { reps: 8, weightKg: 90 }, 4)).toEqual({ kind: "weight", value: 10 });
    expect(strengthChange({ reps: 10, weightKg: 100 }, { reps: 12, weightKg: 100 }, 3)).toEqual({ kind: "reps", value: 2 });
    expect(strengthChange({ reps: 10, weightKg: 100 }, { reps: 10, weightKg: 100 }, 1)).toBeNull();
  });
});
