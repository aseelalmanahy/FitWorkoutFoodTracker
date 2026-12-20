// Exercise Explorer, step 1: the muscle mapping against the real seed, and the combined filters.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_MUSCLES, atGym, countLabel, filterExercises, partLabel, PARTS_OF, type ExerciseFilters, type FilterExercise, type FilterGym, type MuscleFilter } from "./exercise-filter";
import { searchExercises } from "./exercise-search";
import { EXERCISE_TARGETS, targetsOf } from "./exercise-targets";
import { EQUIPMENT, MUSCLE_GROUPS } from "./labels";
import { EQUIPMENT_DETAIL } from "./movement-patterns";
import { MUSCLES, MUSCLE_IDS, emphasisOf, muscleOf, type Target } from "./muscles";
import { REPO_ROOT } from "@/test/paths";

const seed = readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8");
const builtIns: FilterExercise[] = [...seed.matchAll(/\["([^"]+)", "([A-Z_]+)", "([A-Z_]+)"\]/g)].map((m, i) => ({ id: `b${i}`, name: m[1], primaryMuscle: m[2], equipment: m[3], userId: null }));
const own = (name: string, primaryMuscle: string, equipment = "DUMBBELL"): FilterExercise => ({ id: `own-${name}`, name, primaryMuscle, equipment, userId: "me" });
const gym = (kinds: string[], machines: FilterGym["equipment"] = []): FilterGym => ({ id: "g", name: "City Gym", equipment: [...kinds.map((kind) => ({ kind, name: null, exerciseId: null })), ...machines] });
const run = (f: Partial<ExerciseFilters>, list = builtIns) => filterExercises(list, { query: "", muscle: ALL_MUSCLES, equipment: "ALL", gym: null, ...f });
const names = (s: ReturnType<typeof run>, key: string) => s.find((x) => x.key === key)?.hits.map((h) => h.exercise.name) ?? [];
const all = (s: ReturnType<typeof run>) => s.flatMap((x) => x.hits.map((h) => h.exercise.name));
const muscle = (target: Target): MuscleFilter => ({ kind: "muscle", target });
const everyTarget = MUSCLE_IDS.flatMap((m) => [m, ...(MUSCLES[m].emphases ?? []).map((e) => `${m}:${e}` as Target)]);

describe("the muscle mapping", () => {
  it("covers exactly the 128 built-in exercises", () => {
    expect(builtIns).toHaveLength(128);
    expect(Object.keys(EXERCISE_TARGETS).sort()).toEqual(builtIns.map((e) => e.name).sort());
  });
  it("uses only the map's 29 muscles and their emphases, with a main muscle, and never one muscle in both lists", () => {
    expect(MUSCLE_IDS).toHaveLength(29);
    for (const [name, t] of Object.entries(EXERCISE_TARGETS)) {
      expect(t.primary.length, name).toBeGreaterThan(0);
      for (const x of [...t.primary, ...t.secondary]) {
        expect(MUSCLE_IDS, `${name}: ${x}`).toContain(muscleOf(x));
        if (emphasisOf(x)) expect(MUSCLES[muscleOf(x)].emphases, `${name}: ${x}`).toContain(emphasisOf(x));
      }
      const ids = [...t.primary, ...t.secondary].map(muscleOf);
      expect(new Set(ids).size, name).toBe(ids.length);
    }
  });
  it("agrees with the group each exercise already has: one of its main muscles is in that group", () => {
    const odd = builtIns.filter((e) => e.primaryMuscle !== "FULL_BODY" && !targetsOf(e)!.primary.some((t) => MUSCLES[muscleOf(t)].group === e.primaryMuscle)).map((e) => e.name);
    expect(odd).toEqual([]);
  });
  it("gives a person's own exercise no muscles, even with a built-in's name", () => {
    expect(targetsOf(own("Plank", "CORE"))).toBeNull();
    expect(targetsOf({ name: "constructor", userId: null })).toBeNull();
  });
});

describe("the muscle filter", () => {
  it("reaches every exercise through each muscle it's mapped to, once, on the right side", () => {
    for (const target of everyTarget) {
      const s = run({ muscle: muscle(target) });
      expect(new Set(all(s)).size).toBe(all(s).length);
      const has = (ts: Target[]) => ts.some((t) => t === target || (!emphasisOf(target) && muscleOf(t) === target));
      expect(names(s, "primary"), target).toEqual(builtIns.filter((e) => has(EXERCISE_TARGETS[e.name].primary)).map((e) => e.name));
      expect(names(s, "secondary"), target).toEqual(builtIns.filter((e) => has(EXERCISE_TARGETS[e.name].secondary)).map((e) => e.name));
    }
  });
  it("offers every muscle and emphasis in some group, with no two buttons of a group alike", () => {
    const offered = MUSCLE_GROUPS.flatMap((g) => PARTS_OF[g]);
    const alone = MUSCLE_IDS.filter((m) => MUSCLE_IDS.filter((x) => MUSCLES[x].group === MUSCLES[m].group).length === 1 && !MUSCLES[m].emphases);
    expect(alone).toEqual(["triceps_brachii", "quadriceps", "hamstrings"]); // the group is the muscle
    expect([...offered, ...alone].sort()).toEqual([...everyTarget].sort());
    for (const g of MUSCLE_GROUPS) expect(new Set(PARTS_OF[g].map(partLabel)).size, g).toBe(PARTS_OF[g].length);
    expect(PARTS_OF.CHEST.map(partLabel)).toEqual(["Pectoralis major", "Upper chest", "Middle chest", "Lower chest", "Serratus"]);
  });
  it("a group keeps every exercise it listed before, and adds those that work it", () => {
    for (const g of MUSCLE_GROUPS) {
      const s = run({ muscle: { kind: "group", group: g } });
      expect(names(s, "primary"), g).toEqual(expect.arrayContaining(builtIns.filter((e) => e.primaryMuscle === g).map((e) => e.name)));
    }
    const triceps = run({ muscle: { kind: "group", group: "TRICEPS" } });
    expect(names(triceps, "primary")).toContain("Dip");
    expect(names(triceps, "secondary")).toContain("Barbell Bench Press");
  });
  it("an emphasis keeps only what leans towards it; an area covers its side of the body", () => {
    expect(names(run({ muscle: muscle("pectoralis_major:upper") }), "primary")).toContain("Dumbbell Incline Press");
    expect(all(run({ muscle: muscle("pectoralis_major:upper") }))).not.toContain("Barbell Bench Press");
    const lower = run({ muscle: { kind: "area", area: "Lower body" } });
    expect(names(lower, "primary")).toEqual(expect.arrayContaining(["Back Squat", "Deadlift", "Standing Calf Raise"]));
    expect(all(lower)).not.toContain("Barbell Curl");
  });
  it("says a person's own exercise is theirs, instead of guessing its part", () => {
    const list = [...builtIns, own("Svend Press", "CHEST"), own("Neck Curl", "OTHER")];
    expect(names(run({ muscle: { kind: "group", group: "CHEST" } }, list), "primary")).toContain("Svend Press");
    const upper = run({ muscle: muscle("pectoralis_major:upper") }, list);
    expect(names(upper, "unknown")).toEqual(["Svend Press"]);
    expect([...names(upper, "primary"), ...names(upper, "secondary")]).not.toContain("Svend Press");
    expect(names(run({ muscle: { kind: "area", area: "Lower body" } }, list), "unknown")).toEqual(["Neck Curl"]);
  });
});

describe("equipment and gym", () => {
  it("each kind of equipment lists all of its exercises, and together they're the whole library", () => {
    const per = EQUIPMENT.map((equipment) => all(run({ equipment })));
    expect(per.flat().sort()).toEqual(builtIns.map((e) => e.name).sort());
    for (const [i, equipment] of EQUIPMENT.entries()) expect(per[i]).toEqual(builtIns.filter((e) => e.equipment === equipment).map((e) => e.name));
  });
  it("a gym shows what its equipment allows, and bodyweight always", () => {
    const home = all(run({ gym: gym(["DUMBBELL"]) }));
    expect(home).toEqual(builtIns.filter((e) => ["DUMBBELL", "BODYWEIGHT"].includes(e.equipment)).map((e) => e.name));
  });
  it("a gym with nothing set up hides nothing", () => {
    expect(all(run({ gym: gym([]) }))).toHaveLength(128);
  });
  it("special equipment is said to be needed, never claimed, unless the gym has a machine saved for that exercise", () => {
    const hits = run({ gym: gym(["MACHINE"]) }).flatMap((s) => s.hits);
    const smith = builtIns.find((e) => e.name === "Smith Machine Squat")!;
    expect(hits.find((h) => h.exercise.name === smith.name)?.needs).toBe("a Smith machine");
    expect(hits.find((h) => h.exercise.name === "Leg Press")?.needs).toBeNull();
    expect(atGym(smith, gym([], [{ kind: "MACHINE", name: "Smith 1", exerciseId: smith.id }]))).toEqual({ possible: true, needs: null });
    expect(atGym(smith, gym(["DUMBBELL"])).possible).toBe(false);
    for (const n of Object.keys(EQUIPMENT_DETAIL)) expect(builtIns.map((e) => e.name)).toContain(n);
  });
});

describe("all filters together", () => {
  it("every one narrows the result, with a search as well", () => {
    const f = { muscle: { kind: "group", group: "BACK" } as MuscleFilter, gym: gym(["CABLE", "DUMBBELL"]) };
    expect(names(run({ ...f, equipment: "CABLE", query: "row" }), "primary")).toEqual(["Seated Cable Row", "Single-Arm Cable Row"]);
    for (const e of run(f).flatMap((s) => s.hits)) expect(["CABLE", "DUMBBELL", "BODYWEIGHT"]).toContain(e.exercise.equipment);
    expect(run({ ...f, equipment: "BARBELL" })).toEqual([]);
  });
  it("never cuts a result short", () => {
    expect(all(run({}))).toHaveLength(128);
    const many = Array.from({ length: 500 }, (_, i) => own(`Press ${i}`, "CHEST"));
    expect(all(run({ query: "press", muscle: { kind: "group", group: "CHEST" } }, many))).toHaveLength(500);
  });
  it("the count says what's listed", () => {
    const m = muscle("deltoid_posterior"), s = run({ muscle: m });
    expect(countLabel(s, m)).toBe(`${all(s).length} exercises: ${names(s, "primary").length} mainly, ${names(s, "secondary").length} also`);
    expect(countLabel(run({}), ALL_MUSCLES)).toBe("128 exercises");
    expect(countLabel([], m)).toBe("0 exercises");
  });
});

describe("searching by a muscle's name", () => {
  const search = (q: string) => searchExercises(q, builtIns);
  it.each([["rear delts", "Face Pull"], ["pecs", "Push-Up"], ["lats", "Pull-Up"], ["lower back", "Deadlift"], ["inner thighs", "Machine Hip Adduction"], ["obliques", "Pallof Press"], ["upper chest", "Incline Barbell Bench Press"]])("“%s” finds %s as a main muscle", (q, name) => {
    expect(search(q).find((h) => h.exercise.name === name)?.why ?? "").toMatch(/^(mainly works|matches)/);
  });
  it("puts main muscles before the others, and says which they are", () => {
    const hits = search("rear delts").map((h) => h.why);
    expect(hits).toEqual([...hits].sort((a, b) => Number(a?.startsWith("also") ?? false) - Number(b?.startsWith("also") ?? false)));
    expect(search("rear delts").find((h) => h.exercise.name === "Barbell Row")?.why).toBe("also works Rear delts");
  });
  it("needs the whole muscle name, so a shared word finds nothing new", () => {
    expect(search("middle").map((h) => h.why)).toEqual([]);
    expect(search("back").every((h) => !h.why?.includes("works Lower back"))).toBe(true);
  });
});
