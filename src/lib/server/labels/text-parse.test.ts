// AI-01: label text to a draft extraction. The OCR texts below are exactly what tesseract.js 6.0.1 read from rendered
// labels on 2026-11-07, misreadings included. No OCR runs here.
import { describe, expect, it } from "vitest";
import { amounts, labelNumber, mergeReadings, misreadG, parseLabelText, repairNutrientName, repairServingName, splitAbove, splitNutrients, voteReadings } from "./text-parse";
import { checkLabelExtraction, holdBackUnsupported, parseLabelExtraction } from "@/lib/label-extraction";
import ownerReadings from "./owner-label.readings.fixture.json";

const US_OCR = `Nutrition Facts

8 servings per container

Serving size 2/3 cup (55g)
|
Amount per serving

Calories 230
Total Fat 8g

Saturated Fat 1g

Sodium 160mg

Total Carbohydrate 37g

Dietary Fiber 4g

Total Sugars 12g

Protein 3g`;

const US_OCR_MISREAD = US_OCR.replace("(55g)", "(559)");

const EU_OCR = `Nutrition information
Per100 g       Per 30 g portion
Energy         1580 kJ / 375 kcal 474 kJ / 113 kcal
Fat               6,59                   20g
Carbohydrate 62g                   1949
Fibre             90g                   2,79
Protein           129                    3649
Salt            0,02 ¢g              0,019`;

const EU_CLEAN = `Nutrition information
Per 100 g Per 30 g portion
Energy 1580 kJ / 375 kcal 474 kJ / 113 kcal
Fat 6,5 g 2,0 g
Carbohydrate 62 g 19 g
Fibre 9,0 g 2,7 g
Protein 12 g 3,6 g`;

describe("numbers", () => {
  it.each([["6,5", 6.5], ["6.5", 6.5], ["1,580", 1580], ["0,02", 0.02], ["230", 230], ["12a", null]])("%s → %s", (t, v) => expect(labelNumber(t)).toBe(v));
  it("ignores percentages of daily value, and keeps units", () => {
    expect(amounts("8g 10%").map((t) => [t.value, t.unit])).toEqual([[8, "g"]]);
    expect(amounts("1580 kJ / 375 kcal").map((t) => t.unit)).toEqual(["kJ", "kcal"]);
  });
  it("a '<' amount isn't exact", () => expect(amounts("<0.5 g")[0].value).toBeNull());
});

describe("a US label read cleanly", () => {
  const e = parseLabelText(US_OCR);
  it("is valid input for the review screen", () => expect(parseLabelExtraction(e).ok).toBe(true));
  it("reads each value with its unit and its exact printed text", () => {
    expect(e.isNutritionLabel).toBe(true);
    expect(e.columns).toHaveLength(1);
    const c = e.columns[0];
    expect(c.basis).toBe("per_serving");
    expect([c.kcal.value, c.kcal.unit, c.fat.value, c.carbs.value, c.fiber.value, c.protein.value]).toEqual([230, "kcal", 8, 37, 4, 3]);
    expect(c.fat.printed).toBe("8g");
    expect(e.servingSize).toMatchObject({ status: "read", amount: 55, unit: "g" });
    expect(e.servingsPerContainer).toMatchObject({ status: "read", value: 8 });
  });
  it("never takes saturated fat or sugars for fat or carbohydrate", () => {
    const c = parseLabelText("Saturated Fat 1g\nTotal Sugars 12g\nProtein 3g\nCalories 50").columns[0];
    expect(c.fat.status).toBe("absent");
    expect(c.carbs.status).toBe("absent");
  });
  it("doesn't guess a product name or brand", () => {
    expect(e.productName.status).toBe("absent");
    expect(e.brand.status).toBe("absent");
  });
  it("the review checks find nothing wrong with a consistent label", () => {
    expect(checkLabelExtraction(e).filter((f) => f.code !== "energy_macro_mismatch")).toEqual([]);
  });
});

