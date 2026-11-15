// CR-0018 P4: a plan laid out in side-by-side columns (PUSH | PULL | FULL BODY) is read column by column.
import { describe, expect, it } from "vitest";
import { isSubHeader, placedFromPdfItems, readByColumns, type PlacedText } from "./columns";
import { parseWorkoutText } from "./parse";

/** Words as a recognizer gives them: each with its own box, roughly 0.55 of the font size per character. */
function words(text: string, x: number, y: number, size = 36, { align = "left" }: { align?: "left" | "right" } = {}): PlacedText[] {
  const w = (s: string) => s.length * size * 0.55;
  const total = w(text.replace(/ /g, "")) + (text.split(" ").length - 1) * size * 0.3;
  let at = align === "right" ? x - total : x;
  return text.split(" ").map((word) => { const t = { text: word, x0: at, x1: at + w(word), y0: y - size, y1: y }; at = t.x1 + size * 0.3; return t; });
}

const PLAN = [
  { day: "PUSH", rows: [["Barbell Bench Press", "4 x 8-10"], ["Incline Dumbbell Press", "3 x 10"], ["Overhead Press", "3 x 8"], ["Lateral Raises", "3 x 12-15"], ["Tricep Pushdowns", "3 x 12"]] },
  { day: "PULL", rows: [["Deadlift", "3 x 5"], ["Pull-Ups", "3 x 8"], ["Barbell Rows", "4 x 8"], ["Face Pulls", "3 x 15"], ["Hammer Curls", "3 x 12"]] },
  { day: "FULL BODY", rows: [["Back Squat", "4 x 6"], ["Romanian Deadlift", "3 x 10"], ["Push-Ups", "3 x 15"], ["Walking Lunges", "3 x 12"], ["Plank", "3 x 30 sec"]] },
];

/** The plan as a designed sheet: a centred title, three columns 600 apart, sets and reps right-aligned in each. */
function sheet({ dividers = false, title = "4 WEEK STRENGTH PLAN" } = {}): PlacedText[] {
  const out: PlacedText[] = [];
  if (title) out.push(...words(title, 900 - (title.length * 52 * 0.5) / 2, 90, 52));
  PLAN.forEach((c, i) => {
    const x = 60 + i * 600;
    out.push(...words(c.day, x, 220, 46));
    c.rows.forEach(([name, sr], r) => { out.push(...words(name, x, 310 + r * 120)); out.push(...words(sr, x + 520, 310 + r * 120, 36, { align: "right" })); });
  });
  if (dividers) for (let y = 250; y < 900; y += 120) out.push({ text: "|", x0: 627, x1: 633, y0: y - 36, y1: y }, { text: "l", x0: 1227, x1: 1233, y0: y - 36, y1: y });
  return out;
}

const days = (text: string) => parseWorkoutText(text).days.map((d) => ({ name: d.name, exercises: d.exercises.map((e) => `${e.name} ${e.sets}x${e.repsMin === null ? "?" : e.repsMin === e.repsMax ? e.repsMin : `${e.repsMin}-${e.repsMax}`}`) }));

