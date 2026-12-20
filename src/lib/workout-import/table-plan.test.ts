// CR-0023 (W1, U-c2): a plan read table by table, all the way to the review's rows, with no recognizer: the words the
// recognizer really read from the owner's three-table screenshot (table-read.owner-*.fixture.json, recorded by the
// table reader's own script) -> readPlanTables -> tablePlan (the route's answer) -> parseWorkoutText -> applyDoubts ->
// toRow. Then one rule at a time, on small results written by hand.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import original from "./table-read.owner-original.fixture.json";
import halfSize from "./table-read.owner-half-size.fixture.json";
import { applyDoubts } from "./cross-read";
import type { MatchClass } from "./match";
import { parseWorkoutText } from "./parse";
import { statusOf, toConfirm, toRow } from "./review-row";
import { tablePlan } from "./table-plan";
import { readPlanTables, type RecordedTable, type TableExercise, type TableFlag, type TableReadResult } from "./table-read";
import { REPO_ROOT } from "@/test/paths";

const LIBRARY = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "[A-Z_]+", "[A-Z_]+"\]/gm)].map((m, i) => ({ id: `lib-${i}`, name: m[1], userId: null }));
const named = (id: string) => LIBRARY.find((x) => x.id === id)?.name ?? null;

/** What the owner's image prints (typed from the image by hand): name, note, sets, repetitions or time, then how the name stands against the library. */
const PRINTED: [string, [string, string, number, string, MatchClass, string | string[]][]][] = [
  ["Push", [
    ["Dumbbell Incline Press", "Upper Chest", 3, "10", "exact", "Dumbbell Incline Press"],
    ["Dumbbell/Machine Chest Bench Press", "Mid/Lower Chest", 3, "12", "ambiguous", ["Dumbbell Bench Press", "Machine Chest Press"]],
    ["High-to-Low Cable Crossovers", "Lower Chest Focus", 3, "15", "alias", "Cable Fly"],
    ["Dumbbell Shoulder Press", "Front Shoulders", 3, "10", "ambiguous", ["Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"]],
    ["Dumbbell Lateral Raises", "Side Shoulders", 3, "15", "exact", "Dumbbell Lateral Raise"],
    ["V-Bar Cable Pushdown", "Triceps", 3, "10", "alias", "Triceps Pushdown"],
    ["Crunches", "Upper Abs", 3, "20", "unrecognized", []],
  ]],
  ["Pull", [
    ["Lat Pulldowns", "Lats / Upper Back", 3, "12", "exact", "Lat Pulldown"],
    ["Seated Cable Rows", "Mid-Back / Rhomboids", 3, "12", "exact", "Seated Cable Row"],
    ["Shrugs (Barbell or Dumbbell)", "Upper Traps", 3, "12", "unrecognized", []],
    ["Face Pulls", "Rear Shoulders / Rotator Cuff", 3, "12", "exact", "Face Pull"],
    ["Hammer Curls", "Biceps Brachialis / Forearms", 3, "15", "exact", "Hammer Curl"],
    ["Incline Dumbbell Curls", "Biceps Long Head", 3, "15", "exact", "Incline Dumbbell Curl"],
    ["Leg Raises", "Lower Abs", 3, "15", "ambiguous", ["Hanging Leg Raise", "Lying Leg Raise"]],
  ]],
  ["Full Body", [
    ["Squats", "Quads / Glutes", 3, "8", "ambiguous", ["Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"]],
    ["Romanian Deadlift", "Hamstrings / Glutes / Lower Back", 3, "12", "exact", "Romanian Deadlift"],
    ["Leg Press", "Quads / Glutes", 3, "12", "exact", "Leg Press"],
    ["Leg Extension", "Quads", 3, "15", "exact", "Leg Extension"],
    ["Leg Curls", "Hamstrings", 3, "15", "ambiguous", ["Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl"]],
    ["Inner Thigh Machine", "Adductors", 3, "15", "alias", "Machine Hip Adduction"],
    ["Standing Calf Raises", "Upper Calf", 3, "15", "exact", "Standing Calf Raise"],
    ["Seated Calf Raises", "Lower Calf", 3, "20", "exact", "Seated Calf Raise"],
    ["Plank", "Core Stability", 3, "30s", "exact", "Plank"],
  ]],
];

