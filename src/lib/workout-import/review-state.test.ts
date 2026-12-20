// CR-0023 (W5, U-c3, U-c5, U-c9, U-c11): the import review's rules, without the screen. The rows are built the way the
// review builds them, from what the recognizer REALLY gave for the owner's two plan images: the recorded texts beside
// this file (fixtures/three-day-table.ocr.txt, fixtures/sets-reps-columns.ocr.txt) and the recorded readings of their
// re-saved and resized copies (cross-read.fixture.json). The images themselves are not committed. No recognizer runs.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import recorded from "./cross-read.fixture.json";
import { applyDoubts, crossRead, type PlanReading } from "./cross-read";
import { parseWorkoutText, type Draft, type DraftExercise } from "./parse";
import { confirmed, key, SKIP, toRow, withoutBoundary, withoutDoubt, type Row } from "./review-row";
import {
  barLabel, blockersOf, chosenName, extrasOf, keptDays, moreForcedOpen, moreOpen, moreOpenByDefault, nameTaken, needsByDay, nextBlocker, problemsOf, reviewLines, rowProblems,
  saveBody, selectedDay, setsReps, statusLine, stopsOf, type Blocker, type PickableExercise, type ReviewDay,
} from "./review-state";
import { importSaveSchema, SAVE_LIMITS } from "./save-schema";
import { REPO_ROOT } from "@/test/paths";

const LIBRARY: PickableExercise[] = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "([A-Z_]+)", "([A-Z_]+)"\]/gm)]
  .map((m, i) => ({ id: `lib-${i}`, name: m[1], primaryMuscle: m[2], equipment: m[3], userId: null }));
const id = (name: string) => LIBRARY.find((x) => x.name === name)!.id;
const fixture = (name: string) => readFileSync(path.join(REPO_ROOT, "src/lib/workout-import/fixtures", name), "utf8");

/** The review's days for a draft, as plan-import.tsx makes them. */
const toDays = (draft: Draft, fromImage = true): ReviewDay[] => draft.days.slice(0, SAVE_LIMITS.maxDays).map((d) => ({
  key: key(), name: d.name, weekday: d.weekday === null ? "" : String(d.weekday), notes: d.notes.join("\n"),
  rows: d.exercises.slice(0, SAVE_LIMITS.maxExercisesPerDay).map((e) => toRow(e, LIBRARY, fromImage)),
  ...(fromImage && d.doubt ? { doubt: d.doubt } : {}),
}));
/** Image A as the owner's file was really read (one reading, so no doubts from the server). */
const imageA = () => toDays(parseWorkoutText(fixture("three-day-table.ocr.txt"), { ocr: true }));
const imageB = () => toDays(parseWorkoutText(fixture("sets-reps-columns.ocr.txt"), { ocr: true }));
/** A recorded rendition, the whole way the browser goes: the compared text through the parser, the doubts onto its rows and days. */
function rendition(name: keyof typeof recorded) {
  const read = crossRead((recorded[name] as { readings: PlanReading[] }).readings);
  const draft = parseWorkoutText(read.text, { ocr: true });
  applyDoubts(draft, read.doubts);
  return toDays(draft);
}
const exercise = (name: string, over: Partial<DraftExercise> = {}): DraftExercise => ({ name, source: `${name} 3x10`, sets: 3, repsMin: 10, repsMax: 10, weight: null, restSeconds: null, notes: [], group: null, ...over });
const row = (name: string, over: Partial<DraftExercise> = {}, fromImage = false) => toRow(exercise(name, over), LIBRARY, fromImage);
const day = (name: string, rows: Row[], over: Partial<ReviewDay> = {}): ReviewDay => ({ key: key(), name, weekday: "", notes: "", rows, ...over });
const patch = (days: ReviewDay[], at: [number, number], change: Partial<Row>): ReviewDay[] => days.map((d, di) => (di !== at[0] ? d : { ...d, rows: d.rows.map((r, ri) => (ri === at[1] ? { ...r, ...change } : r)) }));
const find = (days: ReviewDay[], source: RegExp) => days.flatMap((d) => d.rows).find((r) => source.test(r.source))!;

/**
 * The rule the review used before there was one list (plan-import.tsx, until CR-0023 stage 2): kept as the reference
 * the list is checked against, so "can be saved" means exactly what it meant.
 */
function readyBefore(program: string, days: ReviewDay[]): boolean {
  const issues = days.flatMap((d) => d.rows.map((r) => problemsOf(r, LIBRARY))).filter((p) => p.length);
  const kept = days.map((d) => ({ ...d, rows: d.rows.filter((r) => r.choice !== SKIP) })).filter((d) => d.rows.length > 0);
  return program.trim().length > 0 && kept.length > 0 && kept.every((d) => d.name.trim() && !d.doubt?.boundary) && issues.length === 0;
}
/** Every unchosen row given its first one-tap choice (or skipped when it has none), every number to confirm confirmed. */
const answered = (days: ReviewDay[]): ReviewDay[] => days.map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, choice: r.choice || r.chips[0]?.id || SKIP, ...confirmed(r) })) }));