describe("misreadings are never accepted as values", () => {
  it("a serving whose unit became a digit is unreadable, with the printed text kept", () => {
    const e = parseLabelText(US_OCR_MISREAD);
    expect(e.servingSize).toMatchObject({ status: "unreadable", amount: null });
    expect(e.servingSize.printed).toContain("(559)");
  });
  it("on the EU label, every amount whose unit was lost is unreadable, and only clean ones are read", () => {
    const e = parseLabelText(EU_OCR);
    expect(parseLabelExtraction(e).ok).toBe(true);
    expect(e.columns.map((c) => c.basis)).toEqual(["per_100g", "per_serving"]);
    const [per100, portion] = e.columns;
    expect([per100.kcal.value, per100.kcal.unit, portion.kcal.value]).toEqual([375, "kcal", 113]);
    expect(per100.fat).toMatchObject({ status: "unreadable", value: null, printed: "6,59" });
    // BUG-01 review (2026-11-10): "90g" of fibre makes this column over 100 g in 100 g, which shows the reading loses
    // decimal points ("9,0 g"), so "62g" is in doubt too and is left for the person. Until then "62g" was read and
    // "90g" was only flagged on the review screen.
    expect(per100.carbs).toMatchObject({ status: "unreadable", value: null, printed: "62g" });
    expect(per100.fiber).toMatchObject({ status: "unreadable", value: null, printed: "90g" });
    expect(portion.carbs).toMatchObject({ status: "unreadable", printed: "1949" });
    expect(per100.protein).toMatchObject({ status: "unreadable", printed: "129" });
    expect(portion.protein).toMatchObject({ status: "unreadable", printed: "3649" });
    expect(e.servingSize).toMatchObject({ status: "read", amount: 30, unit: "g" });
  });
  it("'9,0 g' read as '90g': if such a value ever reaches the review screen, its own check flags it", () => {
    // Since the BUG-01 review the parser refuses it itself (see "a lost decimal point…"); this keeps the review
    // screen's check covered for an extraction from another reader, by putting the misread value back.
    const e = parseLabelText(EU_OCR);
    e.columns[0] = { ...e.columns[0], fiber: { status: "read", value: 90, unit: "g", printed: "90g", reason: null } };
    // 90 g of fibre per 100 g against 2.7 g in a 30 g portion: the per-100 column is contradicted, and flagged.
    const flags = checkLabelExtraction({ ...e, columns: [e.columns[0], { ...e.columns[1], fiber: { status: "read", value: 2.7, unit: "g", printed: "2,7 g", reason: null } }] });
    expect(flags.some((f) => f.code === "contradictory_columns" && f.field === "columns[1].fiber")).toBe(true);
  });
  it("'37g' read as '379g' looks clean, but disagrees with energy, so it and the column's other '…9g' amounts are unreadable", () => {
    // Exactly what tesseract.js read from the US label enlarged to 1600 px, sharpened, on 2026-11-07.
    const c = parseLabelText(US_OCR.replace("37g", "379g").replace("Fiber 4g", "Fiber 49g").replace("12g", "129g")).columns[0];
    expect(c.carbs).toMatchObject({ status: "unreadable", value: null, printed: "379g" });
    expect(c.fiber).toMatchObject({ status: "unreadable", value: null, printed: "49g" });
    expect(c.carbs.reason).toMatch(/misread "g"/);
    // The amounts that agree stay read, unchanged.
    expect([c.kcal.value, c.fat.value, c.protein.value]).toEqual([230, 8, 3]);
  });
  it("a real amount ending in 9 is kept when the label adds up", () => {
    const c = parseLabelText("Nutrition Facts\nCalories 250\nTotal Fat 9g\nTotal Carbohydrate 29g\nDietary Fiber 3g\nProtein 19g").columns[0];
    expect([c.fat.value, c.carbs.value, c.protein.value]).toEqual([9, 29, 19]);
  });
  it("a disagreement no trailing 9 explains is left for the review checks, not hidden", () => {
    const e = parseLabelText("Nutrition Facts\nCalories 900\nTotal Fat 8g\nTotal Carbohydrate 37g\nProtein 3g");
    expect(e.columns[0].carbs).toMatchObject({ status: "read", value: 37 });
    expect(checkLabelExtraction(e).some((f) => f.code === "energy_macro_mismatch")).toBe(true);
  });
  it("fibre above carbohydrate with a '…9g' is unreadable", () => {
    const c = parseLabelText("Nutrition Facts\nCalories 230\nTotal Fat 8g\nTotal Carbohydrate 37g\nDietary Fiber 49g\nProtein 3g").columns[0];
    expect(c.fiber).toMatchObject({ status: "unreadable", printed: "49g" });
    expect(c.carbs).toMatchObject({ status: "read", value: 37 });
  });
  it("energy without a recognizable unit isn't assumed to be kcal", () => {
    expect(parseLabelText("Energy 1580\nFat 6 g\nProtein 12 g").columns[0].kcal).toMatchObject({ status: "unreadable" });
  });
  it("energy printed only in kJ is kept in kJ, and the review flags it unconverted", () => {
    const e = parseLabelText("Per 100 g\nEnergy 1580 kJ\nFat 6 g\nProtein 12 g");
    expect(e.columns[0].kcal).toMatchObject({ status: "read", value: 1580, unit: "kJ" });
    expect(checkLabelExtraction(e).some((f) => f.code === "energy_in_kilojoules")).toBe(true);
  });
});

describe("a clean EU label", () => {
  it("reads both columns, with decimal commas", () => {
    const [per100, portion] = parseLabelText(EU_CLEAN).columns;
    expect([per100.fat.value, per100.fiber.value, per100.protein.value]).toEqual([6.5, 9, 12]);
    expect([portion.fat.value, portion.fiber.value, portion.protein.value]).toEqual([2, 2.7, 3.6]);
  });
  it("and its columns agree, so nothing is flagged as contradictory", () => {
    expect(checkLabelExtraction(parseLabelText(EU_CLEAN)).filter((f) => f.code === "contradictory_columns")).toEqual([]);
  });
});

describe("not a label", () => {
  it("text without nutrition lines is no label, with no columns", () => {
    const e = parseLabelText("Dear customer, thank you for shopping\nTotal 12.50");
    expect(e.isNutritionLabel).toBe(false);
    expect(e.columns).toEqual([]);
    expect(parseLabelExtraction(e).ok).toBe(true);
  });
  it("empty text too", () => expect(parseLabelText("").isNutritionLabel).toBe(false));
});

describe("two readings: only values both agree on are kept", () => {
  const a = parseLabelText(US_OCR);
  it("agreement keeps every value read", () => {
    const m = mergeReadings(a, parseLabelText(US_OCR));
    expect(m).toEqual(a);
  });
  // Image import (2026-11-10): the reason says the readings differ but never quotes them: they are raw OCR text, which
  // doesn't belong on the review screen (it used to quote both).
  it("'55g' read as '559g' once: the serving is unreadable, never either number, and the reason quotes neither", () => {
    const m = mergeReadings(parseLabelText(US_OCR.replace("(55g)", "(559g)")), a);
    expect(m.servingSize).toMatchObject({ status: "unreadable", amount: null });
    expect(m.servingSize.reason).toMatch(/Read two different ways/);
    expect(m.servingSize.reason).not.toMatch(/559|55g/);
  });
  it("a nutrient read differently is unreadable; the ones that agree stay read", () => {
    const m = mergeReadings(a, parseLabelText(US_OCR.replace("Protein 3g", "Protein 8g")));
    expect(m.columns[0].protein).toMatchObject({ status: "unreadable", value: null, printed: "3g" });
    expect(m.columns[0].protein.reason).toMatch(/Read two different ways/);
    expect(m.columns[0].protein.reason).not.toMatch(/3g|8g/);
    expect([m.columns[0].kcal.value, m.columns[0].fat.value, m.columns[0].carbs.value]).toEqual([230, 8, 37]);
  });
  it("a value seen clearly only once is unreadable too", () => {
    const m = mergeReadings(a, parseLabelText(US_OCR.replace("Total Fat 8g", "Total Fat 89")));
    expect(m.columns[0].fat).toMatchObject({ status: "unreadable", value: null });
    expect(m.columns[0].fat.reason).toMatch(/Read two different ways/);
    expect(m.columns[0].fat.reason).not.toMatch(/89/);
  });
  it("a column the second reading doesn't find is unconfirmed, so nothing in it is kept", () => {
    const m = mergeReadings(parseLabelText(EU_CLEAN), parseLabelText(EU_CLEAN.replace("Per 100 g Per 30 g portion", "Per 100 g")));
    expect(m.columns[1].basis).toBe("per_serving");
    expect(["kcal", "fat", "carbs", "protein"].every((k) => m.columns[1][k as "kcal"].status !== "read")).toBe(true);
  });
  it("absent and unreadable values stay as they were; the same unit is required", () => {
    const m = mergeReadings(parseLabelText("Per 100 g\nEnergy 1580 kJ\nFat 6 g\nProtein 12 g"), parseLabelText("Per 100 g\nEnergy 1580 kcal\nFat 6 g\nProtein 12 g"));
    expect(m.columns[0].kcal).toMatchObject({ status: "unreadable" });
    expect(m.columns[0].fiber.status).toBe("absent");
  });
  it("not a label: the first reading stands", () => {
    const none = parseLabelText("thank you");
    expect(mergeReadings(none, a)).toBe(none);
  });
});

