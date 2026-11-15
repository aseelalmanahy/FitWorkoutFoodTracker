// CR-0023 (W-c4 to W-c7, W-c9, W-c13, U-c1, U-c2): several readings of one plan image, compared. The first part uses
// what the recognizer really gave for re-saved and resized copies of the owner's two images (cross-read.fixture.json:
// each reading's lines, where they stood, and the confidence of their numbers). The second part uses small readings
// written by hand, one rule at a time. No recognizer runs here.
import { describe, expect, it } from "vitest";
import recorded from "./cross-read.fixture.json";
import { applyDoubts, crossRead, LOW_CONFIDENCE, missingHeadings, NOT_CROSS_CHECKED, ROOM_FOR_HEADING, type PlanDoubt, type PlanReading } from "./cross-read";
import { parseWorkoutText, programNameSuggestion, READINGS_DISAGREE, type DraftExercise } from "./parse";

const readings = (name: keyof typeof recorded) => (recorded[name] as { readings: PlanReading[] }).readings;
/** The whole way the browser goes: the compared text through the parser, then the doubts onto its rows and days. */
function through(list: PlanReading[], options?: { lowConfidence?: number }) {
  const read = crossRead(list, options);
  const draft = parseWorkoutText(read.text, { ocr: true });
  const placed = applyDoubts(draft, read.doubts);
  return { read, draft, ...placed, rows: draft.days.flatMap((d) => d.exercises), lines: read.text.split("\n") };
}
const show = (e: DraftExercise) => `${e.name} ${e.sets ?? "?"}x${e.repsMin ?? "?"}${e.repsMax !== e.repsMin ? `-${e.repsMax}` : ""}`;
const days = (draft: ReturnType<typeof parseWorkoutText>) => draft.days.map((d) => [d.name, d.exercises.length]);
const row = (rows: DraftExercise[], name: string) => rows.find((e) => e.name === name)!;
/** A reading written by hand: its lines one row's height apart (0.03 of the image), unless a line says where it stands. */
const reading = (id: string, lines: (string | [string, number | null, number[]?])[]): PlanReading => ({
  id, lines: lines.map((l, i) => (typeof l === "string" ? { text: l, y: 0.1 + i * 0.03, column: null } : { text: l[0], y: l[1], column: null, ...(l[2] ? { tail: l[2] } : {}) })),
});
const A_DAYS = [["MONDAY · PUSH", 6], ["WEDNESDAY · PULL", 6], ["FRIDAY · LEGS", 6]];

