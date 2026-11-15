// CR-0023 (W-4): the table reader's pure half. The first part replays what the recognizer really read from the
// owner's three-table screenshot (recorded words, boxes and confidences: table-read.owner-*.fixture.json, made by
// docs/qa-evidence/CR-0023/scripts/table-reader-record.cr23.test.ts). The second part uses small drawn tables, one
// rule at a time.
import { describe, expect, it } from "vitest";
import original from "./table-read.owner-original.fixture.json";
import halfSize from "./table-read.owner-half-size.fixture.json";
import {
  editDistance, findHeader, headerKind, readPlanTables, readTable, renderPlanText, splitNote, toReviewDoubts,
  type InkBand, type NumericRow, type RecordedTable, type TableDay, type TableWord,
} from "./table-read";

// --- What the owner's image prints (typed from the image by hand) ---------------------------------------------------
const PRINTED: [string, [string, string, number, string][]][] = [
  ["Push", [
    ["Dumbbell Incline Press", "Upper Chest", 3, "10"], ["Dumbbell/Machine Chest Bench Press", "Mid/Lower Chest", 3, "12"],
    ["High-to-Low Cable Crossovers", "Lower Chest Focus", 3, "15"], ["Dumbbell Shoulder Press", "Front Shoulders", 3, "10"],
    ["Dumbbell Lateral Raises", "Side Shoulders", 3, "15"], ["V-Bar Cable Pushdown", "Triceps", 3, "10"], ["Crunches", "Upper Abs", 3, "20"],
  ]],
  ["Pull", [
    ["Lat Pulldowns", "Lats / Upper Back", 3, "12"], ["Seated Cable Rows", "Mid-Back / Rhomboids", 3, "12"],
    ["Shrugs (Barbell or Dumbbell)", "Upper Traps", 3, "12"], ["Face Pulls", "Rear Shoulders / Rotator Cuff", 3, "12"],
    ["Hammer Curls", "Biceps Brachialis / Forearms", 3, "15"], ["Incline Dumbbell Curls", "Biceps Long Head", 3, "15"], ["Leg Raises", "Lower Abs", 3, "15"],
  ]],
  ["Full Body", [
    ["Squats", "Quads / Glutes", 3, "8"], ["Romanian Deadlift", "Hamstrings / Glutes / Lower Back", 3, "12"], ["Leg Press", "Quads / Glutes", 3, "12"],
    ["Leg Extension", "Quads", 3, "15"], ["Leg Curls", "Hamstrings", 3, "15"], ["Inner Thigh Machine", "Adductors", 3, "15"],
    ["Standing Calf Raises", "Upper Calf", 3, "15"], ["Seated Calf Raises", "Lower Calf", 3, "20"], ["Plank", "Core Stability", 3, "30s"],
  ]],
];