describe("BUG-01 review: a lost decimal point is never accepted (made unreadable, never corrected)", () => {
  const col = (text: string) => parseLabelText(text).columns[0];
  const lost = /decimal point may have been lost/;

  it("\"4.5 g\" read as \"45g\" is refused when the same reading shows a lost point elsewhere (\"0.9 g\" as \"09g\")", () => {
    // As OCR read a synthetic EU table: energy 152 kcal per 100 g, carbohydrate printed "4.5 g", fibre "0.9 g".
    const c = col("Nutrition information\nPer 100 g\nEnergy 638 kJ / 152 kcal\nCarbohydrate 45g\nFibre 09g");
    expect(c.kcal).toMatchObject({ status: "read", value: 152 });
    expect(c.fiber).toMatchObject({ status: "unreadable", value: null });
    expect(c.carbs).toMatchObject({ status: "unreadable", value: null });
    expect(c.carbs.reason).toMatch(lost);
  });

  it("a leading zero with no point (\"0.9 g\" read as \"09g\") is refused", () => {
    const c = col("Nutrition information\nPer 100 g\nFat 5.4g\nFibre 09g\nProtein 20.5g");
    expect(c.fiber).toMatchObject({ status: "unreadable", value: null });
    expect(c.fat).toMatchObject({ status: "read", value: 5.4 });
    expect(c.protein).toMatchObject({ status: "read", value: 20.5 });
  });

  it("over 100 g in 100 g (\"20.5 g\" read as \"205g\") is refused", () => {
    const c = col("Nutrition information\nPer 100 g\nCarbohydrate 4.5g\nProtein 205g");
    expect(c.protein).toMatchObject({ status: "unreadable", value: null });
    expect(c.carbs).toMatchObject({ status: "read", value: 4.5 });
  });

  it("macros adding up to over 100 g in 100 g: the two-digit amount is refused, amounts with a point or one digit kept", () => {
    const c = col("Nutrition information\nPer 100 g\nFat 5.4g\nCarbohydrate 4.5g\nProtein 95g\nFibre 2g");
    expect(c.protein).toMatchObject({ status: "unreadable", value: null });
    expect([c.fat.value, c.carbs.value, c.fiber.value]).toEqual([5.4, 4.5, 2]);
  });

  it("on a US label, \"6.0g\" read as \"60g\" against 170 calories: every two-digit amount is refused, one-digit ones kept", () => {
    const c = col("Nutrition Facts\nAmount per serving\nCalories 170\nTotal Fat 60g\nTotal Carbohydrate 5g\nProtein 23g");
    expect(c.fat).toMatchObject({ status: "unreadable", value: null });
    // Fail-closed: "23g" could equally be "2.3 g", so it's left for the person too (a genuine value lost, never a wrong one).
    expect(c.protein).toMatchObject({ status: "unreadable", value: null });
    expect(c.carbs).toMatchObject({ status: "read", value: 5 });
    expect(c.kcal).toMatchObject({ status: "read", value: 170 });
  });

  it("when no single amount explains the contradiction, every suspect is refused, and nothing is filled in", () => {
    const c = col("Nutrition Facts\nAmount per serving\nCalories 100\nTotal Fat 30g\nTotal Carbohydrate 40g\nProtein 25g");
    for (const k of ["fat", "carbs", "protein"] as const) expect(c[k]).toMatchObject({ status: "unreadable", value: null });
    expect(c.kcal).toMatchObject({ status: "read", value: 100 });
  });

  it("KNOWN LIMIT: with no sign of a lost point anywhere, \"45g\" that fits the calories can't be told from a real 45 g", () => {
    // Documented, not desired: 4 × 45 = 180 kcal is within the energy check's 20% of 152 kcal, and nothing else on this
    // reading shows a lost point. Such a value is shown as read; the review screen asks the person to check every value.
    const c = col("Nutrition information\nPer 100 g\nEnergy 638 kJ / 152 kcal\nCarbohydrate 45g");
    expect(c.carbs).toMatchObject({ status: "read", value: 45 });
  });

  it("genuine large amounts that fit the label are kept", () => {
    // A protein bar per 100 g: 380 kcal, 45 g protein, 30 g carbohydrate, 12 g fat (408 kcal from macros, within 20%).
    const bar = col("Nutrition information\nPer 100 g\nEnergy 1590 kJ / 380 kcal\nFat 12g\nCarbohydrate 30g\nProtein 45g");
    expect([bar.kcal.value, bar.protein.value, bar.carbs.value, bar.fat.value]).toEqual([380, 45, 30, 12]);
    // Oil per 100 ml: 100 g of fat is possible.
    const oil = col("Nutrition information\nPer 100 ml\nEnergy 3404 kJ / 828 kcal\nFat 92g\nCarbohydrate 0g\nProtein 0g");
    expect(oil.fat).toMatchObject({ status: "read", value: 92 });
    // A whole-number US label that adds up.
    const us = col("Nutrition Facts\nAmount per serving\nCalories 230\nTotal Fat 8g\nTotal Carbohydrate 37g\nProtein 3g");
    expect([us.fat.value, us.carbs.value, us.protein.value]).toEqual([8, 37, 3]);
  });
});