describe("readByColumns", () => {
  it("reads each column as its own day, with every exercise's sets and reps beside it", () => {
    const read = readByColumns(sheet());
    expect(read?.columns).toBe(3);
    const got = days(read!.text);
    expect(got.map((d) => d.name)).toEqual(["PUSH", "PULL", "FULL BODY"]);
    expect(got[0].exercises).toEqual(["Barbell Bench Press 4x8-10", "Incline Dumbbell Press 3x10", "Overhead Press 3x8", "Lateral Raises 3x12-15", "Tricep Pushdowns 3x12"]);
    expect(got[1].exercises).toEqual(["Deadlift 3x5", "Pull-Ups 3x8", "Barbell Rows 4x8", "Face Pulls 3x15", "Hammer Curls 3x12"]);
    // The plank's 30 seconds is a time, not repetitions: the reps stay empty (not invented), the time is kept as written.
    expect(got[2].exercises).toEqual(["Back Squat 4x6", "Romanian Deadlift 3x10", "Push-Ups 3x15", "Walking Lunges 3x12", "Plank 3x?"]);
    const plank = parseWorkoutText(read!.text).days[2].exercises[4];
    expect(plank.notes.join(" ")).toMatch(/30 sec/);
  });

  it("keeps the page's title above the columns, as the program's name", () => {
    const draft = parseWorkoutText(readByColumns(sheet())!.text);
    expect(draft.programName).toBe("4 WEEK STRENGTH PLAN");
    expect(draft.unparsed).toEqual([]);
  });

  it("leaves drawn dividers out, however they were read", () => {
    const read = readByColumns(sheet({ dividers: true }));
    expect(read?.columns).toBe(3);
    expect(read!.text).not.toMatch(/(^|\s)[|l](\s|$)/m);
    expect(days(read!.text).map((d) => d.exercises.length)).toEqual([5, 5, 5]);
  });

  it("works without a title, and never joins neighbouring columns on one line", () => {
    const read = readByColumns(sheet({ title: "" }))!;
    for (const line of read.text.split("\n")) expect(line).not.toMatch(/Press.*Deadlift|Deadlift.*Squat|Pushdowns.*Curls/);
  });

  it("returns null for a row table (names in one column, sets and reps in others): that keeps the usual reading", () => {
    const rows: PlacedText[] = [...words("Exercise", 60, 100), ...words("Sets", 700, 100), ...words("Reps", 900, 100)];
    [["Bench Press", "3", "8-10"], ["Squat", "5", "5"], ["Rows", "4", "8"], ["Curls", "3", "12"]].forEach(([n, s, r], i) => rows.push(...words(n, 60, 200 + i * 80), ...words(s, 700, 200 + i * 80), ...words(r, 900, 200 + i * 80)));
    expect(readByColumns(rows)).toBeNull();
  });

  it("returns null for a single list, and for a day column beside an exercise column", () => {
    const list: PlacedText[] = [];
    PLAN[0].rows.forEach(([n, sr], i) => list.push(...words(`${n} ${sr}`, 60, 200 + i * 80)));
    expect(readByColumns(list)).toBeNull();
    const dayCol: PlacedText[] = [...words("Monday", 60, 200)];
    PLAN[0].rows.forEach(([n, sr], i) => dayCol.push(...words(`${n} ${sr}`, 500, 200 + i * 80)));
    expect(readByColumns(dayCol)).toBeNull();
  });

  it("returns null for one list with its sets and reps right-aligned in a column of their own", () => {
    const list: PlacedText[] = [...words("PUSH", 60, 120, 46)];
    PLAN[0].rows.forEach(([n, sr], i) => list.push(...words(n, 60, 200 + i * 80), ...words(sr, 900, 200 + i * 80, 36, { align: "right" })));
    expect(readByColumns(list)).toBeNull();
  });

  it("returns null for two columns that aren't days: exercises beside their notes", () => {
    const notes = ["Pause at the bottom", "Slow negatives", "Keep elbows in", "Light weight", "Squeeze at the top"];
    const two: PlacedText[] = [];
    PLAN[0].rows.forEach(([n, sr], i) => two.push(...words(`${n} ${sr}`, 60, 200 + i * 80), ...words(notes[i], 1000, 200 + i * 80)));
    expect(readByColumns(two)).toBeNull();
  });

  it("returns null when there's too little text to judge", () => {
    expect(readByColumns([])).toBeNull();
    expect(readByColumns(words("Squat 3 x 5", 10, 10))).toBeNull();
  });

  it("reads a PDF's text items (y growing upwards) the same way", () => {
    const items: { str: string; transform: number[]; width: number }[] = [];
    const item = (str: string, x: number, y: number, size: number) => items.push({ str, transform: [size, 0, 0, size, x, y], width: str.length * size * 0.5 });
    item("4 WEEK STRENGTH PLAN", 300, 545, 16);
    PLAN.forEach((c, i) => {
      item(c.day, 40 + i * 280, 495, 14);
      c.rows.forEach(([n, sr], r) => { item(n, 40 + i * 280, 465 - r * 24, 11); item(sr, 205 + i * 280, 465 - r * 24, 11); });
    });
    const read = readByColumns(placedFromPdfItems(items));
    expect(read?.columns).toBe(3);
    const draft = parseWorkoutText(read!.text);
    expect(draft.programName).toBe("4 WEEK STRENGTH PLAN");
    expect(draft.days.map((d) => `${d.name}:${d.exercises.length}`)).toEqual(["PUSH:5", "PULL:5", "FULL BODY:5"]);
  });
});