describe("U-c5: one list of blockers decides whether the plan can be saved", () => {
  it("image A as really read: the eight rows that need the person, each once, in the page's order, then the name (CR-0023 final: asked for last, beside Save)", () => {
    const days = imageA();
    expect(days.map((d) => [d.name, d.rows.length])).toEqual([["MONDAY · PUSH", 6], ["WEDNESDAY · PULL", 6], ["FRIDAY · LEGS", 6]]);
    const blockers = blockersOf("", days, LIBRARY);
    expect(blockers.map((b) => b.kind)).toEqual(["row", "row", "row", "row", "row", "row", "row", "row", "program"]);
    const rows = days.flatMap((d) => d.rows);
    const said = blockers.filter((b) => b.kind === "row").map((b) => [rows.find((r) => r.key === b.rowKey)!.source, b.needs]);
    expect(said).toEqual([
      ["Barbell Bench Press 3 sets of 8-12 reps", ["confirm the reps read from the image"]],
      ["Dumbbell Shoulder Press 3 sets of 8-12 reps", ["choose an exercise, or skip it", "confirm the reps read from the image"]],
      ["Cable Flyes 3 sets of 8-12 reps", ["confirm the reps read from the image"]],
      ["Tricep Pushdowns 3 sets of 8-12 reps", ["confirm the reps read from the image"]],
      ["Overhead Tricep Extension 3 sets of 8-12 reps", ["choose an exercise, or skip it"]],
      ["Pull-Ups / Lat Pulldowns 3 sets of 8-12 reps", ["choose an exercise, or skip it"]],
      ["Barbell Squats 3 sets of 8-12 reps", ["choose an exercise, or skip it"]],
      ["Lying Log Curls 3 sets of 8-12 reps", ["choose an exercise, or skip it"]],
    ]);
    // The four numbers to confirm are the ones the recognizer gave as "B-12": shown as 8-12, never as certain (W-c13).
    expect(rows.filter((r) => r.doubt?.reps).map((r) => r.doubt!.reps)).toEqual(Array(4).fill({ state: "confirm", reason: "read as “B-12”" }));
    // Each blocker says where it is, so the review can mark the place and go to it.
    expect(blockers[blockers.length - 1]).toEqual({ id: "program", kind: "program", dayKey: null, rowKey: null, needs: ["a name for the program"] });
    expect(blockers[0].id).toBe(`row:${days[0].rows[0].key}`);
    expect(blockers[0].dayKey).toBe(days[0].key);
  });

  it("the day marks count the same list: Monday 5, Wednesday 1, Friday 2; a day with nothing to check has no mark", () => {
    const days = imageA();
    const by = needsByDay(blockersOf("3 Days Workout Routine", days, LIBRARY));
    expect(days.map((d) => by.get(d.key) ?? 0)).toEqual([5, 1, 2]);
    const done = answered(days);
    expect(needsByDay(blockersOf("3 Days Workout Routine", done, LIBRARY)).size).toBe(0);
  });

  it("image B as really read (one heading found, 21 rows): the two unclear lines and the ambiguous names, none chosen for the person", () => {
    const days = imageB();
    const blockers = blockersOf("Full body", days, LIBRARY);
    expect(blockers.every((b) => b.kind === "row")).toBe(true);
    expect(blockers.map((b) => b.needs)).toEqual(Array(blockers.length).fill(["choose an exercise, or skip it"]));
    const open = days.flatMap((d) => d.rows).filter((r) => !r.choice);
    expect(blockers.map((b) => b.rowKey)).toEqual(open.map((r) => r.key));
    expect(open.filter((r) => r.unclear).length).toBe(2);
  });

  it("is empty exactly when the plan could be saved before: checked on every state a review of image A passes through", () => {
    const start = imageA();
    const done = answered(start);
    const states: [string, string, ReviewDay[]][] = [
      ["as read, unnamed", "", start],
      ["as read, named", "Three days", start],
      ["answered, unnamed", " ", done],
      ["answered, named", "Three days", done],
      ["a day's name cleared", "Three days", done.map((d, i) => (i === 1 ? { ...d, name: "  " } : d))],
      ["a heading only one reading found", "Three days", done.map((d, i) => (i === 2 ? { ...d, doubt: { boundary: "only one reading of the image found this heading" } } : d))],
      ["that day's rows all skipped: it isn't saved, so its heading doesn't matter", "Three days", done.map((d, i) => (i === 2 ? { ...d, name: "", doubt: { boundary: "x" }, rows: d.rows.map((r) => ({ ...r, choice: SKIP })) } : d))],
      ["every row skipped", "Three days", done.map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, choice: SKIP })) }))],
      ["no days", "Three days", []],
      ["a number cleared", "Three days", patch(done, [0, 1], { sets: "" })],
      ["max reps below min", "Three days", patch(done, [0, 1], { repsMin: "12", repsMax: "8" })],
      ["a weight that isn't one", "Three days", patch(done, [1, 0], { weight: "heavy" })],
      ["a rest over the limit", "Three days", patch(done, [1, 0], { rest: "4000" })],
      ["a new exercise without its muscle", "Three days", patch(done, [2, 0], { choice: "new", name: "Sled Push" })],
      ["a skipped row that may start a day", "Three days", patch(done, [1, 3], { choice: SKIP, doubt: { boundary: "room for a heading" } })],
    ];
    for (const [label, program, days] of states) {
      const blockers = blockersOf(program, days, LIBRARY);
      expect(blockers.length === 0, label).toBe(readyBefore(program, days));
      // The status line and the bar are the same list in words: never "filled in" with something left (U-c5).
      expect(/Everything is filled in/.test(statusLine(blockers)), label).toBe(blockers.length === 0);
      expect(/Everything is filled in/.test(barLabel(blockers)), label).toBe(blockers.length === 0);
    }
    expect(blockersOf("Three days", done, LIBRARY)).toEqual([]);
  });

  it("says what is left by kind, and counts a row once however much it needs", () => {
    const days = patch(imageA(), [0, 2], { sets: "" });
    const blockers = blockersOf("", days.map((d, i) => (i === 1 ? { ...d, name: "" } : d)), LIBRARY);
    expect(statusLine(blockers)).toBe("10 things to check before saving: the program's name, 1 day's heading, 8 exercises.");
    expect(barLabel(blockers)).toBe("10 things to check");
    expect(barLabel(blockers.slice(0, 1))).toBe("1 thing to check");
    expect(blockers.find((b) => b.rowKey === days[0].rows[2].key)!.needs).toEqual(["choose an exercise, or skip it", "sets (1 to 20)", "confirm the reps read from the image"]);
    expect(statusLine(blockersOf("Plan", [], LIBRARY))).toBe("1 thing to check before saving: a day with an exercise.");
    expect(statusLine(blockersOf("Plan", [day("Push", [{ ...row("Back Squat"), choice: SKIP }])], LIBRARY))).toBe("1 thing to check before saving: an exercise that isn't skipped.");
    expect(statusLine([])).toBe("Everything is filled in. Check it, then save.");
  });
});