describe("audit L1 (2026-11-10): a column heading the parser doesn't know never moves values between columns", () => {
  it("\"Per bar (40g)  Per 100g\": the bar's amounts are never taken as the per-100 g ones", () => {
    const e = parseLabelText("Nutrition information\nTypical values Per bar (40g) Per 100g\nEnergy 800kJ/190kcal 2000kJ/476kcal\nFat 8.0g 20g\nCarbohydrate 24g 60g\nProtein 4.0g 10g");
    // Before the L1 fix: one per-100 g column holding 190 kcal, 8 g fat, 24 g carbohydrate, 4 g protein (the bar's).
    // L1 left every value unreadable. GR-0011: the heading is now read as both its columns, in order, so each value is
    // in its own column: the bar's in the portion column, never in the per-100 g one.
    expect(e.columns.map((c) => c.basis)).toEqual(["per_serving", "per_100g"]);
    const [bar, hundred] = e.columns;
    expect([bar.kcal.value, bar.fat.value, bar.carbs.value, bar.protein.value]).toEqual([190, 8, 24, 4]);
    expect([hundred.kcal.value, hundred.fat.value, hundred.carbs.value, hundred.protein.value]).toEqual([476, 20, 60, 10]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 40, unit: "g" });
  });
  it("an unknown first heading still never moves values: with one known column and two amounts, nothing is taken", () => {
    const e = parseLabelText("Nutrition information\nTypical values (bar) Per 100g\nEnergy 800kJ/190kcal 2000kJ/476kcal\nFat 8.0g 20g");
    expect(e.columns.map((c) => c.basis)).toEqual(["per_100g"]);
    expect(e.columns[0].fat).toMatchObject({ status: "unreadable", value: null });
  });
  it("a single-column label with one amount per row, and % daily values beside them, is read as before", () => {
    const c = parseLabelText("Nutrition Facts\nAmount per serving\nCalories 230\nTotal Fat 8g 10%\nTotal Carbohydrate 37g 13%\nProtein 3g").columns[0];
    expect([c.kcal.value, c.fat.value, c.carbs.value, c.protein.value]).toEqual([230, 8, 37, 3]);
  });
});

describe("image import (2026-11-10): text read from real Open Food Facts photos", () => {
  it("IMG-N1: a number glued to letters isn't an amount (\"g5kcal\" for 95 kcal never gives 5 kcal)", () => {
    expect(amounts("401K)/ g5kcal").filter((t) => t.unit === "kcal")).toEqual([]);
    const c = parseLabelText("Nutrition information\nPer 100g\nEnergy 1605kJ/381keal | 401K)/ g5kcal\nFat 11g").columns[0];
    expect(c.kcal.value).not.toBe(5);
  });
  it("IMG-N2: \"keal\" is read as kcal; the number is unchanged", () => {
    expect(amounts("2483 kJ /592 keal")).toEqual([{ text: "2483 kJ", value: 2483, unit: "kJ" }, { text: "592 keal", value: 592, unit: "kcal" }]);
  });
  it("IMG-N3: \"Energi\" rows and a \"Per: 100ml\" heading are recognized", () => {
    const e = parseLabelText("NUTRITION INFORMATION\nPer: 100ml\nEnergi 180kJ/42kcal\nFat 0g\nCarbohydrate 10.6g\nProtein 0g");
    expect(e.columns[0].basis).toBe("per_100ml");
    expect(e.columns[0].kcal).toMatchObject({ status: "read", value: 42, unit: "kcal" });
  });
  it("IMG-N4: kcal on the line after the kJ is joined to the energy row, and only kcal lines are joined", () => {
    const e = parseLabelText("Nutrition information\nPer 100ml\nEnergy 257 kJ/\n61 kcal\nFat 3.0g\nCarbohydrate 7.1g\nProtein 1.0g");
    expect(e.columns[0].kcal).toMatchObject({ status: "read", value: 61, unit: "kcal" });
    const notJoined = parseLabelText("Nutrition information\nPer 100ml\nEnergy 257 kJ\nFat 3.0g 61 kcal\nCarbohydrate 7.1g\nProtein 1.0g");
    expect(notJoined.columns[0].kcal.unit).not.toBe("kcal"); // a line naming a nutrient is never joined
  });
});

