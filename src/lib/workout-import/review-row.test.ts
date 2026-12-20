// Review 2 (CR-0006), WI-OCR1 to 3: a row of the import review, built from what was read, before the person acts.
// Unclear and repaired names are never accepted on their own, what was read is kept, and no value is added.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { DraftExercise } from "./parse";
import { confirmed, SKIP, statusOf, toConfirm, toRow, withoutDoubt } from "./review-row";
import { REPO_ROOT } from "@/test/paths";

const LIBRARY = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "[A-Z_]+", "[A-Z_]+"\]/gm)].map((m, i) => ({ id: `lib-${i}`, name: m[1], userId: null }));
const id = (name: string) => LIBRARY.find((x) => x.name === name)!.id;
const read = (name: string, over: Partial<DraftExercise> = {}): DraftExercise => ({ name, source: `${name}   2   10-15`, sets: 2, repsMin: 10, repsMax: 15, weight: null, restSeconds: null, notes: [], group: null, ...over });

describe("rows read from an image", () => {
  it("an unclear name is never a name or a choice; what was read stays as the evidence; its numbers are as read", () => {
    const r = toRow(read("SREB A BESS DOWN"), LIBRARY, true);
    expect([r.unclear, r.name, r.choice, r.matchedId, r.readAs]).toEqual([true, "", "", null, null]);
    expect(statusOf(r)).toBe("unclear");
    expect(r.source).toBe("SREB A BESS DOWN   2   10-15");
    expect([r.sets, r.repsMin, r.repsMax, r.weight, r.rest, r.notes]).toEqual(["2", "10", "15", "", "", ""]);
  });

  it("a repaired name is only suggested, even when it is exactly a library exercise; what was read is kept", () => {
    const r = toRow(read("LYING LEG GURL"), LIBRARY, true);
    expect([r.name, r.readAs, r.choice, r.matchedId, r.unclear]).toEqual(["LYING LEG CURL", "LYING LEG GURL", "", null, false]);
    expect(r.suggestions[0].id).toBe(id("Lying Leg Curl"));
    expect(statusOf(r)).toBe("needs");
  });

  it("a name read clearly that is exactly a library exercise is matched, as before", () => {
    const r = toRow(read("SEATED LEG CURL"), LIBRARY, true);
    expect([r.choice, r.matchedId, r.readAs, r.unclear]).toEqual([id("Seated Leg Curl"), id("Seated Leg Curl"), null, false]);
    expect(statusOf(r)).toBe("matched");
  });

  it("nothing that wasn't read is filled in: missing sets, reps, weight and rest stay empty; written ones are kept exactly", () => {
    const empty = toRow(read("Plank", { sets: null, repsMin: null, repsMax: null }), LIBRARY, true);
    expect([empty.sets, empty.repsMin, empty.repsMax, empty.weight, empty.rest]).toEqual(["", "", "", "", ""]);
    const full = toRow(read("Back Squat", { sets: 5, repsMin: 5, repsMax: 5, weight: { value: 102.5, unit: "kg" }, restSeconds: 180, notes: ["RPE 8"], group: "A" }), LIBRARY, true);
    expect([full.sets, full.repsMin, full.repsMax, full.weight, full.unit, full.rest, full.notes]).toEqual(["5", "5", "5", "102.5", "kg", "180", "Superset A; RPE 8"]);
  });
});

describe("rows from typed text and documents", () => {
  it("are never called unclear or repaired: the plan's own words are kept", () => {
    for (const name of ["Benchpress", "Lying Log Curls", "Trigep Press Down"]) {
      const r = toRow(read(name), LIBRARY, false);
      expect([r.name, r.unclear, r.readAs], name).toEqual([name, false, null]);
    }
  });

  it("the person's choices decide the status: chosen, skipped", () => {
    const r = toRow(read("SREB A BESS DOWN"), LIBRARY, true);
    expect(statusOf({ ...r, choice: id("Triceps Pushdown") })).toBe("chosen");
    expect(statusOf({ ...r, choice: SKIP })).toBe("skipped");
  });
});

// CR-0023 (W4, W-c15): each row says how the plan's name stands against the library, and carries its one-tap choices.
describe("CR-0023: a row's match class and its one-tap choices", () => {
  const of = (name: string, fromImage = true) => { const r = toRow(read(name), LIBRARY, fromImage); return [r.matchClass, r.choice ? LIBRARY.find((x) => x.id === r.choice)!.name : null, r.chips.map((c) => c.name)]; };

  it("exact and alias choose the exercise; an alias keeps what the plan said", () => {
    expect(of("Leg Press")).toEqual(["exact", "Leg Press", []]);
    expect(of("TRICEP PRESS DOWN")).toEqual(["alias", "Triceps Pushdown", []]);
    const r = toRow(read("Barbell Bent Over Rows"), LIBRARY, true);
    expect([r.matchClass, r.matched, r.matchedVia, r.name, statusOf(r)]).toEqual(["alias", "Barbell Row", "Barbell Bent Over Row", "Barbell Bent Over Rows", "matched"]);
  });

  it("ambiguous: nothing is chosen, and the choices are the alias's own, in its order, or each side of an “A / B” row", () => {
    expect(of("SQUAT")).toEqual(["ambiguous", null, ["Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"]]);
    expect(of("Barbell Squats")).toEqual(["ambiguous", null, ["Back Squat", "Front Squat"]]);
    expect(of("Pull-Ups / Lat Pulldowns")).toEqual(["ambiguous", null, ["Pull-Up", "Lat Pulldown"]]);
    expect(of("Dumbbell/Machine Chest Bench Press")).toEqual(["ambiguous", null, ["Dumbbell Bench Press", "Machine Chest Press"]]);
    // Typed text and documents get the same.
    expect(of("Leg Curls", false)).toEqual(["ambiguous", null, ["Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl"]]);
  });

  it("unrecognized: a clear name the library doesn't have, and unclear text, offer nothing in one tap", () => {
    expect(of("Crunches")).toEqual(["unrecognized", null, []]);
    expect(of("Shrugs (Barbell or Dumbbell)")).toEqual(["unrecognized", null, []]);
    expect(of("Zercher Carry")).toEqual(["unrecognized", null, []]);
    const clear = toRow(read("Crunches"), LIBRARY, true), noise = toRow(read("SREB A BESS DOWN"), LIBRARY, true);
    // The two are told apart: a clear name is kept (a new exercise takes it); unclear text is never a name.
    expect([clear.unclear, clear.name, statusOf(clear)]).toEqual([false, "Crunches", "needs"]);
    expect([noise.unclear, noise.name, noise.matchClass, noise.chips, statusOf(noise)]).toEqual([true, "", "unrecognized", [], "unclear"]);
  });

  it("a repaired name is never chosen for the person: the exercise it looks like is the first one-tap choice", () => {
    const r = toRow(read("LYING LEG GURL"), LIBRARY, true);
    expect([r.matchClass, r.choice, r.matchedId, r.chips[0].name]).toEqual(["ambiguous", "", null, "Lying Leg Curl"]);
  });
});

