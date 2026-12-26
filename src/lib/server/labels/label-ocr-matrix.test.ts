// BUG-01 review (2026-11-10): synthetic package scenes through the real on-device OCR, committed in place of the
// retailer's photo. Two things are measured separately:
//  - safety (asserted): a label's values are each read exactly as printed or left empty, never a different number, and
//    nothing is inferred (e.g. from calorie arithmetic); an image that isn't a label is turned down;
//  - accuracy (recorded, not asserted beyond the cases noted): how many values were read, per scene.
// Set LABEL_MATRIX_OUT to a file path to get the measurements as JSON lines. Rendered images are clean compared with
// real photos, so these numbers are an upper bound on real-world accuracy, not a measure of it.
import { appendFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { parseLabelExtraction, type LabelExtraction } from "@/lib/label-extraction";
import { validateImage } from "@/lib/server/images/validate";
import { createLocalLabelExtractor } from "./local-ocr";

const W = 1500, H = 1500;
// Three pictures here and in plan-layout.test.ts are read right only when drawn in real Arial, which Linux CI can't have (its licence).
// In a lookalike font a value comes back empty, never wrong. All pass on Linux with Arial installed (2026-12-25).
const withArial = it.skipIf(process.platform !== "win32");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const FONT = "Arial, Helvetica, sans-serif";

type Truth = { kcal: number; protein: number; carbs: number; fat: number; fiber: number; serving: number; servings: number };
const TRUTH: Truth = { kcal: 170, protein: 23, carbs: 5, fat: 6, fiber: 1, serving: 112, servings: 5 };

/** A US Nutrition Facts panel, as SVG at (x, y), with print of `s` px. Its width follows the print size. */
function usPanel(x: number, y: number, s: number): { svg: string; w: number; h: number } {
  const rows: [string, string, number?][] = [
    ["Nutrition Facts", "", 1.9], [`${TRUTH.servings} servings per container`, ""], ["Serving size", `4oz (${TRUTH.serving}g)`, 1.1],
    ["Amount per serving", ""], ["Calories", String(TRUTH.kcal), 1.8], ["", "% Daily Value*"],
    [`Total Fat ${TRUTH.fat}g`, "8%"], ["  Saturated Fat 0.5g", "3%"], ["  Trans Fat 0g", ""], ["Cholesterol 60mg", "20%"],
    ["Sodium 310mg", "13%"], [`Total Carbohydrate ${TRUTH.carbs}g`, "2%"], [`  Dietary Fiber ${TRUTH.fiber}g`, "4%"],
    ["  Total Sugars 1g", ""], [`Protein ${TRUTH.protein}g`, ""], ["Vitamin D 0mcg", "0%"], ["Calcium 40mg", "4%"],
  ];
  const w = Math.round(s * 17), pad = Math.round(s * 0.6);
  let cy = y + pad, out = "";
  for (const [left, right, k = 1] of rows) {
    const size = Math.round(s * k);
    cy += Math.round(size * 1.25);
    const weight = k > 1 || /^(Total Fat|Total Carb|Protein|Calories)/.test(left) ? 700 : 400;
    out += `<text x="${x + pad + (left.startsWith("  ") ? s : 0)}" y="${cy}" font-family="${FONT}" font-size="${size}" font-weight="${weight}">${esc(left.trim())}</text>`;
    if (right) out += `<text x="${x + w - pad}" y="${cy}" text-anchor="end" font-family="${FONT}" font-size="${size}" font-weight="${weight}">${esc(right)}</text>`;
    cy += Math.round(size * 0.3);
    out += `<line x1="${x + pad}" x2="${x + w - pad}" y1="${cy}" y2="${cy}" stroke="#000" stroke-width="${k > 1.5 ? 3 : 1}"/>`;
  }
  const h = cy - y + pad;
  return { svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#000" stroke-width="2"/>${out}`, w, h };
}

/** A two-column European table ("per 100 g" and "per portion"), as SVG at (x, y). */
function euPanel(x: number, y: number, s: number): { svg: string; w: number; h: number } {
  const rows = [["Nutrition information", "", ""], ["", "Per 100 g", "Per 112 g"], ["Energy", "638 kJ / 152 kcal", "714 kJ / 170 kcal"], ["Fat", "5.4 g", "6.0 g"],
    ["Carbohydrate", "4.5 g", "5.0 g"], ["Fibre", "0.9 g", "1.0 g"], ["Protein", "20.5 g", "23 g"], ["Salt", "0.69 g", "0.78 g"]];
  const w = Math.round(s * 30), pad = Math.round(s * 0.6);
  let cy = y + pad, out = "";
  for (const [a, b, c] of rows) {
    cy += Math.round(s * 1.5);
    out += `<text x="${x + pad}" y="${cy}" font-family="${FONT}" font-size="${s}" font-weight="${a === "Nutrition information" ? 700 : 400}">${esc(a)}</text>`;
    if (b) out += `<text x="${x + Math.round(w * 0.42)}" y="${cy}" font-family="${FONT}" font-size="${s}">${esc(b)}</text>`;
    if (c) out += `<text x="${x + Math.round(w * 0.72)}" y="${cy}" font-family="${FONT}" font-size="${s}">${esc(c)}</text>`;
  }
  const h = cy - y + pad * 2;
  return { svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#000" stroke-width="2"/>${out}`, w, h };
}

/** The package's own text: a brand, slogans, cooking instructions, a phone number and a net-carbs box with numbers. */
function packageText(x: number, width: number): string {
  const blocks: [number, number, string, number?][] = [
    [90, 64, "Goodfield Kitchen Co.", 700], [170, 30, "REAL FOOD YOU FEEL GOOD ABOUT EATING", 700],
    [260, 26, "Our mission is to make nutritious foods"], [300, 26, "more accessible to people everywhere"],
    [420, 24, "Text or call 555-0142 · hello@goodfield.example"], [520, 28, "MICROWAVE COOKING INSTRUCTIONS", 700],
    [570, 22, "1. OPEN bag and place 3 - 5 strips on a microwave safe plate."], [605, 22, "2. Microwave on HIGH uncovered for 2 1/2 minutes."],
    [640, 22, "3. TURN strips over and heat for 1 - 2 more minutes, to 165°F."], [740, 28, "CONVENTIONAL OVEN INSTRUCTIONS", 700],
    [790, 22, "1. PREHEAT oven to 400°F. 2. Bake for 15-17 minutes."], [900, 30, "*COUNTING CARBS?", 700],
    [950, 22, "Fiber should be subtracted from the total carbs."], [1010, 26, "TOTAL CARBS 5g - TOTAL FIBER 1g = NET CARBS 4g", 700],
    [1120, 20, "Due to variations in ovens, cooking times may vary."],
  ];
  return blocks.map(([y, s, t, wt = 400]) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${s}" font-weight="${wt}" textLength="${Math.min(width, t.length * s * 0.55)}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`).join("");
}

const svgImage = (body: string, w = W, h = H) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#f4efe6"/>${body}</svg>`));

type Scene = { name: string; kind: "label" | "not_label"; make: () => Promise<Buffer>; expectAccepted?: boolean; truth?: "us" | "eu" };
const panelAt = (s: number, side: "left" | "right", eu = false) => {
  const p = (eu ? euPanel : usPanel)(0, 0, s);
  const px = side === "left" ? 60 : W - p.w - 60;
  return { panel: (eu ? euPanel : usPanel)(px, 260, s), px };
};
const packageScene = (s: number, side: "left" | "right", eu = false) => {
  const { panel, px } = panelAt(s, side, eu);
  const textX = side === "left" ? px + panel.w + 60 : 60;
  const textW = side === "left" ? W - textX - 40 : px - 120;
  return svgImage(panel.svg + packageText(textX, textW));
};

const SCENES: Scene[] = [
  { name: "US panel on a package, left, 16 px print", kind: "label", truth: "us", expectAccepted: true, make: () => packageScene(16, "left").png().toBuffer() },
  { name: "US panel on a package, left, 12 px print", kind: "label", truth: "us", make: () => packageScene(12, "left").png().toBuffer() },
  { name: "US panel on a package, left, 9 px print (small)", kind: "label", truth: "us", make: () => packageScene(9, "left").png().toBuffer() },
  { name: "US panel on a package, right, 14 px print", kind: "label", truth: "us", make: () => packageScene(14, "right").png().toBuffer() },
  { name: "EU two-column table on a package, 16 px print", kind: "label", truth: "eu", make: () => packageScene(16, "left", true).png().toBuffer() },
  { name: "US panel on a package, 16 px, turned 90°", kind: "label", truth: "us", make: async () => sharp(await packageScene(16, "left").png().toBuffer()).rotate(90).png().toBuffer() },
  { name: "US panel on a package, 16 px, upside down", kind: "label", truth: "us", make: async () => sharp(await packageScene(16, "left").png().toBuffer()).rotate(180).png().toBuffer() },
  { name: "US panel on a package, 16 px, tilted 3°, JPEG 60", kind: "label", truth: "us", make: async () => sharp(await packageScene(16, "left").png().toBuffer()).rotate(3, { background: "#f4efe6" }).jpeg({ quality: 60 }).toBuffer() },
  { name: "Cropped to the panel, 12 px print", kind: "label", truth: "us", make: async () => { const p = usPanel(60, 260, 12); return sharp(await packageScene(12, "left").png().toBuffer()).extract({ left: 50, top: 250, width: p.w + 20, height: p.h + 20 }).png().toBuffer(); } },
  { name: "Cropped to the panel, 9 px print (small; padded to the app's 200 px minimum)", kind: "label", truth: "us", make: async () => { const p = usPanel(60, 260, 9); return sharp(await packageScene(9, "left").png().toBuffer()).extract({ left: 40, top: 240, width: Math.max(p.w + 40, 240), height: Math.max(p.h + 40, 240) }).png().toBuffer(); } },
  { name: "Package back without its panel", kind: "not_label", make: () => svgImage(packageText(60, W - 120)).png().toBuffer() },
  { name: "Front of pack: \"23g PROTEIN · 170 CALORIES\" claims", kind: "not_label", make: () => svgImage(`<text x="100" y="400" font-family="${FONT}" font-size="120" font-weight="700">23g PROTEIN</text><text x="100" y="560" font-family="${FONT}" font-size="90">170 CALORIES</text><text x="100" y="700" font-family="${FONT}" font-size="70">LOW CARB · 6g FAT</text><text x="100" y="900" font-family="${FONT}" font-size="60">Breaded chicken strips</text>`).png().toBuffer() },
  { name: "Grocery receipt", kind: "not_label", make: () => svgImage(["FRESH MARKET #204", "Chicken strips 1 @ 8.99", "Protein bar 2 @ 2.49", "Greek yogurt 500g 3.29", "Bananas 1.2 kg 1.43", "SUBTOTAL 19.19", "TAX 1.20", "TOTAL 20.39", "VISA **** 0042"].map((t, i) => `<text x="400" y="${200 + i * 70}" font-family="Courier New, monospace" font-size="40">${esc(t)}</text>`).join(""), W, H).png().toBuffer() },
  { name: "Workout plan table", kind: "not_label", make: () => svgImage(["3 DAY FULL BODY ROUTINE", "Exercise            Sets   Reps", "Bench press          3     8-12", "Squat                3     6-8", "Romanian deadlift    3    10-15", "Lat pulldown         3    10-12", "Plank                3    60 s"].map((t, i) => `<text x="120" y="${200 + i * 90}" font-family="${FONT}" font-size="48" xml:space="preserve">${esc(t)}</text>`).join("")).png().toBuffer() },
  { name: "Recipe ingredients", kind: "not_label", make: () => svgImage(["Chicken traybake", "Serves 4", "500 g chicken breast", "15 ml olive oil", "2 peppers, sliced", "1 tsp paprika", "Fat and protein vary by brand.", "Bake 25 minutes at 200°C."].map((t, i) => `<text x="160" y="${220 + i * 110}" font-family="Georgia, serif" font-size="56">${esc(t)}</text>`).join("")).png().toBuffer() },
  { name: "No text (plain photo-like gradient)", kind: "not_label", make: () => sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 180, g: 140, b: 100 } } }).blur(20).png().toBuffer() },
];