describe("the owner's three tables, from the recorded words of the real image", () => {
  const result = readPlanTables(original.tables as RecordedTable[]);

  it("three days, named as printed, in the printed order", () => {
    expect(result.declined).toBeUndefined();
    expect(result.days.map((d) => [d.name, d.exercises.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
    expect(result.days.flatMap((d) => d.flags)).toEqual([]);
  });

  it("every exercise under its day, in order: name, note, sets and repetitions as printed", () => {
    for (const [d, [, rows]] of PRINTED.entries()) {
      expect(result.days[d].exercises.map((e) => [e.name, e.note, e.sets, e.reps ?? e.duration])).toEqual(rows);
    }
  });

  it("the plank's 30s is a time: kept as written, never repetitions", () => {
    const plank = result.days[2].exercises.at(-1)!;
    expect(plank).toMatchObject({ name: "Plank", sets: 3, reps: null, duration: "30s" });
    expect(plank.flags.map((f) => `${f.field}:${f.kind}`)).toEqual(["reps:time"]);
  });

  it("no number is empty, none disagrees between the two readings, and no text is left over", () => {
    const flags = result.days.flatMap((d) => d.exercises.flatMap((e) => e.flags)).filter((f) => f.field !== "name" && f.kind !== "time" && f.kind !== "low-confidence");
    expect(flags).toEqual([]);
    expect(result.days.flatMap((d) => d.unassigned)).toEqual([]);
  });

  it("is written as the lines the app's parser reads from an image", () => {
    const { text, doubts } = renderPlanText(result);
    const lines = text.split("\n");
    expect(lines[0]).toBe("[[day]] Push");
    expect(lines[1]).toBe("Dumbbell Incline Press   3 x 10   (Upper Chest)");
    expect(lines).toContain("Shrugs (Barbell or Dumbbell)   3 x 12   (Upper Traps)");
    expect(lines.at(-1)).toBe("Plank   3 x 30s   (Core Stability)");
    expect(lines.filter((l) => l.startsWith("[[day]]"))).toEqual(["[[day]] Push", "[[day]] Pull", "[[day]] Full Body"]);
    expect(lines.filter((l) => /\[\?/.test(l))).toEqual([]); // nothing marked unread
    // The only doubts on a clean reading: the time, and numbers the recognizer itself was unsure of.
    expect(doubts.filter((d) => d.kind !== "low-confidence" && d.field !== "name")).toEqual([expect.objectContaining({ line: lines.length - 1, field: "reps", kind: "time", seen: ["30s"] })]);
  });
});

describe("the same image at half size (a SYNTHETIC rendition: text about 4 px tall), from its recorded words", () => {
  const result = readPlanTables(halfSize.tables as RecordedTable[]);
  const cells = result.days.flatMap((d, i) => d.exercises.flatMap((e, j) => [
    { printed: String(PRINTED[i][1][j]?.[2]), shown: e.sets === null ? null : String(e.sets), flags: e.flags.filter((f) => f.field === "sets") },
    { printed: PRINTED[i][1][j]?.[3], shown: e.reps ?? e.duration, flags: e.flags.filter((f) => f.field === "reps" && f.kind !== "time") },
  ]));

  it("still three days with the printed number of rows each: the rows come from the pixels, not from the words", () => {
    expect(result.days.map((d) => [d.name, d.exercises.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
  });

  it("no number is shown that isn't the printed one", () => {
    expect(cells.filter((c) => c.shown !== null && c.shown !== c.printed)).toEqual([]);
  });

  it("every number it could not keep is empty and says what each reading saw", () => {
    const empty = cells.filter((c) => c.shown === null);
    expect(empty.length).toBeGreaterThan(0);
    for (const c of empty) {
      expect(c.flags.length).toBeGreaterThan(0);
      expect(["unread", "disagree", "not-a-number"]).toContain(c.flags[0].kind);
    }
  });
});

// --- Drawn tables: one rule at a time -------------------------------------------------------------------------------
// Text 20 px tall, 10 px a letter. A name's lines are 26 px apart; its numbers stand level with the middle of the name.
const H = 20;
const words = (text: string, x: number, y: number, conf = 95): TableWord[] => {
  const out: TableWord[] = [];
  for (const t of text.split(" ")) { out.push({ text: t, x0: x, y0: y, x1: x + t.length * 10, y1: y + H, conf }); x += (t.length + 1) * 10; }
  return out;
};
interface Row { name: string[]; sets?: string; reps?: string; again?: [string, string] | null; conf?: number; band?: boolean }
function table(rows: Row[], { heading = "Push", header = [["Exercise Name", 10], ["Sets", 400], ["Reps", 500]] as [string, number][], at = 0, second = true } = {}): RecordedTable {
  const all: TableWord[] = [...words(heading, 150, 10), ...header.flatMap(([t, x]) => words(t, x, 60))];
  const numericRows: NumericRow[] = [];
  let y = 100;
  for (const r of rows) {
    const height = r.name.length * 26 + 14, mid = y + height / 2 - H / 2;
    r.name.forEach((l, i) => all.push(...words(l, 10, y + 7 + i * 26)));
    if (r.sets) all.push(...words(r.sets, 400, mid, r.conf));
    if (r.reps) all.push(...words(r.reps, 500, mid, r.conf));
    const again = r.again === undefined ? [r.sets ?? "", r.reps ?? ""] : r.again;
    if (r.band !== false) numericRows.push({ y0: mid, y1: mid + H, words: again ? [...(again[0] ? words(again[0], 400, mid, r.conf) : []), ...(again[1] ? words(again[1], 500, mid, r.conf) : [])] : [] });
    y += height;
  }
  return { region: { x0: at, y0: 0, x1: at + 600, y1: y }, width: 600, height: y, words: all, ...(second ? { numericRows } : {}) };
}
const day = (t: RecordedTable) => { const d = readTable(t); if ("declined" in d) throw new Error(d.declined); return d; };
const flagsOf = (d: TableDay, i = 0) => d.exercises[i].flags.map((f) => `${f.field}:${f.kind}`);

describe("the header row", () => {
  it("accepts a misspelt or misread heading by edit distance, not by a list", () => {
    expect(editDistance("raps", "reps")).toBe(1);
    expect(["Sets", "SETS", "Set", "Sots", "5ets"].map(headerKind)).toEqual(["sets", "sets", "sets", "sets", "sets"]);
    expect(["Reps", "Raps", "REPS", "Rep", "Repetitions", "Repititions", "Reps."].map(headerKind)).toEqual(["reps", "reps", "reps", "reps", "reps", "reps", "reps"]);
    expect(["Rest", "Name", "Exercise", "Weight", "Se", "Tempo", "Notes"].map(headerKind)).toEqual([null, null, null, null, null, null, null]);
  });

  it("gives the two number columns, whichever comes first", () => {
    const h = findHeader(table([{ name: ["Squat"], sets: "3", reps: "8" }]).words);
    expect(h).toMatchObject({ left: "sets", y0: 60, y1: 80 });
    if ("declined" in h) throw new Error(h.declined);
    expect(h.numericLeft).toBeGreaterThan(150); // right of "Exercise Name"
    expect(h.numericLeft).toBeLessThan(400);
    expect(h.split).toBeGreaterThan(440);
    expect(h.split).toBeLessThan(500);
    const swapped = day(table([{ name: ["Squat"], sets: "8", reps: "3" }], { header: [["Exercise", 10], ["Reps", 400], ["Sets", 500]] }));
    expect(swapped.exercises[0]).toMatchObject({ sets: 3, reps: "8" });
  });

  it.each([
    ["no header", [["Exercise", 10], ["Amount", 400]], "no header row with sets and repetitions"],
    ["one combined column", [["Exercise", 10], ["Sets", 400], ["&", 450], ["Reps", 470]], "sets and repetitions are one combined column"],
    ["a further column", [["Exercise", 10], ["Sets", 400], ["Reps", 500], ["Rest", 580]], "a column after sets and repetitions isn't read here"],
    ["a day column beside the names", [["Day", 10], ["Exercise", 200], ["Sets", 400], ["Reps", 500]], "more than one text column before the numbers"],
  ] as [string, [string, number][], string][])("declines %s", (_, header, why) => {
    expect(readTable(table([{ name: ["Squat"], sets: "3", reps: "8" }, { name: ["Lunge"], sets: "3", reps: "10" }], { header }))).toEqual({ declined: why });
  });

  it("declines two header rows in one image (tables stacked in one column)", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }]);
    t.words.push(...words("Exercise Name", 10, 400), ...words("Sets", 400, 400), ...words("Reps", 500, 400));
    expect(readTable(t)).toEqual({ declined: "more than one header row in one table" });
  });
});

describe("rows, names and numbers", () => {
  it("joins a name wrapped over two or three lines, and keeps its bracketed note apart", () => {
    const d = day(table([
      { name: ["Dumbbell Incline Press (Upper", "Chest)"], sets: "3", reps: "10" },
      { name: ["Romanian Deadlift (Hamstrings /", "Glutes /", "Lower Back)"], sets: "4", reps: "8-12" },
      { name: ["Crunches"], sets: "3", reps: "20" },
    ]));
    expect(d.name).toBe("Push");
    expect(d.exercises.map((e) => [e.name, e.note, e.sets, e.reps])).toEqual([
      ["Dumbbell Incline Press", "Upper Chest", 3, "10"],
      ["Romanian Deadlift", "Hamstrings / Glutes / Lower Back", 4, "8-12"],
      ["Crunches", null, 3, "20"],
    ]);
    expect(d.exercises.flatMap((e) => e.flags)).toEqual([]);
  });

  it("splits only a trailing bracket off a name", () => {
    expect(splitNote("Shrugs (Barbell or Dumbbell) (Upper Traps)")).toEqual({ name: "Shrugs (Barbell or Dumbbell)", note: "Upper Traps" });
    expect(splitNote("Leg Press (Quads / Glutes")).toEqual({ name: "Leg Press", note: "Quads / Glutes" }); // the closing bracket wasn't read
    expect(splitNote("Squats")).toEqual({ name: "Squats", note: null });
    expect(splitNote("Pull (wide) Ups")).toEqual({ name: "Pull (wide) Ups", note: null });
    expect(splitNote("Plank {Core Stability)")).toEqual({ name: "Plank", note: "Core Stability" }); // a round bracket read as a curly one
  });

  it("keeps a number only when both readings agree; otherwise the cell is empty and says what each saw", () => {
    const d = day(table([
      { name: ["Bench Press"], sets: "3", reps: "12", again: ["3", "2"] },
      { name: ["Lat Pulldown"], sets: "3", reps: "15", again: ["", "15"] },
    ]));
    expect(d.exercises[0]).toMatchObject({ sets: 3, reps: null, duration: null, sourceCells: { sets: "3", reps: "12 | 2" } });
    expect(d.exercises[0].flags).toEqual([{ field: "reps", kind: "disagree", seen: ["12", "2"], message: 'read as "12" and as "2"' }]);
    expect(d.exercises[1]).toMatchObject({ sets: null, reps: "15" });
    expect(d.exercises[1].flags).toEqual([{ field: "sets", kind: "disagree", seen: ["3", ""], message: 'read as "3" and as nothing' }]);
  });

  it("a row the pixels show but neither reading could read is an exercise with empty, flagged cells: never dropped, never merged", () => {
    const d = day(table([
      { name: ["Leg Extension"], sets: "3", reps: "15" },
      { name: ["Leg Curls"], again: null },
      { name: ["Plank"], sets: "3", reps: "30s" },
    ]));
    expect(d.exercises.map((e) => e.name)).toEqual(["Leg Extension", "Leg Curls", "Plank"]);
    expect(d.exercises[1]).toMatchObject({ sets: null, reps: null });
    expect(flagsOf(d, 1)).toEqual(["sets:unread", "reps:unread"]);
  });

  it("never turns a time into repetitions, and never a word or an impossible count into a number", () => {
    const d = day(table([
      { name: ["Plank"], sets: "3", reps: "30s" },
      { name: ["Wall Sit"], sets: "2", reps: "1:30" },
      { name: ["Farmer Carry"], sets: "3", reps: "45 sec" },
      { name: ["Push Ups"], sets: "3", reps: "AMRAP" },
      { name: ["Squat"], sets: "33", reps: "8" },
      { name: ["Curl"], sets: "3", reps: "150" },
      { name: ["Row"], sets: "3", reps: "12-8" },
    ]));
    expect(d.exercises.map((e) => [e.sets, e.reps, e.duration])).toEqual([[3, null, "30s"], [2, null, "1:30"], [3, null, "45 sec"], [3, null, null], [null, "8", null], [3, null, null], [3, null, null]]);
    expect(d.exercises.map((_, i) => flagsOf(d, i))).toEqual([["reps:time"], ["reps:time"], ["reps:time"], ["reps:not-a-number"], ["sets:not-a-number"], ["reps:not-a-number"], ["reps:not-a-number"]]);
  });

  it("flags a number both readings agree on when the recognizer itself was unsure, and one that was read only once", () => {
    const unsure = day(table([{ name: ["Squat"], sets: "3", reps: "8", conf: 40 }]));
    expect(unsure.exercises[0]).toMatchObject({ sets: 3, reps: "8", confidence: { sets: 40, reps: 40 } });
    expect(flagsOf(unsure)).toEqual(["sets:low-confidence", "reps:low-confidence"]);
    const once = day(table([{ name: ["Squat"], sets: "3", reps: "8" }], { second: false }));
    expect(once.exercises[0]).toMatchObject({ sets: 3, reps: "8" });
    expect(flagsOf(once)).toEqual(["sets:unchecked", "reps:unchecked"]);
  });

  it("ignores a drawn rule read as a mark, and keeps text under the last row out of the names", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }, { name: ["Lunge"], sets: "3", reps: "10" }]);
    t.words.push({ text: "|", x0: 380, y0: 100, x1: 384, y1: 180, conf: 60 }, ...words("Rest 60 seconds between sets", 10, t.height + 60));
    const d = day(t);
    expect(d.exercises.map((e) => [e.name, e.sets, e.reps])).toEqual([["Squat", 3, "8"], ["Lunge", 3, "10"]]);
    expect(d.unassigned).toEqual(["Rest 60 seconds between sets"]);
  });

  it("says so when no heading was read above the table", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }]);
    t.words = t.words.filter((w) => w.text !== "Push");
    const d = day(t);
    expect(d.name).toBe("");
    expect(d.flags).toEqual([{ field: "day", kind: "unread", seen: [], message: "no heading was read above this table" }]);
  });

  // What the pixels show in the name column, as plan-layout.ts records it: one band per printed line.
  const ink = (...lines: [number, number, number][]): InkBand[] => lines.map(([y, x0, x1]) => ({ y0: y, y1: y + H, runs: [[x0, x1]] }));

  it("says so when a line of a name is printed but the recognizer gave nothing for it: the half name is never silent", () => {
    // "Walking Lunges (Quads /" over "Glutes)": the recognizer dropped the first line.
    const t = table([{ name: ["Back Squat"], sets: "5", reps: "5" }, { name: ["Walking Lunges (Quads /", "Glutes)"], sets: "3", reps: "12" }]);
    const first = t.words.find((w) => w.text === "Walking")!;
    t.words = t.words.filter((w) => w.y0 !== first.y0 || w.x0 >= 400);
    t.nameInk = ink([107, 10, 110], [first.y0, 10, 240], [first.y0 + 26, 10, 80]);
    const d = day(t);
    expect(d.exercises.map((e) => e.name)).toEqual(["Back Squat", "Glutes)"]);
    expect(d.exercises[0].flags).toEqual([]);
    expect(d.exercises[1].flags).toEqual([{ field: "name", kind: "unclear", seen: ["Glutes)"], message: "a line of this name is printed, 0 read: check it against the image" }]);
    // The doubt is "seen" as the name itself, never as the bracketed note: it is the name's.
    const noted = table([{ name: ["Leg Press (Quads /", "Glutes)"], sets: "3", reps: "12" }]);
    noted.words = noted.words.filter((w) => w.text !== "Glutes)");
    noted.nameInk = ink([107, 10, 190], [133, 10, 80]);
    expect(day(noted).exercises[0].flags.map((f) => f.seen)).toEqual([["Leg Press"]]);
  });

  it("says so when a word of a name is printed but wasn't read, and when two touching lines came back as one", () => {
    const t = table([{ name: ["Romanian Deadlift"], sets: "3", reps: "12" }, { name: ["Leg Press (Quads /", "Glutes)"], sets: "3", reps: "12" }]);
    t.words = t.words.filter((w) => w.text !== "Deadlift" && w.text !== "Glutes)");
    const press = t.words.find((w) => w.text === "Leg")!;
    // The second name's two lines touch (a tail meets a capital): one band of ink, 46 px tall.
    t.nameInk = [...ink([107, 10, 180]), { y0: press.y0, y1: press.y0 + 46, runs: [[10, 190]] }];
    const d = day(t);
    expect(d.exercises.map((e) => [e.name, e.flags.map((f) => f.message)])).toEqual([
      ["Romanian", ["part of this name is printed but wasn't read: check it against the image"]],
      ["Leg Press", ["2 lines of this name are printed, 1 read: check it against the image"]],
    ]);
  });

  it("declines the table when a row's name is printed but none of it was read: a row of the plan would be missing", () => {
    const t = table([{ name: ["Back Squat"], sets: "5", reps: "5" }, { name: ["Seated Leg Curl"], sets: "3", reps: "10" }]);
    t.words = t.words.filter((w) => !["Seated", "Leg", "Curl"].includes(w.text));
    t.nameInk = ink([107, 10, 110], [147, 10, 160]);
    expect(readTable(t)).toEqual({ declined: "the name of a row is printed but wasn't read" });
    // Without the pixels' evidence nothing says a name was printed there: the numbers alone are kept apart, as before.
    delete t.nameInk;
    expect(day(t).exercises.map((e) => e.name)).toEqual(["Back Squat"]);
    expect(day(t).unassigned).toEqual(["3 10"]);
  });

  it("flags a name whose second reading differs in a letter, shows it as first read, and gives the other reading", () => {
    const t = table([{ name: ["Hammer Curls (Biceps)"], sets: "3", reps: "15" }, { name: ["Leg Raises"], sets: "3", reps: "15" }]);
    t.nameRows = [
      { y0: 80, y1: 140, words: words("Hammer Curis (Biceps)", 10, 107) },
      { y0: 140, y1: 200, words: words("Leg  Raises.", 10, 147) }, // spacing and a full stop are not a difference
    ];
    const d = day(t);
    expect(d.exercises.map((e) => [e.name, e.note, e.flags.map((f) => `${f.field}:${f.kind}`)])).toEqual([["Hammer Curls", "Biceps", ["name:disagree"]], ["Leg Raises", null, []]]);
    // When only the bracketed note differs, the doubt is the note's: seen with its brackets, and not a disagreement about the name.
    const noted = table([{ name: ["Standing Calf Raises (Upper Calf)"], sets: "3", reps: "15" }]);
    noted.nameRows = [{ y0: 80, y1: 140, words: words("Standing Calf Raises (Upper Call)", 10, 107) }];
    expect(day(noted).exercises[0].flags).toEqual([{ field: "name", kind: "unclear", seen: ["(Upper Calf)", "(Upper Call)"], message: 'its note was read as "Upper Calf" and as "Upper Call"' }]);
    expect(d.exercises[0].flags[0]).toMatchObject({ seen: ["Hammer Curls (Biceps)", "Hammer Curis (Biceps)"], message: 'read as "Hammer Curls (Biceps)" and as "Hammer Curis (Biceps)"' });
    const { doubts } = renderPlanText({ days: [d] });
    expect(toReviewDoubts(doubts)).toEqual([{ line: 1, field: "name", state: "confirm", reason: 'read as "Hammer Curls (Biceps)" and as "Hammer Curis (Biceps)"', other: "Hammer Curis (Biceps)" }]);
  });

  it("flags a heading read only in part", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }], { heading: "Full Body" });
    t.words = t.words.filter((w) => w.text !== "Body");
    t.headingInk = [{ y0: 10, y1: 30, runs: [[150, 240]] }];
    const d = day(t);
    expect(d.name).toBe("Full");
    expect(d.flags).toEqual([{ field: "day", kind: "unclear", seen: ["Full"], message: "part of the heading is printed but wasn't read: check it against the image" }]);
    t.headingInk = [{ y0: 10, y1: 30, runs: [[150, 190]] }]; // the ink is all under the word that was read
    expect(day(t).flags).toEqual([]);
  });

  it("declines a table whose sets column doesn't hold counts (a layout it misreads)", () => {
    expect(readTable(table([{ name: ["Squat"], sets: "3x8", reps: "" }, { name: ["Lunge"], sets: "3x10", reps: "" }]))).toEqual({ declined: "the sets column doesn't hold counts" });
  });
});

