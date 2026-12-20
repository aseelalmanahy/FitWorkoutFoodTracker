// The body map's drawing against the one list of muscles, and the map's choices against the filters they set.
import { describe, expect, it } from "vitest";
import { figure, VIEWS_OF } from "./body-figure";
import { chosenMuscle, filterExercises, filterForMuscle, musclesOf, PARTS_OF, type FilterExercise, type MuscleFilter } from "./exercise-filter";
import { EXERCISE_TARGETS } from "./exercise-targets";
import { MUSCLE_GROUPS } from "./labels";
import { MUSCLES, MUSCLE_IDS, relationTo } from "./muscles";

const drawn = (sex: "male" | "female") => (["front", "back"] as const).map((v) => figure(sex, v).shapes.map((s) => s.muscle));
const library: FilterExercise[] = Object.entries(EXERCISE_TARGETS).map(([name, t]) => ({ id: name, name, userId: null, primaryMuscle: MUSCLES[t.primary[0].split(":")[0] as keyof typeof MUSCLES].group, equipment: "BARBELL" }));
const names = (muscle: MuscleFilter, list = library) => Object.fromEntries(filterExercises(list, { query: "", muscle, equipment: "ALL", gym: null }).map((s) => [s.key, s.hits.map((h) => h.exercise.name).sort()]));

describe("the body map", () => {
  it("draws the same muscles for the male and female figures, on each side", () => {
    expect(drawn("female")).toEqual(drawn("male"));
  });
  it("draws all 29 muscles and no others, where VIEWS_OF says", () => {
    // Drawn once: each figure finds every region's inner point by a grid search, and calling it per muscle made this
    // test draw the figure about 117 times, over the 5 s limit when the whole suite loads the machine.
    const male = drawn("male");
    expect([...new Set(male.flat())].sort()).toEqual([...MUSCLE_IDS].sort());
    expect(MUSCLE_IDS).toHaveLength(29);
    for (const m of MUSCLE_IDS) expect(VIEWS_OF[m]).toEqual((["front", "back"] as const).filter((_, i) => male[i].includes(m)));
  });
  it.each(["male", "female"] as const)("gives every region of the %s figure a point inside the drawing", (sex) => {
    for (const v of ["front", "back"] as const) for (const s of figure(sex, v).shapes) expect(s.spot.r, s.muscle).toBeGreaterThan(1.5);
  });
});

describe("a muscle chosen on the map", () => {
  it.each(MUSCLE_IDS)("%s lists exactly the mapped exercises, main and other apart", (m) => {
    const got = names(filterForMuscle(m)), want = (rel: string) => Object.entries(EXERCISE_TARGETS).filter(([, t]) => relationTo(t, m) === rel).map(([n]) => n).sort();
    expect([got.primary ?? [], got.secondary ?? []]).toEqual([want("primary"), want("secondary")]);
    expect(chosenMuscle(filterForMuscle(m))).toBe(m);
  });
  it("is the whole group where the group is one muscle, so a person's own exercise isn't called unknown", () => {
    const own = { id: "mine", name: "My Squat", userId: "me", primaryMuscle: "QUADS", equipment: "BARBELL" };
    expect(filterForMuscle("quadriceps")).toEqual({ kind: "group", group: "QUADS" });
    expect(names(filterForMuscle("quadriceps"), [own])).toEqual({ primary: ["My Squat"] });
  });
  it("marks every muscle of a group or area, the muscle of an emphasis, and nothing for all or full body", () => {
    for (const g of MUSCLE_GROUPS) if (PARTS_OF[g].length) expect(musclesOf({ kind: "group", group: g }).every((m) => MUSCLES[m].group === g)).toBe(true);
    expect(musclesOf({ kind: "muscle", target: "pectoralis_major:upper" })).toEqual(["pectoralis_major"]);
    expect(musclesOf({ kind: "group", group: "FULL_BODY" })).toEqual([]);
    expect(musclesOf({ kind: "all" })).toEqual([]);
    expect(chosenMuscle({ kind: "area", area: "Upper body" })).toBeNull();
  });
});
