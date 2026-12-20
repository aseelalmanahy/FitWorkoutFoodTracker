// NUT-SCAN-3 prototype: one fixture per rule of docs/NUT_SCAN_3_PARSER_DESIGN.md (5.2), on synthetic positioned
// words. Most are the "null when ambiguous" rules: a value placed by doubtful geometry must never be returned as read.
import { describe, expect, it } from "vitest";
import type { LabelExtraction } from "@/lib/label-extraction";
import { classifyHeading, crossCheck, guarded, parsePositioned, type PWord } from "./positional-parse.proto";

const CH = 10, H = 20;
/** Words of one printed line: [text, x] pairs at the line's top y; each character CH wide, H high. */
const line = (y: number, ...items: [string, number][]): PWord[] =>
  items.flatMap(([text, x]) => {
    const out: PWord[] = [];
    let at = x;
    for (const w of text.split(" ")) { out.push({ text: w, x0: at, x1: at + w.length * CH, y0: y, y1: y + H }); at += (w.length + 1) * CH; }
    return out;
  });
const parse = (...lines: PWord[][]) => guarded(parsePositioned(lines.flat()).extraction);
const col = (e: LabelExtraction, basis: string) => e.columns.find((c) => c.basis === basis);
const val = (e: LabelExtraction, basis: string, k: "kcal" | "protein" | "carbs" | "fat" | "fiber") => {
  const f = col(e, basis)?.[k];
  return f?.status === "read" ? f.value : f?.status ?? "no column";
};

/** Nothing read anywhere: every field of every column is absent or unreadable. */
const nothingRead = (e: LabelExtraction) => e.columns.flatMap((c) => KEYS.map((k) => c[k].status)).every((s) => s !== "read");
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;

/** A clean two-column European table, rows 40 px apart. */
const table = (dy: (row: number) => number = () => 0) => [
  line(0, ["Nutrition information", 0]),
  line(40, ["Typical values", 0], ["per 100g", 300], ["per portion (15g)", 480]),
  line(80 + dy(0), ["Energy", 0]), line(80 + dy(0) * 0, ["2252kJ/539kcal", 270], ["336kJ/80kcal", 480]).map((w) => ({ ...w, y0: w.y0 + dy(0), y1: w.y1 + dy(0) })),
  line(120, ["Fat", 0]), line(120 + dy(1), ["30.9g", 300], ["4.6g", 500]),
  line(160, ["of which saturates", 0]), line(160 + dy(2), ["10.6g", 300], ["1.6g", 500]),
  line(200, ["Carbohydrate", 0]), line(200 + dy(3), ["57.5g", 300], ["8.6g", 500]),
  line(240, ["of which sugars", 0]), line(240 + dy(4), ["56.3g", 300], ["8.4g", 500]),
  line(280, ["Protein", 0]), line(280 + dy(5), ["6.3g", 300], ["0.9g", 500]),
  line(320, ["Salt", 0]), line(320 + dy(6), ["0.107g", 300], ["0.016g", 500]),
];

