import { describe, expect, it } from "vitest";
import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrition";
import { compareWithRecord, labelNumber, recordContainer, recordOwnServing, roundingTolerance, type LabelSide, type RecordSide } from "./compare";
import { recordServing } from "./own-version";
import { REALGOOD_PRINTED, REALGOOD_RECORD } from "./cr23-fixtures";

const n = labelNumber;
const values = (v: Partial<Record<NutrientKey, string | null>>): LabelSide["values"] => {
  const out = {} as LabelSide["values"];
  for (const k of NUTRIENT_KEYS) out[k] = n(v[k] ?? null);
  return out;
};
/** The owner's label as printed on the package: 4 oz (112 g), 5 servings, 170 kcal, 23 g, 5 g, 6 g, 1 g. */
const ownerLabel = (over: Partial<LabelSide> = {}): LabelSide => ({
  basis: "per_serving",
  servingAmount: n(REALGOOD_PRINTED.servingAmount),
  servingUnit: REALGOOD_PRINTED.servingUnit,
  servingsPerContainer: n(REALGOOD_PRINTED.servingsPerContainer),
  values: values(REALGOOD_PRINTED),
  ...over,
});
const states = (c: ReturnType<typeof compareWithRecord>) => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, c.fields[k].state]));
/** A drink, measured in millilitres. */
const DRINK: RecordSide = { basisUnit: "ML", per100: { kcal: 42, protein: 0, carbs: 10.6, fat: 0, fiber: null }, servings: [{ label: "1 serving · 330 ml", amount: 330, isDefault: true }, { label: "100 ml", amount: 100 }] };

describe("CR-0023 F3: a number as the label gives it", () => {
  it.each([["170", 170, 0], ["2.5", 2.5, 1], ["12,5", 12.5, 1], [".5", 0.5, 1], ["0", 0, 0], ["0.50", 0.5, 2], [" 23 ", 23, 0]] as const)('"%s" is %d to %d decimals', (text, value, decimals) => {
    expect(labelNumber(text)).toEqual({ value, decimals });
  });
  it("a number is taken at the precision it's written with", () => {
    expect(labelNumber(6)).toEqual({ value: 6, decimals: 0 });
    expect(labelNumber(0.5)).toEqual({ value: 0.5, decimals: 1 });
  });
  it.each(["", "   ", "abc", "12g", "-1", "1,200", "1.2.3", "12.", "<1", null, undefined])("%j isn't a number, and isn't 0", (text) => {
    expect(labelNumber(text)).toBeNull();
  });
});

describe("CR-0023 F3: per serving, with the serving size in the record's unit", () => {
  const c = compareWithRecord(ownerLabel(), REALGOOD_RECORD);

  it("puts the record on the label's serving: its per-100 values × 112 ÷ 100, named as that", () => {
    expect(c.notComparable).toBeNull();
    expect(c.basis).toBe("the record, for 112 g");
    expect(c.fields.kcal).toMatchObject({ label: 170, record: 180, basis: "the record, for 112 g" });
    expect(c.fields.protein.record).toBe(22.717);
    expect(c.fields.carbs.record).toBe(4.938);
    expect(c.fields.fat.record).toBe(6.914);
    expect(c.fields.fiber.record).toBe(0.988);
  });

  it("finds the owner's two real differences, and no others", () => {
    expect(states(c)).toEqual({ kcal: "differs", protein: "same", carbs: "same", fat: "differs", fiber: "same" });
    expect(c.fields.kcal.difference).toBe(-10);
    expect(c.fields.fat.difference).toBe(-0.914);
  });

  it("a gap the label's rounding explains is the same value, marked as rounded, with no difference", () => {
    for (const k of ["protein", "carbs", "fiber"] as const) expect(c.fields[k]).toMatchObject({ state: "same", rounded: true, difference: null });
  });

  it("the serving itself is compared with the record's own serving, in the same unit", () => {
    expect(recordOwnServing(REALGOOD_RECORD)).toMatchObject({ amount: 113.398 });
    expect(recordOwnServing(REALGOOD_RECORD)?.amount).toBe(recordServing(REALGOOD_RECORD).amount); // the one the manual form shows
    expect(c.fields.servingSize).toMatchObject({ label: 112, record: 113.398, state: "differs", difference: -1.398 });
    expect(compareWithRecord(ownerLabel({ servingAmount: n("113") }), REALGOOD_RECORD).fields.servingSize).toMatchObject({ state: "same", rounded: true });
  });

  it("the record isn't scaled to the record's own serving, or to anything but the label's", () => {
    const bigger = compareWithRecord(ownerLabel({ servingAmount: n("224") }), REALGOOD_RECORD);
    expect(bigger.basis).toBe("the record, for 224 g");
    expect(bigger.fields.kcal.record).toBe(359.999);
  });
});

