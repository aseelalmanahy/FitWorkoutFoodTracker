// Phase 3: plans as people write them. Every value in a draft must be one the plan states; everything else is empty.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { matchExercise, normalizeExerciseName, repairOcrName, unclearWords, type LibraryExercise } from "./match";
import { isPlanHeading, parseExerciseLine, parseWorkoutTable, parseWorkoutText, weekdayOf } from "./parse";
import { REPO_ROOT } from "@/test/paths";

describe("one exercise line", () => {
  it("sets, a rep range, a weight with its unit, and rest", () => {
    expect(parseExerciseLine("Barbell Bench Press 4x8-10 @ 60kg, rest 90s")).toMatchObject({ name: "Barbell Bench Press", sets: 4, repsMin: 8, repsMax: 10, weight: { value: 60, unit: "kg" }, restSeconds: 90, notes: [] });
    expect(parseExerciseLine("• Squat – 5 sets of 5 reps @ 225 lbs (rest 3 min)")).toMatchObject({ name: "Squat", sets: 5, repsMin: 5, repsMax: 5, weight: { value: 225, unit: "lb" }, restSeconds: 180 });
    expect(parseExerciseLine("3. Lat Pulldown: 3 × 12, 2:00 rest")).toMatchObject({ name: "Lat Pulldown", sets: 3, repsMin: 12, repsMax: 12, restSeconds: 120 });
  });
  it("leaves out what isn't stated, and keeps what can't be stored as values in the notes, word for word", () => {
    expect(parseExerciseLine("Deadlift 3x5")).toMatchObject({ weight: null, restSeconds: null, notes: [] });
    const unitless = parseExerciseLine("Overhead Press 3x8 @ 40 rest 90")!;
    expect(unitless).toMatchObject({ weight: null, restSeconds: null });
    expect(unitless.notes).toEqual(["Weight as written, with no unit: 40", "Rest as written, with no unit: 90"]);
    expect(parseExerciseLine("Pull-Up 3xAMRAP")).toMatchObject({ sets: 3, repsMin: null, repsMax: null, notes: ["Reps as written: AMRAP"] });
    expect(parseExerciseLine("Plank 3 x 45s")).toMatchObject({ sets: 3, repsMin: null, notes: ["Reps as written: 45s"] });
    expect(parseExerciseLine("Front Squat 4x6 @ 70% 1RM, RPE 8")!.notes).toEqual(["70% 1RM", "RPE 8"]);
    expect(parseExerciseLine("Leg Press 3 sets")).toMatchObject({ sets: 3, repsMin: null, repsMax: null });
  });
  it("supersets keep their group", () => {
    expect(parseExerciseLine("A1. Dumbbell Curl 3x12")).toMatchObject({ name: "Dumbbell Curl", group: "A" });
    expect(parseExerciseLine("a2) Triceps Pushdown 3x12")).toMatchObject({ name: "Triceps Pushdown", group: "A" });
  });
  it("isn't fooled by text that only looks like one", () => {
    for (const not of ["Week 1", "Rest day", "Notes: drink water", "3x a week", "2024 programme", "Bench 25x8", "x 3x8"]) expect(parseExerciseLine(not), not).toBeNull();
  });
});

describe("weekdays", () => {
  it("only an unambiguous weekday name counts", () => {
    expect(weekdayOf("Monday – Push")).toBe(0);
    expect(weekdayOf("Day 3 (Wed): Legs")).toBe(2);
    expect(weekdayOf("Day 1")).toBeNull();
    expect(weekdayOf("Mon/Thu: Upper")).toBeNull();
    expect(weekdayOf("Monster circuit")).toBeNull();
  });
});

