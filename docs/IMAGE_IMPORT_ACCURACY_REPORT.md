# Image import accuracy: nutrition labels, packages and meal photos

**2026-11-10, Claude Code.** For independent review. Nothing here is owner-accepted, and **the problem is not solved**: on real photos the free on-device OCR reads almost nothing (section 3).

**Code:** uncommitted, in `FitWorkoutFoodTracker-ux2` (branch `feature/owner-fixes`, base `939800f`).

**Constraints kept:** no paid AI, no new dependency, no migration. The retailer's photo is git-ignored and never committed.

## 1. The pipeline as it is

| Stage | Where | What it does |
|---|---|---|
| 1. File validation | `src/lib/server/images/validate.ts` | Format by content; size limits (200 px minimum); re-encoded clean copy with metadata removed. Only this copy is read, and nothing is stored |
| 2. Preprocessing | `src/lib/server/labels/local-ocr.ts` | Grey, normalized; dark images inverted; photos under 1,200 px enlarged up to 3× |
| 3. Region detection | `local-ocr.ts` (`panelRegion`, BUG-01) | Up to 4 orientations; if none reads as a label but a "Nutrition Facts"/"Nutrition information" heading was found, the region under it is cut out and enlarged |
| 4. OCR | tesseract.js 6.0.1, `eng` 4.0.0_best_int, page mode 6 | On the server, no network |
| 5. Field extraction | `src/lib/server/labels/text-parse.ts` | Nutrient rows by name (English plus FR/DE/NL/ES/IT); columns from "per 100 g" / "per serving/portion" headings; a gram amount only with its unit printed |
| 6. Unit and consistency checks | `text-parse.ts` | kJ vs kcal; "g" read as "9" (`distrustDoubledG`); lost decimal points (`distrustLostDecimal`); more values than columns. Each check only ever makes a value unreadable |
| 7. Confidence | `text-parse.ts` (`mergeReadings`) | A second, differently prepared reading; a value is kept only if both agree. Agreement is not treated as proof: steps 6's checks still apply to each reading |
| 8. Review | `src/components/nutrition/label-review.tsx`, `src/lib/label-review.ts` | Supported values pre-filled; others empty, marked, with a brief reason; save blocked until required values are entered and "I compared these values…" is ticked |
| 9. Persistence | `POST /api/foods` (`src/lib/server/foods/custom.ts`) | Saves exactly the values on the review screen |

- **PDF labels:** read in the browser from the PDF's own text (`src/lib/pdf/label-text.ts`); a scanned page goes through stages 1–9.
- **Meal photos:** a local image classifier (CLIP ViT-B/32, `src/lib/server/meals/local-clip.ts`). It suggests a dish and never fills in nutrition or amounts.
- **Product name and brand:** not read by OCR, by design. The product review recommended REJECT for reading them by OCR, as choosing which line is the product's name is a guess. They are typed by the person, or come from a barcode lookup.

## 2. Synthetic corpus (`src/lib/server/labels/label-ocr-matrix.test.ts`, committed)

16 package scenes through the real OCR, after validation. Rendered images are cleaner than photos, so these are **upper bounds**. Each label has 7 checkable values: calories, protein, carbohydrate, fat, fibre, serving size, servings per container.

| Scene | Result | Correct | Wrong | Read |
|---|---|---|---|---|
| US panel on a package, 16 px print | accepted | 4 of 7 | 0 | protein 23, fat 6, serving 112 g, 5 servings |
| US panel on a package, 12 px | accepted | 1 | 0 | calories 170 |
| US panel on a package, 9 px | accepted | 1 | 0 | calories 170 |
| US panel, right side, 14 px | accepted | 3 | 0 | fat 6, serving 112 g, 5 servings |
| EU two-column table on a package, 16 px | accepted | 0 of 5 | 0 | — |
| 16 px package turned 90° | accepted | 4 | 0 | as 16 px |
| 16 px package upside down | accepted | 4 | 0 | as 16 px |
| 16 px package tilted 3°, JPEG 60 | accepted | 4 | 0 | as 16 px |
| Cropped to the panel, 12 px | accepted | 2 | 0 | calories 170, serving 112 g |
| Cropped to the panel, 9 px | accepted | 3 | 0 | calories 170, fat 6, serving 112 g |
| Package back without its panel | rejected | — | 0 | — |
| Front of pack "23g PROTEIN · 170 CALORIES" | rejected | — | 0 | — |
| Grocery receipt | rejected | — | 0 | — |
| Workout plan table | rejected | — | 0 | — |
| Recipe ingredients | rejected | — | 0 | — |
| No text | rejected | — | 0 | — |