// CR-0023 (W-c3, W-c12): columns are days only when the page has a heading row; a day that flows down two columns stays one day.
describe("CR-0023: when columns are days", () => {
  /** The sheet with other headings, and optionally each column's own labels under its heading. */
  function headed(headings: string[], { labels = false } = {}): PlacedText[] {
    const out: PlacedText[] = [...words("4 WEEK STRENGTH PLAN", 640, 90, 52)];
    PLAN.forEach((c, i) => {
      const x = 60 + i * 600;
      out.push(...words(headings[i], x, 220, 40));
      if (labels) { out.push(...words("EXERCISE", x, 270, 24)); out.push(...words("SETS x REPS", x + 520, 270, 24, { align: "right" })); }
      c.rows.forEach(([name, sr], r) => { out.push(...words(name, x, 330 + r * 120)); out.push(...words(sr, x + 520, 330 + r * 120, 36, { align: "right" })); });
    });
    return out;
  }
  /** Columns of lines: ["h", heading] or [exercise, sets and reps], 90 apart, the columns 700 apart. */
  function columns(cols: string[][][], title = ""): PlacedText[] {
    const out: PlacedText[] = title ? [...words(title, 500, 90, 52)] : [];
    cols.forEach((col, i) => col.forEach(([a, b], r) => {
      const x = 60 + i * 700, y = 220 + r * 90;
      if (a === "h") out.push(...words(b, x, y, 40));
      else out.push(...words(a, x, y), ...words(b, x + 560, y, 36, { align: "right" }));
    }));
    return out;
  }
  const read = (text: string, ocr: boolean) => parseWorkoutText(text, { ocr }).days.map((d) => [d.name, d.exercises.length]);

  it("a heading row makes each column a day, named by its heading as printed, whatever its words", () => {
    for (const headings of [["CHEST & TRICEPS", "BACK & BICEPS", "LEGS & CORE"], ["PUSH (Chest, Triceps)", "PULL (Back, Biceps)", "LEGS (Quads)"], ["Heavy", "Light", "Fun Stuff"]]) {
      const got = readByColumns(headed(headings))!;
      expect([got.columns, got.days]).toEqual([3, true]);
      expect(got.text.split("\n").filter((l) => l.startsWith("[[day]]"))).toEqual(headings.map((h) => `[[day]] ${h}`));
      // The same for an image and for a PDF's text: neither depends on the parser's own list of day words.
      for (const ocr of [true, false]) expect(read(got.text, ocr), headings[0]).toEqual(headings.map((h) => [h, 5]));
      expect(parseWorkoutText(got.text, { ocr: true }).unparsed).toEqual([]);
    }
  });

  it("W-c12: a column's own labels under its heading (“EXERCISE”, “SETS x REPS”) are dropped: never a day's name, never in the way", () => {
    const got = readByColumns(headed(["PUSH", "PULL", "FULL BODY"], { labels: true }))!;
    expect(got.days).toBe(true);
    expect(got.text).not.toMatch(/EXERCISE|REPS/);
    expect(read(got.text, true)).toEqual([["PUSH", 5], ["PULL", 5], ["FULL BODY", 5]]);
    for (const label of ["EXERCISE", "SETS x REPS", "Sets & Reps", "x REPS", "Exercise Sets", "DAY WORKOUT"]) expect(isSubHeader(label), label).toBe(true);
    for (const not of ["PUSH", "Leg Day", "Sets of fury and reps of doom", "Bench Press 3 x 8", ""]) expect(isSubHeader(not), not).toBe(false);
  });

  it("W-c3: one day flowing down two columns stays one day, and the review is told the page was read as columns", () => {
    const flow = columns([
      [["h", "Day 1"], ["Bench Press", "3 x 8"], ["Overhead Press", "3 x 8"], ["Lateral Raises", "3 x 12"], ["h", "Day 2"], ["Deadlift", "3 x 5"], ["Pull-Ups", "3 x 8"]],
      [["Barbell Rows", "4 x 8"], ["Face Pulls", "3 x 15"], ["h", "Day 3"], ["Back Squat", "4 x 6"], ["Leg Press", "3 x 10"], ["Leg Curl", "3 x 12"]],
    ], "MY PLAN");
    const got = readByColumns(flow)!;
    expect([got.columns, got.days]).toEqual([2, false]);
    expect(got.text.split("\n")[0]).toBe("[[columns 2]]");
    expect(got.text).not.toContain("[[day]]");
    for (const ocr of [true, false]) {
      const draft = parseWorkoutText(got.text, { ocr });
      // Day 2 keeps the two rows printed at the top of the second column.
      expect(draft.days.map((d) => [d.name, d.exercises.map((e) => e.name)])).toEqual([["Day 1", ["Bench Press", "Overhead Press", "Lateral Raises"]], ["Day 2", ["Deadlift", "Pull-Ups", "Barbell Rows", "Face Pulls"]], ["Day 3", ["Back Squat", "Leg Press", "Leg Curl"]]]);
      expect(draft.columns).toBe(2);
      expect(draft.warnings).toEqual(["This page was read as 2 columns, one after the other, and the columns themselves weren't taken as days (not every column has one heading of its own above it). Check each day's exercises and their order against your plan."]);
      expect(draft.unparsed.filter((u) => u.includes("[["))).toEqual([]);
    }
  });

  it("W-c3: a column with a second heading lower down holds days of its own, so the columns aren't days", () => {
    const grid = columns([
      [["h", "Day 1"], ["Bench Press", "3 x 8"], ["Overhead Press", "3 x 8"], ["h", "Day 3"], ["Deadlift", "3 x 5"], ["Pull-Ups", "3 x 8"]],
      [["h", "Day 2"], ["Barbell Rows", "4 x 8"], ["Face Pulls", "3 x 15"], ["h", "Day 4"], ["Back Squat", "4 x 6"], ["Leg Press", "3 x 10"]],
    ]);
    const got = readByColumns(grid)!;
    expect([got.columns, got.days]).toEqual([2, false]);
    // Every day keeps its own rows; the order is the columns', which the warning says to check.
    expect(read(got.text, true)).toEqual([["Day 1", 2], ["Day 3", 2], ["Day 2", 2], ["Day 4", 2]]);
    expect(parseWorkoutText(got.text, { ocr: true }).columns).toBe(2);
  });

  it("the marks that join two words of one phrase are kept (“CHEST & TRICEPS”), and a divider read as one never is", () => {
    const sheetWith = headed(["CHEST & TRICEPS", "BACK / BICEPS", "LEGS + CORE"]);
    // Dividers standing in the gaps, read as "/" and "|".
    for (let y = 250; y < 900; y += 120) sheetWith.push({ text: "/", x0: 627, x1: 633, y0: y - 36, y1: y }, { text: "|", x0: 1227, x1: 1233, y0: y - 36, y1: y });
    const got = readByColumns(sheetWith)!;
    expect(got.text.split("\n").filter((l) => l.startsWith("[[day]]"))).toEqual(["[[day]] CHEST & TRICEPS", "[[day]] BACK / BICEPS", "[[day]] LEGS + CORE"]);
    expect(got.text.split("\n").filter((l) => /^[|/]|[|/]$/.test(l.trim()))).toEqual([]);
  });

  it("each line says where it stood, in which column, and how sure the recognizer was of its numbers (for comparing readings)", () => {
    const got = readByColumns(headed(["PUSH", "PULL", "FULL BODY"]).map((t) => ({ ...t, conf: /\d/.test(t.text) ? 71 : 93 })))!;
    expect(got.lines.map((l) => l.text).join("\n")).toBe(got.text);
    const day = got.lines.find((l) => l.text === "[[day]] PULL")!, row = got.lines.find((l) => l.text.startsWith("Deadlift"))!, title = got.lines[0];
    expect([day.column, day.y, row.column, row.tail, title.column]).toEqual([1, 200, 1, [71, 71], null]);
    expect(row.y).toBeGreaterThan(day.y!);
    expect(got.lines.filter((l) => l.text === "").every((l) => l.y === null)).toBe(true);
  });
});
