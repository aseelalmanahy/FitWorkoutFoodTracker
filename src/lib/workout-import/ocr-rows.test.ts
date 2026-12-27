// CR-0023 (W2): the parser's rules for text read from an image, on the lines the recognizer really gave for the
// owner's two images and their renditions (docs/qa-evidence/CR-0023/trace/workout-sweep-A.txt, workout-sweep-B.txt,
// workout-split-rows.txt, workout-parse-shapes.txt). Every rule here is behind the `ocr` flag: typed text and
// documents read as before (W-c11), which the last block checks.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fixOcrConfusions, markUnread, parseExerciseLine, parseWorkoutText, programNameSuggestion, READINGS_DISAGREE, repairedDigits, splitOcrRow, unreadMarks, type DraftExercise } from "./parse";

const fixture = (name: string) => readFileSync(path.join(__dirname, "fixtures", name), "utf8");
const read = (text: string) => parseWorkoutText(text, { ocr: true });
const show = (e: DraftExercise) => `${e.name} ${e.sets ?? "?"}x${e.repsMin ?? "?"}${e.repsMax !== e.repsMin ? `-${e.repsMax}` : ""}`;
const days = (text: string) => read(text).days.map((d) => [d.name, d.exercises.map(show)]);
const only = (line: string) => read(line).days[0]?.exercises[0];

describe("W-c2: a group's heading is named with the day the next line opens", () => {
  it("image A as recorded: MONDAY · PUSH, WEDNESDAY · PULL, FRIDAY · LEGS, on their weekdays, six exercises each", () => {
    const d = read(fixture("three-day-table.ocr.txt"));
    expect(d.days.map((x) => [x.name, x.weekday, x.exercises.length])).toEqual([["MONDAY · PUSH", 0, 6], ["WEDNESDAY · PULL", 2, 6], ["FRIDAY · LEGS", 4, 6]]);
  });

  it.each([
    ["l= PUSH (cies, SHouLDERS, TRICEPS)", "PUSH"], ["\"5\" PULL (sack. ices)", "PULL"], ["| 4 |  LEGS (QUADS, HAMSTRINGS, CALVES)", "LEGS"],
    ["#—b PUSH [cxesT, swouLoers, Tees)", "PUSH"], ["J\\ LEGS tons wasestamss, caves)", "LEGS"], ["F\\ LEGS (ouros samSTRINGS, CALVES)", "LEGS"], ["|= PUSH {cKesT, SHOULDERS, TRICEPS)", "PUSH"],
  ])("as the recognizer gave it in a rendition: %s", (heading, group) => {
    expect(days(`${heading}\nMONDAY         + Barbell Bench Press                3 sets of 8-12 reps`)).toEqual([[`MONDAY · ${group}`, ["Barbell Bench Press 3x8-12"]]]);
  });

  it("never opens a day by itself: with no day on the next line it is listed with the unused text", () => {
    const d = read("PUSH (CHEST, SHOULDERS, TRICEPS)\n• Barbell Bench Press                3 sets of 8-12 reps\nPULL (BACK, BICEPS)\n• Barbell Curls                3 sets of 8-12 reps");
    expect(d.days.map((x) => [x.name, x.exercises.length])).toEqual([["Day 1", 2]]);
    expect(d.unparsed).toEqual(["PUSH (CHEST, SHOULDERS, TRICEPS)", "PULL (BACK, BICEPS)"]);
  });

  it("is held for the next line only", () => {
    const d = read("PUSH (CHEST)\nSHANDILYA FITNESS\nMONDAY         + Barbell Bench Press                3 sets of 8-12 reps");
    expect(d.days.map((x) => x.name)).toEqual(["MONDAY"]);
    expect(d.unparsed).toContain("PUSH (CHEST)");
  });

  it("typed text and documents: \"Monday – Push\" stays the heading it was, and a bracketed line isn't held", () => {
    expect(parseWorkoutText("Monday – Push\nBench Press 3x8").days.map((x) => x.name)).toEqual(["Monday - Push"]);
    expect(read("Monday – Push\nBench Press 3x8").days.map((x) => x.name)).toEqual(["Monday - Push"]);
    expect(parseWorkoutText("Plan\nPush (Chest)\nMonday\nBench Press 3x8").days.map((x) => x.name)).toEqual(["Monday"]);
  });
});