**Separate measures:**

| Measure | Result |
|---|---|
| Safe rejection | 6 of 6 non-labels |
| Incorrect extraction | 0 values |
| Correct extraction | 25 of 68 values in the 10 label scenes (37%) |
| Missing | 43, all left empty for the person |

Not covered by the corpus:
- **Glare** wasn't simulated.
- **Perspective:** only a 3° tilt, no keystone; sharp has no perspective transform.
- **Blur** is covered only by the existing `local-ocr.test.ts` variations (slight and heavy blur on flat labels).

## 3. Real photos (`src/lib/server/labels/eval/real-photos.test.ts`, local only)

21 real label photos from Open Food Facts (CC BY-SA; 13 US, 10 UK), with the values contributors entered. They were downloaded into the git-ignored `.cache/label-photos` from the existing manifest, which wasn't changed.

| | Result |
|---|---|
| Recognized as a label | 8 of 21 |
| Reference values available | 174 |
| Values read and agreeing with the reference | **1** (under 1% recall) |
| Values read and disagreeing | **0** |
| Values read with no reference to compare | 2 |
| Left empty for the person | 26 named fields, plus everything on the 13 photos not recognized as labels |

Why so little, from the raw OCR text (kept in diagnostics only):
- curved cans and wrappers;
- white text on red or dark backgrounds;
- glare;
- values on a different line from their names;
- "kcal" read as "keal";
- decimal points lost;
- whole rows unreadable ("Carbohydrate: ogg] Bel").

**Preprocessing experiment** (one upright reading each, scored against the reference):

| Variant | Read as label | Values read | Agree | Disagree |
|---|---|---|---|---|
| Current (grey, normalize, ≤3×) | 8 | 6 | 3 | 0 |
| 2× upscale | 7 | 5 | 2 | 0 |
| CLAHE local contrast | 10 | 6 | 3 | 0 |
| Sharpen | 10 | 7 | 1 | **2** |
| Page mode 4 | 6 | 7 | 1 | **1** |
| Page mode 3 | 6 | 6 | 1 | **1** |

No variant improves agreeing values, and three introduce wrong ones, so the current preparation is kept. **Conclusion: the free OCR cannot reach acceptable accuracy on real package photos.** Better parsing cannot recover values the OCR never reads.

**The owner's photo** (local only): calories 170 and 5 servings read, nothing wrong. Cropped to the panel: accepted, nothing read with certainty.

## 4. Defects found and fixed in this round

