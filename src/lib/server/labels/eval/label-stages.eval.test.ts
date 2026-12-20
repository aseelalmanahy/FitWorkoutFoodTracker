// GR-0011: which stage loses each reference value, on real label photos. Runs only when a manifest is given:
//   LABEL_STAGES_MANIFEST=<manifest.json> LABEL_STAGES_OUT=<report.md> npx vitest run src/lib/server/labels/eval/label-stages.eval.test.ts
// The manifest: { dir, photos: [{ code, file, reference: { per100g: Ref, perServing: Ref } }] }, with the photo files in
// `dir` (they're never committed). Each photo goes through the upload's validation and the real reader, with its trace.
// For every reference value it reports the first stage that lost it:
//   not a label   the reader didn't take the photo for a nutrition label;
//   OCR text      the number isn't in the text of any reading;
//   parser        it's in the text, but no reading parsed it as that nutrient;
//   vote          a reading parsed it, but fewer than two readings agreed (or another value was read as often);
//   read          the app gives it.
// A value given that differs from the reference is listed as "wrong", to be checked by eye (the reference can be wrong).
// This measures; it never changes what the app does.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLabelExtraction, type LabelExtraction } from "@/lib/label-extraction";
import { validateImage } from "@/lib/server/images/validate";
import { createLocalLabelExtractor } from "../local-ocr";
import { REPO_ROOT } from "@/test/paths";

type Ref = Partial<Record<Key, number | null>>;
type Photo = { code: string; file: string; reference: { per100g?: Ref; perServing?: Ref; servingSize?: { amount: number; unit: string } | null } };
type Key = (typeof KEYS)[number];
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
const MANIFEST = process.env.LABEL_STAGES_MANIFEST;
/** LABEL_STAGES_READER=baseline: the previous reader (CR-0010), from a git-ignored copy, for a before-and-after on the same photos. It has no trace, so its losses can only be counted, not placed. */
const BASELINE = process.env.LABEL_STAGES_READER === "baseline" ? path.join(REPO_ROOT, ".cache", "baseline-reader", "local-ocr.ts") : null;
const agrees = (got: number, ref: number) => Math.abs(got - ref) <= Math.max(0.05, Math.abs(ref) * 0.01);
const basisOf = (b: string) => (b === "per_100g" || b === "per_100ml" ? "per100g" : b === "per_serving" ? "perServing" : null);
/** The ways a number can be printed: "11.3" as "11.3" or "11,3"; "6" as "6". */
const spellings = (n: number) => { const t = String(n); return t.includes(".") ? [t, t.replace(".", ",")] : [t]; };
const inText = (text: string, n: number) => spellings(n).some((s) => new RegExp(`(?<![\\d.,])${s.replace(".", "\\.")}(?![\\d])`).test(text));

