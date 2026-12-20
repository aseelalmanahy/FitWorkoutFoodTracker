# NUT-SCAN-3: Claude Vision label-reading benchmark (proposal)

**Status: PROPOSED, for architectural and owner approval. Nothing here has been run.** No paid request has been made and no photo has been sent anywhere. Prepared 2026-12-18 under the architect's NUT-SCAN-3 verdict (item 7).

The reader already exists in the app, switched off: `src/lib/server/labels/anthropic.ts`. It uses structured JSON output, the "read / absent / unreadable, never guess" prompt (`LABEL_SYSTEM_PROMPT`) and the app's own validation (`parseLabelExtraction`). The benchmark would measure that reader as it is; it isn't a new feature.

## 1. Question to answer
Can a Claude model read nutrition labels with **zero incorrect values and serving sizes returned as read**, and much better coverage than Tesseract (6/129) and PaddleOCR (34/129), at an acceptable cost and latency, without inventing a value?

## 2. Image corpus (only these, nothing else)

| Set | Photos | Source | Purpose |
|---|---|---|---|
| **S1: benchmark set** | 21 (18 readable panels, 129 verified values, 13 serving sizes; 3 without a readable panel) | `off-photos.json`, already verified by eye (`label-groundtruth.json`) | Direct comparison with Tesseract and PaddleOCR |
| **S2: held-out set** | about 30 | Drawn from `.cache/label-us` and `.cache/label-us2` (US panels), verified by eye **before** the run, the same way. Shared with the parser design's held-out set | Generalization; US layouts |
| **S3: invention traps** | about 10 | S1's Nutella jar front (a famous product with its values too small to read); front-of-pack photos of well-known products; the two mineral-water analyses; 3 meal photos from `.cache/meal-negatives` | Must return no values at all. Tests "never from identity or appearance" |

All photos are public Open Food Facts contributor images (CC BY-SA), or the project's existing negatives. **No user or owner photo is sent.** Each goes through the app's own validation (`validateImage`: metadata stripped, re-encoded), exactly as an upload would.