| ID | Severity | Reproduction (before) | Fix | Test |
|---|---|---|---|---|
| IMG-N1 | High (fail-open) | "401K)/ g5kcal" (95 kcal) gave **5 kcal** | A number glued to letters before it is not an amount (`amounts`, `text-parse.ts`) | Real-photo text; parser tests |
| IMG-N2 | Medium | "kcal" read as "keal" lost every calorie value it touched | "keal" accepted as the kcal unit's spelling; the number is never changed | Real-photo eval (chocolate photo: 592 kcal) |
| IMG-N3 | Low | "Energi" (Nordic) rows not recognized; "Per: 100ml" heading not recognized | Added to the row and heading patterns | Parser tests |
| IMG-N4 | Medium | Energy in kJ on its line and kcal on the next (UK cans) lost calories | The next line is joined only when it holds kcal amounts and names no nutrient | Parser tests |
| IMG-N5 | Medium (UX) | Raw OCR text shown: "Label says: 230" for a value read as unreadable; "Read two ways, as "592 keal" and as "Energi/ Energiaa…"" | Evidence shown only beside a value that was read (for the server's OCR); reasons never quote readings | `text-parse.test.ts`; browser NF-1 |
| A3 | Low | USDA filter + barcode: "No product matches barcode … in USDA foods", though USDA was never searched | Client and server agree that a barcode isn't sent to USDA; message "USDA foods can't be searched by barcode. Try Packaged foods or All sources" | `food-search-view.test.ts`; browser NF-4 |
| A5 | Low | Quantity 0.3333 stored as 0.333 with the nutrients of 0.3333; a meal-only edit recomputed them | Quantity rounded to 3 decimals before computing; a meal- or date-only edit keeps stored nutrients exactly | `nutrition-api` "A5" |
| L5 | Low | "Use 100 g as the serving" saved "100 g (100 g)" | `customServingLabel` doesn't repeat an amount that is the name | `nutrition.test.ts`; browser NF-2 |
| D2 wording | Low | "More amounts than columns" reason long and technical | Shortened: "the label may have another column, such as "per bar"" | Parser tests; browser NF-2 |

**Stored data:** no stored nutrition value was changed. A5 only changes how new entries and amount edits are computed.

**Kept fail-closed, measured cost:** after the round-2 D1/D2 rules, the 16 px package reads 4 of 7 instead of 6. Generic "per 2 cakes" headings were investigated and **not** added: on a real photo they turned "2.8g" (read "28g") into an accepted per-serving value.

## 5. Real browser (temporary server, real providers, throwaway account deleted afterwards)

| Case | Result | What was seen |
|---|---|---|
| NF-1 | PASS | Package label image: only supported values pre-filled (calories 170, carbohydrate 5, fat 6; protein and fibre empty with no OCR text). After completing and confirming, saved exactly as confirmed (170 kcal, 23 g, 5 g, 6 g, 1 g); logged; kept after reload |
| NF-2 | PASS | Per-bar label: no per-bar value pre-filled; brief reason; "Use 100 g as the serving" saved serving "100 g" |
| NF-3 | PASS | Receipt: 422 "This doesn't look like a nutrition label" |
| NF-4 | PASS | USDA filter + barcode: "USDA foods can't be searched by barcode…" |

Screenshots: `docs/screenshots/import-2026-11-10/NF-*.png`.

## 6. Better recognition: evaluation and recommendation (owner decision; nothing enabled)

| Option | New dependency / service | Expected improvement | Cost | Privacy |
|---|---|---|---|---|
| Tune the current tesseract.js | none | Measured: none (section 3) | — | Image never leaves the server |
| Other local OCR engines (e.g. PaddleOCR or docTR via ONNX, the tesseract "best" float model) | **Yes** (new packages or model files, approval needed) | Unmeasured. They are generally stronger on photos, but would need the same real-photo evaluation before any claim | Server CPU and memory; no per-image fee | Image never leaves the server |
| **Hosted vision: the existing Claude label reader** (`src/lib/server/labels/anthropic.ts`, already built and tested with stand-ins, off) | No new code dependency; a **paid** API key | Unmeasured here; it reads labels as images rather than OCR text, so it isn't limited by section 3's text losses. **Measure first** with the existing real-photo evaluation | Estimated per label (~3,000 image tokens, ~1,000 output tokens incl. thinking, at Anthropic's published rates): Haiku 5.5 ≈ $0.001; Sonnet 5.5 ≈ $0.017; Opus 5.5 ≈ $0.034. The 21-photo evaluation would cost under $1 even on Opus. Estimates: confirm with token counting before deciding | The image (metadata removed) is sent to Anthropic; the privacy notice must name the provider; this needs the Track A safeguards in `docs/PRODUCT_STRATEGY.md` |
| Other hosted OCR (Google Cloud Vision, Azure, AWS Textract) | Paid service | Unmeasured | Per-image fees (check current prices) | Image sent to that provider |

**Recommendation:** approve a **measured** trial of the existing Claude reader on the 21 real photos, using the app's own evaluation. That is under $1, and it touches no user data.
- Choose by the wrong-value rate (target 0) and by recall, not by claims.
- Until then, the honest guidance to people is: crop to the panel, or type the values.

## 7. Remaining limitations

- Real-photo recall under 1%; synthetic package recall 37% (upper bound).
- A lost decimal point with no other sign on the same reading ("45g" that fits the calories) can't be detected. This is a documented test ("KNOWN LIMIT").
- Fail-closed rules remove some genuine values with the doubtful ones.
- Product name and brand are never read by OCR.
- Sodium isn't stored (it would need a migration).
- Meal-photo accuracy is from its earlier measurement (23 of 35 right first, `local-clip.ts`). It was not re-measured in this round.
- Not simulated: glare, perspective. Only Chromium was used for the browser checks.

## 8. Round 2 (2026-11-10, later the same day): nutrition autofill

**Constraints kept:** no paid request, no image sent anywhere, no new dependency, no migration.

### The existing Claude reader, inspected (`src/lib/server/labels/anthropic.ts`)

It is reusable as it is. It already does what a structured extraction pipeline needs:
- one request per image, with no retries and a 60 s deadline;
- only the cleaned image copy is sent, with no metadata;
- a strict JSON schema: each field is read, absent or unreadable, with a reason; each nutrition column has its basis (per serving, per 100 g, per 100 ml, other) and its printed heading; each value carries its printed text and unit;
- the prompt forbids estimating, calculating or converting, and treats label text as data;
- every answer is judged again by `parseLabelExtraction` (anything malformed is rejected whole) and checked by `checkLabelExtraction` (kJ, units, energy against macros, columns against each other, plausibility).

It is off unless `ANTHROPIC_API_KEY` and `LABEL_EXTRACTION_MODEL` are set. There's deliberately no default model.

### Implemented now: only values the label supports are filled in, whoever read them

`holdBackUnsupported` (`src/lib/label-extraction.ts`) is applied in the scan route (provider and on-device OCR), in the review (also covers a PDF's text) and in the evaluation's scoring. A value that was read is **not filled in**, and is marked with a short reason that never quotes what was read, when:
- its number isn't in its own printed text (for example 180 read from "130 kcal", or 83 from "8.3 g");
- it's negative, or 0 servings per container;
- it's impossible for its amount (per 100 g or ml, from the printed gram serving only);
- the label's columns contradict each other about it: per serving against per 100 g at the printed serving size, or two columns with the same basis. Then **both** are held back, as it can't be told which is wrong.

Nothing is converted or calculated into a value; arithmetic only removes values. kJ is never taken as kcal (it stays visible as printed, and calories stay empty), and units other than g are never converted.

**Behaviour change for review:** before, a contradiction was filled in and flagged, and the person had to tick "I checked the warnings". Now it's left empty with its reason, and the person enters it. Existing tests that encoded the old behaviour were changed to the stricter one:
- browser steps: `e2e-label-scan.cjs` steps 10 and 20, and the `e2e-label-pdf.cjs` conflict step;
- unit tests: 3 in `src/app/api/nutrition/label-scans/route.test.ts` (a printed-text mismatch, contradictory columns, and a value changed by an injected instruction are now returned as values to enter, not as read).

### Prepared for an approved accuracy test (not run)

The evaluation runner (`src/lib/server/eval/run.eval.test.ts`) already refuses the provider without the owner's named approval, a cap on images, and the provider settings. It now also scores **what the review would fill in** (after the hold-back), so a trial measures wrong *autofills*, not just wrong readings.
- **Shown in this round:** without approval it refuses, and nothing is read or sent.
- **With a mocked answer** (no network, no cost): a European-style reading goes through the real SDK, the validator, the hold-back and the review draft. Only supported values are filled in: per serving and per 100 g stay apart, kJ isn't taken as kcal, a misread decimal is left empty, and a cut-off value keeps its reason (`anthropic.test.ts`).

**The command for an approved trial** (the 21 public Open Food Facts photos; estimated under $1; the manifest lists 23 entries for 21 photos, so the cap must be 23):

```
AI_EVAL_KIND=label AI_EVAL_SET=src/lib/server/labels/eval/off-photos.json AI_EVAL_DIR=.cache/label-photos \
AI_EVAL_READER=provider AI_EVAL_APPROVAL=D2a AI_EVAL_MAX_IMAGES=23 \
ANTHROPIC_API_KEY=<owner's key> LABEL_EXTRACTION_MODEL=<chosen model> AI_EVAL_REPORT_OUT=<report.md> \
npx vitest run src/lib/server/eval/run.eval.test.ts
```

### Nutrition limitations now

- **Real package photos:** the on-device OCR still reads 1 of 174 reference values; this round changes what's filled in, not what's read. That is the blocker for useful autofill from photos, and it needs the owner's decision on the Claude reader (or another engine).
- The Claude reader's accuracy is **unmeasured**: the mocked test proves the pipeline, not the model.
- Product name and brand are typed by the person with on-device OCR.
- Sodium isn't stored (it needs a migration).
- Glare and perspective weren't simulated.

**Tests:** Full unit suite: 2,488 passed, 3 failed, 2 skipped (paid evaluations). The 3 were route tests that expected unsupported values to be returned as read; they were changed to the stricter rule, and the file then passed 65 of 65, so 2,491 pass and 2 are skipped. Guarded suites: label-scan, label-pdf, label-local, nutrition-api (80 of 80), provider-malformed, provider-protection, label-unconfigured and label-pdf-unconfigured all pass. Browser: NF-1, run 2026-11-10 round 2.

## 9. Review GR-0007: the owner's photo, and meal photos of packages

**BUG-01, the owner's original photo** (a mandatory fixture with `REQUIRE_OWNER_PHOTO=1`; never committed), on the latest build:
- It is detected as a label.
- Calories 170 and servings per container 5 are read correctly.
- Protein and carbohydrate are left empty, "Couldn't read", because their unit wasn't recognized.
- Serving size, fat and fibre are "Not found on photo".
- **2 of 7 values, 0 wrong.**

Detection works; accuracy is not fixed.

**MEAL-AI-01:** the meal model named the owner's package "pad thai", and 20 of 21 real package photos as dishes, because it could only choose among dishes. A second pass with packaging choices now says "no food" for all of them. Real meal photos are unchanged (23 of 35 right first, 30 among three). Measurements: `docs/qa-evidence/CR-0008/meal-exp-current.tsv` (before) and `meal-exp-twostep.tsv` (after).

## 10. Review GR-0009: meal classification, independently measured

The second pass now distinguishes:
- meals;
- meals in containers;
- sealed packaging (including a package printed with a picture of food);
- labels and barcodes;
- menus and printed food;
- objects and scenes.

It abstains when no dish is likely enough. On an independent set of 282 photos, scored once with the code frozen:
- false meal detections 10 / 148;
- genuine meals rejected 1 / 105;
- named dishes right 49 / 73, wrong 24 / 73;
- abstained 22 meals and 15 negatives.

Identification is **not** reliable. Details: `docs/qa-evidence/CR-0010/REVIEW_RESPONSE.md`.

## 11. Directive GR-0011 (2026-11-10): the label reader rebuilt; meal names made choices

Full report, data and scripts: `docs/qa-evidence/CR-0012/`.

**Label reading, root causes found stage by stage** (development photos; `label-stages.eval.test.ts` places each lost value at detection, OCR text, parser or vote):

| Root cause | Fix |
|---|---|
| Table rules and shaded rows broke the page into fragments | Rules removed before reading |
| A slight tilt merged neighbouring rows | The label is straightened (projection profile) |
| Rows bled into each other when read as a page | Each nutrient line is also read on its own |
| Two fixed readings agreed on almost nothing | Up to nine readings are made; a value needs two that agree, and no other value read as often |
| European column headings weren't understood | "per 2 cakes 25g", "100g 30g", reference-intake columns, a glued "perserving"; a row whose amounts don't match the columns is left empty |
| Several nutrients on one line on US labels were missed | The line is split at each nutrient's name |
| Names damaged by a letter or two | Repaired by edit distance; digits never touched |

**Held-out result:**
- 38 of 217 values read right (previous reader 18), 0 wrong.
- The owner's photo: 6 of 7 values.

**What's still lost:**
- labels never recognized (68 values);
- the number never in any reading's text (31);
- the parser (61);
- the vote (19).

Fonts that print "g" like "9" stay empty by design.

**Meal photos:**
- **The search is no longer steered.** The model's names are choices; none is filled in, and only a picked or typed name is searched.
- **The model itself is unchanged,** except that it now also reads five parts of the photo for a second food.
- **V4 held-out:**
  - right dish among the guesses for 25 of 25 single dishes;
  - non-meals named 3 of 28, which fails the 10% limit;
  - no meal rejected (0 of 87).