describe.skipIf(!MANIFEST)("label reading, stage by stage", () => {
  it("accounts for every reference value", async () => {
    const create: typeof createLocalLabelExtractor = BASELINE ? (await import(/* @vite-ignore */ pathToFileURL(BASELINE).href)).createLocalLabelExtractor : createLocalLabelExtractor;
    const manifest = JSON.parse(readFileSync(MANIFEST!, "utf8")) as { dir: string; photos: Photo[] };
    const rows: string[] = [];
    const wrong: string[] = [];
    const totals = { photos: 0, values: 0, "not a label": 0, "OCR text": 0, parser: 0, vote: 0, read: 0, wrong: 0, servingRead: 0, servingRef: 0, servingRight: 0, servingWrong: 0, ms: 0 };
    // CR-0020 (I-01): the same stages, field by field, so each nutrient's own losses are seen.
    const STAGES = ["read", "wrong", "vote", "parser", "OCR text", "not a label"] as const;
    const byField = Object.fromEntries(KEYS.map((k) => [k, Object.fromEntries(STAGES.map((s) => [s, 0]))])) as Record<Key, Record<(typeof STAGES)[number], number>>;
    for (const p of manifest.photos) {
      const file = path.isAbsolute(p.file) ? p.file : path.join(manifest.dir, p.file);
      if (!existsSync(file)) { rows.push(`| ${p.code} | missing | | | | | | |`); continue; }
      const v = await validateImage(new Uint8Array(readFileSync(file)));
      if (!v.ok) { rows.push(`| ${p.code} | refused by validation: ${v.code} | | | | | | |`); continue; }
      totals.photos++;
      const texts: string[] = [];
      const dump: string[] = [];
      const readings: LabelExtraction[] = [];
      const t0 = Date.now();
      const out = await create({ trace: (e) => { dump.push(`### ${e.stage}: ${e.detail}
${e.text ?? ""}
${e.reading ? JSON.stringify(e.reading.columns.map((c) => ({ basis: c.basis, kcal: c.kcal.value, protein: c.protein.value, carbs: c.carbs.value, fat: c.fat.value, fiber: c.fiber.value }))) : ""}`); if (e.text) texts.push(e.text); if (e.reading && e.stage !== "vote") readings.push(e.reading); } })
        .extract({ bytes: v.sanitized, mediaType: v.mediaType }, new AbortController().signal);
      const ms = Date.now() - t0;
      // LABEL_STAGES_DUMP=<folder>: every reading's text and values, per photo, for finding a root cause by eye.
      if (process.env.LABEL_STAGES_DUMP) writeFileSync(path.join(process.env.LABEL_STAGES_DUMP, `${p.code}.txt`), dump.join("\n\n"));
      totals.ms += ms;
      const parsed = parseLabelExtraction(out);
      expect(parsed.ok, p.code).toBe(true);
      if (!parsed.ok) continue;
      const e = parsed.extraction;
      if (e.servingSize.status === "read") totals.servingRead++;
      const size = p.reference.servingSize;
      if (size) { totals.servingRef++; if (e.servingSize.status === "read") { if (e.servingSize.amount === size.amount && e.servingSize.unit === size.unit) totals.servingRight++; else { totals.servingWrong++; wrong.push(`${p.code}: serving size given ${e.servingSize.amount} ${e.servingSize.unit}, reference ${size.amount} ${size.unit}`); } } }
      const counts = { "not a label": 0, "OCR text": 0, parser: 0, vote: 0, read: 0, wrong: 0 };
      for (const basis of ["per100g", "perServing"] as const) {
        for (const k of KEYS) {
          const ref = p.reference[basis]?.[k];
          if (ref === null || ref === undefined) continue;
          totals.values++;
          const final = e.columns.find((c) => basisOf(c.basis) === basis)?.[k];
          let stage: keyof typeof counts;
          if (!e.isNutritionLabel) stage = "not a label";
          else if (final?.status === "read" && final.value !== null && agrees(final.value, ref)) stage = "read";
          else if (final?.status === "read" && final.value !== null) {
            stage = "wrong";
            wrong.push(`${p.code}: ${basis} ${k} given ${final.value} ${final.unit} from "${final.printed}", reference ${ref}`);
          } else if (readings.some((r) => r.columns.some((c) => basisOf(c.basis) === basis && c[k].status === "read" && c[k].value !== null && agrees(c[k].value!, ref)))) stage = "vote";
          else if (texts.some((t) => inText(t, ref))) stage = "parser";
          else stage = "OCR text";
          counts[stage]++;
          totals[stage]++;
          byField[k][stage]++;
        }
      }
      rows.push(`| ${p.code} | ${e.isNutritionLabel ? e.columns.map((c) => c.basis).join(", ") : "not a label"} | ${counts.read} | ${counts.wrong} | ${counts.vote} | ${counts.parser} | ${counts["OCR text"]} | ${counts["not a label"]} | ${ms} |`);
    }
    const report = [
      `# Label reading, stage by stage`, ``, `Manifest: ${path.basename(MANIFEST!)}; reader: ${BASELINE ? "baseline (CR-0010)" : "current"}`, ``, `Totals: ${JSON.stringify(totals)}`, ``,
      `| Photo | Columns | Read right | Wrong | Lost at vote | Lost at parser | Lost at OCR | Not a label | ms |`, `|---|---|---|---|---|---|---|---|---|`, ...rows, ``,
      `## By field (reference values, per 100 g and per serving together)`, ``,
      `| Field | Values | Read right | Wrong | Lost at vote | Lost at parser | Lost at OCR | Not a label |`, `|---|---|---|---|---|---|---|---|`,
      ...KEYS.map((k) => { const f = byField[k]; return `| ${k} | ${STAGES.reduce((n, s) => n + f[s], 0)} | ${f.read} | ${f.wrong} | ${f.vote} | ${f.parser} | ${f["OCR text"]} | ${f["not a label"]} |`; }),
      `| serving size | ${totals.servingRef} | ${totals.servingRight} | ${totals.servingWrong} | | | | |`, ``,
      `## Values given that differ from the reference (check by eye)`, ``, ...(wrong.length ? wrong.map((w) => `- ${w}`) : ["None."]), ``,
    ].join("\n");
    if (process.env.LABEL_STAGES_OUT) writeFileSync(process.env.LABEL_STAGES_OUT, report);
    expect(totals.photos).toBeGreaterThan(0);
  }, 3_600_000);
});
