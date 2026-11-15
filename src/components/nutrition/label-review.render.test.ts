/**
 * CR-0023 (F4): the label review as it first appears, rendered to HTML from recorded real data: what text recognition
 * read from the owner's photos, and the Open Food Facts record for the same product (src/lib/food/cr23-fixtures.ts).
 * It checks what the screen SAYS, which the pure rules beside it (src/lib/label-review.test.ts) can't: the owner's five
 * origins, the one table, the fixed line, the two saves, and that a plain scan is as it was.
 *
 * This suite can't load a .tsx file itself (the project's tsconfig keeps JSX for Next to compile), so the component is
 * compiled here with esbuild, the compiler already in node_modules that Vite and tsx run on: no new dependency. Only the
 * first render is checked; what happens on a click is checked in the browser suites (scripts/e2e-label-scan.cjs).
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LabelReview as LabelReviewComponent, ReviewCorrection } from "./label-review";
import { REALGOOD_READ_CROPPED, REALGOOD_READ_WHOLE_PACKAGE, REALGOOD_RECORD } from "@/lib/food/cr23-fixtures";
import { emptyDraft, recordKey, saveDraft, typeInForm, type CorrectionDraft } from "@/lib/food/correction-draft";

type Props = Parameters<typeof LabelReviewComponent>[0];
const here = path.dirname(fileURLToPath(import.meta.url));
const nodeRequire = createRequire(import.meta.url);
let LabelReview: ComponentType<Props>;

beforeAll(async () => {
  const out = await build({
    entryPoints: [path.join(here, "label-review.tsx")], bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent",
    jsx: "automatic", tsconfigRaw: { compilerOptions: { jsx: "react-jsx" } }, alias: { "@": path.resolve(here, "../..") },
    external: ["react", "react-dom", "react/jsx-runtime", "next/link", "next/navigation"],
  });
  // Next's router and link need a running app. Here a link is its anchor, and the router goes nowhere.
  const stand: Record<string, unknown> = {
    "next/link": { __esModule: true, default: (props: Record<string, unknown>) => createElement("a", props) },
    "next/navigation": { useRouter: () => ({ push: () => {} }) },
  };
  const loaded = { exports: {} as { LabelReview?: ComponentType<Props> } };
  new Function("require", "module", "exports", out.outputFiles[0].text)((id: string) => stand[id] ?? nodeRequire(id), loaded, loaded.exports);
  LabelReview = loaded.exports.LabelReview!;
}, 60_000);

afterEach(() => vi.unstubAllGlobals());

// The server's own notice for a photo read on this server (src/app/api/nutrition/label-scans/route.ts).
const NOTICE = "Unverified. This was read by text recognition on this server and may be wrong. Check every value against the label before using it.";
const KEY = recordKey(REALGOOD_RECORD);
const correction = (over: Partial<ReviewCorrection> = {}): ReviewCorrection => ({
  record: REALGOOD_RECORD, date: "2026-11-11", meal: "LUNCH", qty: "2",
  addHref: "/nutrition/add?date=2026-11-11&meal=LUNCH", manualHref: `/nutrition/add?date=2026-11-11&meal=LUNCH&correct=${KEY}&qty=2`,
  identity: { state: "none", codes: [] }, ...over,
});
const render = (over: Partial<Props> = {}) => renderToStaticMarkup(createElement(LabelReview, {
  extraction: REALGOOD_READ_WHOLE_PACKAGE, notice: NOTICE, source: "server", rescanNote: null, preparedUrl: "blob:prepared", originalUrl: null,
  onRescan: () => {}, onScanAnother: () => {}, correction: correction(), ...over,
}));
/** What this tab's storage holds when the review opens: a draft made in the manual form, as the browser would keep it. */
function withDraft(draft: CorrectionDraft) {
  const data = new Map<string, string>();
  const sessionStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  expect(saveDraft(draft, sessionStorage)).toBe(true);
  vi.stubGlobal("window", { sessionStorage });
}