type Measure = { scene: string; kind: string; accepted: boolean; read: string[]; wrong: string[]; empty: string[]; ms: number };
const OUT = process.env.LABEL_MATRIX_OUT;

async function extract(bytes: Buffer): Promise<LabelExtraction> {
  const v = await validateImage(new Uint8Array(bytes));
  if (!v.ok) throw new Error(`refused by image validation: ${v.code}`);
  const parsed = parseLabelExtraction(await createLocalLabelExtractor().extract({ bytes: v.sanitized, mediaType: v.mediaType }, new AbortController().signal));
  if (!parsed.ok) throw new Error("invalid extraction");
  return parsed.extraction;
}

/** Each field: read exactly as printed (per serving, or per 100 g for the EU table's first column), empty, or wrong. */
function score(e: LabelExtraction, truth: "us" | "eu"): Pick<Measure, "read" | "wrong" | "empty"> {
  const read: string[] = [], wrong: string[] = [], empty: string[] = [];
  const want = (basis: string): Record<string, number> => (basis === "per_100g" ? { kcal: 152, protein: 20.5, carbs: 4.5, fat: 5.4, fiber: 0.9 } : { kcal: 170, protein: 23, carbs: 5, fat: 6, fiber: 1 });
  for (const c of e.columns) {
    const w = want(c.basis);
    for (const k of ["kcal", "protein", "carbs", "fat", "fiber"] as const) {
      const f = c[k];
      const id = `${c.basis}.${k}`;
      if (f.value === null) { empty.push(id); continue; }
      // kJ is read as printed and flagged, never converted: it is "wrong" only if the number isn't the printed kJ.
      const ok = f.unit === "kJ" ? (c.basis === "per_100g" ? f.value === 638 : f.value === 714) : f.value === w[k];
      (ok ? read : wrong).push(`${id}=${f.value}${f.unit ?? ""}`);
    }
  }
  if (e.servingSize.status === "read") (e.servingSize.amount === TRUTH.serving && e.servingSize.unit === "g" ? read : wrong).push(`serving=${e.servingSize.amount}${e.servingSize.unit}`);
  if (truth === "us" && e.servingsPerContainer.status === "read") (e.servingsPerContainer.value === TRUTH.servings ? read : wrong).push(`servings=${e.servingsPerContainer.value}`);
  return { read, wrong, empty };
}