describe("a whole plan", () => {
  const split = `Hypertrophy Block A

Monday – Push
Barbell Bench Press 4x8-10 @ 60kg
Overhead Press 3x8 @ 40
Notes: keep 2 reps in reserve

Wednesday – Pull
Pull-Up 3xAMRAP
Barbell Row 4x8 @ 135 lb, rest 2 min
Rest day

Friday: Legs
Squat 5x5
Squat 3x8
Romanian Deadlift 3x10`;
  const draft = parseWorkoutText(split);
  it("names the program and finds each day, with its weekday only when stated", () => {
    expect(draft.programName).toBe("Hypertrophy Block A");
    expect(draft.days.map((d) => [d.name, d.weekday, d.exercises.length])).toEqual([["Monday - Push", 0, 2], ["Wednesday - Pull", 2, 2], ["Friday: Legs", 4, 3]]);
  });
  it("keeps a repeated exercise as written, twice, in order", () => {
    expect(draft.days[2].exercises.map((e) => `${e.name} ${e.sets}x${e.repsMin}`)).toEqual(["Squat 5x5", "Squat 3x8", "Romanian Deadlift 3x10"]);
  });
  it("puts notes with their day and says what it left empty", () => {
    expect(draft.days[0].notes).toEqual(["Notes: keep 2 reps in reserve"]);
    expect(draft.warnings.join(" ")).toMatch(/1 weight or rest value has no unit/);
  });
  it("a single workout with no headings becomes one day; a file of nothing says so", () => {
    expect(parseWorkoutText("Squat 3x5\nBench 3x5").days).toHaveLength(1);
    const none = parseWorkoutText("Just some text\nwith nothing in it");
    expect(none.days).toEqual([]);
    expect(none.warnings.join()).toMatch(/No exercises/);
  });
  it("numbered days with no weekday stay unscheduled", () => {
    const d = parseWorkoutText("Day 1\nSquat 3x5\nDay 2\nBench Press 3x5");
    expect(d.days.map((x) => [x.name, x.weekday])).toEqual([["Day 1", null], ["Day 2", null]]);
  });
  it("is bounded: at most 14 days and 40 exercises a day are read, and it says so", () => {
    const many = Array.from({ length: 20 }, (_, i) => `Day ${i + 1}\n` + Array.from({ length: 45 }, (_, j) => `Move ${j} 3x10`).join("\n")).join("\n");
    const d = parseWorkoutText(many);
    expect(d.days).toHaveLength(14);
    expect(d.days.every((x) => x.exercises.length === 40)).toBe(true);
    expect(d.warnings.join()).toMatch(/first 14 days.*first 40 exercises|first 40 exercises/);
  });
});

describe("tables", () => {
  it("by header, with a day column, a unit in the header, and empty cells left empty", () => {
    const d = parseWorkoutTable([
      ["Upper/Lower plan"],
      ["Day", "Exercise", "Sets", "Reps", "Weight (kg)", "Rest (s)", "Notes"],
      ["Upper (Mon)", "Bench Press", "4", "6-8", "80", "120", ""],
      ["Upper (Mon)", "Seated Cable Row", "3", "10", "", "", "squeeze"],
      ["Lower (Thu)", "Squat", "", "5", "100", "180", ""],
      ["Lower (Thu)", "Calf Raise", "4", "AMRAP", "", "60", ""],
    ]);
    expect(d.programName).toBe("Upper/Lower plan");
    expect(d.days.map((x) => [x.name, x.weekday])).toEqual([["Upper (Mon)", 0], ["Lower (Thu)", 3]]);
    expect(d.days[0].exercises[0]).toMatchObject({ name: "Bench Press", sets: 4, repsMin: 6, repsMax: 8, weight: { value: 80, unit: "kg" }, restSeconds: 120 });
    expect(d.days[0].exercises[1]).toMatchObject({ weight: null, restSeconds: null, notes: ["squeeze"] });
    expect(d.days[1].exercises[0]).toMatchObject({ name: "Squat", sets: null, repsMin: 5 });
    expect(d.days[1].exercises[1]).toMatchObject({ repsMin: null, notes: ["Reps as written: AMRAP"] });
  });
  it("a weight with no unit anywhere is left empty and noted", () => {
    const d = parseWorkoutTable([["Exercise", "Sets", "Reps", "Weight"], ["Deadlift", "3", "5", "140"]]);
    expect(d.days[0].exercises[0]).toMatchObject({ weight: null, notes: ["Weight as written, with no unit: 140"] });
    expect(d.warnings.join()).toMatch(/no unit/);
  });
  it("a table without a header is read as lines", () => {
    expect(parseWorkoutTable([["Squat", "3x5"], ["Bench Press", "3x5"]]).days[0].exercises.map((e) => e.name)).toEqual(["Squat", "Bench Press"]);
  });
});

