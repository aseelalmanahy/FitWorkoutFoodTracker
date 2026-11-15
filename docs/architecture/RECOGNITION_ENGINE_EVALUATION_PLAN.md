# Recognition engine evaluation plan: PaddleOCR and the existing paid reader

**Status:** a plan only. Nothing has been downloaded or installed, and no photo has been sent to a provider.
- **Why:** BUG-01 (label reading) and MEAL-AI-03 (meal recognition) remain unresolved.
- **The directive (GR-0011 review, V2.6.1 §6):** no more cycles tuning the same OCR settings without new evidence.

## 1. What is being decided

**Whether a different reader** clears the bar that tesseract.js could not:
- 38 of 217 held-out values right (17.5%), 0 wrong;
- the pre-registered criteria LH2 (≥ 3× the previous reader) and LH3 (≥ 25%) failed.

**The candidates:**

| Reader | Where it runs | What it needs (each needs the owner's approval) | Licence | Cost | Privacy |
|---|---|---|---|---|---|
| **A. PaddleOCR** (PP-OCR text detection and recognition, ONNX), through `onnxruntime-node` 1.21.0 | On this server | `onnxruntime-node` is already installed, but only as a dependency of `@huggingface/transformers`. Using it directly makes it a direct dependency. Plus a model download (detection and recognition, tens of MB), pinned and hash-checked like the CLIP model | Models Apache-2.0; runtime MIT | None per use | Nothing leaves the server |
| **B. The existing paid reader** (`LABEL_EXTRACTION_MODEL`, the D2 path; the code and the evaluation harness exist) | The provider | An API key and spending limits, for a trial on the licensed evaluation photos only | — | Per request, stated from the provider's current price list before approval | Photos leave the server; the app already says so where the reader is configured |

**Meal recognition (MEAL-AI-03) is evaluated by the same method,** with the V4 harness (`meal-photos.eval.test.ts`):
- the paid reader's existing `MealIdentifier` path (B);
- optionally, a larger local CLIP model (a download).

## 2. Data, criteria and procedure

- **Data:** the sets frozen in CR-0012, unchanged.
  - **Development:** 52 photos, 304 values, by eye.
  - **Held-out:**
    - 40 photos, 217 values, by eye;
    - plus a **new** held-out set for the final decision, since the CR-0012 set has now been looked at;
    - its reference values transcribed by an independent annotator before any run, as before.
- **Criteria** (set before the run):
  - wrong values ≤ 2% of values given;
  - legible values right ≥ 50% for adoption;
  - labels recognized ≥ 85%;
  - median time ≤ 15 s (local) or ≤ 10 s (provider);
  - cost per scan reported;
  - the owner's photo: 7 of 7, or 6 of 7 with the serving size empty, and none wrong.
- **The same harness** (`label-stages.eval.test.ts`): stage-by-stage losses, with every wrong value listed.
- **The same safety layer:** whichever reader wins, its values still go through the parser's checks:
  - the vote, or the provider's single answer plus the existing holdBack rules;
  - the person's confirmation.
  - No value is filled in without a source.

## 3. Steps, each gated

1. *(owner approval)* PaddleOCR: download the models into the git-ignored `.cache/models`, with hashes recorded. Use `onnxruntime-node` directly, which makes it a direct dependency. Measure on the development set only.
2. *(owner approval)* The paid reader: a trial on the licensed development photos only, with the cost cap stated beforehand.
3. Pick the better one on the development set, then fix the criteria and run the new held-out set **once**.
4. *(owner approval)* Integrate the chosen reader behind its existing interface (`LabelExtractor` / `MealIdentifier`) and the V2.6.1 candidate contract. Nothing else in the flow changes.

**No step has been taken.** This plan is the deliverable.