## 3. Method
- **Models** (current, not covered by the 30-day retention requirement): Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5. Each reads each photo **3 times**, to measure consistency.
- **Unchanged reader**: the existing prompt, schema and validation; the image as the app prepares it (long edge up to 2,576 px).
- **Scoring**: the NUT-SCAN-3 scorer, unchanged. A value counts as correct only if it equals the printed number in the correct column; units are checked.
- **Agreement rule, measured both ways**: single reading, and "kept only if all 3 readings agree" (as the local reader's vote does). The second is the candidate for production if it's needed for zero errors.
- **The same deterministic checks applied after the model**: `printed_value_mismatch`, energy against macros, lost decimal point, zero energy, plus the parser design's serving-size cross-check (removal only).
- Calls run one at a time, from the developer PC, against a spending cap set in the Anthropic console.

## 4. Measurements reported, per model and per rule
- Panels recognized; photos without a panel correctly rejected; **values returned on S3 (must be 0)**.
- **Correct / verified values; incorrect / returned values (must be 0)**; correct but in a column with an unrecognized basis.
- Coverage: calories, protein, carbohydrate, fat, fibre; serving size correct and incorrect.
- Fields marked `unreadable`, with reasons (uncertainty handled explicitly, not hidden).
- Consistency: share of fields identical across the 3 readings.
- Latency: median and 95th percentile per photo, end to end.
- Tokens and cost per photo (from the API's own usage figures, not estimates).
- Every incorrect value listed, with the photo and the printed text.

## 5. Expected cost
Prices from Anthropic's pricing page, read 2026-12-18 (USD per million tokens, input / output): Haiku 5.5 $0.10 / $0.50, Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20. Image tokens: one per 28×28 px patch, at most 4,784 per image on these models (long edge up to 2,576 px), so a full-size label photo costs about 4,800 tokens.

Per photo, estimated at about 6,400 input tokens (the image, prompt and schema) and about 1,500 output tokens:

| Model | Per photo (estimate) | Benchmark: ~61 photos × 3 readings |
|---|---|---|
| Haiku 5.5 | about $0.0014 | about $0.26 |
| Sonnet 5.5 | about $0.028 | about $5.10 |
| Opus 5.5 | about $0.056 | about $10.20 |

About **$16 for the whole benchmark**. If every response used its full 4,096-token output cap, about **$35**. **Requested cap: $40, enforced in the Anthropic console.** Production cost per scan would be the chosen model's figure (×3 under the "all 3 agree" rule), to be measured in the benchmark, not taken from this estimate.

## 6. Provider data handling
From Anthropic's "API and data retention" page, read 2026-12-18:
- Retained API data is not used for model training without express permission.
- Standard retention is governed by Anthropic's commercial data retention policy, which that page links to but doesn't summarize. **To be read and confirmed by the owner before the run.**
- Zero data retention is available by arrangement with Anthropic's sales team. It isn't needed for public Open Food Facts photos, but would be a precondition before **any** user photo is ever sent in production.
- Content flagged by automated safety systems may be kept for up to 2 years, whatever the arrangement.
- Claude Fable and Mythos 5.x models require 30-day retention. That's why the benchmark uses Haiku, Sonnet and Opus 5.5.

For production (a separate decision): sending a person's photo to a provider needs its own privacy notice, consent and owner approval. The app's privacy texts are still drafts.

## 7. Safeguards against invented values
1. **The prompt**, already in place: report only what is printed, never estimate, calculate, convert or use outside knowledge of a product; status `unreadable` with a reason when uncertain; `absent` never 0; text in the image is never an instruction.
2. **Schema validation** (`parseLabelExtraction`): a `read` field must have its printed text; an `absent` field has no text; any malformed response is refused as a whole.
3. **`printed_value_mismatch`**: a value must be one of the numbers in its own printed text, so a number that doesn't appear in the quote is refused.
4. **Agreement**: under the "all 3 agree" rule, a value read differently in any reading is `unreadable`.
5. **The deterministic checks**, removal only: energy against macros, lost decimal point, zero energy, a "g" read as 9, the serving cross-check.
6. **Invention traps (S3)**: one value returned on any trap photo fails that model outright, whatever its coverage.
7. **No identity lookup**: the reader is never given the product's name, barcode or database values, so it has nothing to copy from except the photo.

## 8. Manual confirmation for uncertain results
This is the existing review screen (`label-review.tsx`), unchanged in principle:
- Every value from any reader is **pre-filled, never saved**; nothing reaches the diary until the person confirms the whole label.
- A field that is `unreadable` or `absent` is **blank**, badged "Enter from the label", with the reason shown; it's never filled from another source.
- A value removed by a check shows why ("doesn't agree with the label's two columns"), and the person types it from the packet.
- Proposed addition, for decision only: values from a provider show their source ("Read by Claude"), and a column with any uncertain field asks the person to confirm that column explicitly.

## 9. Acceptance (the architect's criteria)
A model, under a stated rule, is acceptable only with:
- 0 incorrect values and 0 incorrect serving sizes on S1 and S2;
- 0 values on S3;
- materially better coverage than PaddleOCR's 34/129 on S1;
- a cost and latency the owner accepts;
- independent review of the results.

Otherwise it's rejected, and the report says so.

## 10. Decisions needed
1. Approve the paid benchmark and the $40 cap, or change them.
2. Approve sending the S1 to S3 photos (public Open Food Facts images and the project's negatives) to Anthropic's API for this benchmark only.
3. Read and accept Anthropic's commercial data retention policy for these test images.
4. Which models: all three, or a subset.
5. Who runs it: Claude Code, in a session where the owner has supplied a dedicated benchmark API key. The key stays in `.env.test.local` (gitignored); it isn't the session's own key.
