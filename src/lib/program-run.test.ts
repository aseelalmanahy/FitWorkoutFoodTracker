import { describe, expect, it } from "vitest";
import { adherence, bestByWorkout, bestSet, continuedStatus, extendedEnd, planDayOf, endForWeeks, periodProblem, plannedWeeks, runPosition, scheduledThrough, strengthChange, weekdayOf } from "./program-run";

// Push Mon (0), Full Body Sun (6) and Tue (1).
const plan = [{ templateId: "push", name: "Push", weekdays: [0] }, { templateId: "fb", name: "Full Body", weekdays: [6, 1] }];

describe("QF-12: continuing as ongoing", () => {
  it("completes a period from its end date on, and not before", () => {
    expect(continuedStatus("2026-12-19", "2026-12-18")).toBe("COMPLETED");
    expect(continuedStatus("2026-12-18", "2026-12-18")).toBe("COMPLETED");
    expect(continuedStatus("2026-12-17", "2026-12-18")).toBe("ONGOING");
  });
});

describe("QA-1217 fixes", () => {
  it("QA17-3: a deleted plan's workouts are still counted toward its day", () => {
    const kept = [{ ...plan[0], sessionIds: ["s1"] }, plan[1]];
    expect(planDayOf(kept, { id: "s1", templateId: null })).toBe("push");
    expect(planDayOf(kept, { id: "s2", templateId: "fb" })).toBe("fb");
    expect(planDayOf(kept, { id: "s3", templateId: null })).toBeNull();
    expect(planDayOf(kept, { id: "s4", templateId: "another" })).toBeNull();
  });
  it("QA17-15: the same exercise twice in one workout is one performance", () => {
    const set = (reps: number, weightKg: number) => ({ reps, weightKg, isWarmup: false });
    const rows = [{ exerciseId: "bench", sets: [set(8, 60)] }, { exerciseId: "row", sets: [set(8, 50)] }, { exerciseId: "bench", sets: [set(5, 70)] }, { exerciseId: "curl", sets: [] }];
    expect(bestByWorkout(rows, (e) => e.exerciseId).map((x) => [x.key, x.best])).toEqual([["bench", { reps: 5, weightKg: 70 }], ["row", { reps: 8, weightKg: 50 }]]);
  });
  it("QA17-30: an ended period is extended from today, a running one from its end", () => {
    expect(extendedEnd("2026-12-01", "2026-12-17", 1)).toBe("2026-12-24");
    expect(extendedEnd("2026-12-26", "2026-12-17", 1)).toBe("2027-01-02");
  });
});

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