describe("the day cell lost to a run-together sets phrase, or to the table's rule read as a bar", () => {
  it("\"3setsof B-12 reps\" (JPEG q95, q85, q70, x2): the day cell is split off again", () => {
    expect(splitOcrRow("MONDAY         + Barbell Bench Press                              3setsof B-12 reps")).toEqual({ lines: ["MONDAY", "Barbell Bench Press 3 sets of 8-12 reps"], setAside: [] });
    expect(splitOcrRow("MONDAY         ¢ Barbell Bench Press                               3sotsof 8-12 reps").lines).toEqual(["MONDAY", "Barbell Bench Press 3 sets of 8-12 reps"]);
    expect(fixOcrConfusions("3setsof 8-12 reps")).toBe("3 sets of 8-12 reps");
  });

  it("\"WEDNESDAY | + Pull-Ups\" (x3, 1280 px, q50): the day before the bar is the day, not a watermark", () => {
    expect(splitOcrRow("WEDNESDAY | + Pull-Ups / Lat Puldowns                       3 sets of 8-12 reps")).toEqual({ lines: ["WEDNESDAY", "Pull-Ups / Lat Puldowns 3 sets of 8-12 reps"], setAside: [] });
    // A watermark before a bar is still dropped, as before.
    expect(splitOcrRow("SHANDIGER FITNESS | 4 Face Pulls          3 sets of 8-12 reps").lines).toEqual(["Face Pulls 3 sets of 8-12 reps"]);
    expect(splitOcrRow("2                 ESS | « Tricep Pushdowns   3 sets of 8-12 reps").lines).toEqual(["Tricep Pushdowns 3 sets of 8-12 reps"]);
  });

  it("a day cell set apart by a gap, before a row read into one cell", () => {
    expect(days("MONDAY         + Barbell Bench Press 3 sets of 8-12 reps")).toEqual([["MONDAY", ["Barbell Bench Press 3x8-12"]]]);
  });

  it("the three renditions that lost a day read their three days", () => {
    const q50 = [
      "|= PUSH {cKesT, SHOULDERS, TRICEPS)", "MONDAY         ¢ Barbell Bench Press                               3sotsof 8-12 reps", "* Incline Dumbbell Press                           3 sets of 8-12 reps",
      "5° PULL (sack, pices)", "WEDNESDAY | + Pull-Ups / Lat Puldowns                         3 sets of 8-12 reps", "+ Barbell Bent Over Rows                       3 sets of 8-12 reps",
      "F\\ LEGS (ouros samSTRINGS, CALVES)", "FRIDAY            + Barbell Squats                                        3 sets of 8-12 reps", "SH            TTNESS      ¢ Leg Extensions                                   3 sets of 812 reps", "* Lying Leg Curls                                   3 501 of 8-12 reps",
    ].join("\n");
    expect(days(q50)).toEqual([
      ["MONDAY · PUSH", ["Barbell Bench Press 3x8-12", "Incline Dumbbell Press 3x8-12"]],
      ["WEDNESDAY · PULL", ["Pull-Ups / Lat Puldowns 3x8-12", "Barbell Bent Over Rows 3x8-12"]],
      ["FRIDAY · LEGS", ["Barbell Squats 3x8-12", "Leg Extensions 3x?", "Lying Leg Curls 3x8-12"]],
    ]);
  });
});