describe("W-c6, W-c7, U-c2: what the readings of an image doubt holds Save back until the person answers it", () => {
  it("image B re-saved (recorded): the day two readings named differently has no name, and the sets they disagreed on are empty", () => {
    const days = rendition("B-q90");
    expect(days.map((d) => d.name)).toEqual(["SESSION 1", "SESSION 2", ""]);
    expect(days[2].doubt).toEqual({ name: "read as “SESSION 3” and as “SESSION 4”" });
    const blockers = blockersOf("Full body", days, LIBRARY);
    expect(blockers.find((b) => b.kind === "day")).toMatchObject({ id: `day:${days[2].key}`, dayKey: days[2].key, needs: ["a name for this day"] });
    const pulldown = find(days, /WIDE GRIP FRONT LAT PULLDOWN/);
    expect([pulldown.sets, pulldown.doubt?.sets]).toEqual(["", { state: "empty", reason: "read as 8 and as 3" }]);
    expect(blockers.find((b) => b.rowKey === pulldown.key)!.needs).toEqual(["sets (1 to 20)"]);
    // Typing the name and the number answers them: nothing else was open on that day.
    const typed = days.map((d, i) => (i === 2 ? { ...d, name: "SESSION 3", doubt: undefined, rows: d.rows.map((r) => (r.key === pulldown.key ? { ...r, sets: "3", doubt: withoutDoubt(r.doubt, ["sets"]) } : r)) } : d));
    const after = blockersOf("Full body", typed, LIBRARY);
    expect(after.some((b) => b.kind === "day" || b.rowKey === pulldown.key)).toBe(false);
  });

  it("image A at low quality (recorded): numbers read unsurely are kept and block until confirmed in one tap; one read as “812” is empty", () => {
    const days = rendition("A-q50");
    const bench = find(days, /Barbell Bench Press/), extension = find(days, /Leg Extensions/);
    expect([bench.sets, bench.repsMin, bench.repsMax]).toEqual(["3", "8", "12"]);
    expect(problemsOf(bench, LIBRARY)).toEqual(["confirm the sets and reps read from the image"]);
    expect(problemsOf({ ...bench, ...confirmed(bench) }, LIBRARY)).toEqual([]);
    expect([extension.repsMin, extension.repsMax, extension.doubt?.reps]).toEqual(["", "", { state: "empty", reason: "read as “812”" }]);
    expect(problemsOf(extension, LIBRARY)).toEqual(["reps (1 to 100)"]);
    expect(setsReps(extension)).toBe("3 × ?");
  });

  it("image B at low quality (recorded): room for a heading nobody read is asked of the row below, on the row itself (its “More” stays as it was)", () => {
    const days = rendition("B-q60");
    const press = find(days, /INCLINE DUMBBELL PRESS/);
    expect(press.doubt?.boundary).toMatch(/room for a heading/);
    expect(rowProblems(press, LIBRARY)).toEqual([{ text: "say whether a new day starts here", inMore: false }]);
    expect([moreForcedOpen(press, LIBRARY), moreOpen(press, undefined, LIBRARY), moreOpen(press, false, LIBRARY)]).toEqual([false, false, false]);
    // Skipping the row doesn't answer where the day starts.
    expect(problemsOf({ ...press, choice: SKIP }, LIBRARY)).toEqual(["say whether a new day starts here"]);
    const same = { ...press, doubt: withoutBoundary(press.doubt) };
    expect([problemsOf(same, LIBRARY), moreForcedOpen(same, LIBRARY)]).toEqual([[], false]);
  });
});

