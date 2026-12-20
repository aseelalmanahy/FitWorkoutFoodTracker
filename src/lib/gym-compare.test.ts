import { describe, expect, it } from "vitest";
import { bestSet, comparability, latestPerGym, weightDifference, type CmpSide } from "./gym-compare";

const set = (reps: number, weightKg: number, isWarmup = false, setNumber = 1) => ({ setNumber, reps, weightKg, isWarmup });
const side = (gymId: string, day: string, over: Partial<CmpSide> = {}): CmpSide => ({
  sessionId: gymId + day, date: new Date(day), gymId, gymName: gymId, machine: null, equipment: "DUMBBELL", sets: [set(8, 20)], ...over,
});

describe("gym comparison", () => {
  it("keeps each gym's latest session, newest gym first", () => {
    const r = latestPerGym([side("b", "2026-11-12"), side("a", "2026-11-10"), side("b", "2026-11-05")]);
    expect(r.map((s) => s.sessionId)).toEqual(["b2026-11-12", "a2026-11-10"]);
  });
  it("finds the heaviest working set, ignoring warm-ups", () => {
    expect(bestSet([set(10, 20), set(5, 40, true), set(8, 25), set(9, 25)])).toEqual(set(9, 25));
    expect(bestSet([set(5, 40, true)])).toBeNull();
  });
  it("gives a difference only for the same free weights at the same reps", () => {
    expect(weightDifference(side("a", "2026-11-01"), side("b", "2026-11-02", { sets: [set(8, 22.5)] }))).toEqual({ kg: 2.5 });
    expect(weightDifference(side("a", "2026-11-01"), side("b", "2026-11-02", { sets: [set(10, 22.5)] }))).toHaveProperty("reason");
  });
  it("gives no difference across machines or unconfirmed equipment", () => {
    const m = (id: string) => ({ machine: { id, name: id }, equipment: "MACHINE" });
    expect(comparability(side("a", "x", m("A")), side("b", "y", m("B"))).equivalent).toBe(false);
    expect(comparability(side("a", "x", m("A")), side("b", "y")).equivalent).toBe(false);
    expect(comparability(side("a", "x", { equipment: "CABLE" }), side("b", "y", { equipment: "CABLE" })).equivalent).toBe(false);
    expect(weightDifference(side("a", "x", m("A")), side("b", "y", m("B")))).toHaveProperty("reason");
  });
});

describe("BH-1219", () => {
  it("a set of 0 reps is never the best one", () => {
    expect(bestSet([set(0, 100), set(5, 80)])).toMatchObject({ reps: 5, weightKg: 80 });
    expect(bestSet([set(0, 100)])).toBeNull();
  });
});