describe("W-c4: readings are paired by where a line stands, never by its name", () => {
  it("image A, a line whose box a logo's letters stretched: no row is added twice, and no name is doubted for it", () => {
    const { draft, rows, read } = through(readings("A-q95-line-box"));
    expect(days(draft)).toEqual(A_DAYS);
    expect(new Set(rows.map((e) => e.name)).size).toBe(18);
    expect(read.doubts.filter((d) => d.field === "row" || d.field === "name")).toEqual([]);
    expect(draft.days[0].exercises.map((e) => e.name).slice(2, 4)).toEqual(["Dumbbell Shoulder Press", "Cable Flyes"]);
  });

  it("image B, a row that is noise in the best reading and clean in another: one row, with the other reading's name offered", () => {
    const { draft, rows, read } = through(readings("B-x075"));
    expect(rows).toHaveLength(21);
    expect(read.doubts.filter((d) => d.field === "row")).toEqual([]);
    const noise = row(rows, "SRL RA BESS DOWN");
    expect(noise.doubt?.name).toEqual({ reason: "another reading has “TRICEP PRESS DOWN”", other: "TRICEP PRESS DOWN" });
    expect(rows.filter((e) => /PRESS DOWN|BESS DOWN/.test(e.name))).toHaveLength(1);
    expect(draft.days.map((d) => d.name)).toEqual(["SESSION 1"]);
  });

  it("a reading that made noise of a line throws no doubt on a name that reads as an exercise's (“LS a DOWN”)", () => {
    const { rows } = through(readings("B-x2-bicubic"));
    expect(row(rows, "TRICEP PRESS DOWN").doubt).toBeUndefined();
    expect(rows.filter((e) => e.doubt?.name)).toEqual([]);
  });

  it("a letter or two wrong in one reading is the same name: the line is taken from the reading that has every word", () => {
    const clean = ["SESSION 1", "BENCH PRESS                 3               6-8", "TRICEP PRESS DOWN                 2               10-15", "LEG CURL                 3               10-12"];
    const off = clean.map((l) => l.replace("TRICEP", "TRICGEP"));
    // Whichever of the two the text comes from, the row is "TRICEP PRESS DOWN", with no doubt about its name.
    for (const list of [[reading("a", off), reading("b", clean)], [reading("a", clean), reading("b", off)]]) {
      const { rows, read } = through(list);
      expect(rows.map(show)).toEqual(["BENCH PRESS 3x6-8", "TRICEP PRESS DOWN 2x10-15", "LEG CURL 3x10-12"]);
      expect(read.doubts.filter((d) => d.field === "name")).toEqual([]);
    }
    // Two names that both read as exercises' are a doubt, however alike: nothing is chosen between them.
    const other = clean.map((l) => l.replace("LEG CURL", "LEG CURLS").replace("BENCH PRESS", "BENCH PRESSES").replace("TRICEP PRESS DOWN", "TRICEP PUSH DOWN"));
    const two = through([reading("a", clean), reading("b", other)]);
    expect(row(two.rows, "TRICEP PRESS DOWN").doubt?.name).toEqual({ reason: "read as “TRICEP PRESS DOWN” and as “TRICEP PUSH DOWN”", other: "TRICEP PUSH DOWN" });
    expect([row(two.rows, "BENCH PRESS").doubt, row(two.rows, "LEG CURL").doubt]).toEqual([undefined, undefined]); // plurals are the same name
  });

  it("a row only other readings have is added between two rows both have, never chosen for the person, its numbers to confirm", () => {
    const full = ["SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8", "LEG CURL                 3               10-12", "LEG PRESS                 3               10-15"];
    const lost = full.map((l) => (l.startsWith("SQUAT") ? "~~ ~ ~~" : l));
    const once = { otherReading: "only one reading of the image has this line", sets: { state: "confirm", reason: "only one reading of the image has this line" }, reps: { state: "confirm", reason: "only one reading of the image has this line" } };
    const wanted = ["BENCH PRESS 3x6-8", "SQUAT 3x6-8", "LEG CURL 3x10-12", "LEG PRESS 3x10-15"];
    // Two readings have the row: the text is one of theirs, and the row needs nothing.
    const most = through([reading("a", lost), reading("b", full), reading("c", full)]);
    expect([most.read.best, most.rows.map(show), row(most.rows, "SQUAT").doubt]).toEqual(["b", wanted, undefined]);
    // The text's own reading has a line of noise where the row is printed: the other reading's row stands in for it.
    const garbled = through([reading("a", lost), reading("b", full)]);
    expect([garbled.read.best, garbled.rows.map(show), row(garbled.rows, "SQUAT").doubt]).toEqual(["a", wanted, once]);
    expect(garbled.lines).not.toContain("~~ ~ ~~");
    // It has no line there at all: the row is put between the two rows both readings have.
    const gone = through([reading("a", full.filter((l) => !l.startsWith("SQUAT")).map((l): [string, number] => [l, 0.1 + full.indexOf(l) * 0.03])), reading("b", full)]);
    expect([gone.read.best, gone.rows.map(show), row(gone.rows, "SQUAT").doubt]).toEqual(["a", wanted, once]);
  });

  it("a row another reading has outside the rows both have is not added: it isn't known to be a row of the plan", () => {
    const base = ["SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8", "LEG CURL                 3               10-12"];
    const more = [...base, "", "", "", "", "FOLLOW US                 3               6-8"];
    const { rows, read } = through([reading("a", base), reading("b", more)]);
    expect(read.best).toBe("a");
    expect(rows.map((e) => e.name)).toEqual(["BENCH PRESS", "SQUAT", "LEG CURL"]);
  });
});