describe("GR-0011: table headings, damaged names and several readings", () => {
  it("\"per 100g per 2 cakes 25g %RI*\": two columns, the portion's amount as the serving, percentages ignored", () => {
    const e = parseLabelText("Nutrition Information\nTypical values per 100g per 2 cakes 25g %RI*\nEnergy 1606kJ/381kcal 401kJ/95kcal 5%\nFat 11.3g 2.8g 4%\nCarbohydrate 65.4g 16.4g 6%\nProtein 4.1g 1.0g 2%");
    expect(e.columns.map((c) => c.basis)).toEqual(["per_100g", "per_serving"]);
    expect([e.columns[0].kcal.value, e.columns[0].fat.value, e.columns[0].carbs.value, e.columns[0].protein.value]).toEqual([381, 11.3, 65.4, 4.1]);
    expect([e.columns[1].kcal.value, e.columns[1].fat.value, e.columns[1].carbs.value, e.columns[1].protein.value]).toEqual([95, 2.8, 16.4, 1]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 25, unit: "g" });
  });
  it("a bare \"100g 30g *Reference Intakes\" heading: the reference intakes line up as a column of their own, never read", () => {
    const e = parseLabelText("Nutrition Information\n100g 30g *Reference Intakes\nEnergy 2028kJ 608kJ 8400kJ\n484kcal 145kcal 2000kcal\nFat 23g 6.8g 70g\nCarbohydrate 60g 18g 260g\nProtein 7.7g 2.3g 50g");
    expect(e.columns.map((c) => c.basis)).toEqual(["per_100g", "per_serving"]);
    expect([e.columns[0].kcal.value, e.columns[0].fat.value, e.columns[0].carbs.value, e.columns[0].protein.value]).toEqual([484, 23, 60, 7.7]);
    expect([e.columns[1].kcal.value, e.columns[1].fat.value, e.columns[1].carbs.value, e.columns[1].protein.value]).toEqual([145, 6.8, 18, 2.3]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 30, unit: "g" });
  });
  it("a row that lost an amount isn't spread across the columns in order: it's left for the person", () => {
    const e = parseLabelText("Typical values per 100g per 2 cakes 25g %RI*\nEnergy 1606kJ/381kcal 401kJ/95kcal 5%\nFat 2.8g 4%\nProtein 4.1g 1.0g 2%");
    for (const c of e.columns) expect(c.fat).toMatchObject({ status: "unreadable", value: null });
    expect(e.columns[0].fat.reason).toMatch(/don't match the label's columns/);
    expect(e.columns[0].protein.value).toBe(4.1);
  });
  it("\"Servings per container\" and \"Amount per serving\" aren't extra columns on a US label", () => {
    const e = parseLabelText("Nutrition Facts\n8 servings per container\nServing size 2/3 cup (55g)\nAmount per serving\nCalories 230\nTotal Fat 8g 10%\nProtein 3g");
    expect(e.columns.map((c) => c.basis)).toEqual(["per_serving"]);
    expect([e.columns[0].kcal.value, e.columns[0].fat.value, e.columns[0].protein.value]).toEqual([230, 8, 3]);
  });
  it("a nutrient's name damaged by a letter or two is repaired, never a digit or unit", () => {
    expect(repairNutrientName("Dietary Fier 1g 4%")).toBe("Dietary Fiber 1g 4%");
    expect(repairNutrientName("Dietary Fiver 19 4%")).toBe("Dietary Fiber 19 4%");
    expect(repairNutrientName("Proteln 3g")).toBe("Protein 3g");
    expect(repairNutrientName("Calorles 170")).toBe("Calories 170");
    expect(repairNutrientName("Calones 170")).toBe("Calones 170"); // two letters off an 8-letter name: too far
    expect(repairNutrientName("Total Carbohydrafe 5g 2%")).toBe("Total Carbohydrate 5g 2%");
    // Untouched: names it already knows, parts of nutrients, and anything further away.
    expect(repairNutrientName("Total Fat 6g 8%")).toBe("Total Fat 6g 8%");
    expect(repairNutrientName("Total Sugars 1g")).toBe("Total Sugars 1g");
    expect(repairNutrientName("Trans Fat 0g")).toBe("Trans Fat 0g");
    expect(repairNutrientName("Calcium 40mg 4%")).toBe("Calcium 40mg 4%");
    expect(repairNutrientName("Potassium 300mg 6%")).toBe("Potassium 300mg 6%");
    expect(repairNutrientName("Iron 0.3mg 2%")).toBe("Iron 0.3mg 2%");
    // The repaired name then reads, and the unit rule still applies: "19" has no unit, so it isn't read.
    expect(parseLabelText("Nutrition Facts\nCalories 170\nDietary Fier 1g 4%\nTotal Fat 6g").columns[0].fiber).toMatchObject({ status: "read", value: 1, unit: "g" });
    expect(parseLabelText("Nutrition Facts\nCalories 170\nDietary Fiver 19 4%\nTotal Fat 6g").columns[0].fiber).toMatchObject({ status: "unreadable", value: null });
  });
  it("voteReadings keeps a value two readings agree on, and no other is read as often", () => {
    const a = parseLabelText("Nutrition Facts\nCalories 170\nTotal Fat 6g\nProtein 23g");
    const b = parseLabelText("Nutrition Facts\nCalories 170\nTotal Fat 69\nProtein 23g");
    const c = parseLabelText("Nutrition Facts\nCalories 70\nTotal Fat 6g\nProtein 28g");
    const v = voteReadings([a, b, c]).columns[0];
    expect(v.kcal).toMatchObject({ status: "read", value: 170 });
    expect(v.fat).toMatchObject({ status: "read", value: 6, unit: "g" });
    expect(v.protein).toMatchObject({ status: "read", value: 23, unit: "g" });
  });
  it("voteReadings never keeps a value read once, or a tie", () => {
    const a = parseLabelText("Nutrition Facts\nCalories 170\nTotal Fat 6g\nProtein 23g");
    const b = parseLabelText("Nutrition Facts\nCalories 170\nTotal Fat 8g\nProtein 28g");
    const v = voteReadings([a, b]).columns[0];
    expect(v.kcal.value).toBe(170);
    expect(v.fat).toMatchObject({ status: "unreadable", value: null });
    expect(v.protein).toMatchObject({ status: "unreadable", value: null });
    expect(voteReadings([a]).columns[0].kcal).toMatchObject({ status: "unreadable", value: null });
    const tie = voteReadings([a, a, b, b].map((r) => structuredClone(r))).columns[0];
    expect(tie.fat).toMatchObject({ status: "unreadable", value: null });
  });
  it("voteReadings: nothing read as a label gives the first reading back, unchanged", () => {
    const none = parseLabelText("REAL FOOD YOU FEEL GOOD ABOUT EATING");
    expect(voteReadings([none, none])).toEqual(none);
  });
});

describe("GR-0011: a portion heading OCR glued together is still a column", () => {
  it("\"per100g| perserving 50g %RI*\": two columns, so a row with one amount readable isn't put in the wrong one", () => {
    const e = parseLabelText("Nutrition Information\nTypical values per100g| perserving 50g %RI* |\nEnergy 1514kJ/362kcal 757kJ/181kcal 9%\nProtein Nig 56g 1%\nFat 2.0g 1.0g 1%");
    expect(e.columns.map((c) => c.basis)).toEqual(["per_100g", "per_serving"]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 50, unit: "g" });
    // Only one amount on the protein row: which column it belongs to isn't known, so neither gets it.
    for (const c of e.columns) expect(c.protein).toMatchObject({ status: "unreadable", value: null });
    expect([e.columns[0].kcal.value, e.columns[1].kcal.value]).toEqual([362, 181]);
  });
});

describe("GR-0011, found on the held-out photos: a serving size is never another nutrient's amount", () => {
  it("\"Serving size Cholest. 0mg 0% Incl. 4g Added Sugars 7%\": no serving size of 4 g", () => {
    const e = parseLabelText("Nutrition Facts\nServing size Cholest. 0mg 0% Incl. 4g Added Sugars 7%\nCalories 90\nTotal Fat 2g 3%");
    expect(e.servingSize.amount).not.toBe(4);
    expect(splitNutrients("Serving size Cholest. 0mg 0% Incl. 4g Added Sugars 7%")).toEqual(["Serving size", "Cholest. 0mg 0%", "Incl. 4g Added Sugars 7%"]);
  });
  it("a serving size on its own line is still read", () => {
    expect(parseLabelText("Nutrition Facts\nServing size 2/3 cup (55g)\nCalories 230\nTotal Fat 8g").servingSize).toMatchObject({ status: "read", amount: 55, unit: "g" });
  });
});