describe("the row rules moved from the screen, unchanged", () => {
  it("each thing a row can need, in the words the row shows", () => {
    const squat = row("Back Squat");
    expect(problemsOf(squat, LIBRARY)).toEqual([]);
    expect(problemsOf({ ...squat, choice: "" }, LIBRARY)).toEqual(["choose an exercise, or skip it"]);
    expect(problemsOf({ ...squat, sets: "0" }, LIBRARY)).toEqual(["sets (1 to 20)"]);
    expect(problemsOf({ ...squat, sets: "21" }, LIBRARY)).toEqual(["sets (1 to 20)"]);
    expect(problemsOf({ ...squat, repsMin: "", repsMax: "" }, LIBRARY)).toEqual(["reps (1 to 100)"]);
    expect(problemsOf({ ...squat, repsMax: "101" }, LIBRARY)).toEqual(["reps (1 to 100)"]);
    expect(problemsOf({ ...squat, repsMin: "10", repsMax: "8" }, LIBRARY)).toEqual(["max reps below min"]);
    expect(problemsOf({ ...squat, weight: "102,5" }, LIBRARY)).toEqual([]);
    expect(problemsOf({ ...squat, weight: "1001" }, LIBRARY)).toEqual(["a weight up to 1000 kg"]);
    expect(problemsOf({ ...squat, weight: "2204", unit: "lb" }, LIBRARY)).toEqual([]);
    expect(problemsOf({ ...squat, weight: "2206", unit: "lb" }, LIBRARY)).toEqual(["a weight up to 1000 kg"]);
    expect(problemsOf({ ...squat, rest: "90" }, LIBRARY)).toEqual([]);
    expect(problemsOf({ ...squat, rest: "2 min" }, LIBRARY)).toEqual(["rest in seconds, up to 1800"]);
    expect(problemsOf({ ...squat, choice: "new", name: " " }, LIBRARY)).toEqual(["the new exercise's name", "choose its muscle and equipment"]);
    // A skipped row is left out of what's saved, so nothing of it is asked.
    expect(problemsOf({ ...squat, choice: SKIP, sets: "", repsMin: "", weight: "x" }, LIBRARY)).toEqual([]);
  });

  it("a new exercise named like a library one with another muscle or equipment is stopped, and the person's own comes first", () => {
    const r = { ...row("lat pulldown"), choice: "new", name: "lat pulldown", newMuscle: "SHOULDERS", newEquipment: "BAND" };
    expect(nameTaken(r, LIBRARY)?.name).toBe("Lat Pulldown");
    expect(problemsOf(r, LIBRARY)).toEqual(["“Lat Pulldown” is already in the library as Back · Cable: choose it, or give the new one another name"]);
    expect(nameTaken({ ...r, newMuscle: "BACK", newEquipment: "CABLE" }, LIBRARY)).toBeNull();
    const mine: PickableExercise = { id: "mine", name: "Lat Pulldown", primaryMuscle: "BACK", equipment: "MACHINE", userId: "u1" };
    expect(problemsOf({ ...r, newMuscle: "BACK", newEquipment: "CABLE" }, [...LIBRARY, mine])).toEqual(["“Lat Pulldown” is already one of your exercises as Back · Machine: choose it, or give the new one another name"]);
    expect(nameTaken(r, null)).toBeNull();
  });

  it("which problems sit inside “More”: a weight, a rest, and a doubt about either; nothing else", () => {
    const squat = row("Back Squat");
    const inside = (r: Row) => rowProblems(r, LIBRARY).filter((x) => x.inMore).map((x) => x.text);
    expect(inside({ ...squat, choice: "", sets: "", repsMin: "" })).toEqual([]);
    expect(inside({ ...squat, weight: "heavy", rest: "long" })).toEqual(["a weight up to 1000 kg", "rest in seconds, up to 1800"]);
    expect(inside({ ...squat, doubt: { reps: { state: "confirm", reason: "read with low confidence" } } })).toEqual([]);
    expect(inside({ ...squat, doubt: { boundary: "the image has room for a heading just above this line" } })).toEqual([]); // both answers are on the row
    expect(inside({ ...squat, weight: "80", doubt: { weight: { state: "confirm", reason: "read with low confidence" } } })).toEqual(["confirm the weight read from the image"]);
  });
});

