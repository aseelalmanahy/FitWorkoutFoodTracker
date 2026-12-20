// NUT-SCAN-3 PROTOTYPE (architect decision, 2026-12-18), for benchmarking only; nothing in the app imports it.
// The Tesseract reader's own steps (local-ocr.ts at c2ac637: the same worker settings, orientations, panel crop,
// preparations and vote), with one change: every reading keeps its words' positions and goes through the positional
// parser (positional-parse.proto.ts) instead of the text parser. local-ocr.ts itself is unchanged and still used by
// the app. An optional cache (LABEL_BENCH_CACHE, a folder) replays recognitions while the parser is developed; timed
// benchmark runs are made without it.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LabelExtraction } from "@/lib/label-extraction";
import { voteReadings } from "../text-parse";
import { panelReadWidths, panelRegion, panelUnruledWidths, removeRules, RULE_FRACTION, skewAngle, wholeImageWidths } from "../local-ocr";
import { crossCheck, guarded, parsePositioned, type PWord } from "./positional-parse.proto";

const LANG_PATH = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");
const ORIENTATIONS = [0, 90, 270, 180];
const PANEL_SCALE = 3;
const RULES_CHANGED_MIN = 0.001;
const SKEW_MIN = 0.5;
const LINE_OF_INTEREST = /calor|energ|kcal|fat|carb|fib|prot|serving|portion|per\s*100/i;
void RULE_FRACTION;

interface Box { x0: number; y0: number; x1: number; y1: number }
type OcrLine = { text: string; bbox: Box; words: { text: string; bbox: Box; confidence: number }[] };
type Ocr = { text: string; lines: OcrLine[] };
type TWorker = { recognize(image: Buffer, options?: object, output?: object): Promise<{ data: { text: string; blocks?: { paragraphs: { lines: OcrLine[] }[] }[] | null } }>; setParameters(p: Record<string, string>): Promise<unknown> };

let page: Promise<TWorker> | null = null, line: Promise<TWorker> | null = null;
async function makeWorker(psm: string): Promise<TWorker> {
  const { createWorker } = await import("tesseract.js");
  const w = await createWorker("eng", 1, { langPath: LANG_PATH, gzip: true, cacheMethod: "none", logger: () => {}, errorHandler: () => {} });
  await w.setParameters({ tessedit_pageseg_mode: psm as never, preserve_interword_spaces: "1" });
  return w as unknown as TWorker;
}
export async function terminateWorkers() {
  for (const p of [page, line]) if (p) await ((await p) as unknown as { terminate(): Promise<void> }).terminate();
  page = line = null;
}

async function recognize(which: "page" | "line", png: Buffer): Promise<Ocr> {
  const cache = process.env.LABEL_BENCH_CACHE;
  const file = cache ? path.join(cache, `${which}-${createHash("sha256").update(png).digest("hex")}.json`) : null;
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Ocr;
  const w = await (which === "page" ? (page ??= makeWorker("6")) : (line ??= makeWorker("7")));
  const { data } = await w.recognize(png, {}, { text: true, blocks: true });
  const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({
    text: l.text, bbox: l.bbox, words: l.words.filter((x) => x.text.trim()).map((x) => ({ text: x.text, bbox: x.bbox, confidence: x.confidence })),
  }));
  const out = { text: data.text, lines };
  if (file) { mkdirSync(cache!, { recursive: true }); writeFileSync(file, JSON.stringify(out)); }
  return out;
}
const pwords = (o: Ocr, dx = 0, dy = 0): PWord[] => o.lines.flatMap((l) => l.words.map((w) => ({ text: w.text, x0: w.bbox.x0 + dx, y0: w.bbox.y0 + dy, x1: w.bbox.x1 + dx, y1: w.bbox.y1 + dy, conf: w.confidence })));

const yieldOf = (e: LabelExtraction) =>
  (e.isNutritionLabel ? 100 : 0) + e.columns.flatMap((c) => [c.kcal, c.protein, c.carbs, c.fat, c.fiber]).filter((f) => f.status === "read").length;