describe("GR-0011, found by the full suite: repaired names never make a label, and a shared misread g isn't kept", () => {
  it("a package back's text with \"TOTAL CARBS\" and \"Fiber\" but no panel heading isn't a label", () => {
    const e = parseLabelText("REAL FOOD YOU FEEL GOOD ABOUT EATING\nFiber should be subtracted from the total carbs.\nTOTAL CARBS 5g - TOTAL FIBER 1g = NET CARBS 4g");
    expect(e.isNutritionLabel).toBe(false);
    expect(e.columns).toEqual([]);
  });
  it("beside a panel heading, the repaired names still count", () => {
    expect(parseLabelText("Nutrition Facts\nCalorles 170\nDietary Fier 1g").isNutritionLabel).toBe(true);
  });
  it("misreadG: an amount that another reading saw without its last 9", () => {
    expect(misreadG(559, [559, 559, 55])).toBe(true);
    expect(misreadG(5.39, [5.39, 5.3])).toBe(true);
    expect(misreadG(559, [559, 559])).toBe(false);
    expect(misreadG(19, [19, 19])).toBe(false);
    expect(misreadG(55, [55, 559])).toBe(false);
  });
  it("voteReadings: \"(559g)\" twice and \"(55g)\" once gives no serving size", () => {
    const r = (s: string) => parseLabelText(`Nutrition Facts\nServing size 2/3 cup ${s}\nCalories 230\nTotal Fat 8g`);
    const v = voteReadings([r("(559g)"), r("(559g)"), r("(55g)")]);
    expect(v.servingSize).toMatchObject({ status: "unreadable", amount: null });
    expect(voteReadings([r("(55g)"), r("(55g)"), r("(559g)")]).servingSize).toMatchObject({ status: "read", amount: 55 });
  });
});

// CR-0023: the raw texts the recognizer gave for the owner's package label (recorded 2026-11-11; text only, the photo
// is never committed). Printed: 5 servings per container; serving size 4oz (112g); calories 170; total fat 6g; total
// carbohydrate 5g; dietary fiber 1g; protein 23g.
type Recorded = { what: string; text: string };
const recorded = ownerReadings as unknown as Record<"panelReadings" | "rulesRemoved" | "exactCut" | "croppedPhoto" | "croppedEnlarged", Recorded[]>;
const textOf = (group: keyof typeof recorded, what: string) => {
  const found = recorded[group].find((t) => t.what === what);
  if (!found) throw new Error(`no recorded text "${what}" in ${group}`);
  return found.text;
};
const kcalOf = (text: string) => parseLabelText(text).columns[0]?.kcal;

describe("CR-0023 (F-c8): a calorie figure split over two lines is never read as 0, or as its last digits", () => {
  it("the recorded texts hold the split: \"Amount Per Serving 1 7\" then \"Calories 0\"", () => {
    for (const what of ["grey 4x psm6", "grey 3x psm6, not straightened"]) {
      expect(textOf("exactCut", what), what).toMatch(/Amount Per Serving +1 +7\n *Calories +0\n/);
    }
    expect(textOf("exactCut", "grey 3x psm6")).toMatch(/lorie +17\n *Calories +0\n/);
  });

  it("\"Calories 0\" under the figure's first digits is unreadable, with a reason, in each of the three recorded readings", () => {
    for (const what of ["grey 3x psm6", "grey 4x psm6", "grey 3x psm6, not straightened"]) {
      const kcal = kcalOf(textOf("exactCut", what));
      expect(kcal, what).toMatchObject({ status: "unreadable", value: null, unit: null });
      expect(kcal!.reason, what).toMatch(/split|read as 0/);
      expect(kcal!.reason!.length).toBeLessThanOrEqual(200);
    }
  });

  it("\"Amount Per Serving 1\" then \"Calories 70\": 70 is never read (the black-and-white reading, and the cropped photo's)", () => {
    expect(textOf("exactCut", "black and white (140) 3x psm6")).toMatch(/Amount Per Serving +1 +[|]\n *Calories +70 /);
    expect(kcalOf(textOf("exactCut", "black and white (140) 3x psm6"))).toMatchObject({ status: "unreadable", value: null });
    const cropped = textOf("croppedPhoto", "reading | rules removed at 378 px");
    expect(cropped).toMatch(/Amount Per Serving +1\n *Calories +70\n/);
    // That reading isn't taken for a label on its own; beside a second nutrient it would be, and the 70 still isn't read.
    expect(kcalOf(`${cropped}\nProtein 23g`)).toMatchObject({ status: "unreadable", value: null });
  });

  it("no recorded reading of this label gives calories other than the printed 170, alone or voted together", () => {
    for (const group of ["panelReadings", "rulesRemoved", "exactCut", "croppedPhoto", "croppedEnlarged"] as const) {
      for (const t of recorded[group]) expect([170, null], `${group}: ${t.what}`).toContain(kcalOf(t.text)?.value ?? null);
      const voted = holdBackUnsupported(voteReadings(recorded[group].map((t) => parseLabelText(t.text))));
      expect([170, null], `${group}: vote`).toContain(voted.columns[0]?.kcal.value ?? null);
    }
    // The thirteen preparations of the exact cut: three said 0 and one said 70; only one said 170, so nothing is given.
    const exact = voteReadings(recorded.exactCut.map((t) => parseLabelText(t.text)));
    expect(exact.columns[0].kcal).toMatchObject({ status: "unreadable", value: null });
    expect(exact.columns[0].protein).toMatchObject({ status: "read", value: 23, unit: "g" });
  });

  it("splitAbove: a line ending in a bare number, whatever its words; never a servings count or a bracketed amount", () => {
    for (const line of ["Amount Per Serving 1 7", "Amount Per Serving                      1  7", "Amount Per Serving 1", "Amount Per Serving 1 |", "| Amount per serving 17.", "Fmontpeseving 170", "e170", "Bo   0       |", "lorie     17"]) expect(splitAbove(line), line).toBe(true);
    for (const line of ["Amount per serving", "Amount Per Serving %DV*", "Amount per 2 cookies", "Serving size 2/3 cup (55g)", "Serving size doz (1 129)", "Servings per container 8", "Servings Per Container about 8", "Serv. Size 2 Tbsp (32g), Servings 14", "8 servings per container", "", undefined]) expect(splitAbove(line), String(line)).toBe(false);
  });

  it("the cropped photo read enlarged: \"Fmontpeseving 170\" then \"Calories 70\", and \"e170\" then \"Calories ~~ 1\", give neither 70 nor 1", () => {
    const seventy = textOf("croppedEnlarged", "rules removed at 567 px"), one = textOf("croppedEnlarged", "rules removed at 630 px");
    expect(seventy).toMatch(/Fmontpeseving 170\nCalories 70\n/);
    expect(one).toMatch(/e170\nCalories ~~ 1 /);
    for (const text of [seventy, one]) {
      expect(parseLabelText(text).isNutritionLabel).toBe(true);
      expect(kcalOf(text)).toMatchObject({ status: "unreadable", value: null, unit: null });
      expect(kcalOf(text)!.reason).toMatch(/split/);
    }
    // All seventeen readings of the cropped photo together: 170, and nothing else was ever a candidate.
    for (const t of recorded.croppedEnlarged) expect([170, null], t.what).toContain(kcalOf(t.text)?.value ?? null);
    const voted = holdBackUnsupported(voteReadings(recorded.croppedEnlarged.map((t) => parseLabelText(t.text))));
    expect(voted.columns[0].kcal).toMatchObject({ status: "read", value: 170, unit: "kcal" });
    expect([voted.servingSize.amount, voted.servingsPerContainer.value, voted.columns[0].protein.value, voted.columns[0].fiber.value]).toEqual([112, 5, 23, 1]);
    // Carbohydrate and fat were each read once only, so they stay for the person: 5 of the 7, none wrong.
    expect([voted.columns[0].carbs.value, voted.columns[0].fat.value]).toEqual([null, null]);
  });

  it("only a figure of one or two digits can be a tail: three digits under a stray number are whole, and read", () => {
    const under = (above: string, calories: string) => kcalOf(`Nutrition Facts\n${above}\n${calories}\nTotal Fat 8g\nProtein 7g`);
    expect(under("Amount Per Serving 17", "Calories 170")).toMatchObject({ status: "read", value: 170 });
    expect(under("Bo   0       |", "Calories           210        yg")).toMatchObject({ status: "read", value: 210 }); // a development photo
    expect(under("Amount Per Serving 1", "Calories 70")).toMatchObject({ status: "unreadable", value: null });
    expect(under("Amount Per Serving 2", "Calories 5")).toMatchObject({ status: "unreadable", value: null });
    // A real two-digit figure under its usual heading, or under a servings count, is read as before.
    expect(under("Amount per serving", "Calories 60")).toMatchObject({ status: "read", value: 60 });
    expect(under("Servings Per Container 8", "Calories 60")).toMatchObject({ status: "read", value: 60 });
    // Energy printed with its unit isn't the bare US figure, so the rule doesn't apply to it.
    expect(under("Typical values per 100", "Energy 60 kcal")).toMatchObject({ status: "read", value: 60, unit: "kcal" });
  });

  it("a 0 beside macros above 0 is unreadable, and the macros beside it are kept as read", () => {
    const e = parseLabelText("Nutrition Facts\nServing size 4oz (112g)\nCalories 0\nTotal Fat 6g\nTotal Carbohydrate 5g\nDietary Fiber 1g\nProtein 23g");
    expect(e.isNutritionLabel).toBe(true);
    expect(e.columns[0].kcal).toMatchObject({ status: "unreadable", value: null, unit: null, printed: "Calories 0" });
    // Before the rule, the 0 was taken as proof that "23g" had lost a decimal point, and the protein was lost with it.
    expect([e.columns[0].fat.value, e.columns[0].carbs.value, e.columns[0].fiber.value, e.columns[0].protein.value]).toEqual([6, 5, 1, 23]);
    expect(parseLabelExtraction(e).ok).toBe(true);
  });

  it("a 0 with no macro read beside it is unreadable too: nothing supports it", () => {
    const e = parseLabelText("Nutrition Facts\nServing size 4oz (112g)\nCalories 0\nTotal Fat 62\nProtein 239");
    expect(e.columns[0].kcal).toMatchObject({ status: "unreadable", value: null });
    expect(e.columns[0].fat.status).toBe("unreadable");
  });

  it("a real 0 is kept: water, with every macro read as 0", () => {
    const water = "Nutrition Facts\nServing size 1 bottle (500ml)\nAmount per serving\nCalories 0\nTotal Fat 0g\nSodium 0mg\nTotal Carbohydrate 0g\nProtein 0g";
    const e = parseLabelText(water);
    expect(e.columns[0].kcal).toMatchObject({ status: "read", value: 0, unit: "kcal" });
    expect(holdBackUnsupported(e).columns[0].kcal).toMatchObject({ status: "read", value: 0 });
    // And it survives the vote when two readings agree.
    expect(voteReadings([e, parseLabelText(water)]).columns[0].kcal).toMatchObject({ status: "read", value: 0 });
  });

  it("voteReadings: two readings agreeing on 0 kcal don't make it a value when the voted macros are above 0", () => {
    // Each reading on its own supports its 0 (fat 0 g); together with the others, the voted protein is 23 g.
    const zero = "Nutrition Facts\nCalories 0\nTotal Fat 0g";
    const other = "Nutrition Facts\nCalories 170\nProtein 23g";
    const voted = voteReadings([parseLabelText(zero), parseLabelText(zero), parseLabelText(other), parseLabelText(other.replace("Calories 170", "Calories"))]);
    expect(voted.columns[0].protein).toMatchObject({ status: "read", value: 23 });
    expect(voted.columns[0].kcal).toMatchObject({ status: "unreadable", value: null });
  });
});