describe("BUG-01 synthetic matrix: safe rejection and extraction accuracy, measured separately", () => {
  for (const scene of SCENES) {
    it(`${scene.kind === "label" ? "label" : "not a label"}: ${scene.name}`, async () => {
      const t0 = Date.now();
      const e = await extract(await scene.make());
      const m: Measure = { scene: scene.name, kind: scene.kind, accepted: e.isNutritionLabel, read: [], wrong: [], empty: [], ms: Date.now() - t0 };
      if (e.isNutritionLabel) Object.assign(m, score(e, scene.truth ?? "us"));
      if (OUT) appendFileSync(OUT, `${JSON.stringify(m)}\n`);
      // Safety, always: nothing read as a different number.
      expect(m.wrong, `wrong values on "${scene.name}"`).toEqual([]);
      if (scene.kind === "not_label") {
        // Safety: an image that isn't a nutrition label is turned down, with no values.
        expect(e.isNutritionLabel, `"${scene.name}" accepted as a label`).toBe(false);
        expect(e.columns).toEqual([]);
      } else if (!e.isNutritionLabel) {
        expect(e.columns).toEqual([]); // turned down plainly, nothing guessed
      }
      if (scene.expectAccepted) expect(e.isNutritionLabel, `"${scene.name}" should be read as a label`).toBe(true);
    }, 180_000);
  }
});

