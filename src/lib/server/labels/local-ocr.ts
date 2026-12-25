import "server-only";
import path from "node:path";
import type { LabelExtraction } from "@/lib/label-extraction";
import { LabelExtractionError, type LabelExtractor, type LabelImage } from "./extractor";
import { parseLabelText, voteReadings } from "./text-parse";
import { isPlanHeading, parseWorkoutText } from "@/lib/workout-import/parse";
import { repairOcrName, unclearWords } from "@/lib/workout-import/match";
import { fillMissingReps, rowsMissingReps } from "@/lib/workout-import/merge-readings";
import { readByColumns } from "@/lib/workout-import/columns";
import { crossRead, type CrossRead, type PlanDoubt, type PlanReading, type ReadLine } from "@/lib/workout-import/cross-read";
import { tablePlan } from "@/lib/workout-import/table-plan";
import { PlanLayoutAborted, readPlanLayout } from "./plan-layout";
import { guardWorker, type RawWorker } from "./ocr-worker";

/**
 * Label reading on this server, with no paid service and no network request (AI-01): tesseract.js 6.0.1 with its
 * English data from node_modules (@tesseract.js-data/eng 1.0.0, 4.0.0_best_int). Enabled by LABEL_OCR=local.
 *
 * It sees only the clean image copy from validation. Its text becomes a conservative draft (text-parse.ts), and the
 * person checks every value on the review screen. A photo may be sideways, so up to four orientations are tried
 * (then, for a small photo, the same four enlarged), stopping at the first that reads as a nutrition label. That
 * orientation is then read a second time, in black and white, and only values both readings agree on are kept
 * (mergeReadings): OCR's misreads depend on how the image is prepared. Nothing is stored or cached on disk.
 *
 * BUG-01: a label photographed on its whole package. The panel is then a small part of a large photo, its text a few
 * pixels high, and the rows beside it (the package's own text) are read into the same lines. If no orientation reads
 * as a label, but one of them found a nutrition panel's heading ("Nutrition Facts"), the region under that heading is
 * cut out, enlarged and read again, twice, prepared differently; again only values both readings agree on are kept.
 * Without such a heading, nothing more is tried, so an image that isn't a label is still turned down.
 */
export const LOCAL_OCR_ID = "local:tesseract.js-6.0.1:eng-4.0.0_best_int";
const LANG_PATH = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");
const ORIENTATIONS = [0, 90, 270, 180];

interface Box { x0: number; y0: number; x1: number; y1: number }
interface OcrWord { text: string; bbox: Box }
type OcrBlocks = { paragraphs: { lines: { words: OcrWord[]; text?: string; bbox?: Box }[] }[] }[] | null;
type Worker = {
  recognize(image: Buffer, options?: object, output?: { text?: boolean; blocks?: boolean }): Promise<{ data: { text: string; blocks?: OcrBlocks } }>;
};

/** The first word of a nutrition panel's heading, and what may follow it on the same line. */
const HEADING_FIRST = /^(nutrition|nutritional|n[äa]hrwert\w*|voedingswaarde\w*)$/i;
const HEADING_SECOND = /^(facts?|information|informations|declaration|values?|per)$/i;
/** How far the panel is taken to reach around its heading, in heading widths: US panels are about twice as tall as wide. */
const PANEL_LEFT = 0.15, PANEL_RIGHT = 0.6, PANEL_UP = 0.5, PANEL_DOWN = 3;
/** The panel is enlarged by this much (to no more than this width). Measured on the owner's photo (BUG-01): at 2-3× its print read
 * best, and at 3.5-4× "5 servings per container" was lost; calories read the same at every size. */
const PANEL_SCALE = 3, PANEL_MAX_WIDTH = 2400;

/**
 * The two widths the panel region is read at. L3 (audit, 2026-11-10): both used to be capped at PANEL_MAX_WIDTH on
 * their own, so a region over 1,066 px wide was read twice at 2,400 px, identically, and the two-readings check
 * agreed with itself. The second is now always three-quarters of the first, whatever the cap.
 */
export function panelReadWidths(regionWidth: number): [number, number] {
  const first = Math.round(Math.min(regionWidth * PANEL_SCALE, PANEL_MAX_WIDTH));
  return [first, Math.round(first * 0.75)];
}

/**
 * CR-0023 (F7.3): two more widths the panel region is read at, with its table rules removed only: five-sixths and
 * half of the first width (2.5× and 1.5× of the region while the first isn't capped). Measured on the owner's photo:
 * "Serving size 4oz (112g)" sits on the panel's thick bar, which takes the tail of the "g", so every reading with the
 * bar left in gave "(1 129)" or lost the line (0 of 21); with the rules removed, "(112g)" was read at 1.5×, 1.75×, 2×
 * (name lost), 2.25× and 2.5×, and at neither 2.63× nor 3×. These two give the vote the two readings it needs.
 */
export function panelUnruledWidths(regionWidth: number): [number, number] {
  const [first] = panelReadWidths(regionWidth);
  return [Math.round((first * 5) / 6), Math.round(first / 2)];
}

/**
 * CR-0023 (F7.4): the widths a whole image that reads as a label is read at. As before: the width it was read at, and
 * a second (a large photo also reduced, a smaller one also enlarged, as decimal points survive better larger). A photo
 * already cropped to its label is as small as a panel cut from a package photo, and was read at its own size and 1.5×
 * only: the owner's photo cropped to its panel (252 px) gave 3 of its 7 values, against 6 uncropped, though cropping is
 * what the app asks for. So an image small enough to be such a cut (three times its longer side still within the
 * panel path's largest width) is also read at the panel path's own enlargements of it: 3×, 2.63× and 2.25×, and with
 * its rules removed at 2.5× and 1.5×. Larger photos are read exactly as before. `readWidth` is the width the image
 * read as a label at; `ownWidth` and `ownHeight` are its size as uploaded, that way up.
 */
export function wholeImageWidths(readWidth: number, ownWidth: number, ownHeight: number): { widths: number[]; unruled: number[] } {
  const widths = [readWidth, readWidth < 1600 ? Math.min(2400, Math.round(readWidth * 1.5)) : Math.round(readWidth * 0.75)];
  const unruled: number[] = [];
  if (Math.max(ownWidth, ownHeight) * PANEL_SCALE <= PANEL_MAX_WIDTH) {
    const [first, second] = panelReadWidths(ownWidth);
    for (const w of [first, Math.round((first + second) / 2), second]) if (!widths.includes(w)) widths.push(w);
    for (const w of panelUnruledWidths(ownWidth)) if (!widths.includes(w)) unruled.push(w);
  }
  return { widths, unruled };
}

const wordsOf = (blocks: OcrBlocks | undefined): OcrWord[][] =>
  (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words.filter((w) => w.text.trim()))));

