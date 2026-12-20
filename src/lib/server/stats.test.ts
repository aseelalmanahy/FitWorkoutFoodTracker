// CR-0036: the week's totals. Which week a workout counts in, in the person's time zone, and a time nobody recorded.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; startedAt: Date; endedAt: Date | null; exercises: { sets: { reps: number; weightKg: number; isWarmup: boolean }[] }[] };
const f = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("./db", () => ({
  prisma: {
    workoutSession: {
      findMany: async ({ where }: { where: { status: string; startedAt: { gte: Date; lt: Date } } }) => {
        if (where.status !== "COMPLETED") throw new Error("only finished workouts count");
        return (f.rows as Row[]).filter((r) => r.startedAt >= where.startedAt.gte && r.startedAt < where.startedAt.lt);
      },
    },
    scheduleSlot: { count: async () => 3 },
  },
}));
const { getWeekStats, summarizeSessions } = await import("./stats");

const workout = (id: string, start: string, end: string | null): Row => ({ id, startedAt: new Date(start), endedAt: end ? new Date(end) : null, exercises: [{ sets: [{ reps: 10, weightKg: 50, isWarmup: false }] }] });
const now = new Date("2026-12-16T17:00:00Z"); // a Wednesday; the week is Sunday Dec 13 to Saturday Dec 19
beforeEach(() => { f.rows = []; });

describe("the week's totals", () => {
  it("adds up normal workouts", async () => {
    f.rows = [workout("a", "2026-12-14T18:00:00Z", "2026-12-14T19:00:00Z"), workout("b", "2026-12-15T18:00:00Z", "2026-12-15T18:30:00Z")];
    expect(await getWeekStats("me", "UTC", now)).toMatchObject({ workouts: 2, sets: 2, volumeKg: 1000, seconds: 5400, untimed: 0 });
  });
  it("a workout from weeks ago that's finished now counts in its own week, not this one", async () => {
    f.rows = [workout("old", "2026-11-22T18:00:00Z", "2026-11-22T19:00:00Z")];
    expect(await getWeekStats("me", "UTC", now)).toMatchObject({ workouts: 0, seconds: 0 });
    expect(await getWeekStats("me", "UTC", new Date("2026-11-25T12:00:00Z"))).toMatchObject({ workouts: 1, seconds: 3600 });
  });
  it("counts a workout with no known end, and its sets, but adds no time, and says so", async () => {
    f.rows = [workout("a", "2026-12-14T18:00:00Z", "2026-12-14T19:00:00Z"), workout("b", "2026-12-15T18:00:00Z", null), workout("c", "2026-12-13T18:00:00Z", "2027-01-06T18:00:00Z")];
    expect(await getWeekStats("me", "UTC", now)).toMatchObject({ workouts: 3, sets: 3, seconds: 3600, untimed: 2 });
    expect(summarizeSessions([f.rows[1] as Row])).toMatchObject({ seconds: 0, untimed: 1 });
  });
  it("the week starts at the person's own Sunday midnight, so one workout can be in different weeks in different zones", async () => {
    // 03:30 UTC on Sunday: still Saturday evening in New York, already Sunday afternoon in Tokyo.
    f.rows = [workout("edge", "2026-12-13T03:30:00Z", "2026-12-13T04:30:00Z")];
    expect((await getWeekStats("me", "America/New_York", now)).workouts).toBe(0);
    expect((await getWeekStats("me", "America/New_York", new Date("2026-12-12T17:00:00Z"))).workouts).toBe(1);
    const tokyo = await getWeekStats("me", "Asia/Tokyo", now);
    expect(tokyo.workouts).toBe(1);
    expect([...tokyo.completedDays]).toEqual([6]); // Sunday
  });
  it("a workout over Saturday midnight counts once, in the week and on the day it started", async () => {
    f.rows = [workout("late", "2026-12-12T23:30:00Z", "2026-12-13T00:45:00Z")];
    expect((await getWeekStats("me", "UTC", now)).workouts).toBe(0);
    const before = await getWeekStats("me", "UTC", new Date("2026-12-12T12:00:00Z"));
    expect(before).toMatchObject({ workouts: 1, seconds: 4500 });
    expect([...before.completedDays]).toEqual([5]); // Saturday
  });
});