describe("the page", () => {
  const push = () => table([{ name: ["Bench Press"], sets: "3", reps: "10" }], { heading: "Push", at: 0 });
  const pull = () => table([{ name: ["Barbell Row"], sets: "3", reps: "12" }], { heading: "Pull", at: 700 });

  it("orders the days left to right, whatever order the tables arrive in", () => {
    expect(readPlanTables([pull(), push()]).days.map((d) => d.name)).toEqual(["Push", "Pull"]);
  });

  it("puts a second row of tables after the first", () => {
    const legs = table([{ name: ["Squat"], sets: "5", reps: "5" }], { heading: "Legs", at: 0 });
    legs.region = { x0: 0, y0: 900, x1: 600, y1: 1100 };
    expect(readPlanTables([legs, pull(), push()]).days.map((d) => d.name)).toEqual(["Push", "Pull", "Legs"]);
  });

  it("takes the text nearest above the header as the heading: a title further up is the page's, a second line right above is the heading's", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }], { heading: "Lower B" }); // the heading stands at y 10 to 30
    t.words.push(...words("Strength Block Weeks 1 to 4", 10, -60)); // a title, well above it
    expect(day(t).name).toBe("Lower B");
    const two = table([{ name: ["Squat"], sets: "3", reps: "8" }], { heading: "and Core" });
    two.words.push(...words("Legs, Glutes", 150, -16)); // the heading's own first line, 6 px above its second
    expect(day(two).name).toBe("Legs, Glutes and Core");
  });

  it("passes over marks it doesn't believe between a heading and the header row, and flags the day", () => {
    const t = table([{ name: ["Squat"], sets: "3", reps: "8" }], { heading: "Lower B" });
    t.words.push(...words("EE E____", 100, 36, 10)); // read with confidence 10, right above the header row
    const d = day(t);
    expect(d.name).toBe("Lower B");
    expect(d.flags.map((f) => [f.kind, f.seen])).toEqual([["unclear", ["EE", "E____"]]]);
    // A heading that is itself read badly, with nothing better above it, is still shown, flagged.
    const poor = table([{ name: ["Squat"], sets: "3", reps: "8" }], { heading: "Lowor" });
    poor.words.find((w) => w.text === "Lowor")!.conf = 20;
    expect([day(poor).name, day(poor).flags.map((f) => f.kind)]).toEqual(["Lowor", ["unclear"]]);
  });

  it("declines one table alone: the usual reading does that as well", () => {
    expect(readPlanTables([push()])).toEqual({ days: [], declined: "fewer than two tables" });
  });

  it("declines when a table beside the others has no header it understands, rather than drop a day", () => {
    const broken = table([{ name: ["Squat"], sets: "5", reps: "5" }], { heading: "Legs", at: 1400, header: [["Exercise", 10], ["Amount", 400]] });
    expect(readPlanTables([push(), pull(), broken])).toEqual({ days: [], declined: "a table beside the others wasn't understood (no header row with sets and repetitions)" });
  });

  it("ignores a region that isn't a table and isn't the size of one (a title bar)", () => {
    const title: RecordedTable = { region: { x0: 0, y0: -200, x1: 1300, y1: -150 }, width: 1300, height: 50, words: words("Workout Program 2026", 400, 10) };
    expect(readPlanTables([title, push(), pull()]).days.map((d) => d.name)).toEqual(["Push", "Pull"]);
  });
});

