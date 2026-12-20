import { describe, expect, it } from "vitest";
import { exerciseProgress, progressSummary, recordedSetsText, setsText, summaryText } from "./exercise-progress";

const w = (n: number, warm = 0) => [...Array(n).fill({ isWarmup: false, reps: 8 }), ...Array(warm).fill({ isWarmup: true, reps: 8 })];

describe("exerciseProgress", () => {
  it("QA17-21: a set with no reps isn't a completed set", () => {
    expect(exerciseProgress([{ isWarmup: false, reps: 8 }, { isWarmup: false, reps: 0 }], 2)).toMatchObject({ status: "in_progress", done: 1 });
    expect(exerciseProgress([{ isWarmup: false, reps: 0 }], null).status).toBe("not_started");
  });
  it("completed, in progress and not started from working sets against the target", () => {
    expect(exerciseProgress(w(3), 3).status).toBe("completed");
    expect(exerciseProgress(w(4), 3).status).toBe("completed");
    expect(exerciseProgress(w(2), 3)).toMatchObject({ status: "in_progress", done: 2, target: 3 });
    expect(exerciseProgress(w(0, 2), 3)).toMatchObject({ status: "not_started", done: 0 });
  });
  it("decision A: without a target, sets show it was performed, never completed", () => {
    expect(exerciseProgress(w(1), null)).toEqual({ status: "performed", label: "Target not recorded", done: 1, target: null });
    expect(exerciseProgress(w(9), undefined).status).toBe("performed");
    expect(exerciseProgress(w(0, 2), null).status).toBe("not_started");
    expect(exerciseProgress([], null).status).toBe("not_started");
  });
  it("swapped out isn't counted in the summary", () => {
    const items = [exerciseProgress(w(3), 3), exerciseProgress(w(1), 3), exerciseProgress([], 3), exerciseProgress([], 3, true)];
    expect(progressSummary(items)).toEqual({ completed: 1, total: 3, performed: 0, untargeted: 0, allDone: false });
  });
  it("sets text", () => {
    expect(setsText({ done: 2, target: 3 })).toBe("2/3 sets");
    expect(setsText({ done: 1, target: null })).toBe("1 set");
  });
  it("decision A: exercises without a target are counted apart, and add nothing to completed or its total", () => {
    const mixed = progressSummary([exerciseProgress(w(3), 3), exerciseProgress(w(1), 3), exerciseProgress(w(2), null), exerciseProgress([], null)]);
    expect(mixed).toEqual({ completed: 1, total: 2, performed: 1, untargeted: 2, allDone: false });
    expect(summaryText(mixed)).toBe("1 of 2 exercises completed · 1 of 2 performed, target not recorded");
    expect(summaryText(progressSummary([exerciseProgress(w(1), null)]))).toBe("1 of 1 exercises performed, target not recorded");
    expect(summaryText(progressSummary([exerciseProgress(w(3), 3)]))).toBe("1 of 1 exercises completed");
    expect(progressSummary([exerciseProgress(w(3), 3), exerciseProgress(w(1), null)]).allDone).toBe(true);
  });
  it("a finished workout says so for an exercise that wasn't started either", () => {
    expect(recordedSetsText(exerciseProgress([], null))).toBe("0 sets · Target not recorded");
    expect(recordedSetsText(exerciseProgress([], 3))).toBe("0/3 sets");
    expect(recordedSetsText(exerciseProgress(w(2), null))).toBe("2 sets");
  });
});