/** The whole way the app goes from the route's answer to the review's rows. */
function review(result: TableReadResult) {
  const read = tablePlan(result);
  const draft = parseWorkoutText(read.text, { ocr: true, fallbackName: "IMG 0001" });
  const { unplaced } = applyDoubts(draft, read.doubts);
  return { read, draft, unplaced, days: draft.days.map((d) => ({ name: d.name, doubt: d.doubt, rows: d.exercises.map((e) => ({ e, row: toRow(e, LIBRARY, true) })) })) };
}
const reps = (r: { repsMin: string; repsMax: string }) => (r.repsMin === r.repsMax ? r.repsMin : `${r.repsMin}-${r.repsMax}`);

describe("the owner's three-table plan, from the recorded words of the real image, as the review gets it", () => {
  const got = review(readPlanTables(original.tables as RecordedTable[]));

  it("nothing is doubted, so the route answers with the text alone", () => {
    expect(got.read.doubts).toEqual([]);
    expect(got.unplaced).toEqual([]);
    expect(got.read.text).not.toMatch(/\[\?/);
  });

  it("three days, Push, Pull and Full Body, with 7, 7 and 9 exercises, and no day or row in doubt", () => {
    expect(got.days.map((d) => [d.name, d.rows.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
    expect(got.days.map((d) => d.doubt)).toEqual([undefined, undefined, undefined]);
    expect(got.days.flatMap((d) => d.rows).filter((x) => x.row.doubt)).toEqual([]);
    expect(got.draft.unparsed).toEqual([]);
    // No title is read from the tables: the program's name is only the file's, which is never offered or filled in.
    expect([got.draft.programName, got.draft.programNameRead]).toEqual(["IMG 0001", undefined]);
  });

  it("every exercise under its day, in the printed order, with its sets and repetitions as printed", () => {
    for (const [d, [, rows]] of PRINTED.entries()) {
      expect(got.days[d].rows.map((x) => x.row.name), PRINTED[d][0]).toEqual(rows.map(([name]) => name));
      for (const [i, [name, , sets, amount]] of rows.entries()) {
        const { row } = got.days[d].rows[i];
        expect(row.sets, name).toBe(String(sets));
        if (name !== "Plank") expect(reps(row), name).toBe(amount);
      }
    }
  });

  it("the plank's 30s is a time: its repetitions are empty, and the time is kept as written in the notes", () => {
    const { e, row } = got.days[2].rows[8];
    expect([row.name, row.sets, row.repsMin, row.repsMax]).toEqual(["Plank", "3", "", ""]);
    expect(e.notes).toEqual(["Reps as written: 30s", "Core Stability"]);
    expect(row.doubt).toBeUndefined();
  });

  it("the bracketed muscle note is the row's note, never part of the name that is matched", () => {
    for (const [d, [, rows]] of PRINTED.entries()) for (const [i, [name, note]] of rows.entries()) {
      const { e, row } = got.days[d].rows[i];
      expect(e.notes, name).toContain(note);
      expect(row.notes, name).toContain(note);
      expect(row.name, name).not.toContain(note);
    }
  });

  it("each of the 23 names stands against the library as it should: chosen, a choice, or not in the library", () => {
    const seen: string[] = [];
    for (const [d, [, rows]] of PRINTED.entries()) for (const [i, [name, , , , cls, what]] of rows.entries()) {
      const { row } = got.days[d].rows[i];
      expect(row.matchClass, name).toBe(cls);
      expect(row.unclear, name).toBe(false);
      if (cls === "exact" || cls === "alias") { expect(named(row.choice), name).toBe(what); expect(statusOf(row), name).toBe("matched"); }
      else { expect(row.choice, name).toBe(""); expect(row.chips.map((c) => c.name), name).toEqual(what); expect(statusOf(row), name).toBe("needs"); }
      seen.push(cls);
    }
    expect([seen.filter((c) => c === "exact").length, seen.filter((c) => c === "alias").length, seen.filter((c) => c === "ambiguous").length, seen.filter((c) => c === "unrecognized").length]).toEqual([13, 3, 5, 2]);
  });
});

describe("the same plan saved at half its size (recorded): what wasn't read is empty or to be confirmed, never a certain number", () => {
  const result = readPlanTables(halfSize.tables as RecordedTable[]);
  const got = review(result);

  it("three days and 23 rows, in the printed order", () => {
    expect(got.days.map((d) => [d.name, d.rows.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
  });

  it("no number is shown as certain unless it is the printed one; every empty one says why", () => {
    let empty = 0, toBeConfirmed = 0, certain = 0;
    for (const [d, [, rows]] of PRINTED.entries()) for (const [i, [name, , sets, amount]] of rows.entries()) {
      const { row } = got.days[d].rows[i];
      const cells: ["sets" | "reps", string, string][] = [["sets", row.sets, String(sets)], ["reps", row.repsMin === "" && row.repsMax === "" ? "" : reps(row), amount]];
      for (const [field, shown, printed] of cells) {
        const doubt = row.doubt?.[field];
        if (printed === "30s") { expect(shown, `${name}: a time is never repetitions`).toBe(""); continue; }
        if (shown === "") { empty++; expect(doubt?.state, `${name} ${field}: empty with its reason`).toBe("empty"); expect(doubt!.reason.length).toBeGreaterThan(3); }
        else if (doubt?.state === "confirm") { toBeConfirmed++; expect(toConfirm(row).map((c) => c.field)).toContain(field); }
        else { certain++; expect(shown, `${name} ${field}: shown as certain`).toBe(printed); }
      }
    }
    // The recorded half-size reading couldn't keep some of its cells: each of them reaches the review empty, with its reason.
    expect(empty).toBeGreaterThan(0);
    expect(empty + toBeConfirmed + certain).toBe(45);
    const unkept = result.days.flatMap((d) => d.exercises).reduce((k, e) => k + (e.sets === null ? 1 : 0) + (e.reps === null && e.duration === null ? 1 : 0), 0);
    expect(empty).toBe(unkept);
  });

  it("a name the reader wasn't sure of is never chosen for the person", () => {
    const unsure = got.days.flatMap((d) => d.rows).filter((x) => x.row.doubt?.name);
    expect(unsure.length).toBeGreaterThan(0);
    for (const { row } of unsure) expect([row.choice, row.matchedId], row.source).toEqual(["", null]);
  });
});

// --- One rule at a time ---------------------------------------------------------------------------------------------
const flag = (field: TableFlag["field"], kind: TableFlag["kind"], message: string, seen: string[] = []): TableFlag => ({ field, kind, seen, message });
const ex = (name: string, sets: number | null, amount: string | null, over: Partial<TableExercise> = {}): TableExercise => ({
  name, note: null, sets, reps: amount, duration: null, flags: [], sourceCells: { name, sets: String(sets ?? ""), reps: amount ?? "" }, confidence: { sets: 90, reps: 90 }, ...over,
});
const one = (exercises: TableExercise[], day: Partial<TableReadResult["days"][number]> = {}): TableReadResult => ({ days: [{ name: "Push", flags: [], exercises, unassigned: [], ...day }, { name: "Pull", flags: [], exercises: [ex("Lat Pulldowns", 3, "12")], unassigned: [] }] });

describe("what the table reading flags, as the review gets it", () => {
  it("sets the two readings disagree on: what one of them saw stays on the line, the field is empty, with the reason", () => {
    const got = review(one([ex("Leg Curls", null, "15", { note: "Hamstrings", flags: [flag("sets", "disagree", "read as \"3\" and as \"J\"", ["3", "J"])] })]));
    expect(got.read.text.split("\n").slice(0, 2)).toEqual(["[[day]] Push", "Leg Curls   3 x 15   (Hamstrings)   [?sets]"]);
    const { e, row } = got.days[0].rows[0];
    expect([row.name, row.sets, row.repsMin, row.repsMax, e.notes]).toEqual(["Leg Curls", "", "15", "15", ["Hamstrings"]]);
    expect(row.doubt).toEqual({ sets: { state: "empty", reason: "read as \"3\" and as \"J\"" } });
    expect(got.draft.unparsed).toEqual([]);
  });

  it("sets with nothing like a number seen are written “? x 15”: the row is kept, its sets empty, its repetitions as read", () => {
    const got = review(one([ex("Leg Curls", null, "15", { note: "Hamstrings", flags: [flag("sets", "unread", "nothing readable in this cell")] })]));
    expect(got.read.text.split("\n")[1]).toBe("Leg Curls   ? x 15   (Hamstrings)   [?sets]");
    const { e, row } = got.days[0].rows[0];
    expect([row.name, row.sets, row.repsMin, row.repsMax, e.notes]).toEqual(["Leg Curls", "", "15", "15", ["Hamstrings"]]);
    expect(row.doubt).toEqual({ sets: { state: "empty", reason: "nothing readable in this cell" } });
    expect([got.draft.unparsed, got.days[0].rows.length]).toEqual([[], 1]);
  });

  it("neither number read: both empty, each with its reason; repetitions not read: “3 sets”", () => {
    const both = review(one([ex("Leg Curls", null, null, { flags: [flag("sets", "unread", "nothing readable in this cell"), flag("reps", "not-a-number", "\"pa)\" isn't a number of repetitions", ["pa)"])] })])).days[0].rows[0].row;
    expect([both.sets, both.repsMin, both.repsMax, both.doubt?.sets?.state, both.doubt?.reps]).toEqual(["", "", "", "empty", { state: "empty", reason: "\"pa)\" isn't a number of repetitions" }]);
    const noReps = review(one([ex("Leg Curls", 3, null, { flags: [flag("reps", "disagree", "read as \"1%\" and as \"15\"", ["1%", "15"])] })]));
    expect(noReps.read.text.split("\n")[1]).toBe("Leg Curls   3 x 15   [?reps]");
    expect([noReps.days[0].rows[0].row.sets, noReps.days[0].rows[0].row.repsMin, noReps.days[0].rows[0].row.doubt]).toEqual(["3", "", { reps: { state: "empty", reason: "read as \"1%\" and as \"15\"" } }]);
  });

  it("a number kept but read unsurely, or only once, is shown and must be confirmed", () => {
    const row = review(one([ex("Leg Press", 3, "12", { flags: [flag("sets", "low-confidence", "read as \"3\" both times, but not clearly", ["3"]), flag("reps", "unchecked", "read once as \"12\", with nothing to compare it with", ["12"])] })])).days[0].rows[0].row;
    expect([row.sets, row.repsMin, row.repsMax]).toEqual(["3", "12", "12"]);
    expect(toConfirm(row)).toEqual([{ field: "sets", reason: "read as \"3\" both times, but not clearly" }, { field: "reps", reason: "read once as \"12\", with nothing to compare it with" }]);
  });

  it("a time is no doubt; read unsurely, it says so beside the empty repetitions", () => {
    const sure = review(one([ex("Plank", 3, null, { duration: "30s", flags: [flag("reps", "time", "\"30s\" is a time, not repetitions", ["30s"])] })]));
    expect(sure.read.doubts).toEqual([]);
    expect([sure.days[0].rows[0].row.repsMin, sure.days[0].rows[0].e.notes]).toEqual(["", ["Reps as written: 30s"]]);
    const unsure = review(one([ex("Plank", 3, null, { duration: "30s", flags: [flag("reps", "low-confidence", "read as \"30s\" both times, but not clearly", ["30s"]), flag("reps", "time", "\"30s\" is a time, not repetitions", ["30s"])] })])).days[0].rows[0].row;
    expect([unsure.repsMin, unsure.doubt]).toEqual(["", { reps: { state: "empty", reason: "a time, not repetitions; read as \"30s\" both times, but not clearly" } }]);
    // Sets not read beside a time: the time is still a time.
    const noSets = review(one([ex("Plank", null, null, { duration: "30s", flags: [flag("sets", "unread", "nothing readable in this cell"), flag("reps", "time", "\"30s\" is a time, not repetitions", ["30s"])] })])).days[0].rows[0];
    expect([noSets.row.sets, noSets.row.repsMin, noSets.e.notes, noSets.row.doubt]).toEqual(["", "", ["Reps as written: 30s"], { sets: { state: "empty", reason: "nothing readable in this cell" } }]);
  });

  it("an unsure word in the name leaves the exercise unchosen; one in the bracketed note alone doesn't", () => {
    const inName = review(one([ex("Leg Press", 3, "12", { note: "Quads / Glutes", flags: [flag("name", "unclear", "not read clearly: Press", ["Press"])] })])).days[0].rows[0].row;
    expect([inName.choice, inName.matchClass, inName.chips[0].name, inName.doubt?.name?.reason]).toEqual(["", "ambiguous", "Leg Press", "not read clearly: Press"]);
    const inNote = review(one([ex("Leg Press", 3, "12", { note: "Quads / Giutes", flags: [flag("name", "unclear", "not read clearly: Giutes)", ["Giutes)"])] })])).days[0].rows[0].row;
    expect([named(inNote.choice), inNote.matchClass, inNote.doubt]).toEqual(["Leg Press", "exact", undefined]);
    // A line that stands between two rows could belong to either: both stay unchosen.
    const edgy = review(one([ex("Leg Press", 3, "12", { flags: [flag("name", "unclear", "a line of this name stands close to the next row: check it against the image", ["Leg Press"])] })])).days[0].rows[0].row;
    expect(edgy.choice).toBe("");
  });

  it("a heading that wasn't read leaves the day's name empty with the reason; one read unclearly is to be confirmed", () => {
    const none = review(one([ex("Leg Press", 3, "12")], { name: "", flags: [flag("day", "unread", "no heading was read above this table")] }));
    expect(none.read.text.split("\n")[0]).toBe("Day 1:   [?day]");
    expect([none.days[0].name, none.days[0].doubt, none.days[0].rows.length, none.days[1].name]).toEqual(["", { name: "no heading was read above this table" }, 1, "Pull"]);
    // Read, but not clearly: the name is kept as read, and the person confirms the heading before saving.
    const unclear = review(one([ex("Leg Press", 3, "12")], { name: "Pvsh", flags: [flag("day", "unclear", "heading not read clearly: Pvsh", ["Pvsh"])] }));
    expect([unclear.days[0].name, unclear.days[0].doubt]).toEqual(["Pvsh", { boundary: "heading not read clearly: Pvsh" }]);
  });

  it("a bracket that names equipment or a choice is part of the name: “Bench Press (Dumbbell)” isn't the barbell one", () => {
    const got = review(one([ex("Bench Press", 3, "10", { note: "Dumbbell" }), ex("Shrugs", 3, "12", { note: "Barbell or Dumbbell" }), ex("Bench Press", 3, "8", { note: "Mid Chest" })]));
    expect(got.read.text.split("\n").slice(1, 4)).toEqual(["Bench Press (Dumbbell)   3 x 10", "Shrugs (Barbell or Dumbbell)   3 x 12", "Bench Press   3 x 8   (Mid Chest)"]);
    expect(got.days[0].rows.map((x) => [x.row.name, named(x.row.choice)])).toEqual([["Bench Press (Dumbbell)", "Dumbbell Bench Press"], ["Shrugs (Barbell or Dumbbell)", null], ["Bench Press", "Barbell Bench Press"]]);
  });

  it("text in a table that stands on no row is said, as a warning", () => {
    const got = review(one([ex("Leg Press", 3, "12")], { unassigned: ["Hack Squat", "|"] }));
    expect(got.unplaced).toEqual(["Some text in the table “Push” wasn't placed on a row: “Hack Squat”. Check that no exercise is missing from that day."]);
  });
});