describe("CR-0023 (F7.3): a damaged \"Serving size\" is repaired like a nutrient's name, and never its amount", () => {
  const sizeOf = (text: string) => parseLabelText(text).servingSize;

  it("the name gets its printed words back; everything after it is kept exactly", () => {
    expect(repairServingName("Sevingsize doz (112g)")).toBe("Serving size doz (112g)");
    expect(repairServingName("Servingsize ~~ 4oz(112g)")).toBe("Serving size ~~ 4oz(112g)");
    expect(repairServingName("Senvingsize doz (1129)")).toBe("Serving size doz (1129)");
    expect(repairServingName("Serving slze 2/3 cup (55g)")).toBe("Serving size 2/3 cup (55g)");
    expect(repairServingName("Servng Size 1 bar (40g)")).toBe("Serving size 1 bar (40g)");
  });

  it("lines that aren't the serving size are left alone", () => {
    for (const line of [
      "Serving size 2/3 cup (55g)", "5 servings per container", "Servings per container 8", "Serving I. doz (1 129)", "Serving —— f= (112g)", "ing si doz (11",
      "Serving suggestion", "Servings: about 4", "Saturated Fat 0.5g", "Protein 23g", "Amount per serving", "",
    ]) expect(repairServingName(line), line).toBe(line);
  });

  it("the recorded readings whose name was damaged now give 112 g; one whose amount was damaged still gives nothing", () => {
    expect(textOf("rulesRemoved", "rules removed at 1005 px (2.5x)")).toMatch(/Sevingsize +doz \(112g\)/);
    expect(sizeOf(textOf("rulesRemoved", "rules removed at 1005 px (2.5x)"))).toMatchObject({ status: "read", amount: 112, unit: "g" });
    expect(sizeOf(textOf("rulesRemoved", "rules removed at 603 px (1.5x)"))).toMatchObject({ status: "read", amount: 112, unit: "g" });
    // "Senvingsize_    doz (1129)": the name is repaired, and "1129" is still not an amount (no unit).
    expect(textOf("panelReadings", "reading | lines alone at 1206 px")).toMatch(/Senvingsize_ +doz \(1129\)/);
    expect(sizeOf(textOf("panelReadings", "reading | lines alone at 1206 px"))).toMatchObject({ status: "unreadable", amount: null, unit: null });
  });

  it("a line with the name as printed is still the one used, whatever stands before it", () => {
    const e = parseLabelText("Nutrition Facts\nSevingsize 1 cup (240g)\nServing size 2/3 cup (55g)\nCalories 230\nProtein 3g");
    expect(e.servingSize).toMatchObject({ status: "read", amount: 55, unit: "g" });
  });

  it("the owner's label: the reader's ten panel readings and the two added ones vote to all seven printed values", () => {
    const added = recorded.rulesRemoved.filter((t) => /\((2\.5|1\.5)x\)/.test(t.what));
    expect(added).toHaveLength(2);
    const before = holdBackUnsupported(voteReadings(recorded.panelReadings.map((t) => parseLabelText(t.text))));
    expect(before.servingSize.status).toBe("unreadable"); // the ten alone: no reading gives the size
    const e = holdBackUnsupported(voteReadings([...recorded.panelReadings, ...added].map((t) => parseLabelText(t.text))));
    expect(e.isNutritionLabel).toBe(true);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 112, unit: "g" });
    expect(e.servingsPerContainer).toMatchObject({ status: "read", value: 5 });
    const c = e.columns[0];
    expect(c.basis).toBe("per_serving");
    expect([c.kcal.value, c.kcal.unit, c.protein.value, c.carbs.value, c.fat.value, c.fiber.value]).toEqual([170, "kcal", 23, 5, 6, 1]);
    expect(checkLabelExtraction(e).map((f) => f.code)).toEqual([]);
  });

  it("one reading of the size is never enough: with only one of the two added readings, it stays for the person", () => {
    for (const one of recorded.rulesRemoved.filter((t) => /\((2\.5|1\.5)x\)/.test(t.what))) {
      const e = voteReadings([...recorded.panelReadings, one].map((t) => parseLabelText(t.text)));
      expect(e.servingSize, one.what).toMatchObject({ status: "unreadable", amount: null });
    }
  });
});