/**
 * Where a nutrition panel's heading was read, as the box around "Nutrition Facts" (or the language's equivalent),
 * then the region of the image the panel is expected to occupy. Null without such a heading. Coordinates are those of
 * the image the words were read from, and the region stays inside it.
 */
export function panelRegion(lines: { text: string; bbox: Box }[][], width: number, height: number): Box | null {
  for (const words of lines) {
    for (let i = 0; i < words.length; i++) {
      const first = words[i].text.replace(/[^\p{L}]/gu, "");
      if (!HEADING_FIRST.test(first)) continue;
      const second = words[i + 1]?.text.replace(/[^\p{L}]/gu, "") ?? "";
      // "Nährwertangaben" and "Voedingswaarde" are headings on their own; "Nutrition" needs "Facts" or the like.
      if (/^nutrition(al)?$/i.test(first) && !HEADING_SECOND.test(second)) continue;
      const box = { x0: words[i].bbox.x0, y0: Math.min(words[i].bbox.y0, words[i + 1]?.bbox.y0 ?? Infinity), x1: Math.max(words[i].bbox.x1, HEADING_SECOND.test(second) ? words[i + 1].bbox.x1 : 0), y1: words[i].bbox.y1 };
      const w = box.x1 - box.x0;
      if (w < 20) continue; // too small to be read, enlarged or not
      const region = {
        x0: Math.max(0, Math.round(box.x0 - PANEL_LEFT * w)), y0: Math.max(0, Math.round(box.y0 - PANEL_UP * (box.y1 - box.y0))),
        x1: Math.min(width, Math.round(box.x1 + PANEL_RIGHT * w)), y1: Math.min(height, Math.round(box.y0 + PANEL_DOWN * w)),
      };
      if (region.x1 - region.x0 >= 20 && region.y1 - region.y0 >= 20) return region;
    }
  }
  return null;
}
/** A dead or stuck worker is forgotten, so the next request makes a new one (ocr-worker.ts). */
const guarded = (w: unknown, forget: () => void): Worker => guardWorker(w as RawWorker<Parameters<Worker["recognize"]>, Awaited<ReturnType<Worker["recognize"]>>>, forget);
let workerPromise: Promise<Worker> | null = null;let lineWorkerPromise: Promise<Worker> | null = null;

/**
 * GR-0011: a second worker that reads one line at a time (page segmentation 7), for the label's lines re-read on their
 * own. Its own worker, so the shared one's settings never change under another request (plan import uses it too).
 */
function lineWorker(): Promise<Worker> {
  lineWorkerPromise ??= (async () => {
    const { createWorker } = await import("tesseract.js");
    const w = await createWorker("eng", 1, { langPath: LANG_PATH, gzip: true, cacheMethod: "none", logger: () => {}, errorHandler: () => {} });
    await w.setParameters({ tessedit_pageseg_mode: "7" as never, preserve_interword_spaces: "1" });
    return guarded(w, () => { lineWorkerPromise = null; });
  })().catch((err) => {
    lineWorkerPromise = null;
    throw err;
  });
  return lineWorkerPromise;
}
/** The lines worth re-reading on their own: a nutrient, energy or the serving. */
const LINE_OF_INTEREST = /calor|energ|kcal|fat|carb|fib|prot|serving|portion|per\s*100/i;

/** One worker per server process, made on first use. It handles one image at a time, in order. */
function worker(): Promise<Worker> {
  const made = workerPromise ??= (async (): Promise<Worker> => {
    const { createWorker } = await import("tesseract.js");
    const w = await createWorker("eng", 1, { langPath: LANG_PATH, gzip: true, cacheMethod: "none", logger: () => {}, errorHandler: () => {} });
    // A label is one block of text; spaces between columns are kept so the columns stay apart.
    await w.setParameters({ tessedit_pageseg_mode: "6" as never, preserve_interword_spaces: "1" });
    return guarded(w, () => { workerPromise = null; });
  })().catch((err) => {
    workerPromise = null; // try again next time, rather than keep a broken worker
    throw err;
  });
  return made;
}

/** How much a reading found: a label with more fields read beats one with fewer. */
const yieldOf = (e: LabelExtraction) =>
  (e.isNutritionLabel ? 100 : 0) + e.columns.flatMap((c) => [c.kcal, c.protein, c.carbs, c.fat, c.fiber]).filter((f) => f.status === "read").length;

/**
 * GR-0011: table rules. On real photos of European labels, the table's rules and shaded rows broke the page into
 * fragments, and no nutrient line survived (a flat, sharp photo of a cracker table read "Protein [779 [239 |50g |").
 * Any run of dark pixels at least this share of the image's width (in a row) or height (in a column) is a rule, as
 * letters are far shorter, and is painted white, with a pixel either side, before reading.
 */
export const RULE_FRACTION = 0.1;
const DARK = 110;

/** The image with its rules painted white, and how many pixels that changed. Greyscale, one byte per pixel. */
export function removeRules(grey: Uint8Array, width: number, height: number, fraction = RULE_FRACTION): { pixels: Uint8Array; changed: number } {
  const out = Uint8Array.from(grey);
  let changed = 0;
  const paint = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    if (out[y * width + x] !== 255) { out[y * width + x] = 255; changed++; }
  };
  const minRow = Math.max(8, Math.round(width * fraction)), minColumn = Math.max(8, Math.round(height * fraction));
  for (let y = 0; y < height; y++) {
    let run = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && grey[y * width + x] < DARK) { run++; continue; }
      if (run >= minRow) for (let k = x - run; k < x; k++) for (let d = -1; d <= 1; d++) paint(k, y + d);
      run = 0;
    }
  }
  for (let x = 0; x < width; x++) {
    let run = 0;
    for (let y = 0; y <= height; y++) {
      if (y < height && grey[y * width + x] < DARK) { run++; continue; }
      if (run >= minColumn) for (let k = y - run; k < y; k++) for (let d = -1; d <= 1; d++) paint(x + d, k);
      run = 0;
    }
  }
  return { pixels: out, changed };
}

/** Below this share of changed pixels, removing rules made no real difference, so it isn't a different reading. */
const RULES_CHANGED_MIN = 0.001;

/**
 * GR-0011: the tilt of the text, in degrees, by projection profile. A label photographed at a slight angle (the owner's
 * photo: 2.75°) puts each printed line across two or three lines of pixels, and OCR merges neighbouring rows: "Total
 * Fat 6g" was read "Total Fat 6 Sma". The angle whose row totals change most sharply from row to row (dark lines of
 * text, light gaps between them) straightens it. Searched from -5° to 5°, by 1°, then by 0.25° around the best.
 */