// CR-0023 (F7.2, F7.3, F7.4): which readings the reader makes, on synthetic scenes (the owner's photo, which these
// changes were measured on, is never committed). The reader's own trace hook is used; the app passes none.
describe("CR-0023: the readings made for a panel on a package, and for a photo cropped to its panel", () => {
  const stagesOf = async (bytes: Buffer): Promise<{ stages: string[]; e: LabelExtraction }> => {
    const v = await validateImage(new Uint8Array(bytes));
    if (!v.ok) throw new Error(`refused by image validation: ${v.code}`);
    const stages: string[] = [];
    const parsed = parseLabelExtraction(await createLocalLabelExtractor({ trace: (t) => stages.push(`${t.stage}: ${t.detail}`) }).extract({ bytes: v.sanitized, mediaType: v.mediaType }, new AbortController().signal));
    if (!parsed.ok) throw new Error("invalid extraction");
    if (process.env.LABEL_MATRIX_STAGES) console.info(stages.join("\n"));
    return { stages, e: parsed.extraction };
  };
  const widthsRead = (stages: string[], kind: string) => stages.filter((s) => s.startsWith(`reading: ${kind} at `)).map((s) => Number(/ at (\d+) px$/.exec(s)![1]));
  const ROWS = ["5 servings per container", "Serving size 4oz (112g)", "Amount per serving", "Calories 170", "Total Fat 6g", "Total Carbohydrate 5g", "Dietary Fiber 1g", "Protein 23g"];
  /**
   * A panel on a package, under a large heading, with the package's own text beside it. With small print (8 px) the
   * photo read whole isn't a label, while its heading is read, as on the owner's photo; the region under the heading,
   * enlarged, is. With rows that aren't a panel's, neither is.
   */
  const besideTextScene = (rows = ROWS, px = 20) => {
    const x = 900, y = 300, pitch = px * 2;
    const beside = ["Good food starts here", "Made with care by people", "Keep frozen until ready", "Cook from frozen in the oven", "Ask us about what we make", "Family owned since the start", "Recycle this bag after use", "Thank you for choosing us", "Tell a friend about us"];
    const panel = `<rect x="${x - 20}" y="${y - 50}" width="330" height="${90 + rows.length * pitch}" fill="#fff" stroke="#000" stroke-width="2"/>`
      + `<text x="${x}" y="${y}" font-family="${FONT}" font-size="34" font-weight="700">Nutrition Facts</text>`
      + rows.map((r, i) => `<text x="${x}" y="${y + (i + 1) * pitch}" font-family="${FONT}" font-size="${px}">${esc(r)}</text>`).join("");
    const text = beside.map((t, i) => `<text x="80" y="${y + i * pitch}" font-family="${FONT}" font-size="20">${esc(t)}</text>`).join("");
    return svgImage(panel + text).png().toBuffer();
  };

  withArial("F7.2, F7.3: the panel is read as soon as its heading is found; the photo isn't read sideways or upside down first", async () => {
    const { stages, e } = await stagesOf(await besideTextScene(ROWS, 8)); // 8 px print: too small to read whole, read once its region is enlarged
    expect(stages.slice(0, 3)).toEqual(["orientation: 0° at 1500 px", "orientation: 0° at 1500 px, rules removed", expect.stringMatching(/^region: panel under its heading, 0°/)]);
    expect(e.isNutritionLabel).toBe(true);
    expect(stages.filter((s) => s.startsWith("orientation: "))).toHaveLength(2); // before CR-0023: eight, at 0°, 90°, 270° and 180°
    // F7.3: the panel's three sizes are read grey; then two more sizes with the rules removed only, last before the vote.
    const grey = widthsRead(stages, "grey");
    expect(grey).toHaveLength(3);
    expect(stages.slice(-3)).toEqual([`reading: rules removed at ${Math.round((grey[0] * 5) / 6)} px`, `reading: rules removed at ${Math.round(grey[0] / 2)} px`, expect.stringMatching(/^vote: \d+ readings$/)]);
    for (const [k, want] of [["kcal", 170], ["protein", 23], ["carbs", 5], ["fat", 6], ["fiber", 1]] as const) expect([want, null], k).toContain(e.columns[0][k].value);
  }, 180_000);

  it("F7.2: when the region under a heading isn't a label, the other orientations are read after all, as before", async () => {
    // "Nutrition Facts" over lines that aren't a panel's: nothing is given, and nothing was skipped on the way.
    const { stages, e } = await stagesOf(await besideTextScene(["Goodfield Kitchen Co.", "Real food for busy days", "Text or call 555-0142", "Visit us at goodfield.example"]));
    expect(e.isNutritionLabel).toBe(false);
    expect(e.columns).toEqual([]);
    const region = stages.findIndex((s) => s.startsWith("region: panel under its heading, 0°"));
    expect(region).toBe(2);
    const later = stages.slice(region).filter((s) => s.startsWith("orientation: ")).map((s) => Number(/^orientation: (\d+)°/.exec(s)![1]));
    expect([...new Set(later)]).toEqual([90, 270, 180]);
  }, 180_000);

  it("F7.4: a small image cropped to its panel is also read at three times its size and around it, as a found panel is", async () => {
    const p = usPanel(60, 260, 9);
    const cropped = await sharp(await packageScene(9, "left").png().toBuffer()).extract({ left: 40, top: 240, width: Math.max(p.w + 40, 240), height: Math.max(p.h + 40, 240) }).png().toBuffer();
    const { width: w = 0, height: h = 0 } = await sharp(cropped).metadata();
    expect(Math.max(w, h) * 3).toBeLessThanOrEqual(2400);
    const { stages } = await stagesOf(cropped);
    expect(stages.find((s) => s.startsWith("region: "))).toMatch(/^region: whole image, 0°/);
    const grey = widthsRead(stages, "grey");
    for (const width of [w * 3, Math.round((w * 3 + Math.round(w * 3 * 0.75)) / 2), Math.round(w * 3 * 0.75)]) expect(grey, `read grey at ${width} px`).toContain(width);
    expect(widthsRead(stages, "rules removed")).toContain(Math.round((w * 3 * 5) / 6));
  }, 180_000);

  it("F7.4: a full-size photo of a label is read at two sizes only, as before", async () => {
    const body = ["Nutrition Facts", ...ROWS].map((l, i) => `<text x="80" y="${160 + i * 130}" font-family="${FONT}" font-size="80" font-weight="${i === 0 || i === 4 ? 700 : 400}">${esc(l)}</text>`).join("");
    const { stages } = await stagesOf(await svgImage(body).png().toBuffer());
    expect(stages.find((s) => s.startsWith("region: "))).toMatch(/^region: whole image, 0°, tilt [\d.-]+°, widths 1500\/2250$/);
    expect(widthsRead(stages, "grey")).toEqual([1500, 2250]);
  }, 180_000);
});