describe("U-c11: “More” keeps its open state, opens by itself when the plan gave what it holds, and is held open by a problem inside it", () => {
  it("starts closed for every row read from a plan, whatever was read into weight, rest or notes (CR-0023 final, owner W-2); open for a row added by hand", () => {
    expect(moreOpenByDefault(row("Back Squat"))).toBe(false);
    expect(moreOpenByDefault(row("Back Squat", { weight: { value: 225, unit: "lb" } }))).toBe(false);
    expect(moreOpenByDefault(row("Back Squat", { restSeconds: 90 }))).toBe(false);
    expect(moreOpenByDefault(row("Pull-Up", { repsMin: null, repsMax: null, notes: ["Reps as written: AMRAP"] }))).toBe(false);
    // What a closed "More" holds is still said on the row.
    expect(extrasOf(row("Back Squat", { weight: { value: 100, unit: "kg" }, restSeconds: 90 })).length).toBe(2);
    expect(moreOpenByDefault(row("Back Squat", { group: "A" }))).toBe(false); // "Superset A" is kept in the notes, said on the closed row
    expect(moreOpenByDefault(toRow({ name: "", source: "", sets: null, repsMin: null, repsMax: null, weight: null, restSeconds: null, notes: [], group: null }, LIBRARY, false))).toBe(true);
    // All 18 rows of image A print sets and reps only: none opens by itself.
    expect(imageA().flatMap((d) => d.rows).filter((r) => moreOpenByDefault(r))).toEqual([]);
  });

  it("is as the person left it, unless a problem is inside: then it is open whatever was stored, and closes again only by their hand", () => {
    const squat = row("Back Squat", { weight: { value: 100, unit: "kg" } });
    expect([moreOpen(squat, undefined), moreOpen(squat, false), moreOpen(squat, true)]).toEqual([false, false, true]);
    const plain = row("Back Squat");
    expect([moreOpen(plain, undefined), moreOpen(plain, true), moreOpen(plain, false)]).toEqual([false, true, false]);
    expect(moreOpen({ ...plain, rest: "soon" }, false)).toBe(true);
    // A weight two readings disagreed on is empty and optional, so no rule asks for it: its reason alone keeps "More" open.
    const doubted: Row = { ...plain, doubt: { weight: { state: "empty", reason: "read as 80 and as 60" } } };
    expect([problemsOf(doubted, LIBRARY), moreForcedOpen(doubted, LIBRARY), moreOpen(doubted, false, LIBRARY)]).toEqual([[], true, true]);
  });

  it("says what a closed “More” holds, so nothing in it is saved unseen", () => {
    expect(extrasOf(row("Back Squat"))).toEqual([]);
    expect(extrasOf(row("Back Squat", { weight: { value: 225, unit: "lb" }, restSeconds: 120, notes: ["RPE 8"], group: "A" }))).toEqual(["225 lb (saved as 102.06 kg)", "rest 120 s", "note: Superset A; RPE 8"]);
    expect(extrasOf({ weight: "heavy", unit: "lb", rest: "", notes: "" })).toEqual(["heavy lb"]); // not a number: said as typed, nothing worked out from it
    const long = extrasOf({ weight: "", unit: "kg", rest: "", notes: `Pause  at the bottom,\nthen drive up. ${"Slow. ".repeat(20)}` })[0];
    expect(long.startsWith("note: Pause at the bottom, then drive up. Slow.")).toBe(true);
    expect(long.length).toBe("note: ".length + 60);
  });
});

