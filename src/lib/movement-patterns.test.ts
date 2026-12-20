// Multi-gym: the reviewed alternatives. Every built-in exercise has a pattern; alternatives share it, never only a muscle.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BUILT_IN_PATTERNS, contextKey, findAlternatives, type CandidateExercise } from "./movement-patterns";
import { REPO_ROOT } from "@/test/paths";

const seed = readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8");
const builtIns = [...seed.matchAll(/\["([^"]+)", "([A-Z_]+)", "([A-Z_]+)"\]/g)].map((m, i) => ({ id: `b${i}`, name: m[1], muscle: m[2], userId: null, equipment: m[3] as CandidateExercise["equipment"] }));
const byName = (n: string) => builtIns.find((b) => b.name === n)!;

/** The 47 built-ins before CR-0022, in seed order. They stay first, unchanged, so their ids and history are untouched. */
const ORIGINAL_47 = ["Barbell Bench Press", "Incline Barbell Bench Press", "Dumbbell Bench Press", "Dumbbell Incline Press", "Machine Chest Press", "Cable Fly", "Push-Up", "Dip", "Pull-Up", "Chin-Up", "Lat Pulldown", "Seated Cable Row", "Barbell Row", "One-Arm Dumbbell Row", "Chest-Supported Row", "Deadlift", "Overhead Press", "Seated Dumbbell Shoulder Press", "Dumbbell Lateral Raise", "Cable Lateral Raise", "Face Pull", "Rear Delt Fly", "Barbell Curl", "Dumbbell Curl", "Hammer Curl", "Cable Curl", "Triceps Pushdown", "Overhead Cable Triceps Extension", "Skull Crusher", "Back Squat", "Front Squat", "Leg Press", "Hack Squat", "Bulgarian Split Squat", "Walking Lunge", "Leg Extension", "Romanian Deadlift", "Seated Leg Curl", "Lying Leg Curl", "Hip Thrust", "Cable Kickback", "Standing Calf Raise", "Seated Calf Raise", "Plank", "Hanging Leg Raise", "Cable Crunch", "Kettlebell Swing"];

describe("the reviewed map", () => {
  it("covers exactly the built-in library: the 47 first and unchanged, then the 81 additions", () => {
    expect(builtIns).toHaveLength(128);
    expect(builtIns.slice(0, 47).map((b) => b.name)).toEqual(ORIGINAL_47);
    expect(new Set(builtIns.map((b) => b.name.toLowerCase())).size).toBe(128);
    expect(Object.keys(BUILT_IN_PATTERNS).sort()).toEqual(builtIns.map((b) => b.name).sort());
  });
  it("every pattern has at least 2 members; an exercise with none (null) is offered no alternatives", () => {
    const counts = new Map<string, number>();
    for (const p of Object.values(BUILT_IN_PATTERNS)) if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
    // Dip, Kettlebell Swing and Leg Extension were reviewed before CR-0022 as patterns of their own (Assisted Dip and Sissy Squat are deferred).
    expect([...counts].filter(([p, n]) => n < 2 && !["dip", "hip_hinge_ballistic", "knee_extension"].includes(p))).toEqual([]);
    for (const n of ["Wrist Curl", "Pallof Press", "Burpee", "Machine Hip Adduction"]) {
      expect(BUILT_IN_PATTERNS[n]).toBeNull();
      expect(findAlternatives(byName(n), builtIns, { equipment: null })).toEqual([]);
    }
  });
  it("never pairs exercises only because they share a muscle", () => {
    const names = (n: string) => findAlternatives(byName(n), builtIns, { equipment: null }).map((a) => a.name);
    expect(names("Barbell Bench Press")).toEqual(["Cable Chest Press", "Close-Grip Bench Press", "Close-Grip Push-Up", "Decline Barbell Bench Press", "Decline Dumbbell Press", "Dumbbell Bench Press", "Incline Push-Up", "Machine Chest Press", "Push-Up", "Smith Machine Bench Press"]);
    expect(names("Barbell Bench Press")).not.toContain("Cable Fly"); // same muscle, different movement
    expect(names("Deadlift")).toEqual(["Dumbbell Romanian Deadlift", "Good Morning", "Romanian Deadlift", "Single-Leg Romanian Deadlift", "Stiff-Leg Deadlift", "Sumo Deadlift", "Trap-Bar Deadlift"]);
    expect(names("Deadlift")).not.toContain("Cable Pull-Through"); // review R4: glute work, with the hip thrusts
    expect(names("Hip Thrust")).toContain("Cable Pull-Through");
    expect(names("Back Squat")).not.toContain("Leg Extension"); // same muscle, different movement
    expect(names("Cable Fly")).toEqual(["Dumbbell Chest Fly", "Incline Dumbbell Fly", "Pec Deck Fly"]);
    expect(names("Lat Pulldown")).not.toContain("Straight-Arm Cable Pulldown"); // no elbow flexion
    expect(names("Dumbbell Lateral Raise")).not.toContain("Dumbbell Front Raise");
    expect(names("Wrist Curl")).toEqual([]);
  });
});

describe("at a gym", () => {
  const bench = byName("Barbell Bench Press");
  it("marks what the gym has; bodyweight always; available first", () => {
    const alts = findAlternatives(bench, builtIns, { equipment: ["MACHINE"] });
    expect(alts.filter((a) => a.available).map((a) => a.name)).toEqual(["Close-Grip Push-Up", "Incline Push-Up", "Machine Chest Press", "Push-Up"]);
    expect(alts.find((a) => a.name === "Dumbbell Bench Press")).toMatchObject({ available: false, needs: null });
  });
  it("CR-0022: equipment the gym's list can't confirm is never claimed as there, only said to be needed", () => {
    const smith = findAlternatives(bench, builtIns, { equipment: ["MACHINE", "BARBELL"] }).find((a) => a.name === "Smith Machine Bench Press");
    expect(smith).toMatchObject({ available: false, needs: "a Smith machine" });
    const trap = findAlternatives(byName("Deadlift"), builtIns, { equipment: ["BARBELL"] }).find((a) => a.name === "Trap-Bar Deadlift");
    expect(trap).toMatchObject({ available: false, needs: "a trap bar" });
    // Nothing set up: availability is unknown for everything, and the need is still said.
    expect(findAlternatives(bench, builtIns, { equipment: null }).find((a) => a.name === "Smith Machine Bench Press")).toMatchObject({ available: true, needs: "a Smith machine" });
    // A person's own exercise named like one is theirs: no reviewed detail.
    const mine: CandidateExercise = { id: "u3", name: "Smith Machine Bench Press", userId: "me", equipment: "MACHINE" };
    expect(findAlternatives(bench, [...builtIns, mine], { equipment: ["MACHINE"], usedBefore: ["u3"] })[0]).toMatchObject({ id: "u3", available: true, needs: null });
  });
  it("puts the person's earlier swaps first, including their own exercises, labelled as such", () => {
    const mine: CandidateExercise = { id: "u1", name: "Smith Machine Press", userId: "me", equipment: "MACHINE" };
    const alts = findAlternatives(bench, [...builtIns, mine], { equipment: ["MACHINE", "DUMBBELL"], usedBefore: ["u1"] });
    expect(alts[0]).toMatchObject({ name: "Smith Machine Press", reason: "used-before", pattern: null });
    expect(alts.filter((a) => a.reason === "same-pattern" && a.available).map((a) => a.name)).toEqual(["Close-Grip Push-Up", "Decline Dumbbell Press", "Dumbbell Bench Press", "Incline Push-Up", "Machine Chest Press", "Push-Up"]);
  });
  it("a person's own planned exercise has no reviewed pattern: only their earlier swaps are offered", () => {
    expect(findAlternatives({ id: "u9", name: "Landmine Press", userId: "me" }, builtIns, { equipment: null })).toEqual([]);
  });
});

it("history context: the exercise plus the machine, or the shared history", () => {
  expect(contextKey("e1", null)).toBe("e1|");
  expect(contextKey("e1", undefined)).toBe("e1|");
  expect(contextKey("e1", "m1")).toBe("e1|m1");
});