describe("W-c5: which reading the text comes from", () => {
  it("the one whose rows and day boundaries other readings have too, then the fewest unclear names; never the one with more rows or days", () => {
    const good = ["SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8", "SESSION 2", "LEG CURL                 3               10-12", "LEG PRESS                 3               10-15"];
    // More rows and more days than the others, all of it misread: two rows of noise and a day that is a failed row's weekday.
    const bogus = ["SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8", "SESSION 2", "LEG CURL                 3               10-12", "LEG PRESS                 3               10-15",
      "", "", "FRIDAY", "XQZ WVB KJH                 3               6-8", "PLM OKN IJB                 3               6-8"];
    const { read, draft } = through([reading("bogus", bogus), reading("b", good), reading("c", good)]);
    expect(read.scores.map((s) => [s.id, s.rows, s.pairedRows, s.pairedBoundaries, s.unclear])).toEqual([["bogus", 6, 4, 2, 2], ["b", 4, 4, 2, 0], ["c", 4, 4, 2, 0]]);
    expect(read.best).toBe("b");
    expect(days(draft)).toEqual([["SESSION 1", 2], ["SESSION 2", 2]]);
  });

  it("image A at 299 px: every reading has the 18 rows; the text is the first of those the others bear out", () => {
    const { read } = through(readings("A-x075"));
    expect(read.scores.map((s) => s.pairedRows)).toEqual([18, 18, 18]);
    expect(read.best).toBe("as-uploaded");
    expect(read.checked).toBe(true);
  });

  it("one reading alone is the text, and says it couldn't be checked", () => {
    const { read, unplaced, crossChecked } = through(readings("B-q95").slice(0, 1));
    expect([read.best, read.checked, crossChecked]).toEqual(["as-uploaded", false, false]);
    expect(unplaced).toContain(NOT_CROSS_CHECKED);
    expect(crossRead([])).toEqual({ text: "", doubts: [], best: "", checked: false, scores: [] });
  });
});

describe("W-c7 (1), U-c2: a number two readings disagree on is marked in the text, and empty in the draft", () => {
  it("image B, SQUAT's sets read 8 once and 3 twice: empty, with what each read; one reading alone would have shown 8", () => {
    const { rows, lines, read } = through(readings("B-q95"));
    expect(lines.find((l) => l.startsWith("SQUAT"))!.replace(/\s{3,}/g, "   ")).toBe("SQUAT   8   6-8   [?sets]");
    const squat = row(rows, "SQUAT");
    expect([squat.sets, squat.repsMin, squat.repsMax, squat.doubt]).toEqual([null, 6, 8, { sets: { state: "empty", reason: "read as 8 and as 3" } }]);
    expect(read.doubts.filter((d) => d.state === "empty")).toHaveLength(1);
    // Every other number of the 21 rows is the printed one.
    expect(rows.filter((e) => e !== squat).every((e) => e.sets !== null && e.repsMin !== null && !e.doubt)).toBe(true);
    expect(show(row(through(readings("B-q95").slice(0, 1)).rows, "SQUAT"))).toBe("SQUAT 8x6-8");
  });

  it("the mark alone keeps the number out: with the doubts lost on the way, the field is still empty, with a reason", () => {
    const { read } = through(readings("B-q95"));
    const squat = row(parseWorkoutText(read.text, { ocr: true }).days.flatMap((d) => d.exercises), "SQUAT");
    expect([squat.sets, squat.doubt]).toEqual([null, { sets: { state: "empty", reason: READINGS_DISAGREE } }]);
  });

  it("weight and rest are compared like sets and repetitions", () => {
    const a = ["Monday", "Back Squat   5 x 5   @ 100 kg   rest 90 s", "Leg Press   3 x 12"], b = ["Monday", "Back Squat   5 x 5   @ 160 kg   rest 60 s", "Leg Press   3 x 12"];
    const { rows, read } = through([reading("a", a), reading("b", b)]);
    const squat = row(rows, "Back Squat");
    expect([squat.sets, squat.repsMin, squat.weight, squat.restSeconds]).toEqual([5, 5, null, null]);
    expect(squat.doubt).toEqual({ weight: { state: "empty", reason: "read as 100 kg and as 160 kg" }, rest: { state: "empty", reason: "read as 90 s and as 60 s" } });
    expect(read.text.split("\n")[1]).toMatch(/\[\?weight\]\s+\[\?rest\]$/);
  });

  it("a number one reading lost and another has is not taken from the other: empty, saying another reading has it", () => {
    // (The day's own line can't be swapped for another reading's, so the best reading's line stays, without the number.)
    const { rows } = through(readings("A-x075"));
    const pullUps = row(rows, "Pull-Ups / Lat Pulldowns");
    expect([pullUps.sets, pullUps.repsMin, pullUps.doubt?.reps]).toEqual([3, null, { state: "empty", reason: "not read on this line; another reading has 8-12" }]);
  });
});