export async function skewAngle(png: Buffer): Promise<number> {
  const sharp = (await import("sharp")).default;
  const small = await sharp(png).resize({ width: 600, withoutEnlargement: true }).grayscale().normalize().png().toBuffer();
  const score = async (angle: number) => {
    const { data, info } = await sharp(small).rotate(angle, { background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
    let total = 0, previous = -1;
    for (let y = 0; y < info.height; y++) {
      let row = 0;
      for (let x = 0; x < info.width; x++) if (data[y * info.width * info.channels + x * info.channels] < 128) row++;
      if (previous >= 0) total += (row - previous) ** 2;
      previous = row;
    }
    return total;
  };
  let best = { angle: 0, score: await score(0) };
  for (const step of [1, 0.25]) {
    const centre = best.angle;
    for (let i = -4; i <= 4; i++) {
      const angle = centre + i * step;
      if (angle === centre || Math.abs(angle) > 5) continue;
      const s = await score(angle);
      if (s > best.score) best = { angle, score: s };
    }
  }
  return best.angle;
}
/** A tilt smaller than this is left alone: rotating resamples the print, which costs more than it gains. */
const SKEW_MIN = 0.5;

/** GR-0011: what each stage saw, for the stage-by-stage evaluation only (label-stages.eval.test.ts). The app passes nothing. */
export type LabelTrace = (event: { stage: "orientation" | "region" | "reading" | "vote"; detail: string; text?: string; reading?: LabelExtraction }) => void;

export function createLocalLabelExtractor(options: { trace?: LabelTrace } = {}): LabelExtractor {
  const trace: LabelTrace = options.trace ?? (() => {});
  return {
    id: LOCAL_OCR_ID,
    async extract(image: LabelImage, signal: AbortSignal): Promise<LabelExtraction> {
      let w: Worker;
      try {
        w = await worker();
      } catch {
        throw new LabelExtractionError("unavailable");
      }
      const sharp = (await import("sharp")).default;
      const meta = await sharp(image.bytes).metadata();
      // Read at the photo's own size first: enlarging or sharpening measurably turns "g" into "9" ("37g" → "379g").
      // Very large photos are reduced, which also bounds the time. A small photo is enlarged only if it didn't read.
      const native = Math.min(meta.width ?? 1600, 2400);
      const attempts = ORIENTATIONS.map((angle) => ({ angle, width: native }));
      // BUG-01: no more than 3× (a cropped panel can be 250 px wide): far beyond that, small print reads worse, not better.
      if (native < 1200) attempts.push(...ORIENTATIONS.map((angle) => ({ angle, width: Math.min(2000, native * PANEL_SCALE) })));
      // Light text on a dark panel is read inverted, as the recognizer expects dark text on a light ground.
      const dark = (await sharp(image.bytes).grayscale().stats()).channels[0].mean < 110;
      const tone = (img: import("sharp").Sharp) => (dark ? img.grayscale().negate({ alpha: false }) : img.grayscale());
      const ocr = async (prepared: Buffer, blocks = false) => {
        if (signal.aborted) throw new LabelExtractionError("timeout");
        try {
          return (await w.recognize(prepared, {}, { text: true, blocks })).data;
        } catch {
          throw new LabelExtractionError("unavailable");
        }
      };
      const recognize = async (prepared: Buffer) => parseLabelText((await ocr(prepared)).text);
      /** The same image with its table rules removed, or null when it has none to remove. */
      const withoutRules = async (prepared: Buffer): Promise<Buffer | null> => {
        const { data, info } = await sharp(prepared).grayscale().raw().toBuffer({ resolveWithObject: true });
        const { pixels, changed } = removeRules(data, info.width, info.height);
        if (changed < info.width * info.height * RULES_CHANGED_MIN) return null;
        return sharp(Buffer.from(pixels), { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
      };

      // 1. Which way up, and is it a label at all: each orientation as it is, then (GR-0011) without its table rules.
      type Attempt = { angle: number; width: number };
      type Found = { reading: LabelExtraction; angle: number; width: number };
      const state: { best: Found | null; panel: (Attempt & { region: Box }) | null } = { best: null, panel: null };
      /** One orientation, read. True when it reads as a label; the first panel heading seen on the way is kept. */
      const tryOrientation = async ({ angle, width }: Attempt): Promise<boolean> => {
        const prepared = await tone(sharp(image.bytes).rotate(angle).resize({ width })).normalize().png().toBuffer();
        const data = await ocr(prepared, !state.panel);
        let reading = parseLabelText(data.text);
        trace({ stage: "orientation", detail: `${angle}° at ${width} px`, text: data.text, reading });
        if (!reading.isNutritionLabel && width === native) {
          const plain = await withoutRules(prepared);
          if (plain) {
            const unruled = await recognize(plain);
            trace({ stage: "orientation", detail: `${angle}° at ${width} px, rules removed`, reading: unruled });
            if (yieldOf(unruled) > yieldOf(reading)) reading = unruled;
          }
        }
        if (!state.best || yieldOf(reading) > yieldOf(state.best.reading)) state.best = { reading, angle, width };
        if (reading.isNutritionLabel) return true;
        if (!state.panel) {
          const { width: pw = width, height: ph = width } = await sharp(prepared).metadata();
          const region = panelRegion(wordsOf(data.blocks), pw, ph);
          if (region) state.panel = { angle, width, region };
        }
        return false;
      };
      /**
       * CR-0023 (F7.2): a panel's heading can only be read in the orientation its text stands in, so once one is found
       * the other orientations are set aside and the region under it is read at once. On the owner's photo the heading
       * was in the first reading (+1.8 s), and six more readings of the whole photo at 90°, 270° and 180° (13 s of the
       * 22 s, all gibberish) ran before the panel was looked at. Two things keep what was read before:
       *  - a small photo is still tried enlarged in that same orientation first, as it may read as a whole label then;
       *  - if the region under the heading doesn't read as a label, the orientations set aside are tried after all.
       */
      const pending: Attempt[] = [...attempts];
      let isLabel = false;
      while (pending.length && !isLabel) {
        const attempt = pending.shift()!;
        const hadPanel = !!state.panel;
        isLabel = await tryOrientation(attempt);
        if (isLabel || hadPanel || !state.panel) continue;
        const enlarged = pending.findIndex((a) => a.angle === attempt.angle);
        if (enlarged >= 0) isLabel = await tryOrientation(pending.splice(enlarged, 1)[0]);
        break;
      }

      /**
       * 3 and 4, on what step 2 chose: straightened when tilted, then several readings, each prepared differently; a
       * value is kept only when two or more agree (voteReadings).
       */
      const voteOn = async (cut: Buffer, widths: number[], unruled: number[], what: string, angle: number): Promise<LabelExtraction> => {
        let region = cut;
        const tilt = await skewAngle(region);
        if (Math.abs(tilt) >= SKEW_MIN) region = await sharp(region).rotate(tilt, { background: dark ? "#000000" : "#ffffff" }).png().toBuffer();
        trace({ stage: "region", detail: `${what}, ${angle}°, tilt ${tilt}°, widths ${widths.join("/")}` });
        const read = async (png: Buffer, detail: string) => {
          const data = await ocr(png);
          const reading = parseLabelText(data.text);
          trace({ stage: "reading", detail, text: data.text, reading });
          return reading;
        };
        const readings: LabelExtraction[] = [];
        /**
         * GR-0011: each line of interest cut out and read on its own. Read as a page, neighbouring rows of a slightly
         * curved or tilted label bleed into each other; alone, a line reads better: on the owner's photo, "Protein 23g"
         * and "Calories 170" were read correctly only this way. It's one more reading for the vote, never trusted alone.
         */
        const byLine = async (png: Buffer, blocks: OcrBlocks | undefined, detail: string) => {
          const lw = await lineWorker().catch(() => null);
          if (!lw) return;
          const { width: W = 0, height: H = 0 } = await sharp(png).metadata();
          const texts: string[] = [];
          for (const line of (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))) {
            const text = line.text ?? line.words.map((w) => w.text).join(" ");
            if (!line.bbox || !LINE_OF_INTEREST.test(text)) continue;
            const pad = Math.round((line.bbox.y1 - line.bbox.y0) * 0.15);
            const left = Math.max(0, line.bbox.x0 - pad), top = Math.max(0, line.bbox.y0 - pad);
            const width = Math.min(W, line.bbox.x1 + pad) - left, height = Math.min(H, line.bbox.y1 + pad) - top;
            if (width < 10 || height < 8) continue;
            if (signal.aborted) throw new LabelExtractionError("timeout");
            try {
              texts.push((await lw.recognize(await sharp(png).extract({ left, top, width, height }).png().toBuffer(), {}, { text: true })).data.text.trim());
            } catch {
              throw new LabelExtractionError("unavailable");
            }
          }
          if (!texts.length) return;
          const joined = texts.join("\n");
          const reading = parseLabelText(joined);
          trace({ stage: "reading", detail, text: joined, reading });
          readings.push(reading);
        };
        for (const width of widths) {
          const grey = await sharp(region).resize({ width, kernel: "lanczos3" }).normalize().png().toBuffer();
          const page = await ocr(grey, true);
          const greyReading = parseLabelText(page.text);
          trace({ stage: "reading", detail: `grey at ${width} px`, text: page.text, reading: greyReading });
          readings.push(greyReading);
          await byLine(grey, page.blocks, `lines alone at ${width} px`);
          const plain = await withoutRules(grey);
          if (plain) readings.push(await read(plain, `rules removed at ${width} px`));
        }
        readings.push(await read(await sharp(region).resize({ width: widths[0], kernel: "lanczos3" }).normalize().threshold(140).png().toBuffer(), `black and white at ${widths[0]} px`));
        // CR-0023 (F7.3): further sizes read with the rules removed only (panelUnruledWidths). Last, so that between
        // readings that found as much, the vote still takes its structure from the same reading as before.
        for (const width of unruled) {
          const plain = await withoutRules(await sharp(region).resize({ width, kernel: "lanczos3" }).normalize().png().toBuffer());
          if (plain) readings.push(await read(plain, `rules removed at ${width} px`));
        }
        const voted = voteReadings(readings);
        trace({ stage: "vote", detail: `${readings.length} readings`, reading: voted });
        return voted;
      };

      // 2. What to read: (BUG-01) the region under a panel's heading found in a larger photo, or the whole image.
      if (!isLabel && state.panel) {
        const { angle, width, region: r } = state.panel;
        const base = await sharp(image.bytes).rotate(angle).resize({ width }).png().toBuffer();
        const cut = await tone(sharp(base).extract({ left: r.x0, top: r.y0, width: r.x1 - r.x0, height: r.y1 - r.y0 })).png().toBuffer();
        const [first, second] = panelReadWidths(r.x1 - r.x0);
        const voted = await voteOn(cut, [first, Math.round((first + second) / 2), second], panelUnruledWidths(r.x1 - r.x0), "panel under its heading", angle);
        if (voted.isNutritionLabel) return voted;
        // CR-0023 (F7.2): not a label under that heading, so the orientations set aside are read after all.
        while (pending.length && !isLabel) isLabel = await tryOrientation(pending.shift()!);
        if (!isLabel) return state.best!.reading;
      }
      const best = state.best!;
      if (!isLabel) {
        trace({ stage: "region", detail: "no label and no panel heading found" });
        return best.reading;
      }
      const whole = await tone(sharp(image.bytes).rotate(best.angle).resize({ width: best.width })).png().toBuffer();
      // CR-0023 (F7.4): its size as uploaded, this way up (an enlarged attempt is three times it), decides whether it
      // is small enough to be read at the panel path's enlargements too (wholeImageWidths).
      const { height: readHeight = best.width } = await sharp(whole).metadata();
      const { widths, unruled } = wholeImageWidths(best.width, native, Math.round((readHeight * native) / best.width));
      const voted = await voteOn(whole, widths, unruled, "whole image", best.angle);
      return voted.isNutritionLabel ? voted : best.reading;
    },
  };
}

const letters = (s: string) => (s.match(/[A-Za-z]/g) ?? []).length;
export const MAX_PLAN_TEXT_CHARS = 20_000;
/**
 * A plan image narrower than this is enlarged to it before reading. A phone-saved plan is often about 400 px wide,
 * with text 7 px tall: read at that size, a real three-day plan gave 0 exercises; enlarged to 1200 px (Lanczos), 17
 * of its 18 rows read correctly. Wider images are read as they are (up to the upload's own limits).
 */
export const PLAN_OCR_MIN_WIDTH = 1200;

/** Exercise rows a reading gives: how orientations are compared. Text read sideways is letters, not exercises. */
const exerciseRows = (text: string) => parseWorkoutText(text, { ocr: true }).days.reduce((n, d) => n + d.exercises.length, 0);
/** Exercise rows whose names read as exercise names (a known misreading allowed): how a second preparation is judged. */
const clearRows = (text: string) => parseWorkoutText(text, { ocr: true }).days.flatMap((d) => d.exercises).filter((e) => unclearWords(repairOcrName(e.name, []), []).length === 0).length;

type PlanLine = { y: number; text: string };
const linesOf = (blocks: OcrBlocks | undefined): PlanLine[] =>
  (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ y: l.bbox?.y0 ?? 0, text: (l.text ?? l.words.map((w) => w.text).join(" ")).replace(/\n+$/, "") }))));