describe("W-c10: a damaged row is kept, with what wasn't read left empty and said", () => {
  it("\"J sets of 8-12 reps\" (q60: the row used to be dropped)", () => {
    const e = only("+ Romanian Deadlifts                             J sets of 8-12 reps");
    expect([e.name, e.sets, e.repsMin, e.repsMax]).toEqual(["Romanian Deadlifts", null, 8, 12]);
    expect(e.doubt).toEqual({ sets: { state: "empty", reason: "read as “J sets”" }, reps: { state: "confirm", reason: "the line was read unclearly" } });
  });

  it("\"3 vets of 5-12 reps\", \"3 501 of 8-12 reps\": what the damaged phrase gives is kept, to be confirmed", () => {
    const vets = only("* Romanian Deadifes                             3 vets of 5-12 reps");
    expect([vets.name, vets.sets, vets.repsMin, vets.repsMax, vets.doubt?.sets?.state, vets.doubt?.reps?.state]).toEqual(["Romanian Deadifes", 3, 5, 12, "confirm", "confirm"]);
    const sol = only("* Lying Leg Curls                                   3 501 of 8-12 reps");
    expect([sol.name, sol.sets, sol.repsMin, sol.repsMax, sol.doubt?.sets?.state, sol.doubt?.reps?.state]).toEqual(["Lying Leg Curls", 3, 8, 12, "confirm", "confirm"]);
  });

  it("\"Jets of 812 reps\", \"sets of 8-12 reps\": the row is read, and on its day", () => {
    expect(days("FRIDAY          o Barbell Squats                                  Jets of 812 reps")).toEqual([["FRIDAY", ["Barbell Squats ?x?"]]]);
    const jets = read("FRIDAY          o Barbell Squats                                  Jets of 812 reps").days[0].exercises[0];
    expect(jets.doubt).toEqual({ sets: { state: "empty", reason: "read as “Jets”" }, reps: { state: "empty", reason: "read as “812”" } });
    const none = only("|                    ¢ Seated Cable Rows                   sets of 8-12 reps");
    expect([none.name, none.sets, none.repsMin, none.repsMax, none.doubt?.sets]).toEqual(["Seated Cable Rows", null, 8, 12, { state: "empty", reason: "not read" }]);
  });

  it("repetitions over 100, or not read where they are printed, are never a number", () => {
    for (const [line, reason] of [
      ["SH            TTNESS      ¢ Leg Extensions                                   3 sets of 812 reps", "read as “812”"],
      ["* Dumbbell Shoulder Press                    3 sets of B92 reps", "read as “B92”"],
      ["»                 E51 + Tricep Pushdowns                                 3 sets of B12 reps", "read as “B12”"],
      ["  WEDNESDAY      o Pull-Ups / Lat Pulldown                       3 sats of 8412 reps       |", "read as “8412”"],
      ["Leg Press   3 x 120", "read as “120”"],
    ]) {
      const e = read(line).days[0].exercises[0];
      expect([e.sets, e.repsMin, e.repsMax, e.doubt?.reps], line).toEqual([3, null, null, { state: "empty", reason }]);
    }
    // A range whose end is below its start isn't one either (W-c7).
    expect(only("Leg Press   3 x 12-8").doubt?.reps).toEqual({ state: "empty", reason: "read as “12-8”" });
    // A row that simply states no repetitions has nothing in doubt.
    expect(only("Leg Press   3 sets").doubt).toBeUndefined();
    expect(parseExerciseLine("Plank 3 x 45s", { ocr: true })?.doubt).toBeUndefined();
  });

  it("image B's shapes: no column gap (B3), a cell missing (B4), a damaged repetitions cell (B5)", () => {
    // B3: the numbers are there, but which column each stood in wasn't read: kept, to be confirmed.
    const b3 = read("SESSION 1\nBENCH PRESS  3  6-8\nNEUTRAL GRIP LAT PULL DOWN  3  10-12\nSQUAT 3 6-8");
    expect(b3.days.map((d) => [d.name, d.exercises.map(show)])).toEqual([["SESSION 1", ["BENCH PRESS 3x6-8", "NEUTRAL GRIP LAT PULL DOWN 3x10-12", "SQUAT 3x6-8"]]]);
    expect(b3.days[0].exercises.every((e) => e.doubt?.sets?.state === "confirm" && e.doubt?.reps?.state === "confirm")).toBe(true);
    // B4: one number where the table has two. Whether it is the sets or the repetitions isn't known: neither is filled.
    const b4 = read("SESSION 1\nBENCH PRESS                 3\nSQUAT                 3               6-8\nLEG CURL                 3               10-12");
    expect(b4.days[0].exercises.map(show)).toEqual(["BENCH PRESS ?x?", "SQUAT 3x6-8", "LEG CURL 3x10-12"]);
    expect(b4.days[0].exercises[0].doubt?.sets).toEqual({ state: "empty", reason: "only “3” was read on this line" });
    expect(b4.days[0].exercises[1].doubt).toBeUndefined();
    // B5: the sets stand in their own cell, read cleanly; the repetitions cell isn't a number.
    const b5 = read("SESSION 1\nBENCH PRESS                 3               G-8\nSQUAT                 3               10-1S");
    expect(b5.days[0].exercises.map(show)).toEqual(["BENCH PRESS 3x?", "SQUAT 3x?"]);
    expect(b5.days[0].exercises.map((e) => e.doubt)).toEqual([{ reps: { state: "empty", reason: "read as “G-8”" } }, { reps: { state: "empty", reason: "read as “10-1S”" } }]);
  });

  it("isn't fooled: numbers it can't place, instructions and other text never become rows", () => {
    for (const not of ["Bench   80   5", "Bench   135   5", "Rest 60s      between 3 sets", "Do 3 sets      then 10 reps", "TOTAL      20.39", "Chicken strips 1 @ 8.99", "Serving size 2/3 cup (55g)", "Protein 3g", "page   2", "3 DA 3  A    4 :     ° ¢  /  B", "EXERCISE         SETS        REPS", "DAY          WORKOUT        SETS & REPS"]) {
      expect(read(not).days, not).toEqual([]);
    }
  });
});