describe("W-c7 (2): a number the recognizer itself was unsure of is kept, to be confirmed", () => {
  it("image A as it is on this PC: every number is the printed one; three are to be confirmed, none is empty", () => {
    const { rows, read, draft } = through(readings("A-original"));
    expect(days(draft)).toEqual(A_DAYS);
    expect(rows.every((e) => e.sets === 3 && e.repsMin === 8 && e.repsMax === 12)).toBe(true);
    // On these three lines only one reading has the digits "8-12" (the others read "B-12"), and it wasn't sure of them.
    const low = read.doubts.filter((d) => d.reason === "read with low confidence");
    expect(low.map((d) => [d.field, d.state])).toEqual([["reps", "confirm"], ["reps", "confirm"], ["reps", "confirm"]]);
    expect(rows.filter((e) => e.doubt?.reps?.reason === "read with low confidence").map((e) => e.name)).toEqual(["Dumbbell Shoulder Press", "Cable Flyes", "Tricep Pushdowns"]);
    expect(read.doubts.filter((d) => d.state === "empty")).toEqual([]);
    // One reading was unsure of this row's "3" (59), two others read the same "3" surely (93, 91): it was read.
    expect(row(rows, "Romanian Deadlifts").doubt).toBeUndefined();
  });

  it("the threshold is the measured one; the reading that read the number most surely counts; a caller's own threshold is honoured", () => {
    expect(LOW_CONFIDENCE).toBe(60);
    expect(through(readings("A-original"), { lowConfidence: 0 }).read.doubts.filter((d) => d.reason === "read with low confidence")).toEqual([]);
    const line = (sets: number): [string, number, number[]] => ["Leg Press   3 x 12", 0.13, [sets, 95]];
    const doubtOf = (...confs: number[]) => through(confs.map((c, i) => reading(`r${i}`, ["Monday", line(c)]))).rows[0].doubt;
    const unsure = { sets: { state: "confirm", reason: "read with low confidence" } };
    // Every reading unsure of it: to confirm. One of them sure, and they agree: read. One reading alone: its own doubt stands.
    expect([doubtOf(59, 40), doubtOf(59, 60), doubtOf(59, 96), doubtOf(59), doubtOf(60)]).toEqual([unsure, undefined, undefined, unsure, undefined]);
    // Sure of another number is no help: the two readings disagree, and the value is empty.
    const other = through([reading("a", ["Monday", line(59)]), reading("b", ["Monday", ["Leg Press   8 x 12", 0.13, [96, 96]]])]).rows[0];
    expect([other.sets, other.doubt?.sets]).toEqual([null, { state: "empty", reason: "read as 3 and as 8" }]);
  });

  it("a row only the best reading has, when there was another to compare with: its numbers are to be confirmed", () => {
    const { rows } = through([reading("a", ["Monday", "Bench Press   3 x 8", "Leg Press   3 x 12", "Leg Curl   3 x 15"]), reading("b", ["Monday", "Bench Press   3 x 8", "~~ ~~~ ~", "Leg Curl   3 x 15"])]);
    expect(row(rows, "Leg Press").doubt).toEqual({ sets: { state: "confirm", reason: "only one reading of the image has this line" }, reps: { state: "confirm", reason: "only one reading of the image has this line" } });
    expect(row(rows, "Bench Press").doubt).toBeUndefined();
  });
});

describe("W-c7 (3), W-c10: what isn't a number in any reading stays empty", () => {
  it("image A at 299 px: three days of six; no number is shown that isn't the printed one, unless it is to be confirmed", () => {
    const { draft, rows } = through(readings("A-x075"));
    expect(days(draft)).toEqual(A_DAYS);
    let empty = 0, confirm = 0, certain = 0;
    for (const e of rows) {
      for (const [field, value, printed] of [["sets", e.sets === null ? null : String(e.sets), "3"], ["reps", e.repsMin === null ? null : `${e.repsMin}-${e.repsMax}`, "8-12"]] as const) {
        if (value === null) { empty++; expect(e.doubt?.[field]?.state, `${e.name} ${field}`).toBe("empty"); }
        else if (e.doubt?.[field]) { confirm++; expect(e.doubt[field]!.state).toBe("confirm"); }
        else { certain++; expect(value, `${e.name} ${field} shown as certain`).toBe(printed); }
      }
    }
    expect([empty + confirm + certain, empty > 10, certain > 5]).toEqual([36, true, true]);
  });
});