/**
 * The share of strongly coloured pixels at which a plan is also read by colour (2026-11-10, round 2). Plans often print their
 * day headings in colour ("SESSION 2" in red) overlapping the black rows: read together, the overlap turned "TRICEP
 * PRESS DOWN" into "SREB A BESS DOWN" and the headings were lost, merging three days into one.
 */
export const PLAN_COLOUR_SHARE = 0.005;

/**
 * The image as two: its dark text alone (coloured pixels made background), and its coloured text alone (dark on white).
 * A pixel is coloured when its channels differ widely; grey, black and white text is not. Same size as the image read.
 */
export function separateColours(rgb: Uint8Array, pixels: number): { share: number; ink: Uint8Array; colour: Uint8Array } {
  const ink = new Uint8Array(pixels), colour = new Uint8Array(pixels);
  let coloured = 0;
  for (let i = 0; i < pixels; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    const strong = spread > 120;
    if (strong) coloured++;
    ink[i] = spread > 90 && Math.max(r, g, b) > 110 ? 255 : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    colour[i] = strong ? 0 : 255;
  }
  return { share: pixels ? coloured / pixels : 0, ink, colour };
}

/**
 * Headings read from the coloured text, put among the base reading's lines where they stand on the image: before the
 * first line below them. Only lines that are a day's heading are taken from it, and none the base already has.
 */