describe("matching the library", () => {
  const lib: LibraryExercise[] = [
    { id: "b1", name: "Barbell Bench Press", userId: null }, { id: "b2", name: "Romanian Deadlift", userId: null }, { id: "b3", name: "Pull-Up", userId: null },
    { id: "b4", name: "Deadlift", userId: null }, { id: "b5", name: "Dumbbell Curl", userId: null }, { id: "u1", name: "Pull Up", userId: "me" },
  ];
  it("normalizes case, punctuation and plurals only", () => {
    expect(normalizeExerciseName("Pull-Ups")).toBe("pull up");
    expect(normalizeExerciseName("Bench Presses")).toBe("bench press");
    expect(normalizeExerciseName("Crème  Squats!")).toBe("creme squat");
  });
  it("an exact match is chosen, the person's own first; anything else is a choice", () => {
    expect(matchExercise("barbell bench press", lib)).toEqual({ kind: "exact", exercise: lib[0] });
    expect(matchExercise("Pull ups", lib)).toEqual({ kind: "exact", exercise: lib[5] });
    const rdl = matchExercise("RDL", lib);
    expect(rdl.kind).toBe("choose");
    expect(rdl.kind === "choose" && rdl.suggestions[0].name).toBe("Romanian Deadlift");
    const db = matchExercise("DB Curls", lib);
    expect(db.kind === "choose" && db.suggestions[0].name).toBe("Dumbbell Curl");
    expect(matchExercise("Bench", lib).kind).toBe("choose");
    // CR-0023 (W-c15): a choice also says which exercises are one tap away; here none is.
    expect(matchExercise("Zercher Carry", lib)).toEqual({ kind: "choose", suggestions: [], chips: [] });
  });
});

