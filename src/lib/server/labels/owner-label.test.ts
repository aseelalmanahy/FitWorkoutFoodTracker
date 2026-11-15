// BUG-01: the owner's real photo, rejected as "This doesn't look like a nutrition label" (2026-11-09). It's the back of
// a package (1,500 × 1,500) with a US Nutrition Facts panel on its left, about a sixth of the width, beside the
// package's own text. Read through the real on-device OCR, after the same image validation an upload goes through.
//
// The printed values (serving 4 oz (112 g), 5 servings, 170 kcal, protein 23 g, carbohydrate 5 g, fat 6 g, fibre 1 g)
// are only what each field is checked against: every value must be read exactly as printed, or left empty for the
// person. Never a different number. Nothing here is used by the app.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { holdBackUnsupported, parseLabelExtraction, type LabelExtraction } from "@/lib/label-extraction";
import { validateImage } from "@/lib/server/images/validate";
import { createLocalLabelExtractor, panelReadWidths, panelRegion, panelUnruledWidths, wholeImageWidths } from "./local-ocr";

// A retailer's photo, so it is never committed (owner's instruction): it lives in the git-ignored fixtures/local/, and
// the tests that need it are skipped where it's absent. Committed coverage of the same situation is synthetic:
// label-ocr-matrix.test.ts.
const PHOTO_PATH = path.join(__dirname, "fixtures", "local", "owner-label-on-package.jpg");
const HAVE_PHOTO = existsSync(PHOTO_PATH);
// Review GR-0007: a mandatory regression fixture. It can't be committed, so a verification run sets
// REQUIRE_OWNER_PHOTO=1, and then a missing photo is a failure, never a skip.
const REQUIRED = process.env.REQUIRE_OWNER_PHOTO === "1";
const PHOTO = HAVE_PHOTO ? readFileSync(PHOTO_PATH) : Buffer.alloc(0);
const PRINTED = { kcal: 170, protein: 23, carbs: 5, fat: 6, fiber: 1 } as const;
const signal = () => new AbortController().signal;

/** The photo as the scan route hands it to the reader: validated, metadata removed, re-encoded. */
async function asUploaded(bytes: Uint8Array) {
  const v = await validateImage(bytes);
  if (!v.ok) throw new Error(`the image was refused: ${v.code}`);
  return { bytes: v.sanitized, mediaType: v.mediaType };
}

async function read(bytes: Uint8Array): Promise<LabelExtraction> {
  const parsed = parseLabelExtraction(await createLocalLabelExtractor().extract(await asUploaded(bytes), signal()));
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error("invalid extraction");
  return parsed.extraction;
}

/** Each field read exactly as printed, or left for the person. Returns the fields that were read. */
function expectNothingWrong(e: LabelExtraction): string[] {
  const c = e.columns[0];
  const read: string[] = [];
  for (const [k, want] of Object.entries(PRINTED) as [keyof typeof PRINTED, number][]) {
    expect([want, null], k).toContain(c[k].value);
    if (c[k].status === "read") { expect(c[k].unit, k).toBe(k === "kcal" ? "kcal" : "g"); read.push(k); }
  }
  expect([112, null], "serving size").toContain(e.servingSize.amount);
  if (e.servingSize.status === "read") { expect(e.servingSize.unit).toBe("g"); read.push("servingSize"); }
  expect([5, null], "servings per container").toContain(e.servingsPerContainer.value);
  if (e.servingsPerContainer.status === "read") read.push("servingsPerContainer");
  return read;
}

describe.runIf(REQUIRED)("BUG-01: the owner's photo is required for this run (REQUIRE_OWNER_PHOTO=1)", () => {
  it("is present, as the original photo", () => {
    expect(HAVE_PHOTO, `missing: ${PHOTO_PATH}. Copy the owner's original photo there; it is never committed.`).toBe(true);
  });
});

