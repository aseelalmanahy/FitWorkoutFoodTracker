// NUT-SCAN-3 benchmark (architect decision, 2026-12-18). Runs one engine over the Open Food Facts photos and writes
// what it returned, for scripts in the session's scratchpad to score against label-groundtruth.json. Runs only when
// asked: LABEL_BENCH=1 LABEL_BENCH_ENGINE=tesseract|paddle_ch_v4|paddle_en_v3 LABEL_BENCH_OUT=<file>.
// NUT-SCAN-3 prototype (second decision, 2026-12-18): LABEL_BENCH_PARSER=positional sends the same readings, with their
// words' positions, through positional-parse.proto.ts instead; LABEL_BENCH_SET=heldout runs the held-out photos
// (label-groundtruth-heldout.json). The defaults are the first benchmark's: the app's parser, the 21 photos.
// Each photo goes through the upload's own validation, then the engine, then the app's own parser and its validation
// (parseLabelExtraction), exactly as in the app. Nothing here changes either.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLabelExtraction, type LabelExtraction } from "@/lib/label-extraction";
import { validateImage } from "@/lib/server/images/validate";
import { REPO_ROOT } from "@/test/paths";
import { createLocalLabelExtractor } from "../local-ocr";
import { parseLabelText } from "../text-parse";
import { paddleModelsPresent, paddleText, type PositionedWord, type RecModel } from "./paddle-ocr.bench";
import { positionalTesseract, terminateWorkers } from "./positional-ocr.proto";
import { crossCheck, guarded, parsePositioned } from "./positional-parse.proto";

const HELDOUT = process.env.LABEL_BENCH_SET === "heldout";
const GT_FILE = path.join(__dirname, HELDOUT ? "label-groundtruth-heldout.json" : "label-groundtruth.json");
const DIR = path.join(REPO_ROOT, ".cache", HELDOUT ? "label-us" : "label-photos");
const ENGINE = process.env.LABEL_BENCH_ENGINE ?? "";
const POSITIONAL = process.env.LABEL_BENCH_PARSER === "positional";
/** Development only: recognitions replayed from this folder. Timed runs are made without it. */
const CACHE = process.env.LABEL_BENCH_CACHE;
async function paddleRead(bytes: Uint8Array, angle: number, model: RecModel): Promise<{ text: string; words: PositionedWord[] }> {
  const file = CACHE ? path.join(CACHE, `paddle-${model}-${angle}-${createHash("sha256").update(bytes).digest("hex")}.json`) : null;
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const { text, words } = await paddleText(bytes, angle, model);
  if (file) { mkdirSync(CACHE!, { recursive: true }); writeFileSync(file, JSON.stringify({ text, words })); }
  return { text, words };
}
const yieldOf = (e: LabelExtraction) => (e.isNutritionLabel ? 100 : 0) + e.columns.flatMap((c) => [c.kcal, c.protein, c.carbs, c.fat, c.fiber]).filter((f) => f.status === "read").length;

describe.skipIf(!process.env.LABEL_BENCH || !existsSync(DIR))("label engine benchmark", () => {
  it("runs one engine over every photo", async () => {
    const gt = JSON.parse(readFileSync(GT_FILE, "utf8")) as { photos: Record<string, unknown> };
    if (ENGINE.startsWith("paddle")) expect(paddleModelsPresent()).toBe(true);
    const baseline = process.memoryUsage().rss;
    let peak = baseline;
    const sampler = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 20);
    const results = [];
    for (const code of Object.keys(gt.photos)) {
      const v = await validateImage(new Uint8Array(readFileSync(path.join(DIR, `${code}.jpg`))));
      if (!v.ok) { results.push({ code, rejected: v.code }); continue; }
      const texts: string[] = [];
      const t0 = performance.now();
      let out: unknown;
      let words: PositionedWord[] | undefined;
      if (ENGINE === "tesseract" && POSITIONAL) {
        out = await positionalTesseract(v.sanitized, texts);
      } else if (ENGINE === "tesseract") {
        out = await createLocalLabelExtractor({ trace: (ev) => { if (ev.text) texts.push(ev.text); } }).extract({ bytes: v.sanitized, mediaType: v.mediaType }, new AbortController().signal);
      } else {
        const model = ENGINE.slice("paddle_".length) as RecModel;
        // The same order and rule as the Tesseract reader: each way up in turn, the first that reads as a label wins;
        // if none does, the one that read the most.
        let best: LabelExtraction | null = null;
        let bestWords: PositionedWord[] = [];
        for (const angle of [0, 90, 270, 180]) {
          const { text, words } = await paddleRead(v.sanitized, angle, model);
          texts.push(`[${angle}°]\n${text}`);
          const reading = POSITIONAL ? guarded(parsePositioned(words).extraction) : parseLabelText(text);
          if (!best || yieldOf(reading) > yieldOf(best)) { best = reading; bestWords = words; }
          if (reading.isNutritionLabel) break;
        }
        out = POSITIONAL && best ? crossCheck(best) : best;
        if (process.env.LABEL_BENCH_WORDS) words = bestWords;
      }
      const ms = Math.round(performance.now() - t0);
      const parsed = parseLabelExtraction(out);
      expect(parsed.ok, code).toBe(true);
      results.push({ code, ms, extraction: parsed.ok ? parsed.extraction : null, text: texts.join("\n"), ...(words ? { words } : {}) });
    }
    clearInterval(sampler);
    await terminateWorkers();
    peak = Math.max(peak, process.memoryUsage().rss);
    writeFileSync(process.env.LABEL_BENCH_OUT ?? path.join(REPO_ROOT, ".cache", `bench-${ENGINE}.json`), JSON.stringify({ engine: `${ENGINE}${POSITIONAL ? "+positional" : ""}`, set: HELDOUT ? "heldout" : "s1", cached: !!CACHE, peakRssMb: Math.round(peak / 1048576), baselineRssMb: Math.round(baseline / 1048576), node: process.version, platform: `${process.platform} ${process.arch}`, results }, null, 1));
  }, 3_600_000);
});
