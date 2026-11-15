import { describe, expect, it } from "vitest";
import { computeRecords, epley1rm, summarizeSets, type SetLike } from "./overload";

const LB = 0.45359237;
const set = (lb: number, reps: number, isWarmup = false): SetLike => ({ weightKg: lb * LB, reps, isWarmup });
const day = (n: number) => new Date(Date.UTC(2026, 9, n));
const hist = (...sessions: SetLike[][]) => sessions.map((sets, i) => ({ sessionId: `s${i + 1}`, date: day(i + 1), sets }));
const lb = (kg: number) => Math.round((kg / LB) * 10) / 10;

describe("CR-0028 Epley estimated 1RM", () => {
  it("1 rep is the actual weight; 5, 8 and 10 reps use weight × (1 + reps/30)", () => {
    expect(epley1rm(100, 1)).toBe(100);
    expect(epley1rm(100, 5)).toBeCloseTo(116.667, 3);
    expect(epley1rm(100, 8)).toBeCloseTo(126.667, 3);
    expect(epley1rm(100, 10)).toBeCloseTo(133.333, 3);
  });
  it("more than 10 reps gives no estimate", () => {
    expect(epley1rm(100, 11)).toBeNull();
    expect(epley1rm(100, 12)).toBeNull();
    expect(summarizeSets([set(100, 15)]).bestE1rmKg).toBeNull();
  });
  it("the spec example: 175 lb × 8 = 221.7 lb", () => {
    expect(lb(epley1rm(175 * LB, 8)!)).toBe(221.7);
  });
});

describe("CR-0028 records", () => {
  it("weight PR versus estimated 1RM PR are separate", () => {
    // s2: heavier (190×2) but a lower estimate (202.7) than s1's 175×8 (221.7): weight PR only.
    // s3: 180×8 (228.0): estimated 1RM PR only.
    const r = computeRecords(hist([set(175, 8)], [set(190, 2)], [set(180, 8)]));
    expect(r.prsBySession.get("s2")).toEqual(["heaviestWeight"]);
    // 180 lb is below the 190 lb record, so no weight PR; 180×8 is also more volume than 175×8.
    expect(r.prsBySession.get("s3")).toEqual(["bestE1rm", "bestVolume"]);
    const d = r.detailsBySession.get("s3")!.find((x) => x.kind === "bestE1rm")!;
    expect([lb(d.previous), lb(d.value), d.method, d.set!.reps]).toEqual([221.7, 228, "epley", 8]);
  });
  it("repetition PR is at the same weight only", () => {
    // s2: 12 reps at 100 lb beats 10 at 100 lb. s3: 15 reps at a lighter 80 lb is not a repetition PR (first time at 80).
    const r = computeRecords(hist([set(100, 10)], [set(100, 12)], [set(80, 15)]));
    expect(r.detailsBySession.get("s2")).toContainEqual(expect.objectContaining({ kind: "mostReps", previous: 10, value: 12 }));
    expect(r.prsBySession.get("s3") ?? []).not.toContain("mostReps");
  });
  it("training volume adds every working set in the session, not warm-ups", () => {
    const r = computeRecords(hist([set(100, 10), set(100, 10)], [set(45, 10, true), set(100, 10), set(100, 10), set(100, 8)]));
    const d = r.detailsBySession.get("s2")!.find((x) => x.kind === "bestVolume")!;
    expect([lb(d.previous), lb(d.value), d.sets]).toEqual([2000, 2800, 3]);
  });
  it("one set breaking several records is grouped under its session", () => {
    const r = computeRecords(hist([set(100, 5)], [set(110, 5)]));
    expect(r.prsBySession.get("s2")).toEqual(["heaviestWeight", "bestE1rm", "bestVolume"]);
    expect(r.prsBySession.size).toBe(1);
  });
  it("missing or invalid values never create a record", () => {
    const bad = [{ weightKg: Number.NaN, reps: 5 }, { weightKg: 200, reps: 0 }, { weightKg: -5, reps: 5 }, { weightKg: 200, reps: 2.5 }, { weightKg: 200, reps: Number.NaN }];
    const r = computeRecords(hist([set(100, 5)], bad));
    expect(r.prsBySession.size).toBe(0);
    expect(r.current.heaviestWeight?.sessionId).toBe("s1");
  });
  it("kg and lb compare as the same weight", () => {
    // 100 kg logged, then 220.5 lb (100.02 kg): a heavier weight by 0.02 kg, recognised in one unit.
    const r = computeRecords(hist([{ weightKg: 100, reps: 3 }], [set(220.5, 3)]));
    expect(r.prsBySession.get("s2")).toContain("heaviestWeight");
    // 45 kg vs 99.208 lb (45.0 kg): same weight, so a rep increase is a repetition PR.
    const r2 = computeRecords(hist([{ weightKg: 45, reps: 8 }], [{ weightKg: 99.208 * LB, reps: 10 }]));
    expect(r2.prsBySession.get("s2")).toContain("mostReps");
  });
  it("the first session is a baseline, not a PR", () => {
    expect(computeRecords(hist([set(100, 5)])).prsBySession.size).toBe(0);
  });
  it("current repetition record: the latest real one, with its weight and the record it beat at that weight", () => {
    // 175: 8 → 10 (s3); 120: 4 → 6 (s4). A heavier weight lifted later (200, first time) changes nothing.
    const r = computeRecords(hist([set(175, 8)], [set(120, 4)], [set(175, 10)], [set(120, 6)], [set(200, 3)]));
    expect(r.current.mostReps).toMatchObject({ value: 6, previous: 4, sessionId: "s4" });
    expect(lb(r.current.mostReps!.set!.weightKg)).toBe(120);
    expect(r.detailsBySession.get("s3")).toContainEqual(expect.objectContaining({ kind: "mostReps", previous: 8, value: 10 }));
  });
  it("no repetition PR yet: nothing is shown as one", () => {
    expect(computeRecords(hist([set(100, 10)], [set(120, 4)])).current.mostReps).toBeUndefined();
  });
});