describe.skipIf(!HAVE_PHOTO)("BUG-01: the owner's photo (local only; skipped when fixtures/local/ doesn't have it, unless required)", () => {
  it("field by field, as the review would show it: each value read exactly as printed, or left with its reason", async () => {
    const e = holdBackUnsupported(await read(PHOTO));
    const c = e.columns[0];
    const row = (name: string, f: { status: string; reason: string | null }, value: unknown, printed: unknown) =>
      `| ${name} | ${printed ?? "—"} | ${f.status === "read" ? `read: ${value}` : `${f.status === "unreadable" ? "left empty" : "not found"}: ${f.reason ?? "(no reason)"}`} |`;
    const lines = [
      `isNutritionLabel: ${e.isNutritionLabel}; columns: ${e.columns.map((x) => x.basis).join(", ")}`,
      "| Field | Printed on the label | What the app gives |", "|---|---|---|",
      row("Serving size", e.servingSize, `${e.servingSize.amount} ${e.servingSize.unit}`, "4 oz (112 g)"),
      row("Servings per container", e.servingsPerContainer, e.servingsPerContainer.value, "5"),
      ...(Object.entries(PRINTED) as [keyof typeof PRINTED, number][]).map(([k, v]) => row(k, c[k], `${c[k].value} ${c[k].unit}`, `${v} ${k === "kcal" ? "kcal" : "g"}`)),
    ];
    if (process.env.OWNER_PHOTO_REPORT_OUT) writeFileSync(process.env.OWNER_PHOTO_REPORT_OUT, lines.join("\n") + "\n");
    expect(e.isNutritionLabel).toBe(true);
    expectNothingWrong(e);
    // Every field not read says why.
    for (const f of [e.servingSize, e.servingsPerContainer, ...Object.keys(PRINTED).map((k) => c[k as keyof typeof PRINTED])]) {
      if (f.status === "unreadable") expect(f.reason?.trim()).toBeTruthy();
    }
  }, 120_000);

  it("is accepted as a label, and nothing is read as a different number", async () => {
    const e = await read(PHOTO);
    expect(e.isNutritionLabel).toBe(true);
    expect(e.columns).toHaveLength(1);
    expect(e.columns[0].basis).toBe("per_serving");
    const fields = expectNothingWrong(e);
    console.info(`BUG-01 uncropped photo: read ${fields.join(", ") || "nothing"}; the rest is left for the person.`);
  }, 120_000);

  it("is accepted when the photo is cropped to the panel", async () => {
    // The panel cut from the same photo, as "Crop closer" would: real pixels, not a rendered label.
    const cropped = await sharp(PHOTO).extract({ left: 236, top: 296, width: 252, height: 476 }).jpeg({ quality: 95 }).toBuffer();
    const e = await read(cropped);
    expect(e.isNutritionLabel).toBe(true);
    const fields = expectNothingWrong(e);
    console.info(`BUG-01 cropped photo: read ${fields.join(", ") || "nothing"}; the rest is left for the person.`);
  }, 120_000);

  it("still turns down the same package without its panel", async () => {
    // The package's cooking instructions and "TOTAL CARBS 5g - TOTAL FIBER 1g" box: text with numbers, but no panel.
    const noPanel = await sharp(PHOTO).extract({ left: 490, top: 720, width: 760, height: 700 }).jpeg({ quality: 95 }).toBuffer();
    const e = await read(noPanel);
    expect(e.isNutritionLabel).toBe(false);
    expect(e.columns).toEqual([]);
  }, 120_000);

  // CR-0023 (F7): what the changed reader gives on this photo, as measured on 2026-11-11 on this PC (the photo and the
  // recognizer are the same from run to run, so the result is too). Time isn't asserted here: the suite runs many
  // files at once. It is measured by docs/qa-evidence/CR-0023/scripts/label-reader-measure.cr23.test.ts.
  it("CR-0023: uncropped, all seven supported values are read, the serving size among them, and none is wrong", async () => {
    const e = holdBackUnsupported(await read(PHOTO));
    expect(expectNothingWrong(e).sort()).toEqual(["carbs", "fat", "fiber", "kcal", "protein", "servingSize", "servingsPerContainer"]);
    expect(e.servingSize).toMatchObject({ status: "read", amount: 112, unit: "g" });
  }, 120_000);

  it("CR-0023: the panel is read as soon as its heading is found; the photo isn't read sideways or upside down first", async () => {
    const stages: string[] = [];
    const v = await asUploaded(PHOTO);
    await createLocalLabelExtractor({ trace: (t) => stages.push(`${t.stage}: ${t.detail}`) }).extract(v, signal());
    const orientations = stages.filter((s) => s.startsWith("orientation: "));
    expect(orientations).toEqual(["orientation: 0° at 1500 px", "orientation: 0° at 1500 px, rules removed"]); // before: eight, at 0°, 90°, 270° and 180°
    expect(stages.find((s) => s.startsWith("region: "))).toMatch(/^region: panel under its heading, 0°/);
    // The panel's three sizes, then black and white, then the two sizes read with the rules removed only (F7.3).
    const [first] = panelReadWidths(402);
    const [a, b] = panelUnruledWidths(402);
    expect(stages.slice(-3)).toEqual([`reading: rules removed at ${a} px`, `reading: rules removed at ${b} px`, "vote: 12 readings"]);
    expect(stages).toContain(`reading: black and white at ${first} px`);
  }, 120_000);

  it("CR-0023: cropped to the panel, it is read at the panel's enlargements too: five of the seven, none wrong (it was three)", async () => {
    const cropped = await sharp(PHOTO).extract({ left: 236, top: 296, width: 252, height: 476 }).jpeg({ quality: 95 }).toBuffer();
    const stages: string[] = [];
    const raw = await createLocalLabelExtractor({ trace: (t) => stages.push(`${t.stage}: ${t.detail}`) }).extract(await asUploaded(cropped), signal());
    const parsed = parseLabelExtraction(raw);
    if (!parsed.ok) throw new Error("invalid extraction");
    const fields = expectNothingWrong(holdBackUnsupported(parsed.extraction));
    expect(stages.find((s) => s.startsWith("region: "))).toMatch(/^region: whole image, 0°, tilt [\d.-]+°, widths 252\/378\/756\/662\/567$/);
    // The contract's gate was six. Carbohydrate and fat are each read by one reading only, so they stay for the person.
    expect(fields).toEqual(expect.arrayContaining(["kcal", "protein", "fiber", "servingSize", "servingsPerContainer"]));
  }, 120_000);
});