describe("positional parser prototype (NUT-SCAN-3)", () => {
  it("reads a clean two-column table: values, units, bases and the portion's size", () => {
    const e = parse(...table());
    expect(e.isNutritionLabel).toBe(true);
    expect([val(e, "per_100g", "kcal"), val(e, "per_100g", "fat"), val(e, "per_100g", "carbs"), val(e, "per_100g", "protein")]).toEqual([539, 30.9, 57.5, 6.3]);
    expect([val(e, "per_serving", "kcal"), val(e, "per_serving", "fat"), val(e, "per_serving", "carbs"), val(e, "per_serving", "protein")]).toEqual([80, 4.6, 8.6, 0.9]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 15, unit: "g" });
  });

  it("values printed half a row above their names (Marmite): nothing is read", () => {
    const e = parse(...table(() => -20));
    expect(e.isNutritionLabel).toBe(true);
    expect(nothingRead(e)).toBe(true);
  });

  it("a table drifting gently with the photo's perspective is still read; a whole-table shift is not", () => {
    const drift = parse(...table((r) => -6 + 2 * r));
    expect(val(drift, "per_100g", "fat")).toBe(30.9);
    expect(val(drift, "per_100g", "protein")).toBe(6.3);
    expect(nothingRead(parse(...table(() => -12)))).toBe(true); // every line 0.3 of a row high: shifted, not drifting
  });

  it("one line of numbers between two names: neither row gets it, and the rows apart from them are still read", () => {
    const e = parse(
      line(0, ["Typical values", 0], ["per 100g", 300]),
      line(40, ["Fat", 0]), line(40, ["3.0g", 300]),
      line(80, ["Carbohydrate", 0]), line(100, ["12.0g", 300]),
      line(120, ["Protein", 0]), line(120, ["2.0g", 300]),
      line(160, ["Fibre", 0]), line(160, ["1.0g", 300]),
    );
    expect(col(e, "per_100g")!.carbs.status).not.toBe("read");
    expect(col(e, "per_100g")!.protein.status).not.toBe("read"); // the stray line may be protein's too
    expect(col(e, "per_100g")!.fat).toMatchObject({ status: "read", value: 3 });
  });

  it("a number straddling two columns belongs to neither", () => {
    const e = parse(
      line(0, ["Typical values", 0], ["per 100g", 300], ["per bar (40g)", 480]),
      line(40, ["Fat", 0]), line(40, ["30.9g", 300], ["12.4g", 500]),
      line(80, ["Protein", 0]), line(80, ["6.3g", 300], ["2.5g", 500]),
      line(120, ["Carbohydrate", 0]), line(120, ["57.5g", 300], ["123.0g", 390]),
    );
    expect(val(e, "per_100g", "fat")).toBe(30.9);
    expect(val(e, "per_serving", "carbs")).not.toEqual(expect.any(Number));
  });

  it("two amounts in one cell: unreadable", () => {
    const e = parse(line(0, ["Nutrition facts per 100g", 0]), line(40, ["Fat", 0], ["3.0g 4.0g", 300]), line(80, ["Protein", 0], ["2.0g", 300]));
    expect(val(e, "per_100g", "fat")).toBe("unreadable");
    expect(val(e, "per_100g", "protein")).toBe(2);
  });

  it("units: from a unit column or the row's name; never assumed; two different units are unreadable", () => {
    const e = parse(
      line(0, ["Valeurs nutritionnelles", 0], ["pour 100g", 300]),
      line(40, ["Protéines", 0], ["g", 200], ["6.3", 300]),
      line(80, ["Fat (g)", 0], ["30.9", 300]),
      line(120, ["Carbohydrate", 0], ["57.5", 300]),
      line(160, ["Fibre (g)", 0], ["5mg", 300]),
    );
    expect(val(e, "per_100g", "protein")).toBe(6.3);
    expect(val(e, "per_100g", "fat")).toBe(30.9);
    expect(val(e, "per_100g", "carbs")).toBe("unreadable");
    expect(val(e, "per_100g", "fiber")).toBe("unreadable");
  });

  it("a reference-intake or %RI column is never a value column", () => {
    const e = parse(
      line(0, ["Typical values", 0], ["100g", 300], ["30g", 480], ["Reference Intakes", 620]),
      line(40, ["Fat", 0]), line(40, ["23g", 300], ["6.8g", 480], ["70g", 640]),
      line(80, ["Protein", 0]), line(80, ["7.7g", 300], ["2.3g", 480], ["50g", 640]),
    );
    expect([val(e, "per_100g", "fat"), val(e, "per_serving", "fat"), val(e, "per_100g", "protein"), val(e, "per_serving", "protein")]).toEqual([23, 6.8, 7.7, 2.3]);
    expect(e.columns).toHaveLength(2);
  });

  it("headings: two portion columns, or none recognized, give no values", () => {
    expect(classifyHeading("Pro/Pour").basis).toBe("unknown");
    expect(classifyHeading("pour/per/pro 100g").basis).toBe("per_100g");
    expect(classifyHeading("%RI per 21g").basis).toBe("ignore");
    expect(classifyHeading("Per portion (15g)")).toMatchObject({ basis: "per_serving", serving: { amount: 15, unit: "g" } });
    const e = parse(
      line(0, ["Typical values", 0], ["per bar (40g)", 300], ["per biscuit (12g)", 480]),
      line(40, ["Fat", 0]), line(40, ["12.4g", 300], ["3.7g", 500]),
      line(80, ["Protein", 0]), line(80, ["2.5g", 300], ["0.8g", 500]),
    );
    expect(nothingRead(e)).toBe(true);
    // None recognized ("dry", "cooked"): nothing read either, even though the panel says "per 100g" elsewhere.
    const none = parse(
      line(0, ["Nutrition per 100g", 0]),
      line(30, ["dry", 300], ["cooked", 480]),
      line(70, ["Fat", 0]), line(70, ["2.0g", 300], ["0.8g", 500]),
      line(110, ["Protein", 0]), line(110, ["12.0g", 300], ["4.5g", 500]),
    );
    expect(nothingRead(none)).toBe(true);
    // "per bar" and "per 2 bars": two portions, so neither is the serving.
    const one = parse(
      line(0, ["Typical values", 0], ["per bar (40g)", 300], ["per 2 bars (80g)", 480]),
      line(40, ["Fat", 0]), line(40, ["12.4g", 300], ["24.8g", 500]),
    );
    expect(one.columns).toEqual([]);
  });

  it("US panel: amounts following their names, per serving; calories' figure across the panel", () => {
    const e = parse(
      line(0, ["Nutrition Facts", 0]),
      line(30, ["Serving size 2 Tbsp (33g)", 0]),
      line(60, ["Calories", 0], ["190", 400]),
      line(100, ["Total Fat 16g", 0], ["21%", 420]),
      line(130, ["Total Carbohydrate 8g", 0], ["3%", 420]),
      line(160, ["Dietary Fiber less than 1g", 20], ["3%", 420]),
      line(190, ["Protein 7g", 0]),
    );
    expect([val(e, "per_serving", "kcal"), val(e, "per_serving", "fat"), val(e, "per_serving", "carbs"), val(e, "per_serving", "protein")]).toEqual([190, 16, 8, 7]);
    expect(val(e, "per_serving", "fiber")).toBe("unreadable"); // "less than 1g" isn't an exact amount
    expect(e.servingSize).toMatchObject({ status: "read", amount: 33, unit: "g" });
  });

  it("energy in kJ on one line and kcal on the next, with no name of its own", () => {
    const e = parse(
      line(0, ["Typical values", 0], ["Per 100g", 300], ["Per Biscuit", 480]),
      line(40, ["Energy", 0]), line(40, ["1839kJ", 300], ["184kJ", 500]),
      line(64, ["438kcal", 300], ["44kcal", 500]),
      line(100, ["Fat", 0]), line(100, ["14.4g", 300], ["1.4g", 500]),
    );
    expect([val(e, "per_100g", "kcal"), val(e, "per_serving", "kcal")]).toEqual([438, 44]);
  });

  it("a row whose name holds two rows' names is unreadable", () => {
    const e = parse(line(0, ["Nutrition per 100g", 0]), line(40, ["Glucides dont saturés", 0], ["7.9g", 300]), line(80, ["Protein", 0], ["2.0g", 300]));
    expect(val(e, "per_100g", "carbs")).toBe("unreadable");
  });

  it("a name over two lines, its amounts level with its first line", () => {
    const e = parse(
      line(0, ["Valeurs nutritionnelles", 0], ["pour 100g", 300]),
      line(40, ["Matières grasses/Fat/", 0]), line(40, ["9.8g", 300]),
      line(60, ["Vetten", 0]),
      line(100, ["Protéines/Protein", 0]), line(100, ["19.2g", 300]),
    );
    expect([val(e, "per_100g", "fat"), val(e, "per_100g", "protein")]).toEqual([9.8, 19.2]);
  });

  it("cross-check: a serving size the two columns contradict is removed, never corrected; a contradicting pair is removed", () => {
    const base = parse(
      line(0, ["Typical values", 0], ["per 100g", 300], ["per bar", 480]),
      line(40, ["Energy", 0]), line(40, ["481kcal", 300], ["241kcal", 500]),
      line(80, ["Fat", 0]), line(80, ["23.0g", 300], ["11.5g", 500]),
      line(120, ["Protein", 0]), line(120, ["8.6g", 300], ["9.9g", 500]),
    );
    const size = (amount: number) => ({ ...base, servingSize: { status: "read" as const, amount, unit: "g", printed: `${amount}g`, reason: null } });
    expect(crossCheck(size(150)).servingSize.status).toBe("unreadable");
    expect(crossCheck(size(50)).servingSize).toMatchObject({ status: "read", amount: 50 });
    const checked = crossCheck(size(50));
    expect([val(checked, "per_100g", "fat"), val(checked, "per_serving", "fat")]).toEqual([23, 11.5]);
    expect([val(checked, "per_100g", "protein"), val(checked, "per_serving", "protein")]).toEqual(["unreadable", "unreadable"]);
  });

  it("review H1: with two unknown columns, no amount is read, whatever is lost or placed after the name", () => {
    const lost = parse(
      line(0, ["Typical values per 100g", 0]),
      line(30, ["dry", 300], ["cooked", 480]),
      line(70, ["Fat", 0]), line(70, ["2.0g", 300], ["0.8g", 500]),
      line(110, ["Protein", 0]), line(110, ["4.5g", 500]), // "12.0g" lost in reading
    );
    expect(nothingRead(lost)).toBe(true);
    const inline = parse(
      line(0, ["Typical values per 100g", 0]),
      line(30, ["A", 300], ["B", 480]),
      line(70, ["Fat", 0]), line(70, ["2.0g", 300], ["0.8g", 500]),
      line(110, ["Carbohydrate 24g", 0]), line(110, ["60g", 500]),
    );
    expect(nothingRead(inline)).toBe(true);
  });

  it("review H2: the panel's basis isn't lent to a column when another basis is named on the panel", () => {
    const e = parse(
      line(0, ["Nutrition: per 100g see side panel", 0]),
      line(40, ["Per ½ pack", 300]),
      line(80, ["Fat", 0]), line(80, ["11.0g", 300]),
      line(120, ["Protein", 0]), line(120, ["9.0g", 300]),
    );
    expect(col(e, "per_100g")).toBeUndefined();
  });

  it("review H3: a calorie figure split over two lines is held; a whole one isn't", () => {
    const split = parse(line(0, ["Nutrition Facts", 0]), line(30, ["Amount Per Serving 1", 0]), line(60, ["Calories", 0], ["70", 400]), line(100, ["Total Fat 8g", 0]), line(130, ["Protein 3g", 0]));
    expect(col(split, "per_serving")!.kcal.status).toBe("unreadable");
    const whole = parse(line(0, ["Nutrition Facts", 0]), line(30, ["Amount Per Serving", 0]), line(60, ["Calories", 0], ["170", 400]), line(100, ["Total Fat 8g", 0]), line(130, ["Protein 3g", 0]));
    expect(val(whole, "per_serving", "kcal")).toBe(170);
  });

  it("review H3: a mark glued to the servings count makes it unreadable", () => {
    const e = parse(line(0, ["Nutrition Facts", 0]), line(30, ["About |4 servings per container", 0]), line(60, ["Calories", 0], ["170", 400]), line(100, ["Total Fat 8g", 0]), line(130, ["Protein 3g", 0]));
    expect(e.servingsPerContainer.status).toBe("unreadable");
  });

  it("review M2: drift seen at the top of a table never moves a lone line at the bottom onto another row", () => {
    const names = ["Fat", "of which saturates", "mono-unsaturates", "polyunsaturates", "Carbohydrate", "of which sugars", "polyols", "starch", "Fibre", "Protein"];
    const P = 40, top = 100;
    const at = (c: number) => c - H / 2;
    const e = parse(
      line(0, ["Typical values", 0], ["per 100g", 300]),
      ...names.map((n, i) => line(top + i * P - H / 2, [n, 0])),
      line(at(top - 0.18 * P), ["3.0g", 300]), line(at(top + 0.94 * P), ["1.0g", 300]),
      line(at(top + 2.06 * P), ["1.1g", 300]), line(at(top + 3.18 * P), ["0.5g", 300]),
      line(at(top + 9 * P), ["7.0g", 300]),
    );
    expect(val(e, "per_100g", "fiber")).not.toBe(7);
  });

  it("review M4: a doubled-looking g is still distrusted when the cell holds a percentage too", () => {
    const e = parse(line(0, ["Nutrition Facts", 0]), line(30, ["Serving size 1 cup (240ml)", 0]), line(60, ["Calories", 0], ["450", 400]), line(100, ["Total Fat", 0], ["379g 21%", 400]), line(130, ["Total Carbohydrate 20g", 0]), line(160, ["Protein 7g", 0]));
    expect(col(e, "per_serving")!.fat).toMatchObject({ status: "unreadable", reason: expect.stringContaining("misread") }); // 37 g agrees with 450 kcal
    expect(val(e, "per_serving", "carbs")).toBe(20);
  });

  it("review L1: two kJ figures and one kcal on a row give no kcal", () => {
    const e = parse(line(0, ["Typical values", 0], ["per 100g", 300]), line(40, ["Energy", 0], ["1839kJ 184kJ/44kcal", 280]), line(80, ["Fat", 0]), line(80, ["14.4g", 300]));
    expect(col(e, "per_100g")?.kcal.status ?? "absent").not.toBe("read");
  });

  it("review L2: a weight printed above a portion column isn't its serving size", () => {
    expect(classifyHeading("300g Per 2 biscuits").serving).toBeNull();
    expect(classifyHeading("per 2 cakes 25g").serving).toMatchObject({ amount: 25, unit: "g" });
    expect(classifyHeading("Per bar (40g)").serving).toMatchObject({ amount: 40, unit: "g" });
  });

  it("not a label: running text with one nutrient word gives nothing", () => {
    const e = parse(line(0, ["Ingredients: sugar, palm oil, hazelnuts 13%, protein 2g", 0]));
    expect(e.isNutritionLabel).toBe(false);
    expect(e.columns).toEqual([]);
  });
});