// CR-0023: two misreadings found while measuring F7 on the development photos, each checked by eye against its photo.
// The texts are lines exactly as the recognizer gave them (docs/qa-evidence/CR-0023/after/label-reader-step-c-dev30-dump).
describe("CR-0023 (found measuring F7): a repaired serving line and a count beside a stray mark never give a wrong number", () => {
  const panel = (lines: string[]) => parseLabelText(["Nutrition Facts", ...lines, "Calories 210", "Total Fat 18g", "Protein 7g"].join("\n"));

  it("a side-by-side panel, \">erving size … includes 0g of Added Sugars\" (the serving, 34 g, is on the next line): no serving of 0 g", () => {
    const e = panel([">erving size         CoTNRNIDEE.  w       includes 0g of Added Sugars __", "  slice (34g)      —trO  Protan 48     itll : —"]);
    expect(e.servingSize).toMatchObject({ status: "unreadable", amount: null, unit: null });
    expect(e.servingSize.reason).toBeTruthy();
  });

  it("on a repaired line only the bracketed amount is the serving; a loose amount further along is not", () => {
    expect(panel(["Sevingsize 2 Tbsp (32g)"]).servingSize).toMatchObject({ status: "read", amount: 32, unit: "g" });
    expect(panel(["Sevingsize 2 Tbsp Total Sugars 4g"]).servingSize).toMatchObject({ status: "unreadable", amount: null });
    // With the name as printed, a serving without brackets is read as before.
    expect(panel(["Serving size 30 g"]).servingSize).toMatchObject({ status: "read", amount: 30, unit: "g" });
  });

  it("a serving of 0 is never an amount, with the name as printed too", () => {
    expect(panel(["Serving size 1 slice (0g)"]).servingSize).toMatchObject({ status: "unreadable", amount: null, unit: null });
    expect(panel(["Serving size CoTNRNIDEE. w includes 0g of Added Sugars"]).servingSize).toMatchObject({ status: "unreadable", amount: null });
  });

  it("\"About 14 servings per container\" read as \"About |4 servings per container\": never 4", () => {
    for (const line of ["= | About |4 servings per container : |         =", "‘= | About |4 servings per container      =", "~ JB =| About |4servings per container     se".replace("|4servings", "|4 servings")]) {
      const n = panel([line]).servingsPerContainer;
      expect(n, line).toMatchObject({ status: "unreadable", value: null });
      expect(n.reason, line).toMatch(/misread 1/);
      expect(n.reason!.length).toBeLessThanOrEqual(200);
    }
    // Other marks that stand where a 1 may have been, in both word orders.
    for (const line of ["About l4 servings per container", "About [4 servings per container", "About !4 servings per container", "Servings per container |4", "Servings per container about I4"]) {
      expect(panel([line]).servingsPerContainer.value, line).toBeNull();
    }
  });

  it("the same line read whole gives 14, and a count with nothing glued to it is read as before", () => {
    expect(panel(["£ | About 14 servings per container      =="]).servingsPerContainer).toMatchObject({ status: "read", value: 14 });
    expect(panel(["= | About 14 servings per container"]).servingsPerContainer).toMatchObject({ status: "read", value: 14 });
    expect(panel(["About 8 servings per container [LCL"]).servingsPerContainer).toMatchObject({ status: "read", value: 8 });
    expect(panel(["Servings per container 5"]).servingsPerContainer).toMatchObject({ status: "read", value: 5 });
    expect(parseLabelText(US_OCR).servingsPerContainer).toMatchObject({ status: "read", value: 8 });
  });

  it("the vote: two readings of \"|4\" and two of \"14\" used to tie, or give 4; now the two whole readings give 14", () => {
    const struck = panel(["= | About |4 servings per container"]), whole = panel(["= | About 14 servings per container"]);
    expect(voteReadings([struck, struck, whole, whole]).servingsPerContainer).toMatchObject({ status: "read", value: 14 });
    expect(voteReadings([struck, struck, whole]).servingsPerContainer).toMatchObject({ status: "unreadable", value: null });
    expect(voteReadings([struck, struck]).servingsPerContainer.value).toBeNull();
  });
});