describe("W-c11: a weekday only opens a day when the line is a heading", () => {
  it("a row that starts with a weekday and wasn't read is not a day named after the whole row (x0.75)", () => {
    const d = read("MONDAY     * Barbed Bench Press                 3 sets of 8-12 reps\nFRIDAY o Barbell Squats Jets of 812 reps\n* Leg Press     3 sets of 8-12 reps");
    expect(d.days.map((x) => [x.name, x.exercises.length])).toEqual([["MONDAY", 2]]);
    expect(d.unparsed).toContain("FRIDAY o Barbell Squats Jets of 812 reps");
  });

  it("a heading whose rows all failed is listed with the unused text; a rest day still goes quietly", () => {
    const d = read("MONDAY\n~~ ~~ ~~\nWEDNESDAY\nSquat   3 sets of 5 reps\nSunday / Rest\nSATURDAY\nRest");
    expect(d.days.map((x) => x.name)).toEqual(["WEDNESDAY"]);
    expect(d.unparsed).toEqual(["~~ ~~ ~~", "MONDAY"]);
    // Typed text is as before: an empty day leaves no trace ("Monday" and "Sunday / Rest" aren't listed).
    expect(parseWorkoutText("Monday\nxx yy\nWednesday\nSquat 3x5\nSunday / Rest").unparsed).toEqual(["xx yy"]);
  });
});

describe("W-c13: a digit put right from a letter is shown, and confirmed", () => {
  it("\"of B-12\" is 8-12, to be confirmed, with what was read", () => {
    const e = only("¢ Cable Flyes                                       3 sets of B-12 reps");
    expect([e.sets, e.repsMin, e.repsMax, e.doubt]).toEqual([3, 8, 12, { reps: { state: "confirm", reason: "read as “B-12”" } }]);
    expect(repairedDigits("¢ Cable Flyes      3 sets of B-12 reps")).toBe("B-12");
    expect(repairedDigits("¢ Cable Flyes      3setsof B-12 reps")).toBe("B-12");
  });

  it("digits the recognizer read, and punctuation put right, carry no doubt", () => {
    for (const line of ["Cable Flyes   3 sets of 8-12 reps", "Hammer Curls    3 sets of 8:12 reps", "Lying Leg Curls   3 sots of 8-12 reps", "Barbell Bench Press    3setsof 8-12 reps", "Bulgarian Split Squat   3 x 8"]) {
      expect(repairedDigits(line), line).toBeNull();
      expect(only(line).doubt, line).toBeUndefined();
    }
  });
});

