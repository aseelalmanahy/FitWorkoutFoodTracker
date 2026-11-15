// CR-0023 (W-4): the CONTRACT between the table reader's text (table-read.ts, renderPlanText) and the app's parser
// (parse.ts, parseWorkoutText with { ocr: true }) and review doubts (cross-read.ts, applyDoubts). The server sends
// text; the browser parses it. This pins what the reader relies on, so a change to the parser that would turn a table
// reading into a wrong draft fails here, by name. If this file fails after an edit to parse.ts or cross-read.ts, the
// parser changed a behaviour listed in docs/qa-evidence/CR-0023/after/impl-table-reader.md ("What the parser must do").
import { describe, expect, it } from "vitest";
import original from "./table-read.owner-original.fixture.json";
import { applyDoubts } from "./cross-read";
import { parseWorkoutText } from "./parse";
import { readPlanTables, renderPlanText, toReviewDoubts, type NumericRow, type RecordedTable, type TableWord } from "./table-read";

/** The reading's text through the parser, then its doubts onto the draft, as the browser does. */
function draftOf(tables: RecordedTable[]) {
  const result = readPlanTables(tables);
  const { text, doubts } = renderPlanText(result);
  const draft = parseWorkoutText(text, { ocr: true });
  const placed = applyDoubts(draft, toReviewDoubts(doubts));
  return { result, text, draft, placed };
}
const rows = (draft: ReturnType<typeof parseWorkoutText>) => draft.days.map((d) => [d.name, d.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax])]);

// A drawn table: text 20 px tall; the second reading repeats the first unless `again` says otherwise.
const H = 20;
const words = (text: string, x: number, y: number, conf = 95): TableWord[] => {
  const out: TableWord[] = [];
  for (const t of text.split(" ")) { out.push({ text: t, x0: x, y0: y, x1: x + t.length * 10, y1: y + H, conf }); x += (t.length + 1) * 10; }
  return out;
};
interface Row { name: string; sets?: string; reps?: string; again?: [string, string]; conf?: number }
function table(heading: string, list: Row[], at = 0): RecordedTable {
  const all: TableWord[] = [...(heading ? words(heading, 150, 10) : []), ...words("Exercise", 10, 60), ...words("Sets", 400, 60), ...words("Reps", 500, 60)];
  const numericRows: NumericRow[] = [];
  let y = 100;
  for (const r of list) {
    all.push(...words(r.name, 10, y));
    if (r.sets) all.push(...words(r.sets, 400, y, r.conf));
    if (r.reps) all.push(...words(r.reps, 500, y, r.conf));
    const [s, p] = r.again ?? [r.sets ?? "", r.reps ?? ""];
    numericRows.push({ y0: y, y1: y + H, words: [...(s ? words(s, 400, y, r.conf) : []), ...(p ? words(p, 500, y, r.conf) : [])] });
    y += 40;
  }
  return { region: { x0: at, y0: 0, x1: at + 600, y1: y }, width: 600, height: y, words: all, numericRows };
}