describe("import audit (2026-11-10): defects reproduced with the real parser, fixed", () => {
  const days = (text: string) => parseWorkoutText(text).days.map((d) => [d.name, d.exercises.map((e) => e.name)]);
  const one = (line: string) => parseExerciseLine(line)!;

  it("D1: a day title outside the usual words starts a day when exercises follow it", () => {
    expect(days("My Program\nChest & Triceps\nBench 3x8\nBack & Biceps\nPull-ups 3x8")).toEqual([["Chest & Triceps", ["Bench"]], ["Back & Biceps", ["Pull-ups"]]]);
    expect(days("Upper Body Strength\nBench Press 3x5\nLower Body Strength\nSquat 3x5")).toEqual([["Upper Body Strength", ["Bench Press"]], ["Lower Body Strength", ["Squat"]]]);
    expect(parseWorkoutText("My Program\nChest & Triceps\nBench 3x8").programName).toBe("My Program");
  });

  it("D3: a range of sets is never reduced to one number, nor left in the name", () => {
    for (const line of ["Bench Press 3-4 x 8-10", "Bench Press 3 to 4 sets of 8-10", "Bench Press 2-3 sets of 8-10"]) {
      const e = one(line);
      expect([e.name, e.sets, e.repsMin, e.repsMax], line).toEqual(["Bench Press", null, 8, 10]);
      expect(e.notes.some((n) => /^Sets as written: \d-\d$/.test(n)), line).toBe(true);
    }
  });

  it("D4: instruction and noise lines never become exercises", () => {
    for (const line of ["Notes: Do 3 sets of each", "Tip: do 2 sets of warm-ups first", "Perform 3 sets of each exercise", "Week 1: 4 sets", "Rest 60s between 3 sets", "ee Rs 2 x 10", "FOLLOW @COACH 4 x 4"]) {
      expect(parseExerciseLine(line), line).toBeNull();
    }
    for (const line of ["RDL 3x8", "T-Bar Row 3x10", "Z Press 3x8"]) expect(parseExerciseLine(line)?.sets, line).toBe(line.startsWith("T") ? 3 : 3);
  });

  it("D5: an extra AMRAP set after the sets and reps is a note, not the exercise's sets", () => {
    const e = one("Bench 3x8 + 1xAMRAP");
    expect([e.name, e.sets, e.repsMin, e.repsMax]).toEqual(["Bench", 3, 8, 8]);
    expect(e.notes).toContain("As written: + 1 x AMRAP");
  });

  it("D6: \"Day 1: Bench Press 3x8\" is a day and its first exercise", () => {
    expect(days("Day 1: Bench Press 3x8\nRow 3x10\nDay 2: Squat 5x5")).toEqual([["Day 1", ["Bench Press", "Row"]], ["Day 2", ["Squat"]]]);
  });

  it("D7: table headers by other names, and a combined \"Sets x Reps\" column", () => {
    const named = parseWorkoutTable([["Exercise Name", "Sets", "Reps"], ["Squat", "3", "5"]]);
    expect(named.days.flatMap((d) => d.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax]))).toEqual([["Squat", 3, 5, 5]]);
    const combined = parseWorkoutTable([["Exercise", "Sets x Reps"], ["Squat", "3x5"], ["Bench Press", "4 x 8-10"]]);
    expect(combined.days.flatMap((d) => d.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax]))).toEqual([["Squat", 3, 5, 5], ["Bench Press", 4, 8, 10]]);
  });

  it("D8: a row holding only a day's title starts that day, and a repeated header is skipped", () => {
    const d = parseWorkoutTable([["Exercise", "Sets", "Reps"], ["Day 1", "", ""], ["Squat", "3", "5"], ["Exercise", "Sets", "Reps"], ["Day 2", "", ""], ["Bench Press", "3", "8"]]);
    expect(d.days.map((x) => [x.name, x.exercises.map((e) => e.name)])).toEqual([["Day 1", ["Squat"]], ["Day 2", ["Bench Press"]]]);
  });

  it("D11, D12, D13, D14: weights, percentages and rests are taken only as written", () => {
    const range = one("Squat 3x5 60-70kg");
    expect(range.weight).toBeNull();
    expect(range.notes).toContain("Weight as written: 60-70 kg");
    expect(one("Deadlift 3x5 @ 75%").notes).toContain("75%");
    expect(one("Bench 3x8 rest 1:30").restSeconds).toBe(90);
    const restRange = one("Bench 3x8 rest 2-3 min");
    expect(restRange.restSeconds).toBeNull();
    expect(restRange.notes.some((n) => /^Rest as written: 2-3/.test(n))).toBe(true);
    const loaded = one("Squat 100kg 5x5");
    expect([loaded.name, loaded.sets, loaded.repsMin, loaded.weight]).toEqual(["Squat", 5, 5, { value: 100, unit: "kg" }]);
    expect([one("Row 3 sets, 8-12 reps").repsMin, one("Row 3 sets, 8-12 reps").repsMax]).toEqual([8, 12]);
  });

  it("D10: a pyramid of repetitions is kept as written, never read as one range", () => {
    const e = one("Bench Press 3 x 8, 10, 12");
    expect([e.sets, e.repsMin, e.repsMax]).toEqual([3, null, null]);
    expect(e.notes).toContain("As written: 3 x 8, 10, 12");
  });
});