export function insertHeadings(base: PlanLine[], colour: PlanLine[]): string | null {
  const have = new Set(base.map((l) => l.text.replace(/\s+/g, " ").trim().toLowerCase()));
  const headings = colour.filter((l) => isPlanHeading(l.text) && !have.has(l.text.replace(/\s+/g, " ").trim().toLowerCase())).sort((a, b) => a.y - b.y);
  if (headings.length === 0) return null;
  const out = [...base];
  for (const h of headings) {
    const at = out.findIndex((l) => l.y > h.y && !headings.includes(l));
    out.splice(at < 0 ? out.length : at, 0, h);
  }
  return out.map((l) => l.text.replace(/\s+$/, "")).join("\n");
}

/**
 * Phase 3: the plain text of a workout plan's page, photo or screenshot, by the same on-device worker and with no
 * network request. Upright first; a photo taken sideways is tried in the other orientations only if the upright
 * reading gave no exercise rows. Readings are compared by the exercise rows they give, then by letters (a sideways
 * reading can have more stray letters than a short upright plan). Each orientation is prepared in one lossless pass:
 * rotated, enlarged if small, grey and normalized, as PNG. Returns text only: nothing is stored or logged here.
 */
export async function recognizePlanText(bytes: Uint8Array, signal: AbortSignal): Promise<string> {
  let w: Worker;
  try {
    w = await worker();
  } catch {
    throw new LabelExtractionError("unavailable");
  }
  const sharp = (await import("sharp")).default;
  const meta = await sharp(bytes).metadata();
  const sized = (angle: number, minWidth: number) => {
    const width = (angle % 180 === 0 ? meta.width : meta.height) ?? minWidth;
    const pipeline = sharp(bytes).rotate(angle);
    if (width < minWidth) pipeline.resize({ width: minWidth, kernel: "lanczos3" });
    return pipeline;
  };
  const recognize = async (prepared: Buffer, blocks = false) => {
    if (signal.aborted) throw new LabelExtractionError("timeout");
    try {
      return (await w.recognize(prepared, {}, { text: true, blocks })).data;
    } catch {
      throw new LabelExtractionError("unavailable");
    }
  };
  // CR-0018: the recognizer reads one block straight across the image, so a plan laid out in side-by-side columns
  // (PUSH | PULL | FULL BODY) came back with each line joining three different exercises. Its words' positions are
  // read too, and where they form two or more columns each with exercises of its own, the text is taken column by
  // column (columns.ts). Any other layout is read exactly as before.
  const read = async (angle: number, minWidth: number) => {
    const data = await recognize(await sized(angle, minWidth).grayscale().normalize().png().toBuffer(), true);
    const columns = readByColumns(wordsOf(data.blocks).flat().map((w) => ({ text: w.text, ...w.bbox })));
    return columns ? { text: columns.text, columns: true } : { text: data.text, columns: false };
  };
  let best = { text: "", rows: 0, angle: 0, columns: false };
  for (const angle of ORIENTATIONS) {
    const { text, columns } = await read(angle, PLAN_OCR_MIN_WIDTH);
    const rows = exerciseRows(text);
    if (rows > best.rows || (rows === best.rows && letters(text) > letters(best.text))) best = { text, rows, angle, columns };
    if (best.rows > 0) break;
  }
  // Coloured text (2026-11-10, round 2): read the dark text without it, and the coloured text alone for its day headings. The
  // dark-text reading replaces the first only if more of its rows read as exercise names; headings are added either way.
  // Not for a page read by columns: headings are put back by their height on the page, which a column reading doesn't keep.
  if (best.rows > 0 && !best.columns) {
    const { data: rgb, info } = await sized(best.angle, PLAN_OCR_MIN_WIDTH).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const split = separateColours(rgb, info.width * info.height);
    if (split.share >= PLAN_COLOUR_SHARE) {
      const raw = { raw: { width: info.width, height: info.height, channels: 1 as const } };
      const ink = await recognize(await sharp(Buffer.from(split.ink), raw).normalize().png().toBuffer(), true);
      const colour = await recognize(await sharp(Buffer.from(split.colour), raw).png().toBuffer(), true);
      const inkBetter = clearRows(ink.text) > clearRows(best.text) && exerciseRows(ink.text) >= best.rows;
      const base = inkBetter ? linesOf(ink.blocks) : linesOf((await recognize(await sized(best.angle, PLAN_OCR_MIN_WIDTH).grayscale().normalize().png().toBuffer(), true)).blocks);
      const merged = insertHeadings(base, linesOf(colour.blocks));
      if (merged !== null || inkBetter) return (merged ?? ink.text).slice(0, MAX_PLAN_TEXT_CHARS);
    }
  }
  // Rows read with their sets but not their reps: read once more at another size, and take a row's reps from it
  // only where both readings agree on the exercise and its sets (merge-readings.ts). Small images only, where the
  // enlargement is what the misreads depend on; at most one extra reading.
  const width = (best.angle % 180 === 0 ? meta.width : meta.height) ?? PLAN_OCR_SECOND_WIDTH;
  if (best.rows > 0 && width < PLAN_OCR_SECOND_WIDTH && rowsMissingReps(best.text).length > 0) {
    // Both readings laid out the same way (by columns, or not), so their lines can be compared at all.
    const second = await read(best.angle, PLAN_OCR_SECOND_WIDTH);
    if (second.columns === best.columns) best.text = fillMissingReps(best.text, second.text).text;
  }
  return best.text.slice(0, MAX_PLAN_TEXT_CHARS);
}
/** The second reading's size, when the first left some rows without their repetitions. */
export const PLAN_OCR_SECOND_WIDTH = 1600;