// CR-0023 (W-c6, W-c7, U-c2): what the reading of an image isn't sure of travels on the row, with no status of its own.
describe("CR-0023: a row's doubts", () => {
  it("a value the readings disagreed on is empty whatever the text gave; one read unsurely keeps its value, to be confirmed", () => {
    const r = toRow(read("Leg Press", { sets: 8, doubt: { sets: { state: "empty", reason: "read as 8 and as 3" }, reps: { state: "confirm", reason: "read with low confidence" } } }), LIBRARY, true);
    expect([r.sets, r.repsMin, r.repsMax, r.choice]).toEqual(["", "10", "15", id("Leg Press")]);
    expect(toConfirm(r)).toEqual([{ field: "reps", reason: "read with low confidence" }]);
    // One tap on "Confirm": the kept value is the person's now; the empty one still says why it is empty.
    const after = { ...r, ...confirmed(r) };
    expect(toConfirm(after)).toEqual([]);
    expect(after.doubt).toEqual({ sets: { state: "empty", reason: "read as 8 and as 3" } });
    // Typing a value takes its doubt away, and the last doubt leaves none.
    expect(withoutDoubt(after.doubt, ["sets"])).toBeUndefined();
    expect(withoutDoubt(r.doubt, ["sets"])).toEqual({ reps: { state: "confirm", reason: "read with low confidence" } });
  });

  it("weight and rest are doubted the same way", () => {
    const r = toRow(read("Back Squat", { weight: { value: 100, unit: "kg" }, restSeconds: 90, doubt: { weight: { state: "empty", reason: "read as 100 kg and as 160 kg" }, rest: { state: "confirm", reason: "read with low confidence" } } }), LIBRARY, true);
    expect([r.weight, r.unit, r.rest]).toEqual(["", "kg", "90"]);
    expect(toConfirm(r).map((c) => c.field)).toEqual(["rest"]);
  });

  it("a line two readings name differently is never chosen: what each names for certain is offered, this reading's first", () => {
    const r = toRow(read("SEATED LEG CURL", { doubt: { name: { reason: "read as “SEATED LEG CURL” and as “LYING LEG CURL”", other: "LYING LEG CURL" } } }), LIBRARY, true);
    expect([r.choice, r.matchedId, r.matchClass, r.chips.slice(0, 2).map((c) => c.name), statusOf(r)]).toEqual(["", null, "ambiguous", ["Seated Leg Curl", "Lying Leg Curl"], "needs"]);
  });

  it("an unclear line that another reading named: that name's exercise is the one-tap choice, and the line stays unclear", () => {
    const r = toRow(read("SREB A BESS DOWN", { doubt: { name: { reason: "another reading has “TRICEP PRESS DOWN”", other: "TRICEP PRESS DOWN" } } }), LIBRARY, true);
    expect([r.unclear, r.name, r.choice, r.chips.map((c) => c.name), statusOf(r)]).toEqual([true, "", "", ["Triceps Pushdown"], "unclear"]);
  });

  it("a row only another reading has is never chosen for the person", () => {
    const r = toRow(read("Leg Press", { doubt: { otherReading: "only one reading of the image has this line" } }), LIBRARY, true);
    expect([r.choice, r.matchedId, r.matchClass, r.chips[0].name, statusOf(r)]).toEqual(["", null, "ambiguous", "Leg Press", "needs"]);
  });

  it("doubts only ever come with an image; a row without any has no doubt at all", () => {
    const typed = toRow(read("Leg Press", { sets: 8, doubt: { sets: { state: "empty", reason: "x" } } }), LIBRARY, false);
    expect([typed.doubt, typed.sets]).toEqual([undefined, "8"]);
    expect("doubt" in toRow(read("Leg Press"), LIBRARY, true)).toBe(false);
    expect("doubt" in toRow(read("Leg Press", { doubt: {} }), LIBRARY, true)).toBe(false);
    // The three-argument callers of before (rows added by hand) are as they were.
    const blank = toRow({ name: "", source: "", sets: null, repsMin: null, repsMax: null, weight: null, restSeconds: null, notes: [], group: null }, LIBRARY, false);
    expect([blank.choice, blank.matchClass, blank.chips, blank.unclear, blank.doubt]).toEqual(["", "unrecognized", [], false, undefined]);
  });
});