describe("U-c2: the server's mark for a value two readings disagree on", () => {
  it("is put at the end of the line, and read back", () => {
    expect(markUnread("SQUAT                                8               6-8", ["sets"])).toBe("SQUAT                                8               6-8   [?sets]");
    expect(unreadMarks("SQUAT   8   6-8   [?sets]   [?reps]")).toEqual({ text: "SQUAT   8   6-8", fields: ["sets", "reps"] });
    expect(unreadMarks("SQUAT   8   6-8")).toEqual({ text: "SQUAT   8   6-8", fields: [] });
  });

  it("leaves the marked value empty, whatever the line says, and keeps what was read on the line for the person", () => {
    const sets = only(markUnread("SQUAT                                8               6-8", ["sets"]));
    expect([sets.name, sets.sets, sets.repsMin, sets.repsMax, sets.source, sets.doubt]).toEqual(["SQUAT", null, 6, 8, "SQUAT 8 x 6-8", { sets: { state: "empty", reason: READINGS_DISAGREE } }]);
    const reps = only(markUnread("* Barbed Bench Press                 3 sets of 82 reps", ["reps"]));
    expect([reps.sets, reps.repsMin, reps.repsMax, reps.doubt?.reps?.state]).toEqual([3, null, null, "empty"]);
    const both = only(markUnread("Squat 5x5 @ 100kg, rest 90s", ["sets", "reps", "weight", "rest"]));
    expect([both.sets, both.repsMin, both.weight, both.restSeconds]).toEqual([null, null, null, null]);
    // On a row that also carries its day, the day is untouched; and a marked day's name is left empty.
    expect(days(markUnread("MONDAY         + Barbell Bench Press                3 sets of 8-12 reps", ["sets"]))).toEqual([["MONDAY", ["Barbell Bench Press ?x8-12"]]]);
    const day = read(`${markUnread("SESSION 4", ["day"])}\nCABLE CROSSOVER                      3                10-15`).days[0];
    expect([day.name, day.weekday, day.doubt, day.exercises.length]).toEqual(["", null, { name: READINGS_DISAGREE }, 1]);
  });

  it("means nothing in typed text or a document", () => {
    expect(parseWorkoutText("Squat 3x5   [?sets]").days[0].exercises[0].sets).toBe(3);
  });
});

describe("where a row and a day stand in the text, and the title (U-c1)", () => {
  const text = fixture("three-day-table.ocr.txt");
  const d = read(text);
  const lines = text.split(/\r?\n/);

  it("each exercise and each day records the text's line it came from", () => {
    for (const day of d.days) {
      expect(lines[day.line!]).toContain(day.name.split(" · ")[0].replace("FRIDAY", "FRID AY"));
      for (const e of day.exercises) expect(lines[e.line!], e.name).toContain(e.name.replace("Incline", "|ncline"));
    }
    expect(parseWorkoutText("Monday\nSquat 3x5").days[0].exercises[0].line).toBeUndefined(); // documents carry none
  });

  it("the program's name is flagged as read only when a title was read, never for the file name's fallback", () => {
    expect([d.programName, d.programNameRead, d.programNameLine]).toEqual(["BUILD STRENGTH. BUILD MUSCLE.", true, 0]);
    // Image B as it reads today has no title line at all: the name is the file's ("sets reps columns").
    const b = parseWorkoutText(":         ROUTINE\n3 DA 3  A    4 :     ° ¢  /  B\nSESSION 1\nBENCH PRESS                       3              6-8", { ocr: true, fallbackName: "sets reps columns" });
    expect([b.programName, b.programNameRead, b.programNameLine]).toEqual(["sets reps columns", undefined, undefined]);
  });

  it("a slogan and a file name are never offered as the program's name; a plan's own title is, when two readings have it", () => {
    expect(programNameSuggestion(d, true)).toBeNull(); // "BUILD STRENGTH. BUILD MUSCLE.": a sentence
    expect(programNameSuggestion({ programName: "sets reps columns", programNameRead: undefined }, true)).toBeNull(); // the file's name
    expect(programNameSuggestion({ programName: "sets reps columns", programNameRead: true }, true)).toBeNull(); // no plan word
    expect(programNameSuggestion({ programName: "DAY WORKOUT SETS & REPS", programNameRead: true }, true)).toBeNull(); // a table's labels
    expect(programNameSuggestion({ programName: "SHANDILYA FITNESS", programNameRead: true }, true)).toBeNull(); // a brand
    expect(programNameSuggestion({ programName: "3 DAYS WORKOUT ROUTINE", programNameRead: true }, true)).toBe("3 DAYS WORKOUT ROUTINE");
    expect(programNameSuggestion({ programName: "3 DAYS WORKOUT ROUTINE", programNameRead: true }, false)).toBeNull(); // one reading only
  });
});

