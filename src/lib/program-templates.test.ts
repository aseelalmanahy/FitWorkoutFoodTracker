import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  adjacentSimilar, assignWeek, BUILDER_LIMITS, builderSaveSchema, encodeWeekdays, findTemplate, parseWeekdays,
  PROGRAM_TEMPLATES, shiftReps, templateOrigin, templatesFor,
} from "./program-templates";
import { REPO_ROOT } from "@/test/paths";

const seeded = new Set([...readFileSync(join(REPO_ROOT, "prisma/seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)",\s*"[A-Z_]+",\s*"[A-Z_]+"\]/gm)].map((m) => m[1]));

describe("CR-0030 catalog", () => {
  it("names only built-in library exercises", () => {
    expect(seeded.size).toBeGreaterThan(100);
    const missing = PROGRAM_TEMPLATES.flatMap((t) => t.workouts.flatMap((w) => w.exercises.map((e) => e.name))).filter((n) => !seeded.has(n));
    expect(missing).toEqual([]);
  });

  it("has the four approved templates, unique ids and versions, and no levels or weights", () => {
    expect(PROGRAM_TEMPLATES.map(templateOrigin)).toEqual(["template:full-body-3@1", "template:upper-lower-4@1", "template:upper-lower-ppl-5@1", "template:ppl-6@1"]);
    for (const t of PROGRAM_TEMPLATES) {
      expect(JSON.stringify(t)).not.toMatch(/beginner|intermediate|advanced|weight/i);
      expect(t.rotation.every((k) => t.workouts.some((w) => w.key === k))).toBe(true);
    }
  });

  it("offers only splits that fit the day count", () => {
    const ids = (n: number) => templatesFor(n).map((t) => t.id);
    expect(ids(1)).toEqual(["full-body-3"]);
    expect(ids(2)).toEqual(["full-body-3"]);
    expect(ids(3)).toEqual(["full-body-3", "ppl-6"]);
    expect(ids(4)).toEqual(["full-body-3", "upper-lower-4"]);
    expect(ids(5)).toEqual(["upper-lower-ppl-5"]);
    expect(ids(6)).toEqual(["ppl-6"]);
    expect(ids(7).length).toBeGreaterThan(0);
  });

  it("every template, with every day count it fits, makes a valid save with each workout once", () => {
    for (const t of PROGRAM_TEMPLATES) for (const n of t.fits) {
      const week = assignWeek(t, [0, 1, 2, 3, 4, 5, 6].slice(0, n));
      expect(week.flatMap((w) => w.weekdays).sort()).toEqual([0, 1, 2, 3, 4, 5, 6].slice(0, n));
      expect(new Set(week.map((w) => w.key)).size).toBe(week.length);
      const body = { template: { id: t.id, version: t.version }, programName: t.name, days: week.map((w) => {
        const wk = t.workouts.find((x) => x.key === w.key)!;
        return { name: wk.name, weekdays: w.weekdays, exercises: wk.exercises.map((e) => ({ exerciseId: "x", targetSets: e.sets, targetRepsMin: e.repsMin, targetRepsMax: e.repsMax, restSeconds: e.rest })) };
      }) };
      expect(builderSaveSchema.safeParse(body).success).toBe(true);
    }
  });

  it("repeats a workout on several weekdays instead of duplicating it (PPL ×2: three workouts)", () => {
    const ppl = findTemplate("ppl-6", 1)!;
    expect(assignWeek(ppl, [0, 1, 2, 3, 4, 5])).toEqual([{ key: "push", weekdays: [0, 3] }, { key: "pull", weekdays: [1, 4] }, { key: "legs", weekdays: [2, 5] }]);
    expect(assignWeek(findTemplate("upper-lower-4", 1)!, [0, 1, 3, 4])).toEqual([{ key: "upper", weekdays: [0, 3] }, { key: "lower", weekdays: [1, 4] }]);
  });

  it("finds only catalog templates and versions", () => {
    expect(findTemplate("ppl-6", 1)).not.toBeNull();
    expect(findTemplate("ppl-6", 2)).toBeNull();
    expect(findTemplate("made-up", 1)).toBeNull();
  });
});