// Reading the HTML: one element by its test id, as text, as an attribute, or as an input's value.
const tag = (html: string, id: string) => new RegExp(`<[a-z0-9]+[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? null;
const decode = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attribute = (html: string, id: string, name: string) => { const m = new RegExp(` ${name}="([^"]*)"`).exec(tag(html, id) ?? ""); return m ? decode(m[1]) : null; };
/** The text inside the element with this test id (it must hold no element of its own kind). */
function text(html: string, id: string): string | null {
  const open = tag(html, id);
  if (!open) return null;
  const name = /^<([a-z0-9]+)/.exec(open)![1];
  const from = html.indexOf(open) + open.length;
  return decode(html.slice(from, html.indexOf(`</${name}>`, from)));
}
const value = (html: string, id: string) => attribute(html, `input-${id}`, "value");
const all = (html: string) => decode(html);

describe("CR-0023 F4: the owner's whole-package photo, correcting the Open Food Facts record", () => {
  it("shows what was recognized as recognized, what wasn't as not available, and the record's name as the record's", () => {
    const html = render();
    for (const k of ["kcal", "protein", "carbs", "fat", "fiber"]) expect(text(html, `origin-${k}`)).toBe("Recognized from image");
    expect([value(html, "kcal"), value(html, "protein"), value(html, "carbs"), value(html, "fat"), value(html, "fiber")]).toEqual(["170", "23", "5", "6", "1"]);
    expect([value(html, "servings-per-container"), text(html, "origin-servings-per-container")]).toEqual(["5", "Recognized from image"]);
    // The serving size couldn't be read: empty, "Not available", with the reader's reason and never its misreading.
    expect([value(html, "serving-amount"), text(html, "origin-serving")]).toEqual(["", "Not available"]);
    expect(all(html)).toContain("The amount and unit of a serving couldn't be read with certainty.");
    expect(all(html)).not.toContain("doz (1 129)");
    // Text recognition never reads a name: the record's, said to be the record's, never "recognized" (F-c7).
    expect([value(html, "name"), text(html, "origin-name")]).toEqual(["Lightly Breaded Chicken Breast Strips", "From the record"]);
    expect([value(html, "brand"), text(html, "origin-brand")]).toEqual(["Realgood Foods Co.", "From the record"]);
  });

  it("puts no number of the record's beside a per-serving label with no serving size, and says why", () => {
    const html = render();
    expect(text(html, "comparison-not-comparable")).toMatch(/serving's size in g isn't filled in[\s\S]*It won't be guessed\./);
    expect(tag(html, "comparison-basis")).toBeNull();
    for (const k of ["kcal", "protein", "carbs", "fat", "fiber"]) {
      expect(attribute(html, `compare-${k}`, "data-state")).toBe("not_comparable");
      expect(text(html, `compare-record-${k}`)).toBe("—");
      expect(text(html, `compare-difference-${k}`)).toBe("Can't be compared");
      expect(tag(html, `compare-${k}`)).not.toMatch(/bg-warn/); // no highlight
    }
    // The record's own serving is the record's, shown in the record's column only: never put into the label's box.
    expect([text(html, "compare-record-servingSize"), text(html, "compare-difference-servingSize")]).toEqual(["113.4 g", "Your label is empty"]);
    expect([text(html, "compare-record-servingsPerContainer"), text(html, "compare-difference-servingsPerContainer")]).toEqual(["Not in the record", "Only on your label"]);
    // The whole container is the label's own arithmetic, with no weight claimed while the serving size is unknown.
    expect(text(html, "comparison-container")).toMatch(/^Whole container \(5 servings\), worked out from your label \(one serving × servings\): 850 kcal · protein 115 g · carbohydrate 25 g · fat 30 g · fiber 5 g\. The record states no container of its own\.$/);
  });

  it("says the fixed line, the unsupported-nutrients sentence and the identity result from the first screen", () => {
    const html = render();
    expect(text(html, "cant-verify")).toBe("The app can't verify a label. A photo shows what was printed on one package; it doesn't prove the values are right.");
    expect(text(html, "unsupported-nutrients")).toBe("This app stores calories, protein, carbs, fat and fiber. Other lines on your label (sodium, saturated fat, sugars…) aren't stored yet.");
    expect([attribute(html, "identity-result", "data-identity"), text(html, "identity-result")]).toEqual(["none", "There's no barcode in this photo, so the app can't tell it's the same product."]);
    // Only the reader's own notice says "Unverified"; nothing anywhere says a value is verified.
    expect(all(html)).not.toMatch(/\bverified\b/i);
  });

  it("offers two saves, neither usable while the serving size is missing, and no tick to give yet", () => {
    const html = render();
    expect([text(html, "save-food-log"), text(html, "save-food")]).toEqual(["Save and log it", "Save to My Foods only"]);
    for (const id of ["save-food-log", "save-food"]) expect(tag(html, id)).toMatch(/ disabled=""/);
    expect(tag(html, "confirm-values")).toBeNull();
    expect(text(html, "save-blockers")).toMatch(/Enter the size of a serving in grams or millilitres\. It couldn't be read from the photo, so it won't be guessed\./);
    expect(attribute(html, "correction-enter-manually", "href")).toBe(`/nutrition/add?date=2026-11-11&meal=LUNCH&correct=${KEY}&qty=2`);
    // And a way out that saves nothing: back to the meal the food was being added to.
    expect([text(html, "correction-cancel"), attribute(html, "correction-cancel", "href")]).toEqual(["Cancel", "/nutrition/add?date=2026-11-11&meal=LUNCH"]);
  });

  it("another product's barcode in the photo is said plainly", () => {
    const html = render({ correction: correction({ identity: { state: "different", codes: ["3017624010961"] } }) });
    expect(text(html, "identity-result")).toBe("This photo shows a different barcode: 3017624010961. Check that this label is from the product you're correcting.");
    expect(tag(html, "identity-result")).toMatch(/border-warn/);
  });
});

describe("CR-0023 F3, F-c11: with what the person typed in the manual form (the serving size, 112 g, and calories)", () => {
  const typed = () => typeInForm(typeInForm(emptyDraft(KEY), "servingAmount", "112", "G"), "kcal", "175", "G");

  it("compares on the label's own serving and finds the owner's differences, with rounding gaps called the same", () => {
    withDraft(typeInForm(emptyDraft(KEY), "servingAmount", "112", "G"));
    const html = render();
    expect([value(html, "serving-amount"), text(html, "origin-serving")]).toEqual(["112", "Entered manually"]);
    expect(text(html, "comparison-basis")).toMatch(/^Nutrition is compared with the record, for 112 g\./);
    const row = (k: string) => [attribute(html, `compare-${k}`, "data-state"), text(html, `compare-record-${k}`), text(html, `compare-difference-${k}`)];
    expect(row("kcal")).toEqual(["differs", "180 kcal", "−10 kcal"]);
    expect(row("fat")).toEqual(["differs", "6.9 g", "−0.9 g"]);
    expect(row("protein")).toEqual(["same", "22.7 g", "Same after rounding"]);
    expect(row("carbs")).toEqual(["same", "4.9 g", "Same after rounding"]);
    expect(row("fiber")).toEqual(["same", "1 g", "Same after rounding"]);
    expect(row("servingSize")).toEqual(["differs", "113.4 g", "−1.4 g"]);
    expect(tag(html, "compare-kcal")).toMatch(/bg-warn/);
    expect(tag(html, "compare-protein")).not.toMatch(/bg-warn/);
    expect(text(html, "comparison-container")).toMatch(/^Whole container \(5 servings = 560 g\)/);
    // Now it can be saved: what will be saved, the tick, and the barcode and record the save carries.
    expect(tag(html, "confirm-values")).not.toBeNull();
    expect(tag(html, "confirm-values")).not.toMatch(/ checked=""/);
    expect(text(html, "preview-barcode")).toBe("Saved with barcode 0850036168058, as your corrected version of Open Food Facts 0850036168058. That record isn't changed.");
    expect(text(html, "preview-container")).toBe("Also saved as a serving: 1 container (5 servings = 560 g), 850 kcal.");
    for (const id of ["save-food-log", "save-food"]) expect(tag(html, id)).toMatch(/ disabled=""/); // not before the tick
  });

  it("a value typed by hand is never replaced by the photo's: it stays, and the reading is offered beside it", () => {
    withDraft(typed());
    const html = render();
    expect([value(html, "kcal"), text(html, "origin-kcal")]).toEqual(["175", "Entered manually"]);
    expect(text(html, "offered-kcal")).toBe("The photo reads 170 kcal. Your value is kept. Use 170 kcal");
    expect([value(html, "protein"), text(html, "origin-protein")]).toEqual(["23", "Recognized from image"]);
    expect(text(html, "compare-difference-kcal")).toBe("−5 kcal"); // the comparison follows the value in the box
  });

  it("a serving is its amount and its unit together: the same number in the other unit is not the same serving", () => {
    // The serving size as the package prints it ("4oz (112g)"), had the reader read it. It didn't, on either recorded photo.
    const readServing = { ...REALGOOD_READ_WHOLE_PACKAGE, servingSize: { status: "read", amount: 112, unit: "g", printed: "4oz (112g)", reason: null } } as const;
    withDraft(typeInForm(emptyDraft(KEY), "servingAmount", "112", "G"));
    expect(text(render({ extraction: readServing }), "offered-serving")).toBe("The photo reads the same: 112 g.");
    vi.unstubAllGlobals();
    withDraft(typeInForm(emptyDraft(KEY), "servingAmount", "112", "ML"));
    const html = render({ extraction: readServing });
    expect([value(html, "serving-amount"), text(html, "origin-serving")]).toEqual(["112", "Entered manually"]);
    expect(text(html, "offered-serving")).toBe("The photo reads 112 g. Your value is kept. Use 112 g");
    expect(text(html, "comparison-not-comparable")).toMatch(/serving is in ml, but the record is measured in g\. Grams and millilitres aren't converted/);
  });

  it("the cropped photo: two values recognized, the rest not available, and nothing of the record's fills the gaps", () => {
    withDraft(typeInForm(emptyDraft(KEY), "servingAmount", "112", "G"));
    const html = render({ extraction: REALGOOD_READ_CROPPED });
    expect([value(html, "kcal"), value(html, "protein"), value(html, "carbs"), value(html, "fat"), value(html, "fiber")]).toEqual(["170", "23", "", "", ""]);
    expect(["kcal", "protein", "carbs", "fat", "fiber"].map((k) => text(html, `origin-${k}`))).toEqual(["Recognized from image", "Recognized from image", "Not available", "Not available", "Not available"]);
    // The record has those values (4.9 g, 6.9 g, 1 g for 112 g). They're shown as the record's, and the label's stay empty.
    expect([text(html, "compare-record-fat"), text(html, "compare-difference-fat")]).toEqual(["6.9 g", "Your label is empty"]);
    expect(tag(html, "confirm-values")).toBeNull(); // carbs and fat must be entered first
    expect(text(html, "save-blockers")).toMatch(/Carbohydrate couldn't be read[\s\S]*Fat couldn't be read from the photo/);
  });
});

describe("outside a correction the review is the plain scan it was", () => {
  it("has no record, comparison, identity result or second save, and keeps its own words", () => {
    const html = render({ correction: null });
    for (const id of ["comparison", "identity-result", "save-food-log", "cant-verify", "unsupported-nutrients", "correction-enter-manually"]) expect(tag(html, id)).toBeNull();
    expect(text(html, "save-food")).toBe("Save to My foods");
    expect(text(html, "origin-kcal")).toBe("Read by text recognition");
    expect([attribute(html, "origin-kcal", "data-origin"), attribute(html, "origin-serving", "data-origin")]).toEqual(["ai", "unreadable"]);
    expect(text(html, "origin-serving")).toBe("Couldn't read");
    expect(text(html, "origin-name")).toBe("Enter from the label");
    expect(value(html, "name")).toBe(""); // nothing of any record is here
    expect(text(html, "rescan-note")).toBe("Saving doesn't add anything to your diary.");
    expect(tag(html, "nutrient-form")).not.toBeNull();
  });

  it("CR-0023 F-c15: servings per container is saved with the food now, and the hint says so", () => {
    const html = render({ correction: null });
    expect(all(html)).toContain("Optional, from the label. Adds “1 container” as a serving.");
    expect(all(html)).not.toContain("It isn't saved with the food");
  });
});