describe("CR-0023 F3: a per-100 column needs no serving size", () => {
  // The label's own per-100 g figures, from the table in docs/qa-evidence/CR-0023/trace/food-ui-before.md.
  const per100 = values({ kcal: "152", protein: "20.5", carbs: "4.5", fat: "5.4", fiber: "0.9" });

  it("per 100 g beside a record measured in g: the record's per-100 values, directly", () => {
    const c = compareWithRecord(ownerLabel({ basis: "per_100g", values: per100, servingAmount: null, servingUnit: null }), REALGOOD_RECORD);
    expect(c.notComparable).toBeNull();
    expect(c.basis).toBe("the record, per 100 g");
    expect(NUTRIENT_KEYS.map((k) => c.fields[k].record)).toEqual([160.714, 20.283, 4.409, 6.173, 0.882]);
    expect(states(c)).toEqual({ kcal: "differs", protein: "differs", carbs: "differs", fat: "differs", fiber: "same" });
    expect(c.fields.kcal.difference).toBe(-8.714);
  });

  it("the serving size changes nothing in a per-100 comparison", () => {
    const a = compareWithRecord(ownerLabel({ basis: "per_100g", values: per100 }), REALGOOD_RECORD);
    const b = compareWithRecord(ownerLabel({ basis: "per_100g", values: per100, servingAmount: n("30") }), REALGOOD_RECORD);
    for (const k of NUTRIENT_KEYS) expect(a.fields[k]).toEqual(b.fields[k]);
  });

  it("per 100 ml beside a record measured in ml: the same, in millilitres", () => {
    const c = compareWithRecord({ basis: "per_100ml", servingAmount: null, servingUnit: null, servingsPerContainer: null, values: values({ kcal: "42", protein: "0", carbs: "10.6", fat: "0" }) }, DRINK);
    expect(c.basis).toBe("the record, per 100 ml");
    expect(states(c)).toEqual({ kcal: "same", protein: "same", carbs: "same", fat: "same", fiber: "both_missing" });
    expect(c.fields.kcal).toMatchObject({ label: 42, record: 42, rounded: false });
  });
});