describe("image import fixes (2026-11-10, round 2): names read from an image", () => {
  // The app's library, as seeded.
  const LIBRARY = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "[A-Z_]+", "[A-Z_]+"\]/gm)].map((m, i) => ({ id: `lib-${i}`, name: m[1], userId: null }));

  it("a misread name's words that aren't an exercise's are found; real names, short words and numbers aren't questioned", () => {
    expect(unclearWords("SREB A BESS DOWN", LIBRARY)).toEqual(["sreb", "bess"]);
    expect(unclearWords("QUEER TRICEPS EXTENSION", LIBRARY)).toEqual(["queer"]);
    expect(unclearWords("Lying Log Curls", LIBRARY)).toEqual(["log"]);
    for (const real of ["NEUTRAL GRIP LAT PULL DOWN", "Pull-Ups / Lat Pulldowns", "Barbell Bent Over Rows", "Wide Grip Front Lat Pulldown", "Cable Crossover", "Preacher Curl", "Skull Crushers", "Zottman Curl", "DB Shoulder Press", "RDL", "Dumbbel Curl", "Leg Press 2"]) {
      expect(unclearWords(real, LIBRARY), real).toEqual([]);
    }
  });

  it("a known letter confusion is repaired only when exactly one reading is a word of exercise names", () => {
    expect(repairOcrName("TRIGEP PRESS DOWN", LIBRARY)).toBe("TRICEP PRESS DOWN");
    expect(repairOcrName("OVERHEAD TRIGEPS EXTENSION", LIBRARY)).toBe("OVERHEAD TRICEPS EXTENSION");
    expect(repairOcrName("Leg Gurl", LIBRARY)).toBe("Leg Curl");
    expect(repairOcrName("Barbell Rovv", LIBRARY)).toBe("Barbell Row");
    // Nothing known to repair it to: as read.
    expect(repairOcrName("SREB A BESS DOWN", LIBRARY)).toBe("SREB A BESS DOWN");
    expect(repairOcrName("Lying Log Curls", LIBRARY)).toBe("Lying Log Curls");
    // Known words are never touched.
    expect(repairOcrName("Cable Crossover", LIBRARY)).toBe("Cable Crossover");
  });

  it("a heading read on its own is a day's heading by the usual words, and nothing else", () => {
    for (const h of ["SESSION 2", "Monday", "DAY 3", "Push", "Workout B"]) expect(isPlanHeading(h), h).toBe(true);
    for (const n of ["BENCH PRESS 3 8-12", "3 DA 3 A 4", "EXERCISE SETS REPS", "FULL BODY ROUTINE", "SESSION ¢", ""]) expect(isPlanHeading(n), n).toBe(false);
  });
});

describe("QA17-8: a weight after the repetitions", () => {
  it.each(["Bench Press 3x8 - 60 kg", "Bench Press 3x8 – 60kg", "Bench Press 3 sets of 8 - 60 kg"])("%s", (line) => {
    expect(parseExerciseLine(line)).toMatchObject({ name: "Bench Press", sets: 3, repsMin: 8, repsMax: 8, weight: { value: 60, unit: "kg" }, notes: [] });
  });
  it.each(["Bench Press 3x8-10 - 60 kg", "Bench Press 3 sets of 8-10 – 60kg", "Bench Press 3 x 8 to 10 - 60 kg"])("after a range of repetitions: %s", (line) => {
    expect(parseExerciseLine(line)).toMatchObject({ name: "Bench Press", sets: 3, repsMin: 8, repsMax: 10, weight: { value: 60, unit: "kg" }, notes: [] });
  });
  it("a range of weights after the repetitions is still neither of them", () => {
    expect(parseExerciseLine("Bench Press 3x8-10 60-70 kg")).toMatchObject({ repsMin: 8, repsMax: 10, weight: null, notes: ["Weight as written: 60-70 kg"] });
  });
  it("ranges of repetitions are still ranges", () => {
    expect(parseExerciseLine("Bench Press 3x8 - 10")).toMatchObject({ repsMin: 8, repsMax: 10, weight: null });
    expect(parseExerciseLine("Bench Press 3 x 8-10 @ 60 kg")).toMatchObject({ repsMin: 8, repsMax: 10, weight: { value: 60, unit: "kg" } });
    expect(parseExerciseLine("Bench Press 3 x 8-10 kg")).toMatchObject({ repsMin: 8, repsMax: 10 });
  });
  it.each([["Bench Press,3x8,60kg", 3, 8, 60], ["Squat,100kg,5x5", 5, 5, 100], ["Squat 3 x 5,100 kg", 3, 5, 100], ["Squat 3 sets of 5,100 kg", 3, 5, 100]])("a comma between the parts: %s", (line, sets, reps, kg) => {
    expect(parseExerciseLine(line)).toMatchObject({ sets, repsMin: reps, weight: { value: kg, unit: "kg" } });
  });
  it("a comma for thousands isn't a smaller weight, or part of the name", () => {
    expect(parseExerciseLine("Deadlift 1,200 lb 3x5")).toMatchObject({ name: "Deadlift", weight: { value: 1200, unit: "lb" } });
    expect(parseExerciseLine("Squat 62,5 kg 3x5")).toMatchObject({ name: "Squat", weight: { value: 62.5, unit: "kg" } });
  });
});