describe("W-c11: typed text and documents read exactly as before", () => {
  it("none of the image rules applies without the flag", () => {
    const typed = parseWorkoutText("PUSH (CHEST)\nMONDAY         + Barbell Bench Press                              3setsof B-12 reps\n+ Romanian Deadlifts      J sets of 8-12 reps\nLeg Extensions 3 sets of 812 reps\nBENCH PRESS  3  6-8");
    expect(typed.programName).toBe("PUSH (CHEST)");
    // As typed text always read it: a line that starts with a weekday is that day's heading, whole (the image rule that
    // splits "3setsof" and its day cell isn't applied); the group heading isn't held; "J sets" is no row; 812 stays 812.
    expect(typed.days.map((x) => [x.name, x.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax, e.doubt, e.line])])).toEqual([["MONDAY + Barbell Bench Press 3setsof B-12 reps", [["Leg Extensions", 3, 812, 812, undefined, undefined]]]]);
    expect(typed.unparsed).toEqual(["+ Romanian Deadlifts J sets of 8-12 reps"]);
    expect(typed.days[0].notes).toEqual(["BENCH PRESS 3 6-8"]);
  });
});

describe("W-c2, continued: the day's label printed a row or two below its block's first row", () => {
  // Image A resized to 299 px wide, as the recognizer gave it: "MONDAY" and "FRIDAY" came back on their blocks' second rows.
  const small = [
    "=F PUSH (cxest, swouroess, Teens)", "¢ Barbell Bench Press                 3 sets of 892 reps", "MONDAY        * Incline Dumbbell Press                         J sets of 812 reps", "o Dumbbel Shoulder Press             J sets of B12 reps",
    "SHANDILYA FITNESS.", "PULL teack seers)", "WEDNESDAY       o Pull-Ups / Lat Pulldowns                         3 sats of 812 reps", "* Barbed Bent Over Rows                          Jsets of 812 reps",
    "/ \\  LEGS (00ADS, HAMSTRINGS, CALVES)", "* Barbell Squats                       Jets of 812 reps", "FRIDAY           * Romanian Deadifes                              3 vets of 5-12 reps", "* Leg Press                                            J sets of 8-12 reps",
  ].join("\n");

  it("the rows read between a group's heading and its day's label are that day's: no made-up day, none left under the day before", () => {
    const d = read(`BUILD STRENGTH. BUILD MUSCLE.\n${small}`);
    expect(d.days.map((x) => [x.name, x.weekday, x.exercises.map((e) => e.name)])).toEqual([
      ["MONDAY · PUSH", 0, ["Barbell Bench Press", "Incline Dumbbell Press", "Dumbbel Shoulder Press"]],
      ["WEDNESDAY · PULL", 2, ["Pull-Ups / Lat Pulldowns", "Barbed Bent Over Rows"]],
      ["FRIDAY · LEGS", 4, ["Barbell Squats", "Romanian Deadifes", "Leg Press"]],
    ]);
    // Each row keeps the line it came from, and the day the line its label is on.
    const lines = `BUILD STRENGTH. BUILD MUSCLE.\n${small}`.split("\n");
    expect(lines[d.days[0].line!]).toContain("MONDAY");
    expect(lines[d.days[0].exercises[0].line!]).toContain("Barbell Bench Press");
    expect(d.unparsed).toEqual(["SHANDILYA FITNESS."]);
  });

  it("two rows at most: a label that comes later than that names only the rows from its own line on", () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `* Leg Press ${"ABCDEF"[i]}                 3 sets of 8-12 reps`);
    const at = (n: number) => read(["MONDAY     * Squat   3 sets of 5 reps", "PULL (BACK, BICEPS)", ...rows(n), "WEDNESDAY     * Barbell Curls   3 sets of 8-12 reps"].join("\n")).days.map((x) => [x.name, x.exercises.length]);
    expect(at(1)).toEqual([["MONDAY", 1], ["WEDNESDAY · PULL", 2]]);
    expect(at(2)).toEqual([["MONDAY", 1], ["WEDNESDAY · PULL", 3]]);
    expect(at(3)).toEqual([["MONDAY", 4], ["WEDNESDAY", 1]]);
    expect(read(["MONDAY     * Squat   3 sets of 5 reps", "PULL (BACK, BICEPS)", ...rows(3), "WEDNESDAY     * Barbell Curls   3 sets of 8-12 reps"].join("\n")).unparsed).toEqual(["PULL (BACK, BICEPS)"]);
  });

  it("any other line between the heading and the label ends it, as before; and typed text never does this", () => {
    const d = read(["PUSH (CHEST)", "* Barbell Bench Press                 3 sets of 8-12 reps", "follow us for more", "MONDAY        * Incline Dumbbell Press                         3 sets of 8-12 reps"].join("\n"));
    expect(d.days.map((x) => [x.name, x.exercises.length])).toEqual([["Day 1", 1], ["MONDAY", 1]]);
    const typed = parseWorkoutText(["Plan", "Push (Chest)", "Bench Press 3x8", "Monday", "Incline Press 3x8"].join("\n"));
    expect(typed.days.map((x) => [x.name, x.exercises.map((e) => e.name)])).toEqual([["Workout", ["Bench Press"]], ["Monday", ["Incline Press"]]]);
  });
});