describe("CR-0023 F3: grams are never converted to millilitres", () => {
  const noNumbers = (c: ReturnType<typeof compareWithRecord>) => {
    expect(c.basis).toBeNull();
    for (const k of NUTRIENT_KEYS) expect(c.fields[k]).toMatchObject({ state: "not_comparable", record: null, difference: null, basis: null });
  };

  it("a per-100 g column beside a record in ml: no number, no difference, and the reason in words", () => {
    const c = compareWithRecord(ownerLabel({ basis: "per_100g" }), DRINK);
    noNumbers(c);
    expect(c.notComparable).toMatch(/per 100 g, but the record is measured in ml\. Grams and millilitres aren't converted/);
    expect(c.fields.kcal.label).toBe(170); // the label's own number is still its own
  });

  it("a per-100 ml column beside a record in g", () => {
    const c = compareWithRecord(ownerLabel({ basis: "per_100ml" }), REALGOOD_RECORD);
    noNumbers(c);
    expect(c.notComparable).toMatch(/per 100 ml, but the record is measured in g/);
  });

  it("a serving in ml beside a record in g, and the reverse", () => {
    const ml = compareWithRecord(ownerLabel({ servingAmount: n("250"), servingUnit: "ML" }), REALGOOD_RECORD);
    noNumbers(ml);
    expect(ml.notComparable).toMatch(/serving is in ml, but the record is measured in g/);
    expect(ml.fields.servingSize).toMatchObject({ state: "not_comparable", label: 250, record: null });
    const g = compareWithRecord(ownerLabel(), DRINK);
    noNumbers(g);
    expect(g.notComparable).toMatch(/serving is in g, but the record is measured in ml/);
  });

  it("a per-serving column with no serving size in g or ml: nothing is assumed", () => {
    for (const label of [ownerLabel({ servingAmount: null }), ownerLabel({ servingUnit: null }), ownerLabel({ servingAmount: n("0") })]) {
      const c = compareWithRecord(label, REALGOOD_RECORD);
      noNumbers(c);
      expect(c.notComparable).toMatch(/serving's size in g isn't filled in[\s\S]*It won't be guessed/);
    }
    // An amount with no unit isn't compared with the record's serving either.
    expect(compareWithRecord(ownerLabel({ servingUnit: null }), REALGOOD_RECORD).fields.servingSize.state).toBe("not_comparable");
    expect(compareWithRecord(ownerLabel({ servingAmount: null }), REALGOOD_RECORD).fields.servingSize).toMatchObject({ state: "record_only", label: null, record: 113.398 });
  });
});

describe("CR-0023 F3: a missing value is missing, never 0", () => {
  const record: RecordSide = { ...REALGOOD_RECORD, per100: { ...REALGOOD_RECORD.per100, fiber: null, carbs: 0 } };

  it("the label has it and the record doesn't", () => {
    const c = compareWithRecord(ownerLabel(), record);
    expect(c.fields.fiber).toMatchObject({ state: "label_only", label: 1, record: null, difference: null });
  });

  it("the record has it and the label doesn't", () => {
    const c = compareWithRecord(ownerLabel({ values: values({ ...REALGOOD_PRINTED, fat: null }) }), record);
    expect(c.fields.fat).toMatchObject({ state: "record_only", label: null, record: 6.914, difference: null });
  });

  it("neither has it", () => {
    expect(compareWithRecord(ownerLabel({ values: values({ ...REALGOOD_PRINTED, fiber: null }) }), record).fields.fiber).toMatchObject({ state: "both_missing", label: null, record: null });
  });

  it("a printed 0 is a value, and a missing value is never treated as that 0", () => {
    const zero = compareWithRecord(ownerLabel({ values: values({ ...REALGOOD_PRINTED, fiber: "0", carbs: null }) }), record);
    expect(zero.fields.fiber.state).toBe("label_only"); // 0 on the label, nothing in the record: not "same"
    expect(zero.fields.carbs).toMatchObject({ state: "record_only", record: 0 }); // 0 in the record, nothing on the label: not "same"
    expect(compareWithRecord(ownerLabel({ values: values({ ...REALGOOD_PRINTED, carbs: "0" }) }), record).fields.carbs).toMatchObject({ state: "same", rounded: false });
  });

  it("servings per container the record doesn't have are the label's alone", () => {
    expect(compareWithRecord(ownerLabel(), REALGOOD_RECORD).fields.servingsPerContainer).toMatchObject({ state: "label_only", label: 5, record: null });
    expect(compareWithRecord(ownerLabel({ servingsPerContainer: null }), REALGOOD_RECORD).fields.servingsPerContainer.state).toBe("both_missing");
  });
});

describe("CR-0023 F3: rounding gaps aren't differences", () => {
  const flat = (per100: number): RecordSide => ({ basisUnit: "G", per100: { kcal: per100, protein: per100, carbs: per100, fat: per100, fiber: per100 }, servings: [] });
  const at100 = (key: NutrientKey, printed: string, record: number) =>
    compareWithRecord({ basis: "per_100g", servingAmount: null, servingUnit: null, servingsPerContainer: null, values: values({ [key]: printed }) }, flat(record)).fields[key];

  it("calories: within 0.5 of the printed number", () => {
    expect(roundingTolerance("kcal", n("180")!)).toBe(0.5);
    expect(at100("kcal", "180", 179.6).state).toBe("same");
    expect(at100("kcal", "180", 180.5).state).toBe("same");
    expect(at100("kcal", "180", 180.6)).toMatchObject({ state: "differs", difference: -0.6 });
    expect(at100("kcal", "180", 179.4).state).toBe("differs");
  });

  it("grams: within the precision the label prints", () => {
    expect(roundingTolerance("fat", n("6")!)).toBe(0.5);
    expect(roundingTolerance("fat", n("2.5")!)).toBe(0.05);
    expect(at100("fat", "6", 6.5).state).toBe("same");
    expect(at100("fat", "6", 6.51).state).toBe("differs");
    expect(at100("fat", "6", 5.5).state).toBe("same");
    expect(at100("fat", "2.5", 2.54).state).toBe("same");
    expect(at100("fat", "2.5", 2.56).state).toBe("differs");
    expect(at100("fiber", "0", 0.4)).toMatchObject({ state: "same", rounded: true }); // "0 g" on a label covers up to 0.5
  });

  it("an identical number is the same without rounding", () => {
    expect(at100("protein", "20", 20)).toMatchObject({ state: "same", rounded: false });
  });
});

describe("CR-0023 F3: the whole container", () => {
  it("the label's total is derived, serving × servings; the record's isn't given when the record has no container", () => {
    const c = compareWithRecord(ownerLabel(), REALGOOD_RECORD).container!;
    expect(c).toMatchObject({ servings: 5, amount: 560, unit: "G", record: null, recordAmount: null });
    expect(c.label).toEqual({ kcal: 850, protein: 115, carbs: 25, fat: 30, fiber: 5 });
  });

  it("a value the label doesn't have stays missing in the total", () => {
    expect(compareWithRecord(ownerLabel({ values: values({ ...REALGOOD_PRINTED, fiber: null }) }), REALGOOD_RECORD).container!.label!.fiber).toBeNull();
  });

  it("no servings per container, no container", () => {
    expect(compareWithRecord(ownerLabel({ servingsPerContainer: null }), REALGOOD_RECORD).container).toBeNull();
    expect(compareWithRecord(ownerLabel({ servingsPerContainer: n("0") }), REALGOOD_RECORD).container).toBeNull();
  });

  it("without a serving size the label's per-serving total is still its own arithmetic, with no weight claimed", () => {
    const c = compareWithRecord(ownerLabel({ servingAmount: null }), REALGOOD_RECORD).container!;
    expect(c).toMatchObject({ amount: null, unit: null });
    expect(c.label!.kcal).toBe(850);
  });

  it("a per-100 g column: its values for the container's weight, only when the serving is in grams", () => {
    const per100 = values({ kcal: "152", protein: "20.5", carbs: "4.5", fat: "5.4", fiber: "0.9" });
    expect(compareWithRecord(ownerLabel({ basis: "per_100g", values: per100 }), REALGOOD_RECORD).container!.label).toEqual({ kcal: 851.2, protein: 114.8, carbs: 25.2, fat: 30.24, fiber: 5.04 });
    expect(compareWithRecord(ownerLabel({ basis: "per_100g", values: per100, servingUnit: "ML" }), REALGOOD_RECORD).container!.label).toBeNull();
    expect(compareWithRecord(ownerLabel({ basis: "per_100g", values: per100, servingAmount: null }), REALGOOD_RECORD).container!.label).toBeNull();
  });

  it("the record's total only when the record has its own container serving, in the same unit", () => {
    const withBox: RecordSide = { basisUnit: "G", per100: { kcal: 200, protein: 6.667, carbs: 6.667, fat: 16.667, fiber: null }, servings: [{ label: "2 tbsp (30 g)", amount: 30, isDefault: true }, { label: "1 container (450 g)", amount: 450 }, { label: "100 g", amount: 100 }] };
    expect(recordContainer(withBox)).toMatchObject({ amount: 450 });
    const label: LabelSide = { basis: "per_serving", servingAmount: n("30"), servingUnit: "G", servingsPerContainer: n("15"), values: values({ kcal: "60", protein: "2", carbs: "2", fat: "5" }) };
    const c = compareWithRecord(label, withBox);
    expect(c.fields.servingsPerContainer).toMatchObject({ state: "same", label: 15, record: 15 });
    expect(c.container).toMatchObject({ servings: 15, amount: 450, recordAmount: 450, record: { kcal: 900, fiber: null } });
    // The same record beside a label measured in ml: its container total isn't offered.
    expect(compareWithRecord({ ...label, servingUnit: "ML" }, withBox).container).toMatchObject({ record: null, recordAmount: null });
    expect(recordContainer(REALGOOD_RECORD)).toBeNull();
  });
});

describe("CR-0023 F3: several servings change nothing in the comparison", () => {
  it("takes the label and the record only: how many servings are eaten is chosen at the log step", () => {
    expect(compareWithRecord.length).toBe(2);
  });

  it("the comparison stays per one serving whatever the container holds", () => {
    const one = compareWithRecord(ownerLabel({ servingsPerContainer: n("1") }), REALGOOD_RECORD);
    const five = compareWithRecord(ownerLabel({ servingsPerContainer: n("5") }), REALGOOD_RECORD);
    const none = compareWithRecord(ownerLabel({ servingsPerContainer: null }), REALGOOD_RECORD);
    for (const k of [...NUTRIENT_KEYS, "servingSize"] as const) {
      expect(five.fields[k]).toEqual(one.fields[k]);
      expect(none.fields[k]).toEqual(one.fields[k]);
    }
    expect(five.basis).toBe("the record, for 112 g");
  });
});