// ─── CR-0023 (W1): the workout import's own reading ─────────────────────────────────────────────────────────────────
// `recognizePlanText` above is unchanged, and still serves the package-photo route (api/foods/photo-text). The
// workout route calls `readPlanImage`: the same first reading, then the image read again at other sizes, the readings
// compared line by line where they stood on the image (cross-read.ts), and what they disagree on left for the person.

type PlanWord = { text: string; bbox: Box; confidence?: number };
type PlanBlocks = { paragraphs: { lines: { words: PlanWord[]; text?: string; bbox?: Box }[] }[] }[] | null | undefined;

/** A band's cells are dark below this (0 to 255), and a band is at least this share of the image's width. */
const BAND_DARK = 96, BAND_MIN_WIDTH = 0.08, BAND_MIN_HEIGHT_PX = 12, BAND_MAX_SPREAD = 18;

/**
 * CR-0023 (W-c12): light text on a dark band (a table's header row, a column's heading in white on green) isn't
 * "coloured", so the colour pass never saw it, and read as it is the recognizer gives nothing for it. Each dark band
 * is found and inverted in place, so its text is dark on light like the rest of the page, and is read in the same
 * pass as the rows under it. A band is a filled dark rectangle: at least 8% of the image's width, dark along its whole
 * edge (which a word in heavy type isn't: its letters leave gaps along the top and bottom), at least half dark inside
 * (the text takes the rest), and of one flat tone (which a photograph's shadows aren't: inverting those would only
 * change what the recognizer makes of the rest of the page). A whole dark page (a phone's dark mode) is one band.
 * Greyscale, one byte a pixel. `pixels` is the array given when there is no band.
 */
export function invertDarkBands(grey: Uint8Array, width: number, height: number): { pixels: Uint8Array; bands: number } {
  const k = Math.max(2, Math.round(width / 400));
  const gw = Math.floor(width / k), gh = Math.floor(height / k);
  if (gw < 8 || gh < 4) return { pixels: grey, bands: 0 };
  const dark = new Uint8Array(gw * gh), tone = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let sum = 0;
    for (let y = gy * k; y < gy * k + k; y++) for (let x = gx * k, row = y * width; x < gx * k + k; x++) sum += grey[row + x];
    dark[gy * gw + gx] = sum < BAND_DARK * k * k ? 1 : 0;
    tone[gy * gw + gx] = Math.round(sum / (k * k));
  }
  const seen = new Uint8Array(gw * gh), stack = new Int32Array(gw * gh);
  let out: Uint8Array | null = null, bands = 0;
  const darkShare = (x0: number, x1: number, y0: number, y1: number) => {
    let n = 0, total = 0;
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) { total++; if (grey[y * width + x] < 110) n++; }
    return total ? n / total : 0;
  };
  for (let start = 0; start < gw * gh; start++) {
    if (!dark[start] || seen[start]) continue;
    let top = 0, x0 = gw, x1 = -1, y0 = gh, y1 = -1, area = 0, sum = 0, squares = 0;
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const c = stack[--top], cx = c % gw, cy = (c - cx) / gw;
      area++; sum += tone[c]; squares += tone[c] * tone[c];
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      for (const n of [cx > 0 ? c - 1 : -1, cx < gw - 1 ? c + 1 : -1, cy > 0 ? c - gw : -1, cy < gh - 1 ? c + gw : -1]) if (n >= 0 && dark[n] && !seen[n]) { seen[n] = 1; stack[top++] = n; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw < gw * BAND_MIN_WIDTH || bh * k < BAND_MIN_HEIGHT_PX || area < 0.5 * bw * bh) continue;
    // One flat tone: the spread of its dark cells' brightness is a few levels, where a photograph's is tens.
    if (Math.sqrt(Math.max(0, squares / area - (sum / area) ** 2)) > BAND_MAX_SPREAD) continue;
    let edge = 0, edgeDark = 0;
    for (let x = x0; x <= x1; x++) { edge += 2; edgeDark += dark[y0 * gw + x] + dark[y1 * gw + x]; }
    for (let y = y0 + 1; y < y1; y++) { edge += 2; edgeDark += dark[y * gw + x0] + dark[y * gw + x1]; }
    if (edgeDark < 0.85 * edge) continue;
    // The band's own edges, to the pixel: a cell is several pixels wide, and a light sliver inverted would be a dark line.
    let px0 = x0 * k, px1 = (x1 + 1) * k, py0 = y0 * k, py1 = (y1 + 1) * k;
    for (let y = py0 - k; y < py0 + k; y++) if (darkShare(px0, px1, y, y + 1) >= 0.6) { py0 = Math.max(0, y); break; }
    for (let y = py1 + k; y > py1 - k; y--) if (darkShare(px0, px1, y - 1, y) >= 0.6) { py1 = Math.min(height, y); break; }
    for (let x = px0 - k; x < px0 + k; x++) if (darkShare(x, x + 1, py0, py1) >= 0.6) { px0 = Math.max(0, x); break; }
    for (let x = px1 + k; x > px1 - k; x--) if (darkShare(x - 1, x, py0, py1) >= 0.6) { px1 = Math.min(width, x); break; }
    out ??= Uint8Array.from(grey);
    for (let y = py0; y < py1; y++) for (let x = px0, row = y * width; x < px1; x++) out[row + x] = 255 - grey[row + x];
    bands++;
  }
  return { pixels: out ?? grey, bands };
}

/** The words that end a line and belong to its numbers ("3", "sets", "of", "8-12", "reps"): what stands after its last name word. */
const NUMBER_WORD = /^(?:sets?|s[aeo0]ts?|reps?|of|x|to|kg|kgs|lb|lbs|sec|secs|min|mins|rest|@)$/i;
/** The recognizer's confidence in each word with a digit at the end of a line, left to right: the sets, then the reps. */
export function tailConfidences(words: { text: string; confidence?: number }[]): number[] {
  const tail: number[] = [];
  for (let i = words.length - 1; i >= 0; i--) {
    const t = words[i].text.trim().replace(/[.,;:|]+$/, "");
    if (!t || !/[A-Za-z0-9]/.test(t)) continue;
    if (/\d/.test(t)) { if (words[i].confidence !== undefined) tail.unshift(words[i].confidence!); continue; }
    if (!NUMBER_WORD.test(t)) break;
  }
  return tail;
}

/**
 * How far down the image a line stands, 0 to 1: the middle of its words, by their median. Not the middle of the line's
 * own box: one tall mark read into the line (a logo's letters, a day printed across two rows) stretches the box, and
 * the row then seemed to stand a whole row lower in one reading than in another (image A: "La   ¢ Dumbbell Shoulder
 * Press" was paired with "Cable Flyes", and each was then added again as a row only one reading has).
 */