describe("“Next”: the next thing to check, in the page's order", () => {
  it("walks image A down through each day, then the name, then round again", () => {
    const days = imageA();
    const blockers = blockersOf("", days, LIBRARY);
    const seen: string[] = [];
    let last: string | null = null;
    for (let i = 0; i < blockers.length + 2; i++) { const b: Blocker = nextBlocker(blockers, days, last)!; seen.push(b.id); last = b.id; }
    expect(seen.slice(0, blockers.length)).toEqual(blockers.map((b) => b.id));
    expect(seen.slice(blockers.length)).toEqual([blockers[0].id, blockers[1].id]);
    expect(seen[blockers.length - 1]).toBe("program");
    // The day each stop is in is what the review switches to: Monday five times, Wednesday once, Friday twice.
    expect(blockers.slice(0, -1).map((b) => days.findIndex((d) => d.key === b.dayKey))).toEqual([0, 0, 0, 0, 0, 1, 2, 2]);
  });

  it("passes over what was answered, starts again from the top when the place last gone to is gone, and stays on the only one left", () => {
    const days = imageA();
    const named = blockersOf("Three days", days, LIBRARY);
    const first = named[0], second = named[1];
    expect(nextBlocker(named, days, null)).toBe(first);
    // The first was answered while the person was on it: on from there, not back to the top.
    const afterFirst = named.slice(1);
    expect(nextBlocker(afterFirst, days, first.id)).toBe(second);
    // The row last gone to was removed.
    const without = days.map((d) => ({ ...d, rows: d.rows.filter((r) => r.key !== second.rowKey) }));
    expect(nextBlocker(blockersOf("Three days", without, LIBRARY), without, second.id)!.id).toBe(first.id);
    const one = [named[3]];
    expect([nextBlocker(one, days, null), nextBlocker(one, days, one[0].id), nextBlocker(one, days, named[7].id)]).toEqual([one[0], one[0], one[0]]);
    expect(nextBlocker([], days, first.id)).toBeNull();
  });

  it("the order is the page's: the days as a whole, each day's heading before its rows, then the program's name beside Save", () => {
    const days = [day("Push", [row("Back Squat"), row("Leg Press")]), day("Pull", [row("Pull-Up")])];
    expect(stopsOf(days)).toEqual(["days", `day:${days[0].key}`, `row:${days[0].rows[0].key}`, `row:${days[0].rows[1].key}`, `day:${days[1].key}`, `row:${days[1].rows[0].key}`, "program"]);
    const unnamed = days.map((d) => ({ ...d, name: "" }));
    const blockers = blockersOf("", patch(unnamed, [1, 0], { sets: "" }), LIBRARY);
    expect(blockers.map((b) => b.id)).toEqual([`day:${days[0].key}`, `day:${days[1].key}`, `row:${days[1].rows[0].key}`, "program"]);
  });
});

describe("U-c9: the day shown is derived from the days there are", () => {
  const days = [{ key: "a" }, { key: "b" }, { key: "c" }];
  it("is the selected day while it exists, wherever it now stands", () => {
    expect(selectedDay(days, { key: "b", index: 1 })).toBe(days[1]);
    expect(selectedDay([days[1], days[0], days[2]], { key: "b", index: 1 })).toBe(days[1]);
  });
  it("after the selected day is removed: the day now in its place; after the last one is removed: the new last", () => {
    expect(selectedDay([days[0], days[2]], { key: "b", index: 1 })).toBe(days[2]);
    expect(selectedDay([days[0], days[1]], { key: "c", index: 2 })).toBe(days[1]);
    expect(selectedDay([days[1], days[2]], { key: "a", index: 0 })).toBe(days[1]);
  });
  it("a new file, another sheet, or starting by hand: the first day; a stale place beyond the end: the last; no days: none", () => {
    expect(selectedDay(days, { key: null, index: 0 })).toBe(days[0]);
    expect(selectedDay(days, { key: "gone", index: 9 })).toBe(days[2]);
    expect(selectedDay(days, { key: "gone", index: -3 })).toBe(days[0]);
    expect(selectedDay([], { key: "a", index: 0 })).toBeNull();
  });
  it("holds for 14 days, the most that can be saved", () => {
    const many = Array.from({ length: SAVE_LIMITS.maxDays }, (_, i) => ({ key: `d${i}` }));
    expect(selectedDay(many, { key: "d13", index: 13 })).toBe(many[13]);
    expect(selectedDay(many.slice(0, 13), { key: "d13", index: 13 })).toBe(many[12]);
  });
});

