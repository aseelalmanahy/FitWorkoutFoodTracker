import { describe, expect, it } from "vitest";
import { exerciseProgress, planTarget, progressSummary, setsText } from "./exercise-progress";

const w = (n: number, warm = 0) => [...Array(n).fill({ isWarmup: false }), ...Array(warm).fill({ isWarmup: true })];

describe("exerciseProgress", () => {
  it("completed, in progress and not started from working sets against the target", () => {
    expect(exerciseProgress(w(3), 3).status).toBe("completed");
    expect(exerciseProgress(w(4), 3).status).toBe("completed");
    expect(exerciseProgress(w(2), 3)).toMatchObject({ status: "in_progress", done: 2, target: 3 });
    expect(exerciseProgress(w(0, 2), 3)).toMatchObject({ status: "not_started", done: 0 });
  });
  it("without a target, any working set completes it", () => {
    expect(exerciseProgress(w(1), null).status).toBe("completed");
    expect(exerciseProgress([], null).status).toBe("not_started");
  });
  it("swapped out isn't counted in the summary", () => {
    const items = [exerciseProgress(w(3), 3), exerciseProgress(w(1), 3), exerciseProgress([], 3), exerciseProgress([], 3, true)];
    expect(progressSummary(items)).toEqual({ completed: 1, total: 3 });
  });
  it("sets text", () => {
    expect(setsText({ done: 2, target: 3 })).toBe("2/3 sets");
    expect(setsText({ done: 1, target: null })).toBe("1 set");
  });
  it("plan target by link first, then by exercise", () => {
    const tpl = { exercises: [{ id: "t1", exerciseId: "a", targetSets: 3 }, { id: "t2", exerciseId: "a", targetSets: 5 }] };
    expect(planTarget({ templateExerciseId: "t2", plannedExerciseId: null, exerciseId: "a" }, tpl)).toBe(5);
    expect(planTarget({ templateExerciseId: null, plannedExerciseId: "a", exerciseId: "b" }, tpl)).toBe(3);
    expect(planTarget({ templateExerciseId: null, plannedExerciseId: null, exerciseId: "z" }, tpl)).toBeNull();
  });
});