export function lineHeightOnPage(words: { text: string; bbox: Box }[], box: Box | undefined, height: number): number | null {
  if (!height) return null;
  const middles = words.filter((w) => /[A-Za-z0-9]/.test(w.text) && w.bbox.y1 > w.bbox.y0).map((w) => (w.bbox.y0 + w.bbox.y1) / 2).sort((a, b) => a - b);
  if (middles.length) return (middles.length % 2 ? middles[(middles.length - 1) / 2] : (middles[middles.length / 2 - 1] + middles[middles.length / 2]) / 2) / height;
  return box ? (box.y0 + box.y1) / 2 / height : null;
}

/** Lines of a reading with where they stood (0 to 1 down the image) and the confidence in their closing numbers. */
function planLines(blocks: PlanBlocks, height: number): ReadLine[] {
  return (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l): ReadLine => {
    const tail = tailConfidences(l.words);
    return { text: (l.text ?? l.words.map((w) => w.text).join(" ")).replace(/\n+$/, "").replace(/\s+$/, ""), y: lineHeightOnPage(l.words, l.bbox, height), column: null, ...(tail.length ? { tail } : {}) };
  })));
}

/**
 * W-c9: headings read from the coloured text put among a reading's own lines by their height on the image, as
 * `insertHeadings` does for the first reading, keeping every line's position. Null when there is none to add.
 */
export function insertHeadingLines(base: ReadLine[], colour: ReadLine[]): ReadLine[] | null {
  const squash = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();
  const have = new Set(base.map((l) => squash(l.text)));
  const headings = colour.filter((l) => l.y !== null && isPlanHeading(l.text) && !have.has(squash(l.text))).sort((a, b) => a.y! - b.y!);
  if (headings.length === 0) return null;
  const out = [...base];
  for (const h of headings) {
    const at = out.findIndex((l) => l.y !== null && l.y > h.y! && !headings.includes(l));
    out.splice(at < 0 ? out.length : at, 0, { text: h.text.trim(), y: h.y, column: null });
  }
  return out;
}

/** One size to read a plan image at: as it is but no narrower than `minWidth`, or so that its text is `textHeight` pixels tall. */
export interface PlanReadSpec { id: string; minWidth?: number; textHeight?: number; width?: number }
/**
 * The readings of a plan image. The first is today's own (as uploaded, enlarged to 1200 px when narrower). The others
 * read the same image at a size set by its text, not by its file: a picture re-saved or resized by a phone or a
 * messaging app then reads the same as the original. Measured on 17 renditions of each of the owner's two images
 * (docs/qa-evidence/CR-0023/after): see `impl-workout-reading.md` for what each added reading changed.
 */
export const PLAN_READINGS: readonly PlanReadSpec[] = [{ id: "as-uploaded", minWidth: PLAN_OCR_MIN_WIDTH }, { id: "text-32", textHeight: 32 }, { id: "text-48", textHeight: 48 }];
/** No reading is wider than this, or larger than this many pixels: the recognizer's time grows with the pixels. */
const PLAN_READ_MAX_WIDTH = 3200, PLAN_READ_MAX_PIXELS = 9_000_000;
/** Further readings are made only while the whole request is expected to stay under this (the route's own limit is 45 s). */
export const PLAN_READ_BUDGET_MS = 15_000;

export interface PlanImageRead { text: string; doubts?: PlanDoubt[] }
export interface PlanReadOptions {
  /** Measurement only (docs/qa-evidence/CR-0023/scripts): each reading as it is made, then the comparison. The app passes nothing. */
  trace?: (event: { reading: PlanReading; ms: number; width: number; columns: boolean } | { result: CrossRead; ms: number } | { tables: "read" | "declined" | "failed"; ms: number }) => void;
  /** Measurement only: the sizes to read at, instead of `PLAN_READINGS`. */
  plan?: readonly PlanReadSpec[];
  budgetMs?: number;
  /** Measurement only: false leaves out the table-by-table reading, to see what the usual reading alone gives. */
  tables?: boolean;
}

/**
 * CR-0023 (W1): the text of a workout plan's image for the import's review, with what the reading isn't sure of.
 * `{ text }` alone when nothing is doubted. A value two readings disagree on is marked in the text itself (parse.ts,
 * `markUnread`), so it is empty in the review whether or not its reason can be placed; `doubts` says why, by the
 * text's line. Nothing is stored or logged here.
 *
 * A plan printed as tables side by side (the owner's PUSH | PULL | FULL BODY screenshot) is read table by table first
 * (plan-layout.ts, table-read.ts): read straight across, each line joined the cells of three tables and the days
 * merged into one. That reading checks every number cell twice by itself, and what it flags comes back as doubts in
 * the same way (table-plan.ts). When it declines (any other layout) or fails, the reading below is used, as before.
 */
