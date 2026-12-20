import { describe, expect, it } from "vitest";
import { endProblem, lastSetAsEnd, leftOpen, workoutSeconds, workoutTimeText } from "./workout-time";

const start = new Date("2026-11-22T18:00:00Z");
const after = (hours: number) => new Date(start.getTime() + hours * 3_600_000);

describe("CR-0036: a workout that was left open", () => {
  it("a normal one isn't, however long it takes while sets are logged", () => {
    expect(leftOpen(start, null, after(0.5))).toBe(false);
    expect(leftOpen(start, after(1), after(1.1))).toBe(false);
    expect(leftOpen(start, after(7.5), after(8))).toBe(false);
    expect(leftOpen(start, after(8), after(12))).toBe(false); // both limits exactly
  });
  it("one with nothing logged for hours is, so a night isn't added to it", () => {
    expect(leftOpen(start, after(1), after(5.01))).toBe(true);
    expect(leftOpen(start, null, after(4.01))).toBe(true);
  });
  it("one from days ago is, even when a set was logged just now", () => {
    expect(leftOpen(start, after(1), after(576))).toBe(true);
    expect(leftOpen(start, after(575.9), after(576))).toBe(true);
  });
  it("offers the last set as the end only when it can be", () => {
    expect(lastSetAsEnd(start, after(1.2))).toEqual(after(1.2));
    expect(lastSetAsEnd(start, null)).toBeNull();
    expect(lastSetAsEnd(start, after(576))).toBeNull(); // a set added weeks later doesn't say when it ended
    expect(lastSetAsEnd(start, after(-1))).toBeNull();
  });
  it("checks an end the person gives", () => {
    const now = after(576);
    expect(endProblem(start, after(1.5), now)).toBeNull();
    expect(endProblem(start, after(24), now)).toBeNull();
    expect(endProblem(start, after(24.01), now)).toMatch(/up to 24 hours/);
    expect(endProblem(start, now, now)).toMatch(/up to 24 hours/);
    expect(endProblem(start, start, now)).toMatch(/after the workout started/);
    expect(endProblem(start, after(-1), now)).toMatch(/after the workout started/);
    expect(endProblem(start, after(2), after(1))).toMatch(/future/);
    expect(endProblem(start, new Date("x"), now)).toMatch(/Choose/);
  });
});

describe("CR-0036: how long a workout took", () => {
  it("is unknown without an end, or with one that can't be real, and never 0 or weeks", () => {
    expect(workoutSeconds({ startedAt: start, endedAt: after(1) })).toBe(3600);
    expect(workoutSeconds({ startedAt: start, endedAt: null })).toBeNull();
    expect(workoutSeconds({ startedAt: start, endedAt: after(576) })).toBeNull();
    expect(workoutSeconds({ startedAt: start, endedAt: after(-1) })).toBeNull();
  });
  it("text: what's known, or nothing when none of it is", () => {
    expect(workoutTimeText({ workouts: 0, untimed: 0, seconds: 0 })).toBe("0s");
    expect(workoutTimeText({ workouts: 2, untimed: 1, seconds: 3600 })).toBe("1h 0m");
    expect(workoutTimeText({ workouts: 2, untimed: 2, seconds: 0 })).toBeNull();
  });
});