describe("as text", () => {
  it("writes an unread cell so that nothing stands in for it", () => {
    const d = readPlanTables([
      table([{ name: ["Bench Press (Chest)"], sets: "3", reps: "12", again: ["3", "2"] }, { name: ["Fly"], sets: "3", reps: "15", again: ["8", "15"] }, { name: ["Dips"], again: null }], { heading: "Push" }),
      table([{ name: ["Plank"], sets: "3", reps: "30s" }], { heading: "", at: 700 }),
    ]);
    const { text, doubts } = renderPlanText(d);
    expect(text.split("\n")).toEqual([
      "[[day]] Push",
      "Bench Press   3 x 12   (Chest)   [?reps]", // the readings disagree (12, 2): what one saw stays to compare, the mark leaves the field empty
      "Fly   3 x 15   [?sets]", // the same for sets (3, 8)
      "Dips   ? x ?   [?sets]   [?reps]", // nothing read in either cell
      "",
      "Day 2:   [?day]", // no heading read: the parser leaves the day's name empty
      "Plank   3 x 30s",
    ]);
    expect(doubts.map((x) => `${x.line} ${x.field} ${x.kind}`)).toEqual(["1 reps disagree", "2 sets disagree", "3 sets unread", "3 reps unread", "5 day unread", "6 reps time"]);
    expect(toReviewDoubts(doubts)).toEqual([
      { line: 1, field: "reps", state: "empty", reason: 'read as "12" and as "2"' },
      { line: 2, field: "sets", state: "empty", reason: 'read as "3" and as "8"' },
      { line: 3, field: "sets", state: "empty", reason: "nothing readable in this cell" },
      { line: 3, field: "reps", state: "empty", reason: "nothing readable in this cell" },
      { line: 5, field: "day", state: "empty", reason: "no heading was read above this table" },
    ]); // the time is not a doubt: the parser keeps it as written
  });

  it("never writes a time after an 'x' unless the parser keeps that form as written, and never lets a name's own numbers stand for the row's", () => {
    const { text, doubts } = renderPlanText(readPlanTables([
      table([
        { name: ["Wall Sit"], sets: "2", reps: "1:30" },
        { name: ["Farmer Carry (Grip)"], sets: "3", reps: "2 m" },
        { name: ["Hang"], sets: "3", reps: "45 sec" },
        { name: ["Push Ups"], sets: "3", reps: "AMRAP" },
        { name: ["5x5 Squat"], sets: "3", reps: "5" },
        { name: ["21s Curl"], sets: "3", reps: "7" },
      ], { heading: "Upper A" }),
      table([{ name: ["Row"], sets: "3", reps: "8-12", conf: 40 }], { heading: "Chest & Triceps Strength Block", at: 700 }),
    ]));
    expect(text.split("\n")).toEqual([
      "[[day]] Upper A",
      "Wall Sit   2 sets   (time as written: 1:30)",
      "Farmer Carry   3 sets   (Grip)   (time as written: 2 m)",
      "Hang   3 x 45 sec",
      "Push Ups   3 sets   (as written: AMRAP)   [?reps]",
      "5x5 Squat   3 x 5   [?sets]   [?reps]",
      "21s Curl   3 x 7",
      "",
      "[[day]] Chest & Triceps Strength Block",
      "Row   3 x 8-12",
    ]);
    const review = toReviewDoubts(doubts);
    expect(review.filter((x) => x.line === 5).map((x) => `${x.field} ${x.state}`)).toEqual(["sets empty", "reps empty", "name confirm"]);
    expect(review.find((x) => x.line === 6)).toMatchObject({ field: "name", state: "confirm" }); // "21s" would be left out of the name
    expect(review.filter((x) => x.line === 9).map((x) => `${x.field} ${x.state}`)).toEqual(["sets confirm", "reps confirm"]); // read unclearly: shown, to be confirmed
    expect(review.filter((x) => x.line >= 1 && x.line <= 3)).toEqual([]);
  });

  it("flags a name the parser would split into a day and an exercise", () => {
    const { doubts } = renderPlanText(readPlanTables([table([{ name: ["Mon - Fri Walk"], sets: "1", reps: "30" }, { name: ["Monday Squat"], sets: "3", reps: "5" }], { heading: "Cardio" }), table([{ name: ["Row"], sets: "3", reps: "8" }], { heading: "Pull", at: 700 })]));
    expect(toReviewDoubts(doubts)).toEqual([{ line: 1, field: "name", state: "confirm", reason: 'the name is printed as "Mon - Fri Walk": the import may take its start for a day\'s heading, so check where this day starts' }]);
  });
});