describe("W-c13: a digit put right from a letter counts as read only when another reading has the digit", () => {
  const b12 = ["MONDAY", "Cable Flyes                 3 sets of B-12 reps", "Leg Press                 3 sets of 8-12 reps"];
  const digits = b12.map((l) => l.replace("B-12", "8-12"));

  it("another reading has 8-12: the line is written with the digit, and nothing is left to confirm", () => {
    const { rows, lines } = through([reading("a", b12), reading("b", digits)]);
    expect(lines[1]).toMatch(/3 sets of 8-12 reps$/);
    expect([show(rows[0]), rows[0].doubt]).toEqual(["Cable Flyes 3x8-12", undefined]);
  });

  it("every reading has “B-12”: 8-12 is shown, to be confirmed, with what was read", () => {
    const { rows } = through([reading("a", b12), reading("b", b12)]);
    expect([show(rows[0]), rows[0].doubt]).toEqual(["Cable Flyes 3x8-12", { reps: { state: "confirm", reason: "read as “B-12”" } }]);
  });

  it("another reading has other digits: empty, with both", () => {
    const { rows } = through([reading("a", b12), reading("b", b12.map((l) => l.replace("B-12", "6-12")))]);
    expect([rows[0].repsMin, rows[0].doubt?.reps]).toEqual([null, { state: "empty", reason: "read as 6-12 and as 8-12" }]);
  });
});

describe("W-c6, W-c9: a day's name and where a day starts", () => {
  it("image B, SESSION 3 read as SESSION 4 in one reading: the day is there, its name is left empty, with what each read", () => {
    const { draft, lines } = through(readings("B-q90"));
    expect(lines).toContain("SESSION 3   [?day]");
    expect(days(draft)).toEqual([["SESSION 1", 7], ["SESSION 2", 7], ["", 7]]);
    expect(draft.days[2].doubt).toEqual({ name: "read as “SESSION 3” and as “SESSION 4”" });
  });

  it("image A at JPEG quality 50: a reading that lost a day's first row still has its heading where it is printed, so no day is opened twice", () => {
    const { draft, read } = through(readings("A-q50"));
    expect(days(draft)).toEqual(A_DAYS);
    expect(read.doubts.filter((d) => d.field === "day" || d.field === "boundary")).toEqual([]);
  });

  it("a heading only one reading found is kept, to be confirmed; where no reading found one, the row under the room for it is marked", () => {
    const { draft, rows, unplaced } = through(readings("B-q60"));
    expect(days(draft)).toEqual([["SESSION 1", 14], ["SESSION 4", 7]]);
    expect(draft.days[1].doubt).toEqual({ boundary: "only one reading of the image found this heading (“SESSION 4”)" });
    // SESSION 2 was read by nobody. Nothing is made up: its first row says a day may start there.
    expect(rows.filter((e) => e.doubt?.boundary).map((e) => e.name)).toEqual(["INCLINE DUMBBELL PRESS"]);
    expect(row(rows, "INCLINE DUMBBELL PRESS").doubt?.boundary).toBe(ROOM_FOR_HEADING);
    expect(unplaced).toEqual(["No reading of this image found the headings SESSION 2, SESSION 3: their exercises may be under another day. Check where each day starts, and use “Start a new day here”."]);
  });

  it("image B at 552 px: only SESSION 1 is read; the rows where the other two sessions start are marked, and it is said", () => {
    const { draft, rows, unplaced } = through(readings("B-x075"));
    expect(days(draft)).toEqual([["SESSION 1", 21]]);
    expect(rows.filter((e) => e.doubt?.boundary).map((e) => e.name)).toEqual(["INCLINE DUMBBELL PRESS", "CABLE CROSSOVER"]);
    expect(unplaced).toEqual(["Only the heading SESSION 1 was read in this image, with all 21 exercises under it. If the plan has more days, their headings weren't read: use “Start a new day here” where each one starts."]);
  });

  it("a heading two other readings have and the best one lacks is put in, with no doubt; one that a single other reading has is to be confirmed", () => {
    const with2 = ["SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8", "SESSION 2", "LEG CURL                 3               10-12", "LEG PRESS                 3               10-15"];
    const without = with2.map((l) => (l === "SESSION 2" ? "~~ ~" : l));
    // "a" comes first, so with equal rows it is the text; its own day boundary count is lower, so "b" wins here: make "a" win by its names.
    const noisy = with2.map((l) => l.replace("LEG PRESS", "LFG PRFSS"));
    const three = through([reading("a", without), reading("b", noisy), reading("c", noisy)]);
    expect(three.read.best).toBe("b");
    const two = through([reading("a", without), reading("b", noisy)]);
    expect(two.read.best).toBe("a");
    expect(days(two.draft)).toEqual([["SESSION 1", 2], ["SESSION 2", 2]]);
    expect(two.draft.days[1].doubt).toEqual({ boundary: "only one reading of the image found this heading (“SESSION 2”)" });
  });

  it("room between rows that is how the plan is spaced, not a heading's place, marks nothing", () => {
    // Every second row stands two rows' height below the one before: a plan printed in pairs.
    const lines: [string, number][] = ["Bench Press", "Incline Press", "Leg Press", "Leg Curl", "Lat Pulldown", "Barbell Row"].map((n, i) => [`${n}   3 x 10`, 0.1 + i * 0.03 + Math.floor(i / 2) * 0.03]);
    const { rows } = through([reading("a", lines), reading("b", lines)]);
    expect(rows.filter((e) => e.doubt?.boundary)).toEqual([]);
    // One such gap in a list of evenly spaced rows is marked.
    const one: [string, number][] = ["Bench Press", "Incline Press", "Leg Press", "Leg Curl", "Lat Pulldown", "Barbell Row"].map((n, i) => [`${n}   3 x 10`, 0.1 + i * 0.03 + (i >= 3 ? 0.03 : 0)]);
    expect(through([reading("a", one), reading("b", one)]).rows.filter((e) => e.doubt?.boundary).map((e) => e.name)).toEqual(["Leg Curl"]);
  });
});

