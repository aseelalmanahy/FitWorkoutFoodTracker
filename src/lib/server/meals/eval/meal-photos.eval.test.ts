// Meal recognition, evaluated on a labelled photo set (review GR-0009). Skipped unless asked for:
//   MEAL_EVAL_MANIFEST=<set.json> MEAL_EVAL_OUT=<results.tsv> npx vitest run src/lib/server/meals/eval/meal-photos.eval.test.ts
// The manifest lists photos as { path (from the repository root), set, category, expected: "dish" | "no-dish" |
// "either", accept?: dish names that count as right }. Each photo goes through the upload's own validation, then
// the app's own classifier (classifyMealPhoto). Classification (a meal named, abstained, or not a meal) is scored apart
// from identification (whether a named dish is right). Nothing is written but MEAL_EVAL_OUT; no photo is kept.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateImage } from "@/lib/server/images/validate";
import { ALTERNATIVE_MIN_PROBABILITY, classifyMealPhoto, localMealModelProblem } from "../local-clip";
import { REPO_ROOT } from "@/test/paths";

type Photo = { path: string; set: string; category: string; expected: "dish" | "no-dish" | "either"; accept?: string[]; what?: string };
const MANIFEST = process.env.MEAL_EVAL_MANIFEST;

describe.runIf(Boolean(MANIFEST) && localMealModelProblem() === null)("meal recognition on a labelled photo set", () => {
  it("scores classification and identification separately, per photo", async () => {
    const { photos } = JSON.parse(readFileSync(MANIFEST!, "utf8")) as { photos: Photo[] };
    const rows = ["set\tcategory\tpath\texpected\twhat\toutcome\tkind\tdish1\tp1\tdish2\tp2\tsecondPass\tidentification\tdish3\tp3\tshown\textras\tparts"];
    let read = 0;
    for (const p of photos) {
      const file = path.join(REPO_ROOT, p.path);
      if (!existsSync(file)) { rows.push(`${p.set}\t${p.category}\t${p.path}\t${p.expected}\t${p.what ?? ""}\tmissing\t\t\t\t\t\t\t`); continue; }
      const v = await validateImage(new Uint8Array(readFileSync(file)));
      if (!v.ok) { rows.push(`${p.set}\t${p.category}\t${p.path}\t${p.expected}\t${p.what ?? ""}\trefused:${v.code}\t\t\t\t\t\t\t`); continue; }
      const r = await classifyMealPhoto({ bytes: v.sanitized, mediaType: v.mediaType }, new AbortController().signal);
      read++;
      const outcome = r.dish ? "dish" : r.abstained ? "abstained" : "not-a-meal";
      const identification = r.dish && p.accept ? (p.accept.includes(r.dish) ? "right" : "wrong") : r.dish ? "unlabelled" : "";
      rows.push([p.set, p.category, p.path, p.expected, p.what ?? "", outcome, r.kind, r.ranked[0]?.dish ?? "", (r.ranked[0]?.p ?? 0).toFixed(4), r.ranked[1]?.dish ?? "", (r.ranked[1]?.p ?? 0).toFixed(4), r.secondPass, identification,
        // GR-0011: the third dish, the names the person is shown as choices, and the other foods found in parts of the photo.
        r.ranked[2]?.dish ?? "", (r.ranked[2]?.p ?? 0).toFixed(4),
        r.dish ? [r.dish, ...r.ranked.slice(1).filter((x) => x.p >= ALTERNATIVE_MIN_PROBABILITY).map((x) => x.dish)].join("|") : "",
        r.extras.map((x) => `${x.dish}:${x.p.toFixed(2)}`).join("|"), r.parts.map((x) => `${x.dish}:${x.p.toFixed(2)}`).join("|")].join("\t"));
    }
    if (process.env.MEAL_EVAL_OUT) writeFileSync(process.env.MEAL_EVAL_OUT, rows.join("\n") + "\n");
    expect(read).toBeGreaterThan(0);
  }, 3_600_000);
});