export async function readPlanImage(bytes: Uint8Array, signal: AbortSignal, options: PlanReadOptions = {}): Promise<PlanImageRead> {
  const started = Date.now();
  let w: Worker;
  try {
    w = await worker();
  } catch {
    throw new LabelExtractionError("unavailable");
  }
  const sharp = (await import("sharp")).default;
  const recognize = async (prepared: Buffer) => {
    if (signal.aborted) throw new LabelExtractionError("timeout");
    try {
      return (await w.recognize(prepared, {}, { text: true, blocks: true })).data as { text: string; blocks?: PlanBlocks };
    } catch {
      throw new LabelExtractionError("unavailable");
    }
  };
  if (options.tables !== false) {
    const t0 = Date.now();
    try {
      // This module's own worker reads each table (one worker for the server, one image at a time).
      const tables = await readPlanLayout(bytes, signal, {
        recognize: async (png) => ((await recognize(png)).blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.filter((x) => x.text.trim()).map((x) => ({ text: x.text, conf: x.confidence ?? 0, ...x.bbox }))))),
      });
      options.trace?.({ tables: tables ? "read" : "declined", ms: Date.now() - t0 });
      if (tables) {
        const read = tablePlan(tables);
        return { text: read.text.slice(0, MAX_PLAN_TEXT_CHARS), ...(read.doubts.length ? { doubts: read.doubts } : {}) };
      }
    } catch (err) {
      // The request ran out of time, or the recognizer can't be used: the usual reading would fail the same way.
      if (err instanceof PlanLayoutAborted) throw new LabelExtractionError("timeout");
      if (err instanceof LabelExtractionError) throw err;
      // Anything else is a fault in the table reading itself: the usual reading is used, as if it had declined.
      options.trace?.({ tables: "failed", ms: Date.now() - t0 });
    }
  }
  const single = (pixels: Uint8Array, width: number, height: number) => sharp(Buffer.from(pixels), { raw: { width, height, channels: 1 } });
  type Pass = { reading: PlanReading; rows: number; letters: number; width: number; columns: boolean; textHeight: number; ms: number };
  /** One reading: the image upright at `angle` and `width` pixels wide, its dark bands inverted, read by columns or by rows, with its coloured headings. */
  const readAt = async (upright: Buffer, ownWidth: number, width: number, id: string): Promise<Pass> => {
    const t0 = Date.now();
    // Prepared as `recognizePlanText` prepares it: resized only when the size asked for isn't its own, grey, normalized,
    // as PNG. With no dark band to invert, the first reading is the very image that function reads.
    const sized = () => { const p = sharp(upright).flatten({ background: "#ffffff" }); return width === ownWidth ? p : p.resize({ width, kernel: "lanczos3" }); };
    const { data: raw, info } = await sized().grayscale().normalize().raw().toBuffer({ resolveWithObject: true });
    const n = info.width * info.height;
    const grey = info.channels === 1 ? new Uint8Array(raw.buffer, raw.byteOffset, n) : Uint8Array.from({ length: n }, (_, i) => raw[i * info.channels]);
    const banded = invertDarkBands(grey, info.width, info.height);
    const page = await recognize(banded.bands === 0 ? await sized().grayscale().normalize().png().toBuffer() : await single(banded.pixels, info.width, info.height).withMetadata({ density: 72 }).png().toBuffer());
    const words = (page.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.filter((x) => x.text.trim()))));
    const heights = words.filter((x) => /[A-Za-z]{4,}/.test(x.text)).map((x) => x.bbox.y1 - x.bbox.y0).sort((a, b) => a - b);
    const textHeight = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
    // CR-0018: side-by-side columns are read column by column (columns.ts); any other layout row by row.
    const columns = readByColumns(words.map((x) => ({ text: x.text, ...x.bbox, ...(x.confidence !== undefined ? { conf: x.confidence } : {}) })));
    let lines: ReadLine[] = columns ? columns.lines.map((l) => ({ ...l, y: l.y === null ? null : l.y / info.height })) : planLines(page.blocks, info.height);
    if (!columns && exerciseRows(lines.map((l) => l.text).join("\n")) > 0) {
      // W-c9: every reading gets the coloured headings, or a plan whose headings are printed in colour over its rows
      // (image B) would have its sessions in the first reading only, and no reading to compare them with.
      const { data: rgb, info: c } = await sized().toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const split = c.channels === 3 ? separateColours(rgb, c.width * c.height) : null;
      if (split && split.share >= PLAN_COLOUR_SHARE) {
        const inkGrey = await single(split.ink, c.width, c.height).normalize().raw().toBuffer();
        const inkBanded = invertDarkBands(inkGrey, c.width, c.height);
        const ink = planLines((await recognize(await (inkBanded.bands === 0 ? single(split.ink, c.width, c.height).normalize() : single(inkBanded.pixels, c.width, c.height)).png().toBuffer())).blocks, c.height);
        const colour = planLines((await recognize(await single(split.colour, c.width, c.height).png().toBuffer())).blocks, c.height);
        const text = (ls: ReadLine[]) => ls.map((l) => l.text).join("\n");
        const inkBetter = clearRows(text(ink)) > clearRows(text(lines)) && exerciseRows(text(ink)) >= exerciseRows(text(lines));
        if (inkBetter) lines = ink;
        lines = insertHeadingLines(lines, colour) ?? lines;
      }
    }
    const text = lines.map((l) => l.text).join("\n");
    return { reading: { id, lines }, rows: exerciseRows(text), letters: letters(text), width: info.width, columns: columns !== null, textHeight, ms: Date.now() - t0 };
  };

  const plan = options.plan ?? PLAN_READINGS;
  const meta = await sharp(bytes).metadata();
  const firstWidth = (angle: number) => Math.max((angle % 180 === 0 ? meta.width : meta.height) ?? PLAN_OCR_MIN_WIDTH, plan[0]?.minWidth ?? PLAN_OCR_MIN_WIDTH);
  // 1. Which way up: as `recognizePlanText`, upright first, the other ways only while no exercise row is read.
  let best: (Pass & { upright: Buffer; own: { width: number; height: number } }) | null = null;
  for (const angle of ORIENTATIONS) {
    const upright = angle === 0 ? Buffer.from(bytes) : await sharp(bytes).rotate(angle).png().toBuffer();
    const own = angle % 180 === 0 ? { width: meta.width ?? 0, height: meta.height ?? 0 } : { width: meta.height ?? 0, height: meta.width ?? 0 };
    const pass = await readAt(upright, own.width, firstWidth(angle), plan[0]?.id ?? "as-uploaded");
    if (!best || pass.rows > best.rows || (pass.rows === best.rows && pass.letters > best.letters)) best = { ...pass, upright, own };
    if (best.rows > 0) break;
  }
  const first = best!;
  options.trace?.({ reading: first.reading, ms: first.ms, width: first.width, columns: first.columns });
  const text = (r: PlanReading) => r.lines.map((l) => l.text).join("\n");
  // Nothing that reads as an exercise: the text as it is, for the review to say so. There is nothing to compare.
  if (first.rows === 0) return { text: text(first.reading).slice(0, MAX_PLAN_TEXT_CHARS) };

  // 2. The same image at sizes set by its text, while the time allows.
  const readings = [first.reading];
  const upWidth = first.own.width || first.width;
  const aspect = first.own.height && first.own.width ? first.own.height / first.own.width : 1;
  let last: Pass = first;
  const widths = new Set([first.width]);
  for (const spec of plan.slice(1)) {
    let width = spec.width ?? (spec.textHeight && first.textHeight ? Math.round((first.width * spec.textHeight) / first.textHeight) : Math.max(upWidth, spec.minWidth ?? PLAN_OCR_MIN_WIDTH));
    width = Math.max(600, Math.min(width, PLAN_READ_MAX_WIDTH, Math.floor(Math.sqrt(PLAN_READ_MAX_PIXELS / aspect))));
    // A size within 6% of one already read is the same reading again: it would agree with itself.
    if ([...widths].some((x) => Math.abs(x - width) / x < 0.06)) continue;
    const expected = last.ms * (width / last.width) ** 2 * 1.3;
    if (Date.now() - started + expected > (options.budgetMs ?? PLAN_READ_BUDGET_MS)) break;
    const pass = await readAt(first.upright, first.own.width, width, spec.id);
    widths.add(width);
    options.trace?.({ reading: pass.reading, ms: pass.ms, width: pass.width, columns: pass.columns });
    // Laid out differently (by columns in one, by rows in the other), two readings' lines can't be compared.
    if (pass.columns === first.columns) readings.push(pass.reading);
    last = pass;
  }

  // 3. Compared: the reading the others agree with most, what they disagree on marked, the reasons kept.
  const result = crossRead(readings);
  options.trace?.({ result, ms: Date.now() - started });
  return { text: result.text.slice(0, MAX_PLAN_TEXT_CHARS), ...(result.doubts.length ? { doubts: result.doubts } : {}) };
}