export async function positionalTesseract(bytes: Uint8Array, texts: string[]): Promise<LabelExtraction> {
  const sharp = (await import("sharp")).default;
  const meta = await sharp(bytes).metadata();
  const native = Math.min(meta.width ?? 1600, 2400);
  const attempts = ORIENTATIONS.map((angle) => ({ angle, width: native }));
  if (native < 1200) attempts.push(...ORIENTATIONS.map((angle) => ({ angle, width: Math.min(2000, native * PANEL_SCALE) })));
  const dark = (await sharp(bytes).grayscale().stats()).channels[0].mean < 110;
  const tone = (img: import("sharp").Sharp) => (dark ? img.grayscale().negate({ alpha: false }) : img.grayscale());
  const parse = (o: Ocr, detail: string) => { texts.push(`[${detail}]\n${o.text}`); return guarded(parsePositioned(pwords(o)).extraction); };
  const withoutRules = async (prepared: Buffer): Promise<Buffer | null> => {
    const { data, info } = await sharp(prepared).grayscale().raw().toBuffer({ resolveWithObject: true });
    const { pixels, changed } = removeRules(data, info.width, info.height);
    if (changed < info.width * info.height * RULES_CHANGED_MIN) return null;
    return sharp(Buffer.from(pixels), { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
  };

  type Attempt = { angle: number; width: number };
  const state: { best: { reading: LabelExtraction; angle: number; width: number } | null; panel: (Attempt & { region: Box }) | null } = { best: null, panel: null };
  const tryOrientation = async ({ angle, width }: Attempt): Promise<boolean> => {
    const prepared = await tone(sharp(bytes).rotate(angle).resize({ width })).normalize().png().toBuffer();
    const o = await recognize("page", prepared);
    let reading = parse(o, `${angle}° at ${width} px`);
    if (!reading.isNutritionLabel && width === native) {
      const plain = await withoutRules(prepared);
      if (plain) {
        const unruled = parse(await recognize("page", plain), `${angle}° at ${width} px, rules removed`);
        if (yieldOf(unruled) > yieldOf(reading)) reading = unruled;
      }
    }
    if (!state.best || yieldOf(reading) > yieldOf(state.best.reading)) state.best = { reading, angle, width };
    if (reading.isNutritionLabel) return true;
    if (!state.panel) {
      const { width: pw = width, height: ph = width } = await sharp(prepared).metadata();
      const region = panelRegion(o.lines.map((l) => l.words), pw, ph);
      if (region) state.panel = { angle, width, region };
    }
    return false;
  };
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

  const voteOn = async (cut: Buffer, widths: number[], unruled: number[]): Promise<LabelExtraction> => {
    let region = cut;
    const tilt = await skewAngle(region);
    if (Math.abs(tilt) >= SKEW_MIN) region = await sharp(region).rotate(tilt, { background: dark ? "#000000" : "#ffffff" }).png().toBuffer();
    const readings: LabelExtraction[] = [];
    // Each line of interest read alone, its words placed back where the line was cut from.
    const byLine = async (png: Buffer, o: Ocr) => {
      const { width: W = 0, height: H = 0 } = await sharp(png).metadata();
      const words: PWord[] = [];
      const parts: string[] = [];
      for (const l of o.lines) {
        if (!LINE_OF_INTEREST.test(l.text)) continue;
        const pad = Math.round((l.bbox.y1 - l.bbox.y0) * 0.15);
        const left = Math.max(0, l.bbox.x0 - pad), top = Math.max(0, l.bbox.y0 - pad);
        const width = Math.min(W, l.bbox.x1 + pad) - left, height = Math.min(H, l.bbox.y1 + pad) - top;
        if (width < 10 || height < 8) continue;
        const r = await recognize("line", await sharp(png).extract({ left, top, width, height }).png().toBuffer());
        words.push(...pwords(r, left, top));
        parts.push(r.text.trim());
      }
      if (!words.length) return;
      texts.push(`[lines alone]\n${parts.join("\n")}`);
      readings.push(guarded(parsePositioned(words).extraction));
    };
    for (const width of widths) {
      const grey = await sharp(region).resize({ width, kernel: "lanczos3" }).normalize().png().toBuffer();
      const o = await recognize("page", grey);
      readings.push(parse(o, `grey at ${width} px`));
      await byLine(grey, o);
      const plain = await withoutRules(grey);
      if (plain) readings.push(parse(await recognize("page", plain), `rules removed at ${width} px`));
    }
    readings.push(parse(await recognize("page", await sharp(region).resize({ width: widths[0], kernel: "lanczos3" }).normalize().threshold(140).png().toBuffer()), `black and white at ${widths[0]} px`));
    for (const width of unruled) {
      const plain = await withoutRules(await sharp(region).resize({ width, kernel: "lanczos3" }).normalize().png().toBuffer());
      if (plain) readings.push(parse(await recognize("page", plain), `rules removed at ${width} px`));
    }
    return voteReadings(readings);
  };

  if (!isLabel && state.panel) {
    const { angle, width, region: r } = state.panel;
    const base = await sharp(bytes).rotate(angle).resize({ width }).png().toBuffer();
    const cut = await tone(sharp(base).extract({ left: r.x0, top: r.y0, width: r.x1 - r.x0, height: r.y1 - r.y0 })).png().toBuffer();
    const [first, second] = panelReadWidths(r.x1 - r.x0);
    const voted = await voteOn(cut, [first, Math.round((first + second) / 2), second], panelUnruledWidths(r.x1 - r.x0));
    if (voted.isNutritionLabel) return crossCheck(voted);
    while (pending.length && !isLabel) isLabel = await tryOrientation(pending.shift()!);
    if (!isLabel) return crossCheck(guarded(state.best!.reading));
  }
  const best = state.best!;
  if (!isLabel) return crossCheck(guarded(best.reading));
  const whole = await tone(sharp(bytes).rotate(best.angle).resize({ width: best.width })).png().toBuffer();
  const { height: readHeight = best.width } = await sharp(whole).metadata();
  const { widths, unruled } = wholeImageWidths(best.width, native, Math.round((readHeight * native) / best.width));
  const voted = await voteOn(whole, widths, unruled);
  return crossCheck(voted.isNutritionLabel ? voted : guarded(best.reading));
}