describe("the compact words for a row and for a day", () => {
  it("sets × reps as they stand, with “?” for what is still empty: never a number that wasn't read or typed", () => {
    expect(setsReps({ sets: "3", repsMin: "8", repsMax: "12" })).toBe("3 × 8–12");
    expect(setsReps({ sets: "3", repsMin: "10", repsMax: "10" })).toBe("3 × 10");
    expect(setsReps({ sets: "", repsMin: "8", repsMax: "12" })).toBe("? × 8–12");
    expect(setsReps({ sets: "3", repsMin: "", repsMax: "" })).toBe("3 × ?");
    expect(setsReps({ sets: "3", repsMin: "8", repsMax: " " })).toBe("3 × 8–?");
    expect(setsReps({ sets: "", repsMin: "", repsMax: "" })).toBe("? × ?");
    // Every row of image A reads 3 × 8–12, and image B's first rows as printed.
    expect(new Set(imageA().flatMap((d) => d.rows).map(setsReps))).toEqual(new Set(["3 × 8–12"]));
    expect(imageB()[0].rows.slice(0, 3).map(setsReps)).toEqual(["3 × 6–8", "3 × 10–12", "3 × 6–8"]);
  });

  it("the chosen exercise's name: the library's, a new one's with “(new)”, nothing for a row not chosen or skipped", () => {
    const squat = row("Back Squat");
    expect(chosenName(squat, LIBRARY)).toBe("Back Squat");
    expect(chosenName({ choice: "new", name: "sled push" }, LIBRARY)).toBe("Sled Push (new)");
    expect(chosenName({ choice: "new", name: " " }, LIBRARY)).toBe("A new exercise (new)");
    expect([chosenName({ ...squat, choice: "" }, LIBRARY), chosenName({ ...squat, choice: SKIP }, LIBRARY), chosenName(squat, null)]).toEqual(["", "", ""]);
  });

  it("U-c3: a day as “Before you save” lists it: every row once, what would be saved, and the plan's words where another name stands for them", () => {
    const wednesday = imageA()[1];
    expect(reviewLines(wednesday, LIBRARY).map((l) => [l.state, l.name, l.amount, l.planSaid])).toEqual([
      ["check", "“Pull-Ups / Lat Pulldowns”", "3 × 8–12", null], // not chosen yet: the plan's words, quoted
      ["ready", "Barbell Row", "3 × 8–12", "“Barbell Bent Over Rows”"], // a reviewed other name: the substitution is shown
      ["ready", "Seated Cable Row", "3 × 8–12", null],
      ["ready", "Face Pull", "3 × 8–12", null],
      ["ready", "Barbell Curl", "3 × 8–12", null],
      ["ready", "Hammer Curl", "3 × 8–12", null],
    ]);
    const chosen = { ...wednesday, rows: wednesday.rows.map((r, i) => (i === 0 ? { ...r, choice: id("Lat Pulldown") } : i === 3 ? { ...r, choice: SKIP } : r)) };
    const lines = reviewLines(chosen, LIBRARY);
    expect([lines[0].state, lines[0].name, lines[0].planSaid]).toEqual(["ready", "Lat Pulldown", "“Pull-Ups / Lat Pulldowns”"]);
    expect(lines[3]).toEqual({ key: wednesday.rows[3].key, state: "skipped", name: "Face Pulls", amount: "", extras: [], planSaid: null });
    // An unclear line is never given as a name; a row added by hand has no plan words; weight, rest and notes are listed.
    const friday = imageA()[2];
    expect(reviewLines(friday, LIBRARY)[4]).toMatchObject({ state: "check", name: "an unclear line", amount: "3 × 8–12" });
    const hand = toRow({ name: "", source: "", sets: null, repsMin: null, repsMax: null, weight: null, restSeconds: null, notes: [], group: null }, LIBRARY, false);
    expect(reviewLines(day("Push", [hand, { ...hand, key: "h2", choice: id("Back Squat"), sets: "5", repsMin: "5", repsMax: "5", weight: "100", rest: "180", notes: "Belt" }]), LIBRARY)).toEqual([
      { key: hand.key, state: "check", name: "No exercise chosen", amount: "? × ?", extras: [], planSaid: null },
      { key: "h2", state: "ready", name: "Back Squat", amount: "5 × 5", extras: ["100 kg", "rest 180 s", "note: Belt"], planSaid: null },
    ]);
  });
});