describe("the owner's three tables (recorded words of the real image), through the parser", () => {
  const { draft, placed, text } = draftOf(original.tables as RecordedTable[]);

  it("gives three days named as printed with 7, 7 and 9 exercises, and no text left over", () => {
    expect(draft.days.map((d) => [d.name, d.exercises.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
    expect(draft.unparsed).toEqual([]);
    expect(draft.warnings).toEqual([]);
    expect(placed.unplaced).toEqual([]);
  });

  it("gives every exercise its printed name, sets and repetitions, and its muscle note as a note", () => {
    expect(rows(draft)).toEqual([
      ["Push", [["Dumbbell Incline Press", 3, 10, 10], ["Dumbbell/Machine Chest Bench Press", 3, 12, 12], ["High-to-Low Cable Crossovers", 3, 15, 15], ["Dumbbell Shoulder Press", 3, 10, 10], ["Dumbbell Lateral Raises", 3, 15, 15], ["V-Bar Cable Pushdown", 3, 10, 10], ["Crunches", 3, 20, 20]]],
      ["Pull", [["Lat Pulldowns", 3, 12, 12], ["Seated Cable Rows", 3, 12, 12], ["Shrugs (Barbell or Dumbbell)", 3, 12, 12], ["Face Pulls", 3, 12, 12], ["Hammer Curls", 3, 15, 15], ["Incline Dumbbell Curls", 3, 15, 15], ["Leg Raises", 3, 15, 15]]],
      ["Full Body", [["Squats", 3, 8, 8], ["Romanian Deadlift", 3, 12, 12], ["Leg Press", 3, 12, 12], ["Leg Extension", 3, 15, 15], ["Leg Curls", 3, 15, 15], ["Inner Thigh Machine", 3, 15, 15], ["Standing Calf Raises", 3, 15, 15], ["Seated Calf Raises", 3, 20, 20], ["Plank", 3, null, null]]],
    ]);
    expect(draft.days[0].exercises[0].notes).toEqual(["Upper Chest"]);
    expect(draft.days[1].exercises[2].notes).toContain("Upper Traps");
    expect(draft.days[2].exercises[1].notes).toEqual(["Hamstrings / Glutes / Lower Back"]);
  });

  it("keeps the plank's 30s as written and its repetitions empty", () => {
    const plank = draft.days[2].exercises.at(-1)!;
    expect([plank.repsMin, plank.repsMax]).toEqual([null, null]);
    expect(plank.notes).toEqual(["Reps as written: 30s", "Core Stability"]);
    expect(text.split("\n").at(-1)).toBe("Plank   3 x 30s   (Core Stability)");
  });

  it("carries each row's and day's line, so a doubt can be put on it", () => {
    const lines = text.split("\n");
    for (const d of draft.days) {
      expect(lines[d.line!]).toBe(`[[day]] ${d.name}`);
      for (const e of d.exercises) expect(lines[e.line!].startsWith(e.name)).toBe(true);
    }
  });
});

describe("cells and headings that weren't read, through the parser", () => {
  it("a number the two readings disagree on is EMPTY in the draft, with the reader's own reason on its row", () => {
    const { draft, placed } = draftOf([
      table("Push", [{ name: "Bench Press", sets: "3", reps: "12", again: ["3", "2"] }, { name: "Fly", sets: "3", reps: "15", again: ["8", "15"] }, { name: "Dips", sets: "3", reps: "10" }]),
      table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700),
    ]);
    expect(rows(draft)).toEqual([["Push", [["Bench Press", 3, null, null], ["Fly", null, 15, 15], ["Dips", 3, 10, 10]]], ["Pull", [["Row", 4, 8, 8]]]]);
    const [bench, fly, dips] = draft.days[0].exercises;
    expect(bench.doubt).toEqual({ reps: { state: "empty", reason: 'read as "12" and as "2"' } });
    expect(fly.doubt).toEqual({ sets: { state: "empty", reason: 'read as "3" and as "8"' } });
    expect(dips.doubt).toBeUndefined();
    expect(placed.unplaced).toEqual([]);
  });

  it("repetitions that weren't read at all leave the sets, and the field empty with its reason", () => {
    const { draft } = draftOf([table("Push", [{ name: "Bench Press", sets: "3" }, { name: "Dips", sets: "3", reps: "10" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    expect(rows(draft)[0]).toEqual(["Push", [["Bench Press", 3, null, null], ["Dips", 3, 10, 10]]]);
    expect(draft.days[0].exercises[0].doubt).toEqual({ reps: { state: "empty", reason: "nothing readable in this cell" } });
  });

  it("a number read unclearly is shown, and must be confirmed", () => {
    const { draft } = draftOf([table("Push", [{ name: "Bench Press", sets: "3", reps: "10", conf: 40 }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    const bench = draft.days[0].exercises[0];
    expect([bench.sets, bench.repsMin]).toEqual([3, 10]);
    expect(bench.doubt).toEqual({ sets: { state: "confirm", reason: 'read as "3" both times, but not clearly' }, reps: { state: "confirm", reason: 'read as "10" both times, but not clearly' } });
  });

  it("a table with no heading read is a day with NO name and the reason, never a made-up one", () => {
    const { draft, placed } = draftOf([table("Push", [{ name: "Bench Press", sets: "3", reps: "10" }]), table("", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    expect(draft.days.map((d) => [d.name, d.exercises.length])).toEqual([["Push", 1], ["", 1]]);
    expect(draft.days[1].doubt).toEqual({ name: "no heading was read above this table" });
    expect(placed.unplaced).toEqual([]);
  });

  it("a heading the parser's own day words don't know is still a day (any words, any length)", () => {
    const { draft } = draftOf([table("Upper A", [{ name: "Bench Press", sets: "3", reps: "10" }]), table("Chest and Triceps Strength Hypertrophy Block Two", [{ name: "Fly", sets: "3", reps: "12" }], 700)]);
    expect(draft.days.map((d) => d.name)).toEqual(["Upper A", "Chest and Triceps Strength Hypertrophy Block Two"]);
  });

  it("sets not read with nothing like a number seen: the row is kept, its sets empty with the reason, its repetitions as printed", () => {
    // Written "Bench Press   ? x 15   [?sets]". (The parser learnt the "? x" form on 2026-11-11; before that the line
    // was listed with the text it couldn't read. Either way no number may ever stand in for the unread one.)
    const { draft, text } = draftOf([table("Push", [{ name: "Bench Press", sets: "J", reps: "15", again: ["", "15"] }, { name: "Dips", sets: "3", reps: "10" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    expect(text.split("\n")[1]).toBe("Bench Press   ? x 15   [?sets]");
    const bench = draft.days[0].exercises[0];
    expect([bench.name, bench.sets, bench.repsMin, bench.repsMax]).toEqual(["Bench Press", null, 15, 15]);
    expect(bench.doubt?.sets).toEqual({ state: "empty", reason: 'read as "J" and as nothing' });
    expect(draft.days[0].exercises.at(-1)!.name).toBe("Dips"); // the rows after it are untouched
    expect(draft.unparsed).toEqual([]);
  });

  it("neither number read: the row is kept with both fields empty", () => {
    const { draft, text } = draftOf([table("Push", [{ name: "Bench Press" }, { name: "Dips", sets: "3", reps: "10" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    expect(text.split("\n")[1]).toBe("Bench Press   ? x ?   [?sets]   [?reps]");
    expect(rows(draft)[0]).toEqual(["Push", [["Bench Press", null, null, null], ["Dips", 3, 10, 10]]]);
  });
});

describe("what the parser would misread, and how the text avoids it", () => {
  it("a time is never repetitions, whatever its unit", () => {
    const { draft } = draftOf([
      table("Core", [{ name: "Plank", sets: "3", reps: "30s" }, { name: "Wall Sit", sets: "2", reps: "1:30" }, { name: "Carry", sets: "3", reps: "2 m" }, { name: "Hang", sets: "3", reps: "45 sec" }, { name: "Hold", sets: "3", reps: "1 minute" }]),
      table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700),
    ]);
    expect(draft.days[0].exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax])).toEqual([["Plank", 3, null, null], ["Wall Sit", 2, null, null], ["Carry", 3, null, null], ["Hang", 3, null, null], ["Hold", 3, null, null]]);
    expect(draft.days[0].exercises.map((e) => e.notes)).toEqual([["Reps as written: 30s"], ["time as written: 1:30"], ["time as written: 2 m"], ["Reps as written: 45 sec"], ["time as written: 1 minute"]]);
    expect(draft.days[0].exercises.every((e) => e.restSeconds === null && e.weight === null)).toBe(true);
  });

  it("a name that holds its own 'N x M' never lends those numbers to the row: both fields are empty, with the table's numbers in the reason", () => {
    const { draft } = draftOf([table("Legs", [{ name: "5x5 Squat", sets: "3", reps: "8" }, { name: "Lunge", sets: "3", reps: "10" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    const squat = draft.days[0].exercises[0];
    expect([squat.sets, squat.repsMin, squat.repsMax]).toEqual([null, null, null]);
    expect(squat.doubt?.sets).toEqual({ state: "empty", reason: "left empty, as the name itself holds numbers the import would take for sets (the table says 3 x 8)" });
    expect(squat.doubt?.name?.reason).toContain('the name is printed as "5x5 Squat"');
    expect(draft.days[0].exercises[1]).toMatchObject({ name: "Lunge", sets: 3, repsMin: 10 });
  });

  it("a name printed with a number first is flagged: the parser leaves the number out of it", () => {
    const { draft } = draftOf([table("Arms", [{ name: "21s Curl", sets: "3", reps: "7" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    const curl = draft.days[0].exercises[0];
    expect([curl.sets, curl.repsMin]).toEqual([3, 7]);
    expect(curl.doubt?.name?.reason).toBe('the name is printed as "21s Curl": check it, as the import leaves out what a name starts with before its first letter');
  });

  it("numbers inside a note never replace the row's own", () => {
    const { draft } = draftOf([table("Arms", [{ name: "Curl (8-12 reps last set)", sets: "3", reps: "15" }, { name: "Tempo Squat (3 sec pause)", sets: "4", reps: "6" }]), table("Pull", [{ name: "Row", sets: "4", reps: "8" }], 700)]);
    expect(draft.days[0].exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax, e.notes])).toEqual([["Curl", 3, 15, 15, ["8-12 reps last set"]], ["Tempo Squat", 4, 6, 6, ["3 sec pause"]]]);
  });
});
