import { describe, expect, it } from "vitest";
import { groupPrsByWeek, type PrRow } from "./pr-groups";

const tz = "America/New_York";
const row = (exercise: string, sessionId: string, iso: string, kinds = ["Heaviest weight"], sessionName = "Push"): PrRow =>
  ({ exercise, exerciseId: exercise, kinds, date: new Date(iso), sessionId, sessionName });

describe("Recent PRs grouped by week, then exercise", () => {
  it("groups Sunday–Saturday weeks newest first, with each week's date range", () => {
    const g = groupPrsByWeek([
      row("Squat", "a", "2026-10-30T22:00:00Z"),
      row("Press", "b", "2026-11-13T23:00:00Z"),
      row("Curl", "c", "2026-11-09T23:00:00Z"),
    ], tz);
    expect(g.map((w) => w.key)).toEqual(["2026-11-08", "2026-10-25"]);
    expect(g[0].start).toEqual({ year: 2026, month: 11, day: 8 });
    expect(g[0].end).toEqual({ year: 2026, month: 11, day: 14 });
    expect(g[0].exercises.map((x) => x.exercise)).toEqual(["Press", "Curl"]);
  });
  it("lists an exercise once per week, combining its kinds, at its latest workout", () => {
    const g = groupPrsByWeek([
      row("Squat", "mon", "2026-11-09T23:00:00Z", ["Training volume"], "Legs"),
      row("Squat", "fri", "2026-11-13T23:00:00Z", ["Heaviest weight", "Estimated 1RM"], "Full Body"),
    ], tz);
    expect(g[0].exercises).toHaveLength(1);
    expect(g[0].exercises[0]).toMatchObject({ sessionId: "fri", sessionName: "Full Body", workouts: 2, kinds: ["Heaviest weight", "Estimated 1RM", "Training volume"] });
  });
  it("keeps the same exercise in different weeks separate", () => {
    const g = groupPrsByWeek([row("Squat", "a", "2026-11-06T23:00:00Z"), row("Squat", "b", "2026-11-13T23:00:00Z")], tz);
    expect(g).toHaveLength(2);
  });
  it("uses the local date: Saturday night in New York stays in that week", () => {
    // 03:00 UTC Sunday Nov 15 is Saturday Nov 14 in New York.
    expect(groupPrsByWeek([row("Press", "a", "2026-11-15T03:00:00Z")], tz)[0].key).toBe("2026-11-08");
  });
  it("returns nothing for no records", () => {
    expect(groupPrsByWeek([], tz)).toEqual([]);
  });
});