describe("CR-0030 save contract", () => {
  const day = (weekdays: number[], over = {}) => ({ name: "Push", weekdays, exercises: [{ exerciseId: "a", targetSets: 3, targetRepsMin: 8, targetRepsMax: 12, ...over }] });
  const body = (days: unknown[]) => ({ template: { id: "ppl-6", version: 1 }, programName: "P", days });
  it("accepts one workout on several weekdays, and refuses a weekday with two workouts", () => {
    expect(builderSaveSchema.safeParse(body([day([0, 3]), day([1, 4])])).success).toBe(true);
    expect(builderSaveSchema.safeParse(body([day([0, 3]), day([3])])).success).toBe(false);
    expect(builderSaveSchema.safeParse(body([day([7])])).success).toBe(false);
  });
  it("keeps the server limits: sets 1–20, reps 1–100, max ≥ min; never takes an origin", () => {
    expect(builderSaveSchema.safeParse(body([day([0], { targetSets: 0 })])).success).toBe(false);
    expect(builderSaveSchema.safeParse(body([day([0], { targetSets: 21 })])).success).toBe(false);
    expect(builderSaveSchema.safeParse(body([day([0], { targetSets: 20 })])).success).toBe(true);
    expect(builderSaveSchema.safeParse(body([day([0], { targetRepsMin: 0 })])).success).toBe(false);
    expect(builderSaveSchema.safeParse(body([day([0], { targetRepsMax: 101 })])).success).toBe(false);
    expect(builderSaveSchema.safeParse(body([day([0], { targetRepsMin: 12, targetRepsMax: 8 })])).success).toBe(false);
    expect(builderSaveSchema.safeParse({ ...body([day([0])]), origin: "template:x@1" }).success).toBe(false);
  });
  it("warns above 8 sets and 30 reps", () => {
    expect(BUILDER_LIMITS.sets.warnAbove).toBe(8);
    expect(BUILDER_LIMITS.reps.warnAbove).toBe(30);
  });
});

describe("CR-0030 inline reps", () => {
  it("shifts both ends by one, keeping the width", () => {
    expect(shiftReps(8, 12, 1)).toEqual({ min: 9, max: 13 });
    expect(shiftReps(8, 12, -1)).toEqual({ min: 7, max: 11 });
  });
  it("never goes below 1 or above the ceiling", () => {
    expect(shiftReps(1, 5, -1)).toEqual({ min: 1, max: 5 });
    expect(shiftReps(96, 100, 1)).toEqual({ min: 96, max: 100 });
  });
});

describe("CR-0030 weekdays to activation", () => {
  it("round-trips the builder's weekdays for the program's own workouts", () => {
    const enc = encodeWeekdays([{ id: "a", weekdays: [0, 3] }, { id: "b", weekdays: [1] }]);
    expect(parseWeekdays(enc, ["a", "b", "c"])).toEqual({ a: [0, 3], b: [1], c: [] });
  });
  it("ignores another program's workouts, bad weekdays and a weekday given twice", () => {
    expect(parseWeekdays("x:0", ["a"])).toBeNull();
    expect(parseWeekdays("a:9", ["a"])).toBeNull();
    expect(parseWeekdays("a:0,b:0", ["a", "b"])).toBeNull();
    expect(parseWeekdays("a:0,a:1", ["a"])).toBeNull();
    expect(parseWeekdays(undefined, ["a"])).toBeNull();
  });
});

describe("CR-0030 spacing note", () => {
  it("notes similar workouts on back-to-back days, including the week's wrap", () => {
    expect(adjacentSimilar([{ name: "Push", muscles: "x", weekdays: [0, 1] }]).map((a) => [a.first, a.second])).toEqual([[0, 1]]);
    expect(adjacentSimilar([{ name: "Lower", muscles: "legs", weekdays: [6] }, { name: "Legs", muscles: "legs", weekdays: [0] }]).map((a) => [a.first, a.second])).toEqual([[6, 0]]);
    expect(adjacentSimilar([{ name: "Push", muscles: "a", weekdays: [0] }, { name: "Pull", muscles: "b", weekdays: [1] }])).toEqual([]);
  });
});
