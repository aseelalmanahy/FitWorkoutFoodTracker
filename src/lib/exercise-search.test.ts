// CR-0020 (exercise library addendum): the shared name matcher and the reviewed alias table, against the real seed.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXERCISE_ALIASES, type ExerciseAlias } from "./exercise-aliases";
import { aliasesMatching, exactAliasTarget, normalizeExerciseName, sameExerciseName, searchExercises } from "./exercise-search";
import { matchClassOf, matchExercise, type MatchClass } from "./workout-import/match";
import { REPO_ROOT } from "@/test/paths";

const seed = readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8");
const builtIns = [...seed.matchAll(/\["([^"]+)", "([A-Z_]+)", "([A-Z_]+)"\]/g)].map((m, i) => ({ id: `b${i}`, name: m[1], primaryMuscle: m[2], equipment: m[3], userId: null as string | null }));
const byName = new Map(builtIns.map((e) => [e.name, e]));

const EQUIPMENT_WORDS: [RegExp, string][] = [[/\b(dumbbell|db)\b/, "DUMBBELL"], [/\b(barbell|bb)\b/, "BARBELL"], [/\b(cable|rope)\b/, "CABLE"], [/\bmachine\b/, "MACHINE"], [/\b(kettlebell|kb)\b/, "KETTLEBELL"], [/\bband\b/, "BAND"]];
const ONE_SIDE = /\b(single|one arm|one leg|unilateral)\b/;

/** Every rule an alias table must keep. Empty when it keeps them all. */
function aliasProblems(aliases: readonly ExerciseAlias[], library = builtIns): string[] {
  const p: string[] = [];
  const names = new Map(library.map((e) => [e.name, e]));
  for (let i = 0; i < library.length; i++) for (let j = i + 1; j < library.length; j++) {
    if (sameExerciseName(library[i].name, library[j].name)) p.push(`two built-ins read the same: ${library[i].name} / ${library[j].name}`);
  }
  for (const [i, a] of aliases.entries()) {
    if (a.targets.length === 0) p.push(`${a.text}: no target`);
    if (a.kind === "exact" && a.targets.length !== 1) p.push(`${a.text}: an exact alias names one exercise`);
    for (const t of a.targets) if (!names.has(t)) p.push(`${a.text}: target "${t}" isn't a built-in exercise`);
    for (const e of library) if (sameExerciseName(a.text, e.name)) p.push(`${a.text}: reads the same as the built-in "${e.name}"`);
    for (const b of aliases.slice(i + 1)) if (sameExerciseName(a.text, b.text)) p.push(`${a.text}: reads the same as the alias "${b.text}"`);
    const words = normalizeExerciseName(a.text);
    const said = EQUIPMENT_WORDS.filter(([re]) => re.test(words)).map(([, equipment]) => equipment);
    // CR-0023: a `suggest` alias whose text names two pieces of equipment ("Dumbbell/Machine Chest Bench Press") is a
    // choice between them: every target is of one of the equipment named, and each one named has a target. A text that
    // names one piece of equipment, and every `exact` alias, keeps the rule as it was: every target is of that equipment.
    if (a.kind === "suggest" && said.length > 1) {
      for (const t of a.targets) if (names.get(t) && !said.includes(names.get(t)!.equipment)) p.push(`${a.text}: says ${said.join(" or ").toLowerCase()}, but "${t}" is ${names.get(t)!.equipment}`);
      for (const equipment of said) if (!a.targets.some((t) => names.get(t)?.equipment === equipment)) p.push(`${a.text}: says ${equipment.toLowerCase()}, but no target is`);
    } else for (const equipment of said) {
      for (const t of a.targets) if (names.get(t) && names.get(t)!.equipment !== equipment) p.push(`${a.text}: says ${equipment.toLowerCase()}, but "${t}" is ${names.get(t)!.equipment}`);
    }
    if (a.kind === "exact") for (const t of a.targets) {
      if (ONE_SIDE.test(words) !== ONE_SIDE.test(normalizeExerciseName(t))) p.push(`${a.text}: one side and both sides differ from "${t}"`);
    }
  }
  return p;
}

describe("the alias table", () => {
  it("keeps every rule, against the real seed", () => {
    expect(builtIns.length).toBe(128); // CR-0022: 47 + 81
    expect(aliasProblems(EXERCISE_ALIASES)).toEqual([]);
  });

  it.each<[string, ExerciseAlias[]]>([
    ["an alias listed twice", [{ text: "Bench Press", kind: "exact", targets: ["Barbell Bench Press"] }, { text: "bench press", kind: "exact", targets: ["Dumbbell Bench Press"] }]],
    ["an alias that is a built-in's name", [{ text: "Lat Pull Down", kind: "exact", targets: ["Lat Pulldown"] }]],
    ["equipment that doesn't match", [{ text: "Dumbbell Pushdown", kind: "exact", targets: ["Triceps Pushdown"] }]],
    ["one side against both", [{ text: "Single-Arm Lat Pulldown", kind: "exact", targets: ["Lat Pulldown"] }]],
    ["a target that isn't built in", [{ text: "Landmine Press", kind: "exact", targets: ["Landmine Shoulder Press"] }]], // deferred, not built in
    ["an exact alias for two exercises", [{ text: "Leg Curl", kind: "exact", targets: ["Seated Leg Curl", "Lying Leg Curl"] }]],
    // CR-0023: a choice between two pieces of equipment still can't offer a third, or leave one of the two out.
    ["a choice of equipment offering another", [{ text: "Dumbbell/Machine Chest Press", kind: "suggest", targets: ["Dumbbell Bench Press", "Cable Chest Press"] }]],
    ["a choice of equipment with one side missing", [{ text: "Dumbbell/Machine Chest Press", kind: "suggest", targets: ["Machine Chest Press", "Incline Machine Chest Press"] }]],
    ["an exact alias naming two pieces of equipment", [{ text: "Dumbbell/Machine Chest Press", kind: "exact", targets: ["Machine Chest Press"] }]],
  ])("catches %s", (_, bad) => {
    expect(aliasProblems(bad).length).toBeGreaterThan(0);
  });

  it("an exact alias stops choosing when a later addition makes it ambiguous", () => {
    const later = [...EXERCISE_ALIASES, { text: "Rope Pushdown", kind: "suggest" as const, targets: ["Triceps Pushdown"] }];
    expect(aliasProblems(later).length).toBeGreaterThan(0);
    expect(exactAliasTarget("Rope Pushdown", later)).toBeNull();
    expect(exactAliasTarget("Rope Pushdown")).toEqual({ target: "Triceps Pushdown", alias: "Rope Pushdown" });
  });
});

describe("one comparison of names", () => {
  it.each([
    ["Lat Pull Down", "Lat Pulldown"], ["Pushup", "Push-Up"], ["Skullcrusher", "Skull Crusher"], ["Tricep Pushdown", "Triceps Pushdown"],
    ["Leg Raises", "Leg Raise"], ["Incline Dumbbell Press", "Dumbbell Incline Press"], ["  barbell   bench press ", "Barbell Bench Press"],
  ])("%s is %s", (a, b) => expect(sameExerciseName(a, b)).toBe(true));

  it.each([["Seated Leg Curl", "Lying Leg Curl"], ["Romanian Deadlift", "Deadlift"], ["", ""]])("%s isn't %s", (a, b) => expect(sameExerciseName(a, b)).toBe(false));

  it("ambiguous text matches several aliases and chooses none", () => {
    expect(aliasesMatching("Lateral Raise").map((a) => a.kind)).toEqual(["suggest"]);
    expect(exactAliasTarget("Lateral Raise")).toBeNull();
    expect(exactAliasTarget("RDL")).toBeNull();
  });
});

describe("search (the exercise picker)", () => {
  const first = (q: string, list = builtIns, f = {}) => searchExercises(q, list, f)[0];

  it.each([
    ["RDL", "Romanian Deadlift", "matches “RDL”"],
    ["db bench", "Dumbbell Bench Press", "matches “DB Bench”"],
    ["lat pull down", "Lat Pulldown", null],
    ["Bulgarian Squat", "Bulgarian Split Squat", "matches “Bulgarian Squat”"],
    ["Rope Pushdown", "Triceps Pushdown", "matches “Rope Pushdown”"],
    ["Seated Hamstring Curl", "Seated Leg Curl", "matches “Seated Hamstring Curl”"],
    ["Leg Raises", "Hanging Leg Raise", "matches “Leg Raise”"],
    ["OHP", "Overhead Press", "matches “OHP”"],
  ])("“%s” finds %s first", (q, name, why) => {
    expect(first(q)).toEqual({ exercise: byName.get(name), why });
  });

  it("“Incline DB Press” finds Dumbbell Incline Press: words in any order, the abbreviation expanded", () => {
    expect(searchExercises("Incline DB Press", builtIns).map((h) => h.exercise.name)).toContain("Dumbbell Incline Press");
  });

  it("a word typed can be part of a name, and muscle and equipment labels count, saying so", () => {
    expect(searchExercises("pulldo", builtIns).map((h) => h.exercise.name)).toEqual(["Lat Pulldown", "Single-Arm Lat Pulldown", "Straight-Arm Cable Pulldown"]);
    const backCable = searchExercises("back cable", builtIns);
    expect(backCable.find((h) => h.exercise.name === "Lat Pulldown")?.why).toBe("matches “Back”, “Cable”");
  });

  it("a word found only inside another word ranks last: “back” is inside “Kickback”, which isn't a back exercise", () => {
    expect(searchExercises("back cable", builtIns).map((h) => h.exercise.name)).toEqual(["Lat Pulldown", "Seated Cable Row", "Single-Arm Cable Row", "Single-Arm Lat Pulldown", "Straight-Arm Cable Pulldown", "Cable Kickback"]);
    expect(searchExercises("pull down", builtIns).map((h) => h.exercise.name)).toEqual(["Lat Pulldown", "Single-Arm Lat Pulldown", "Straight-Arm Cable Pulldown"]);
  });

  it("filters by muscle and by equipment, together", () => {
    const hits = searchExercises("", builtIns, { muscle: "BACK", equipment: "CABLE" }).map((h) => h.exercise.name);
    expect(hits).toEqual(["Lat Pulldown", "Seated Cable Row", "Single-Arm Lat Pulldown", "Single-Arm Cable Row", "Straight-Arm Cable Pulldown"]);
    expect(searchExercises("row", builtIns, { equipment: "DUMBBELL" }).map((h) => h.exercise.name)).toEqual(["One-Arm Dumbbell Row"]);
  });

  it("the person's own exercise with the same name comes first, and nothing matches nonsense", () => {
    const mine = { id: "u1", name: "Lat pulldown", primaryMuscle: "BACK", equipment: "MACHINE", userId: "me" };
    expect(first("Lat Pulldown", [...builtIns, mine]).exercise).toBe(mine);
    expect(searchExercises("zzqx", builtIns)).toEqual([]);
  });

  it("an empty search lists everything in the order given", () => {
    expect(searchExercises("  ", builtIns).map((h) => h.exercise)).toEqual(builtIns);
  });
});

describe("plan import uses the same matcher", () => {
  it.each([
    ["Seated Hamstring Curl", "Seated Leg Curl", "Seated Hamstring Curl"],
    ["Rope Pushdown", "Triceps Pushdown", "Rope Pushdown"],
    ["DB Bench", "Dumbbell Bench Press", "DB Bench"],
    ["Bulgarian Squat", "Bulgarian Split Squat", "Bulgarian Squat"],
    ["Neutral Grip Lat Pull Down", "Lat Pulldown", "Neutral-Grip Lat Pulldown"],
  ])("an exact alias chooses: “%s” is %s", (text, name, via) => {
    expect(matchExercise(text, builtIns)).toEqual({ kind: "exact", exercise: byName.get(name), via });
  });

  it("spaced differently is the same name, with no alias needed", () => {
    expect(matchExercise("Lat Pull Down", builtIns)).toEqual({ kind: "exact", exercise: byName.get("Lat Pulldown") });
  });

  it.each([
    ["RDL", ["Romanian Deadlift", "Dumbbell Romanian Deadlift", "Single-Leg Romanian Deadlift"]],
    ["Leg Raises", ["Hanging Leg Raise"]],
    // CR-0023 (W-c15): a suggest alias's exercises in the alias's own order (the likeliest first), as the picker has
    // listed them since CR-0022. These four were "by likeness, then name" before: Machine Shoulder Press first,
    // Machine Preacher Curl first, the lunges and the leg curls alphabetically.
    ["Shoulder Press", ["Overhead Press", "Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press", "Machine Shoulder Press"]],
    // CR-0022 (review R1, R2): the plan's name doesn't say the equipment, so nothing is chosen for the person.
    ["Goblet Squat", ["Dumbbell Goblet Squat", "Kettlebell Goblet Squat"]],
    ["Preacher Curl", ["EZ-Bar Preacher Curl", "Machine Preacher Curl"]],
    ["Lunges", ["Walking Lunge", "Forward Lunge", "Reverse Lunge"]],
    ["Leg Curls", ["Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl"]],
    // CR-0023 (W-c14, owner W-3): one tap, never chosen for the person.
    ["Bent-Over Row", ["Barbell Row", "One-Arm Dumbbell Row"]],
    ["Bent Over Rows", ["Barbell Row", "One-Arm Dumbbell Row"]],
    ["Barbell Squats", ["Back Squat", "Front Squat"]],
    ["Squat", ["Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"]],
    ["Overhead Tricep Extension", ["Dumbbell Overhead Triceps Extension", "Overhead Cable Triceps Extension"]],
    ["OVERHEAD TRICEPS EXTENSION", ["Dumbbell Overhead Triceps Extension", "Overhead Cable Triceps Extension"]],
    ["Dumbbell Shoulder Press", ["Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"]],
    ["Incline Curl", ["Incline Dumbbell Curl"]],
  ])("a suggest alias only suggests: “%s”", (text, firstOnes) => {
    const m = matchExercise(text, builtIns);
    expect(m.kind).toBe("choose");
    if (m.kind === "choose") expect(m.suggestions.slice(0, firstOnes.length).map((e) => e.name)).toEqual(firstOnes);
    // W-c15: the same exercises, in the same order, are the row's one-tap choices.
    if (m.kind === "choose") expect(m.chips.map((e) => e.name)).toEqual(aliasesMatching(text)[0].targets.slice(0, 5));
  });

  // CR-0023 (W-c1, W4): one alias a reading. Each pair below reads the same, so two aliases would cancel each other.
  it.each([
    ["Barbell Bent Over Rows", "Barbell Row", "Barbell Bent Over Row"],
    ["Bent Over Barbell Row", "Barbell Row", "Barbell Bent Over Row"],
    ["TRICEP PRESS DOWN", "Triceps Pushdown", "Tricep Press Down"],
    ["Triceps Pressdown", "Triceps Pushdown", "Tricep Press Down"],
    ["DUMBBELL HAMMER CURL", "Hammer Curl", "Dumbbell Hammer Curl"],
    ["CABLE FACE PULLS", "Face Pull", "Cable Face Pull"],
    ["WIDE GRIP FRONT LAT PULLDOWN", "Lat Pulldown", "Wide Grip Front Lat Pulldown"],
    ["Front Lat Pulldown", "Lat Pulldown", "Front Lat Pulldown"],
  ])("CR-0023: “%s” names %s and its equipment, so it is chosen", (text, name, via) => {
    expect(matchExercise(text, builtIns)).toEqual({ kind: "exact", exercise: byName.get(name), via });
    expect(aliasesMatching(text)).toHaveLength(1);
  });

  it("CR-0023 (W-c15): one-tap choices come only from a suggest alias, from each side of an “A / B” row, or from names holding every word of the plan's", () => {
    const chips = (text: string) => { const m = matchExercise(text, builtIns); return m.kind === "choose" ? m.chips.map((e) => e.name) : `exact:${m.exercise.name}`; };
    // Each side of a choice, in the plan's order; a side that names nothing for certain offers nothing.
    expect(chips("Pull-Ups / Lat Pulldowns")).toEqual(["Pull-Up", "Lat Pulldown"]);
    expect(chips("Seated Cable Row or Barbell Row")).toEqual(["Seated Cable Row", "Barbell Row"]);
    expect(chips("Barbell or Goblet Squat")).toEqual(["Dumbbell Goblet Squat", "Kettlebell Goblet Squat"]);
    // Every word of the plan's name is in the exercise's: its abbreviation counts as the word it stands for.
    expect(chips("DB Shoulder Press")).toEqual(["Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"]);
    expect(chips("Incline Press")).toEqual(["Dumbbell Incline Press", "Incline Barbell Bench Press", "Incline Machine Chest Press", "Smith Machine Incline Press"]);
    // Alike, but not every word: suggested in the picker, never one tap. "Tricep Press Down" used to rank four presses first.
    for (const far of ["Lying Log Curls", "Zercher Carry", "Trigep Press Dovvn", "SREB A BESS DOWN", "Standing Cable Pallof Hold"]) expect(chips(far), far).toEqual([]);
    const log = matchExercise("Lying Log Curls", builtIns);
    expect(log.kind === "choose" && log.suggestions[0].name).toBe("Lying Leg Curl");
    // Never more than five, and the person's own exercise is among them like any other.
    const mine = [{ id: "u1", name: "Dumbbell Floor Press", userId: "me" }, { id: "u2", name: "Dumbbell Push Press", userId: "me" }];
    const many = matchExercise("Dumbbell Press", [...builtIns, ...mine]);
    expect(many.kind === "choose" && many.chips).toHaveLength(5);
    // CR-0023 (owner's three-table plan): a name of one word is its own exercise, or a family: the exercises that only
    // have the word in their names are other exercises, never one tap ("Curl" used to offer five of the curls here).
    for (const one of ["Curl", "Curls", "Crunches", "Shrugs", "Rows"]) expect(chips(one), one).toEqual([]);
    // A reviewed suggest alias is how a one-word name gets its choices; and one that is an exercise's own name still is it.
    expect(chips("Squats")).toEqual(["Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"]);
    expect(chips("Planks")).toBe("exact:Plank");
  });

  it("the person's own exercise named like an alias is theirs, not the alias's target", () => {
    const mine = { id: "u2", name: "Rope Pushdown", userId: "me" };
    expect(matchExercise("Rope Pushdown", [...builtIns, mine])).toEqual({ kind: "exact", exercise: mine });
  });

  it("the picker and the import agree on every exact alias", () => {
    for (const a of EXERCISE_ALIASES.filter((x) => x.kind === "exact")) {
      const imported = matchExercise(a.text, builtIns);
      expect(imported.kind === "exact" ? imported.exercise.name : null, a.text).toBe(a.targets[0]);
      expect(searchExercises(a.text, builtIns)[0]?.exercise.name, a.text).toBe(a.targets[0]);
    }
  });
});

// CR-0023: the names printed on the owner's original three-table plan (PUSH | PULL | FULL BODY), each with how it must
// stand against the library. Exact only where the text names one exercise and its equipment; a choice where it names
// more than one; and "not in the library" where the library has no such exercise, never something else in its place.
describe("CR-0023: the owner's three-table plan, name by name", () => {
  const rows: [string, MatchClass, string | string[]][] = [
    ["Dumbbell Incline Press", "exact", "Dumbbell Incline Press"],
    ["Dumbbell/Machine Chest Bench Press", "ambiguous", ["Dumbbell Bench Press", "Machine Chest Press"]],
    ["High-to-Low Cable Crossovers", "alias", "Cable Fly"],
    ["Dumbbell Shoulder Press", "ambiguous", ["Seated Dumbbell Shoulder Press", "Standing Dumbbell Shoulder Press"]],
    ["Dumbbell Lateral Raises", "exact", "Dumbbell Lateral Raise"],
    ["V-Bar Cable Pushdown", "alias", "Triceps Pushdown"],
    ["Crunches", "unrecognized", []],
    ["Lat Pulldowns", "exact", "Lat Pulldown"],
    ["Seated Cable Rows", "exact", "Seated Cable Row"],
    ["Shrugs (Barbell or Dumbbell)", "unrecognized", []],
    ["Face Pulls", "exact", "Face Pull"],
    ["Hammer Curls", "exact", "Hammer Curl"],
    ["Incline Dumbbell Curls", "exact", "Incline Dumbbell Curl"],
    ["Leg Raises", "ambiguous", ["Hanging Leg Raise", "Lying Leg Raise"]],
    ["Squats", "ambiguous", ["Back Squat", "Front Squat", "Bodyweight Squat", "Dumbbell Squat", "Hack Squat"]],
    ["Romanian Deadlift", "exact", "Romanian Deadlift"],
    ["Leg Press", "exact", "Leg Press"],
    ["Leg Extension", "exact", "Leg Extension"],
    ["Leg Curls", "ambiguous", ["Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl"]],
    ["Inner Thigh Machine", "alias", "Machine Hip Adduction"],
    ["Standing Calf Raises", "exact", "Standing Calf Raise"],
    ["Seated Calf Raises", "exact", "Seated Calf Raise"],
    ["Plank", "exact", "Plank"],
  ];
  it.each(rows)("“%s” is %s", (text, cls, what) => {
    const m = matchExercise(text, builtIns);
    expect(matchClassOf(m)).toBe(cls);
    if (m.kind === "exact") expect(m.exercise.name).toBe(what);
    else expect(m.chips.map((e) => e.name)).toEqual(what);
  });

  it("the library has no shrug and no plain crunch, so neither is given another exercise in its place", () => {
    expect(builtIns.filter((e) => /shrug/i.test(e.name))).toEqual([]);
    expect(builtIns.filter((e) => /crunch/i.test(e.name)).map((e) => e.name).sort()).toEqual(["Bicycle Crunch", "Cable Crunch", "Decline Crunch", "Reverse Crunch"]);
    for (const text of ["Crunches", "Shrugs", "Shrugs (Barbell or Dumbbell)"]) {
      const m = matchExercise(text, builtIns);
      expect(m.kind === "choose" && m.chips, text).toEqual([]);
    }
    // The picker still lists what is alike, for the person to look through: suggested there, never one tap.
    const crunch = matchExercise("Crunches", builtIns);
    expect(crunch.kind === "choose" && crunch.suggestions.every((e) => /Crunch/.test(e.name))).toBe(true);
  });

  it("a word the recognizer got wrong in one of them is no longer that name", () => {
    for (const text of ["V-Bar Cale Pushdown", "Hoh-%0- Low Cable Crossovers", "nner Thigh Machine"]) expect(matchExercise(text, builtIns).kind, text).toBe("choose");
  });
});

describe("CR-0022: the 81 additions", () => {
  it.each([
    ["High-to-Low Cable Fly", "Cable Fly"], ["Low to High Cable Flyes", "Cable Fly"], ["Pendlay Row", "Barbell Row"], ["Hex Bar Deadlift", "Trap-Bar Deadlift"],
    ["Trapbar Deadlift", "Trap-Bar Deadlift"], ["Pec Deck", "Pec Deck Fly"], ["DB RDL", "Dumbbell Romanian Deadlift"], ["SLDL", "Stiff-Leg Deadlift"],
    ["Hip Abduction Machine", "Machine Hip Abduction"], ["Front Dumbbell Raise", "Dumbbell Front Raise"], ["Rope Hammer Curls", "Cable Rope Hammer Curl"],
    ["Single Arm Cable Triceps Pushdown", "Single-Arm Cable Triceps Pushdown"], ["Step Ups", "Step-Up"], ["Burpees", "Burpee"], ["Good Mornings", "Good Morning"],
  ])("“%s” is %s", (text, name) => {
    const m = matchExercise(text, builtIns);
    expect(m.kind === "exact" ? m.exercise.name : m).toBe(name);
  });

  it("“RDL” in the picker lists the alias's exercises in its own order, and an abbreviation is never found inside a word", () => {
    expect(searchExercises("RDL", builtIns).map((h) => h.exercise.name)).toEqual(["Romanian Deadlift", "Dumbbell Romanian Deadlift", "Single-Leg Romanian Deadlift"]);
    expect(searchExercises("rdl", builtIns).map((h) => h.exercise.name)).not.toContain("Forward Lunge"); // "fo-rdl-unge"
  });

  it("review: a word that is a property of every object isn't an abbreviation, and nothing breaks on it", () => {
    expect(() => searchExercises("constructor", builtIns)).not.toThrow();
    expect(searchExercises("constructor", builtIns)).toEqual([]);
    expect(() => matchExercise("Constructor Press", builtIns)).not.toThrow();
    expect(searchExercises("ext", builtIns).every((h) => /\bext/i.test(h.exercise.name) || h.why !== null)).toBe(true);
  });

  it("a person's own “Goblet Squat” (35 test accounts have one) stays theirs, and no built-in reads the same", () => {
    const mine = { id: "u5", name: "Goblet Squat", userId: "me" };
    expect(matchExercise("Goblet Squat", [...builtIns, mine])).toEqual({ kind: "exact", exercise: mine });
    expect(builtIns.some((e) => sameExerciseName(e.name, "Goblet Squat"))).toBe(false);
  });
});