describe("a row whose sets were printed and not read: “? x 15” (as the table reading writes it)", () => {
  it("the row is kept; its sets are empty and say so; what stands beside them is taken as usual", () => {
    const e = only("Leg Curls   ? x 15   (Hamstrings)");
    expect([e.name, e.sets, e.repsMin, e.repsMax, e.notes, e.doubt]).toEqual(["Leg Curls", null, 15, 15, ["Hamstrings"], { sets: { state: "empty", reason: "not read" } }]);
    expect(show(only("Dumbbell Curls   ? x 8-12"))).toBe("Dumbbell Curls ?x8-12");
    const neither = only("Leg Curls   ? x ?");
    expect([neither.sets, neither.repsMin, neither.doubt]).toEqual([null, null, { sets: { state: "empty", reason: "not read" }, reps: { state: "empty", reason: "not read" } }]);
  });

  it("a time beside them is still a time, never repetitions; repetitions over 100 are never a number", () => {
    const plank = only("Plank   ? x 30s   (Core Stability)");
    expect([plank.sets, plank.repsMin, plank.repsMax, plank.notes, plank.doubt]).toEqual([null, null, null, ["Reps as written: 30s", "Core Stability"], { sets: { state: "empty", reason: "not read" } }]);
    expect(only("Wall Sit   ? x 1:30").notes).toEqual(["Reps as written: 1:30"]);
    expect(only("Leg Press   ? x 812").doubt?.reps).toEqual({ state: "empty", reason: "read as “812”" });
  });

  it("with the server's mark on the same line, and with its day beside it", () => {
    const d = read("[[day]] Push\nLeg Curls   ? x 15   (Hamstrings)   [?sets]\nMONDAY         Barbell Curls   ? x 12");
    expect(d.days.map((x) => [x.name, x.exercises.map(show)])).toEqual([["Push", ["Leg Curls ?x15"]], ["MONDAY", ["Barbell Curls ?x12"]]]);
    expect(d.days[0].exercises[0].doubt).toEqual({ sets: { state: "empty", reason: READINGS_DISAGREE } });
    expect(d.unparsed).toEqual([]);
  });

  it("isn't taken for a row where there is no name beside it, and means nothing in typed text", () => {
    for (const not of ["? x 15", "Why   ? x", "MONDAY   ? x 15", "3 x 10   ? x 15"]) expect(read(not).days.flatMap((x) => x.exercises), not).toEqual([]);
    expect(parseWorkoutText("Leg Curls   ? x 15").days).toEqual([]);
  });
});