describe("missingHeadings", () => {
  const draft = (text: string) => parseWorkoutText(text, { ocr: true });
  const rows = (n: number) => Array.from({ length: n }, (_, i) => `Exercise Press ${String.fromCharCode(65 + i)}   3 x 10`).join("\n");

  it("numbered days with a number missing say which", () => {
    expect(missingHeadings(draft(`SESSION 1\n${rows(2)}\nSESSION 3\n${rows(2)}`))).toEqual(["No reading of this image found the heading SESSION 2: its exercises may be under another day. Check where each day starts, and use “Start a new day here”."]);
    expect(missingHeadings(draft(`SESSION 1\n${rows(2)}\nSESSION 2\n${rows(2)}`))).toEqual([]);
    expect(missingHeadings(draft(`MONDAY\n${rows(2)}\nFRIDAY\n${rows(2)}`))).toEqual([]);
  });

  it("one numbered heading alone over a long list, and a long list with no heading at all, say so", () => {
    expect(missingHeadings(draft(`SESSION 1\n${rows(9)}`))[0]).toMatch(/^Only the heading SESSION 1 was read in this image, with all 9 exercises under it\./);
    expect(missingHeadings(draft(`SESSION 1\n${rows(5)}`))).toEqual([]);
    expect(missingHeadings(draft(rows(9)))[0]).toMatch(/^No day heading was read in this image, so its 9 exercises are in one day\./);
  });
});

describe("U-c1: the title is offered as the program's name only when two readings have it", () => {
  it("image A's slogan is in every reading, and is still never offered: it is a sentence", () => {
    const { draft, titleDoubted, crossChecked } = through(readings("A-original"));
    expect([draft.programName, draft.programNameRead, titleDoubted, crossChecked]).toEqual(["BUILD STRENGTH. BUILD MUSCLE.", true, false, true]);
    expect(programNameSuggestion(draft, crossChecked && !titleDoubted)).toBeNull();
  });

  it("a title only one reading has is doubted, so it is never offered", () => {
    const { draft, titleDoubted } = through(readings("B-q95"));
    expect([draft.programNameRead, titleDoubted]).toEqual([true, true]);
    const plan = ["3 DAY WORKOUT ROUTINE", "SESSION 1", "BENCH PRESS                 3               6-8", "SQUAT                 3               6-8"];
    const agreed = through([reading("a", plan), reading("b", plan)]);
    expect([agreed.titleDoubted, programNameSuggestion(agreed.draft, agreed.crossChecked && !agreed.titleDoubted)]).toEqual([false, "3 DAY WORKOUT ROUTINE"]);
    const alone = through([reading("a", plan), reading("b", plan.map((l, i) => (i === 0 ? "3 DAV WORKOUT R0UTINE" : l)))]);
    expect([alone.titleDoubted, programNameSuggestion(alone.draft, alone.crossChecked && !alone.titleDoubted)]).toEqual([true, null]);
  });
});