describe("BH-1219: nothing is invented from a plan's numbers", () => {
  it.each([["Squat 3x8 2.5 min rest", 150], ["Squat 3x8 1,5 min rest", 90], ["Squat 3x8 90s rest", 90], ["Squat 3x8 2 min rest", 120], ["Squat 3x8 rest 1.25 min", 75], ["Squat 3x8, 60s rest", 60]])("%s rests %i seconds", (line, seconds) => {
    expect(parseExerciseLine(line)).toMatchObject({ restSeconds: seconds });
  });
  it.each([
    ["Bench Press 3x8 60kg/65kg/70kg", "60kg/65kg/70kg"], ["Bench Press 3x8 135/155/175 lb", "135/155/175 lb"],
    ["Bench Press 3x8 60 kg, 65 kg, 70 kg", "60 kg, 65 kg, 70 kg"], ["Bench Press 3x8 60 kg-70 kg", "60-70 kg"], ["DB Press 3x10 2x20kg", "2 x 20kg"],
  ])("several weights in a line are kept as written, and none is chosen: %s", (line, words) => {
    expect(parseExerciseLine(line)).toMatchObject({ sets: 3, weight: null, notes: [`Weight as written: ${words}`] });
  });
  it.each(["Bench Press 3x8/60kg", "Bench Press 3x8 @ 60kg", "Bench Press 3x8, 60 kg"])("one weight is still read: %s", (line) => {
    expect(parseExerciseLine(line)).toMatchObject({ repsMin: 8, weight: { value: 60, unit: "kg" } });
  });
  const cell = (weight: string) => parseWorkoutTable([["Exercise", "Sets", "Reps", "Weight"], ["Squat", "3", "8", weight]]).days[0].exercises[0];
  it.each(["60-70 kg", "60 to 70 kg", "60 kg-70 kg", "135/155/175 lb"])("a weight cell with several: %s", (weight) => {
    expect(cell(weight)).toMatchObject({ weight: null, notes: [`Weight as written: ${weight}`] });
  });
  it("a weight cell with one", () => {
    expect(cell("60 kg").weight).toEqual({ value: 60, unit: "kg" });
    expect(cell("@ 62.5kg").weight).toEqual({ value: 62.5, unit: "kg" });
    expect(cell("1,200 lb").weight).toEqual({ value: 1200, unit: "lb" });
  });
  it("a table of several weeks says they were joined", () => {
    const weeks = (second: string) => parseWorkoutTable([["Week", "Day", "Exercise", "Sets", "Reps"], ["1", "Day 1", "Squat", "3", "5"], [second, "Day 1", "Squat", "4", "5"]]).warnings.join(" ");
    expect(weeks("2")).toMatch(/2 different weeks/);
    expect(weeks("1")).not.toMatch(/weeks/);
  });
});