describe("minutes and seconds where the repetitions go are a time, never a misread range", () => {
  it("“3 x 1:30” keeps the time as written and leaves the repetitions empty (it used to be read as 1 to 30 repetitions)", () => {
    for (const time of ["1:30", "0:45", "2:00", "1:05", "10:00", "3:30"]) {
      const e = only(`Plank   3 x ${time}`);
      expect([e.name, e.sets, e.repsMin, e.repsMax, e.notes, e.doubt], time).toEqual(["Plank", 3, null, null, [`Reps as written: ${time}`], undefined]);
    }
    expect(fixOcrConfusions("Plank   3 x 1:30")).toBe("Plank   3 x 1:30");
  });

  it("a colon read for the dash of a range is still put right: when “reps” follows, or the two numbers read as a range", () => {
    for (const [line, want] of [["Hammer Curls    3 sets of 8:12 reps", "Hammer Curls 3x8-12"], ["Hammer Curls    3 x 8:12", "Hammer Curls 3x8-12"], ["Hammer Curls    3 x 10;15", "Hammer Curls 3x10-15"], ["Hammer Curls    3 x 6:8 reps", "Hammer Curls 3x6-8"], ["Hammer Curls    3 sets of 1:30 reps", "Hammer Curls 3x1-30"]]) {
      expect(show(only(line)), line).toBe(want);
      expect(only(line).doubt, line).toBeUndefined();
    }
  });

  it("only for text read from an image: typed text is read as it was (W-c11)", () => {
    // Known, and left alone here: in typed text "3 x 1:30" is still taken as 3 x 1. Changing it is outside this change's rule that documents read as before.
    expect(parseExerciseLine("Plank 3 x 1:30")).toMatchObject({ sets: 3, repsMin: 1, repsMax: 1 });
  });
});

describe("pounds read with a capital I (“225 Ibs”): the printed weight is kept", () => {
  it("straight after a number, with or without a space, one or many, and a bar read for the letter", () => {
    for (const [line, weight] of [["Squat 5x5 @ 225 Ibs", 225], ["Squat 5x5 @ 225Ibs", 225], ["Squat 5x5 @ 100 Ib", 100], ["Squat 5x5 @ 45 |bs", 45], ["Squat 5x5 @ 225 lbs", 225]] as const) {
      const e = only(line);
      expect([e.name, e.sets, e.repsMin, e.repsMax, e.weight, e.doubt], line).toEqual(["Squat", 5, 5, 5, { value: weight, unit: "lb" }, undefined]);
    }
  });

  it("nowhere else: no digit is changed, other words stay as read, and typed text is read as it was", () => {
    for (const same of ["Ibs 5x5", "Squat 5x5 @ 225 Ibex", "Squat 5x5 @ 225 1bs", "Squat 5x5 @ 80 kg"]) expect(fixOcrConfusions(same)).toBe(same);
    expect(parseExerciseLine("Squat 5x5 @ 225 Ibs")).toMatchObject({ sets: 5, repsMin: 5, weight: null });
  });
});