describe("U-c2: the doubts put on the draft in the browser, by the text's line", () => {
  const text = "SESSION 1\nBENCH PRESS                 3               6-8\nSQUAT                 3               6-8\nSESSION 2\nLEG CURL                 3               10-12";
  const doubt = (line: number, field: PlanDoubt["field"], state: PlanDoubt["state"], reason: string, other?: string): PlanDoubt => ({ line, field, state, reason, ...(other ? { other } : {}) });

  it("each doubt goes to the row or day its line is; an `empty` one outranks a `confirm` one", () => {
    const draft = parseWorkoutText(text, { ocr: true });
    const placed = applyDoubts(draft, [
      doubt(1, "sets", "confirm", "read with low confidence"), doubt(1, "sets", "empty", "read as 3 and as 8"), doubt(1, "sets", "confirm", "later"),
      doubt(2, "name", "confirm", "read as “SQUAT” and as “SQUATS X”", "SQUATS X"), doubt(2, "row", "confirm", "only one reading of the image has this line"),
      doubt(3, "boundary", "confirm", "only one reading of the image found this heading"), doubt(0, "day", "empty", "read as “SESSION 1” and as “SESSION 7”"),
      doubt(4, "boundary", "confirm", ROOM_FOR_HEADING),
    ]);
    expect(placed).toEqual({ unplaced: [], titleDoubted: false, crossChecked: true });
    const [bench, squat] = draft.days[0].exercises;
    expect(bench.doubt).toEqual({ sets: { state: "empty", reason: "read as 3 and as 8" } });
    expect(squat.doubt).toEqual({
      name: { reason: "read as “SQUAT” and as “SQUATS X”", other: "SQUATS X" }, otherReading: "only one reading of the image has this line",
      sets: { state: "confirm", reason: "only one reading of the image has this line" }, reps: { state: "confirm", reason: "only one reading of the image has this line" },
    });
    expect(draft.days.map((d) => d.doubt)).toEqual([{ name: "read as “SESSION 1” and as “SESSION 7”" }, { boundary: "only one reading of the image found this heading" }]);
    expect(draft.days[1].exercises[0].doubt).toEqual({ boundary: ROOM_FOR_HEADING });
  });

  it("a heading kept but in doubt (a `confirm` on the day) is to be confirmed, not emptied", () => {
    const draft = parseWorkoutText(text, { ocr: true });
    applyDoubts(draft, [doubt(3, "day", "confirm", "heading not read clearly: SESSION")]);
    expect([draft.days[1].name, draft.days[1].doubt]).toEqual(["SESSION 2", { boundary: "heading not read clearly: SESSION" }]);
  });

  it("a scanned PDF's later page: its doubts are found again once each line is moved by the lines before it", () => {
    const page1 = "DAY 1\nLat Pulldown   3 x 12\nBarbell Row   3 x 8".split("\n");
    const offset = page1.length;
    const draft = parseWorkoutText([...page1, ...text.split("\n")].join("\n"), { ocr: true });
    const placed = applyDoubts(draft, [doubt(1, "sets", "empty", "read as 3 and as 8"), doubt(-1, "reading", "confirm", NOT_CROSS_CHECKED)].map((d) => (d.line < 0 ? d : { ...d, line: d.line + offset })));
    expect(draft.days.flatMap((d) => d.exercises).filter((e) => e.doubt).map((e) => [e.name, e.doubt])).toEqual([["BENCH PRESS", { sets: { state: "empty", reason: "read as 3 and as 8" } }]]);
    expect(placed).toEqual({ unplaced: [NOT_CROSS_CHECKED], titleDoubted: false, crossChecked: false });
  });

  it("a doubt that finds no row or day becomes a warning to show: its value is already empty in the text", () => {
    const draft = parseWorkoutText(text, { ocr: true });
    const { unplaced } = applyDoubts(draft, [
      doubt(40, "sets", "empty", "read as 3 and as 8"), doubt(41, "row", "confirm", "only one reading of the image has this line"), doubt(42, "day", "empty", "read as “SESSION 3” and as “SESSION 4”"),
      doubt(43, "boundary", "confirm", "only one reading of the image found this heading"), doubt(-1, "note", "confirm", "Some text in the table “Push” wasn't placed on a row: “Hack Squat”."), doubt(40, "sets", "empty", "read as 3 and as 8"),
    ]);
    expect(unplaced).toEqual([
      "A line of the image (sets): read as 3 and as 8. Check every number against your image.",
      "A line of the image (an exercise): only one reading of the image has this line. Check every number against your image.",
      "A day's name was read as “SESSION 3” and as “SESSION 4”: check the days' names against your image.",
      "A day heading: only one reading of the image found this heading. Check where each day starts.",
      "Some text in the table “Push” wasn't placed on a row: “Hack Squat”.",
    ]);
    expect(draft.days.flatMap((d) => d.exercises).every((e) => !e.doubt)).toBe(true);
  });
});