describe("panelRegion: where a panel is, from its heading", () => {
  const word = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, bbox: { x0, y0, x1, y1 } });

  it("takes the region under a \"Nutrition Facts\" heading, inside the image", () => {
    const r = panelRegion([[word("REAL", 600, 300, 700, 340)], [word("Nutrition", 251, 325, 373, 352), word("Facts]", 386, 302, 481, 356), word("REAL", 490, 300, 560, 340)]], 1500, 1500);
    expect(r).not.toBeNull();
    // Heading 230 px wide: a little to its left, more to its right (other columns), and three widths down.
    expect(r).toEqual({ x0: 217, y0: 302 - 25, x1: 619, y1: 302 + 690 });
  });

  it("stays inside the image near its edges", () => {
    expect(panelRegion([[word("Nutrition", 0, 5, 100, 25), word("Facts", 105, 5, 180, 25)]], 200, 300)).toEqual({ x0: 0, y0: 0, x1: 200, y1: 300 });
  });

  it("finds headings in other languages", () => {
    expect(panelRegion([[word("Nährwertangaben", 10, 10, 210, 40)]], 1000, 1000)).not.toBeNull();
    expect(panelRegion([[word("Nutrition", 10, 10, 120, 40), word("information", 125, 10, 260, 40)]], 1000, 1000)).not.toBeNull();
  });

  it("needs a heading: \"nutrition\" in a sentence, or no heading, gives nothing", () => {
    expect(panelRegion([[word("general", 10, 10, 80, 30), word("nutrition", 85, 10, 160, 30), word("advice", 165, 10, 230, 30)]], 1000, 1000)).toBeNull();
    expect(panelRegion([[word("MICROWAVE", 10, 10, 200, 40), word("COOKING", 210, 10, 360, 40)]], 1000, 1000)).toBeNull();
    expect(panelRegion([], 1000, 1000)).toBeNull();
  });

  it("ignores a heading too small to read", () => {
    expect(panelRegion([[word("Nutrition", 10, 10, 18, 14), word("Facts", 19, 10, 26, 14)]], 1000, 1000)).toBeNull();
  });
});

describe("audit L3 (2026-11-10): the panel's two readings are always prepared differently", () => {
  it("the second reading is three-quarters of the first, even when the first is capped", () => {
    for (const rw of [200, 400, 800, 1066, 1067, 1500, 3000]) {
      const [a, b] = panelReadWidths(rw);
      expect(b, `region ${rw}px`).toBeLessThan(a);
      expect(b).toBe(Math.round(a * 0.75));
    }
    expect(panelReadWidths(1500)).toEqual([2400, 1800]); // before the fix: 2400 and 2400, read identically
  });
});

describe("CR-0023 (F7.3, F7.4): the further sizes a panel, and a small whole image, are read at", () => {
  it("panelUnruledWidths: 2.5× and 1.5× of the region: 1005 and 603 px for the owner's 402 px region, as measured", () => {
    expect(panelReadWidths(402)).toEqual([1206, 905]);
    expect(panelUnruledWidths(402)).toEqual([1005, 603]);
    expect(panelUnruledWidths(1500)).toEqual([2000, 1200]); // a capped first width: still five-sixths and half of it
    for (const rw of [200, 402, 800, 1066, 1500, 3000]) {
      const [first, second] = panelReadWidths(rw);
      const all = [first, Math.round((first + second) / 2), second, ...panelUnruledWidths(rw)];
      expect(new Set(all).size, `region ${rw}px: five different sizes`).toBe(5);
      expect(Math.max(...all)).toBe(first);
    }
  });

  it("wholeImageWidths: the owner's panel cut out (252 × 476) is read at 3×, 2.63× and 2.25× too, and rules-removed at 2.5×", () => {
    expect(wholeImageWidths(252, 252, 476)).toEqual({ widths: [252, 378, 756, 662, 567], unruled: [630] }); // 1.5× (378) is read already
  });

  it("a small image that read as a label only enlarged (three times its size) gets the sizes it lacked", () => {
    expect(wholeImageWidths(756, 252, 476)).toEqual({ widths: [756, 1134, 662, 567], unruled: [630, 378] });
  });

  it("larger photos are read exactly as before: two widths, nothing added", () => {
    expect(wholeImageWidths(1500, 1500, 1500)).toEqual({ widths: [1500, 2250], unruled: [] });
    expect(wholeImageWidths(2400, 2400, 3200)).toEqual({ widths: [2400, 1800], unruled: [] });
    // Narrow but tall: three times its height is over the panel path's largest size.
    expect(wholeImageWidths(726, 726, 1699)).toEqual({ widths: [726, 1089], unruled: [] });
    expect(wholeImageWidths(801, 801, 600)).toEqual({ widths: [801, 1202], unruled: [] });
    expect(wholeImageWidths(800, 800, 800)).toEqual({ widths: [800, 1200, 2400, 2100, 1800], unruled: [2000] }); // the largest image still taken for a cut
  });
});