describe("the save: the same body as before for the same choices", () => {
  it("image A answered: three days of six on their weekdays, the library's exercises, 3 × 8–12, nothing else filled in; the schema accepts it", () => {
    const days = answered(imageA());
    const body = saveBody("  3 Days Workout Routine ", false, days);
    expect(importSaveSchema.safeParse(body).success).toBe(true);
    expect([body.programName, body.schedule, body.source]).toEqual(["3 Days Workout Routine", false, "file"]);
    expect(body.days.map((d) => [d.name, d.weekday, d.notes, d.exercises.length])).toEqual([["MONDAY · PUSH", 0, null, 6], ["WEDNESDAY · PULL", 2, null, 5 + 1], ["FRIDAY · LEGS", 4, null, 5]]);
    const names = body.days.map((d) => d.exercises.map((e) => LIBRARY.find((x) => x.id === e.exerciseId)!.name));
    expect(names[0]).toEqual(["Barbell Bench Press", "Dumbbell Incline Press", "Seated Dumbbell Shoulder Press", "Cable Fly", "Triceps Pushdown", "Dumbbell Overhead Triceps Extension"]);
    expect(names[2]).toEqual(["Back Squat", "Romanian Deadlift", "Leg Press", "Leg Extension", "Standing Calf Raise"]); // the unclear line had no one-tap choice: skipped here, so left out
    for (const e of body.days.flatMap((d) => d.exercises)) expect(e).toEqual({ exerciseId: e.exerciseId, targetSets: 3, targetRepsMin: 8, targetRepsMax: 12, targetWeightKg: null, restSeconds: null, notes: null });
    expect(keptDays(days).map((d) => d.rows.length)).toEqual([6, 6, 5]);
  });

  it("each kind of row, key for key as the review always sent it: pounds only when stated, a new exercise, a skipped row and an emptied day left out", () => {
    const days = [
      day(" Push ", [
        { ...row("Back Squat", { sets: 5, repsMin: 5, repsMax: 5, weight: { value: 225, unit: "lb" }, restSeconds: 180, notes: ["RPE 8"] }) },
        { ...row("Sled Push"), choice: "new", name: " sled push ", newMuscle: "QUADS", newEquipment: "OTHER", weight: "102,5", notes: "  " },
        { ...row("Leg Press"), choice: SKIP },
      ], { weekday: "0", notes: " Heavy day \n" }),
      day("Rest", [{ ...row("Plank"), choice: SKIP }], { weekday: "6" }),
    ];
    expect(saveBody("Block 1", true, days)).toEqual({
      programName: "Block 1", schedule: true, source: "file",
      days: [{
        name: "Push", weekday: 0, notes: "Heavy day",
        exercises: [
          { exerciseId: id("Back Squat"), targetSets: 5, targetRepsMin: 5, targetRepsMax: 5, targetWeightKg: 102.06, restSeconds: 180, notes: "RPE 8" },
          { newExercise: { name: "sled push", primaryMuscle: "QUADS", equipment: "OTHER" }, targetSets: 3, targetRepsMin: 10, targetRepsMax: 10, targetWeightKg: 102.5, restSeconds: null, notes: null },
        ],
      }],
    });
    expect(importSaveSchema.safeParse(saveBody("Block 1", true, days)).success).toBe(true);
  });

  it("nothing read from a file in it: the person's own program (“hand”), on no weekday unless one was chosen", () => {
    const blank = toRow({ name: "", source: "", sets: null, repsMin: null, repsMax: null, weight: null, restSeconds: null, notes: [], group: null }, LIBRARY, false);
    const body = saveBody("Mine", false, [day("Day 1", [{ ...blank, choice: id("Lat Pulldown"), sets: "3", repsMin: "10", repsMax: "12", rest: "60" }])]);
    expect(body).toEqual({ programName: "Mine", schedule: false, source: "hand", days: [{ name: "Day 1", weekday: null, notes: null, exercises: [{ exerciseId: id("Lat Pulldown"), targetSets: 3, targetRepsMin: 10, targetRepsMax: 12, targetWeightKg: null, restSeconds: 60, notes: null }] }] });
  });
});

describe("BH-1219: the review never says it's ready when the save would be refused", () => {
  const ready = () => ({ ...row("Back Squat"), choice: id("Back Squat") });
  it("notes longer than a save accepts are named", () => {
    const long = "x".repeat(1264);
    expect(blockersOf("Plan", [day("Day 1", [ready()], { notes: long })], LIBRARY)).toMatchObject([{ kind: "day", needs: ["shorter notes for this day (1264 characters; up to 1000)"] }]);
    expect(blockersOf("Plan", [day("Day 1", [{ ...ready(), notes: long }])], LIBRARY)).toMatchObject([{ kind: "row", needs: ["shorter notes (1264 characters; up to 1000)"] }]);
    expect(blockersOf("Plan", [day("Day 1", [{ ...ready(), notes: "x".repeat(1000) }], { notes: "x".repeat(1000) })], LIBRARY)).toEqual([]);
  });
  it("a weight that can't be read is never shown as NaN kg", () => {
    expect(extrasOf({ weight: "12abc", unit: "lb", rest: "", notes: "" })).toEqual(["12abc lb"]);
  });
});