describe("W-c6: a heading that another reading read together with the row under it", () => {
  // As the drawn three-column plan came back at one size: "PULL" and "Deadlift 3 x 5" on one line, "PULL Deadlift 345".
  const whole: [string, number][] = [["[[day]] PULL", 0.1], ["Deadlift  3 x 5", 0.13], ["Pull-Ups  3 x 8", 0.16], ["Barbell Rows  4 x 8", 0.19]];
  const joined: [string, number][] = [["[[day]] PULL Deadlift 345", 0.1], ["Pull-Ups  3 x 8", 0.16], ["Barbell Rows  4 x 8", 0.19]];

  it("is the same heading: the day keeps its name, and the row that reading lost is the text's own, to be confirmed", () => {
    const { draft, read, rows } = through([reading("a", whole), reading("b", joined)]);
    expect(read.best).toBe("a");
    expect([days(draft), draft.days[0].doubt]).toEqual([[["PULL", 3]], undefined]);
    expect(read.doubts.filter((d) => d.field === "day" || d.field === "boundary")).toEqual([]);
    expect(row(rows, "Deadlift").doubt?.sets).toEqual({ state: "confirm", reason: "only one reading of the image has this line" });
  });

  it("the other way round nothing is taken on trust: the text's own longer name is left empty, with both, and the row comes from the other reading", () => {
    const { draft, rows, lines } = through([reading("b", joined), reading("a", whole)]);
    expect(lines[0]).toBe("[[day]] PULL Deadlift 345   [?day]");
    expect([draft.days[0].name, draft.days[0].doubt]).toEqual(["", { name: "read as “PULL Deadlift 345” and as “PULL”" }]);
    expect(rows.map(show)).toEqual(["Deadlift 3x5", "Pull-Ups 3x8", "Barbell Rows 4x8"]);
    expect(row(rows, "Deadlift").doubt?.otherReading).toBe("only one reading of the image has this line");
  });

  it("a different name is still a different name", () => {
    const { draft } = through([reading("a", whole), reading("b", whole.map((l, i): [string, number] => (i === 0 ? ["[[day]] PUSH", l[1]] : l)))]);
    expect([draft.days[0].name, draft.days[0].doubt]).toEqual(["", { name: "read as “PULL” and as “PUSH”" }]);
  });
});

describe("W-c4, W3: a column whose names and numbers one reading took for separate lines", () => {
  // As the three-column drawing saved 600 px wide came back at the smaller sizes: the third column's names on their
  // own lines, its numbers on others; the largest reading has each name with its numbers.
  const apart: [string, number | null][] = [["SESSION 1", 0.1], ["BENCH PRESS   3 x 8", 0.13], ["SQUAT   3 x 5", 0.16], ["SESSION 2", 0.22], ["Back Squat", 0.25], ["4x6", 0.255], ["Leg Press", 0.28], ["3x10", 0.285]];
  const whole: [string, number | null][] = [["SESSION 1", 0.1], ["BENCH PRESS   3 x 8", 0.13], ["SQUAT   3 x 5", 0.16], ["SESSION 2", 0.22], ["Back Squat   4 x 6", 0.25], ["Leg Press   3 x 10", 0.28]];

  it("the name two readings have at the same place takes the numbers the one reading has, to be confirmed; the name is no doubt", () => {
    const { draft, rows, read } = through([reading("a", apart), reading("b", whole)]);
    expect(read.best).toBe("a");
    expect(draft.days.map((d) => [d.name, d.exercises.map(show)])).toEqual([["SESSION 1", ["BENCH PRESS 3x8", "SQUAT 3x5"]], ["SESSION 2", ["Back Squat 4x6", "Leg Press 3x10"]]]);
    const numbers = { state: "confirm", reason: "only one reading of the image has this line's numbers" };
    expect(row(rows, "Back Squat").doubt).toEqual({ sets: numbers, reps: numbers });
    expect(read.doubts.filter((d) => d.field === "row" || d.field === "name")).toEqual([]);
    // The numbers the first reading had on lines of their own are left as text it couldn't use, not as rows.
    expect(draft.unparsed).toEqual(["4x6", "3x10"]);
  });

  it("another name at that place is not taken on that ground", () => {
    const other = whole.map((l): [string, number | null] => (l[0].startsWith("Back Squat") ? ["Front Squat   4 x 6", l[1]] : l));
    const { rows } = through([reading("a", apart), reading("b", other)]);
    expect(rows.map((e) => e.name)).toEqual(["BENCH PRESS", "SQUAT", "Leg Press"]);
  });
});
