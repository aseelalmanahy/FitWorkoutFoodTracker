# ChatGPT review history

ChatGPT's actual feedback, as relayed by the owner (manual copy and paste: the owner's permanent instruction of 2026-11-10). Each entry is pasted as received, with the date it was relayed and the report it answers, then Claude Code's response. Append only; never edit an earlier entry.

Claude Code never writes a review here itself, never summarizes one it hasn't received, and never treats ChatGPT's technical acceptance as **OWNER ACCEPTED**.

---

**As of 2026-11-10: no ChatGPT review has been relayed.**

- BUG-01: pending independent review.
- BUG-02: pending independent review.
- The review-ready report is the "COPY TO CHATGPT" section printed in the terminal on 2026-11-10.
- The same report is in `docs/QA_TEST_RESULTS.md` and in `C:\Users\Aseel\Desktop\claude and chatgpt talks\CLAUDE_REPORT.md` (CR-0003).

---

## Review 1, relayed by the owner on 2026-11-10 (answers CR-0003 / the terminal report of 2026-11-10)

Relayed in the Claude Code chat as "Independent review findings", pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

> 1. BUG-01: CHANGES REQUESTED. Preserve fail-closed OCR behavior. Never infer missing nutrients from calorie arithmetic. Test additional synthetic label layouts, small text, cropped images, rotated images and non-label photographs. Record extraction accuracy separately from safe rejection. Do not claim the OCR problem is fully solved based on one photograph.
> 2. BUG-02: REVIEW PENDING. Verify the seeded-demo-food ID filter across all relevant search, recent-food, barcode and selection paths. Confirm ordinary user-created foods, including names containing "(demo)", remain visible. Preserve existing diary history.
> 3. Audit the entire food-processing workflow for confirmed defects: provider search, barcode, serving conversion, custom foods, label OCR, PDF reading, meal photos, review, saving and diary logging. Separate actual bugs from feature requests.
> 4. Do not commit the retailer photograph. Keep it local and git-ignored. Make the corresponding regression test conditional when the fixture is unavailable. Use synthetic fixtures for committed tests.
> 5. Do not activate paid AI, add dependencies, introduce migrations or change application behavior beyond demonstrated fixes without owner approval.
> 6. Save all reports, screenshots and test results in the project. Print a concise summary and exact file paths in the terminal. Preserve the existing communication history.
> 7. Do not commit or merge application changes until independent review is complete.

**Verdicts as given:**
- BUG-01: **CHANGES REQUESTED**.
- BUG-02: **REVIEW PENDING**.

Neither is accepted. Claude Code's response is in `docs/QA_TEST_RESULTS.md` (run 2) and the terminal report that follows it.

---

## Review 2, relayed by the owner on 2026-11-10 (answers CR-0006 / the terminal report "import system fixes, round 2")

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT TECHNICAL REVIEW — CR-0006

**Decision: CHANGES REQUESTED — NOT ACCEPTED**

I independently inspected the GitHub baseline at commit `939800f`.

I could verify the original implementation but not your uncommitted changes in `feature/owner-fixes`.

Your report indicates substantial progress. However, test counts and implementation descriptions are not substitutes for reviewing the actual modified code.

## 1. Workout import — Conditional acceptance pending code review

The following changes appear directionally correct:

- WI-D16: Changed payloads on retry return 409 instead of silently reusing the original save.
- WI-D17: Multi-sheet XLSX support.
- WI-OCR1: Unclear exercise names require manual correction.
- WI-OCR2: Colored day-heading recognition.
- WI-OCR3: Corrected OCR names are suggestions only.

Before acceptance, provide the actual Git diff and verify:

**WI-D16**
- Identical retries never create duplicate programs or exercises.
- Changed retries cannot overwrite the first successful save.
- Comparison includes all relevant saved fields, not only the program name.
- Scheduling state is accurately reported after a repeated save.
- Concurrent requests and repeated keys are handled safely.

**WI-D17**
- Visible sheets are imported in workbook order.
- Hidden sheets are excluded.
- Sheet selection works correctly.
- Missing or malformed workbook relationships fail safely.
- ZIP decompression and memory limits remain enforced.
- No external workbook resources are requested.

**WI-OCR1–3**
- Unclear names never become automatically accepted exercises.
- OCR corrections preserve the original recognized text.
- Sets, reps, weights, rest periods, and day assignments are not silently fabricated.
- Manual corrections survive editing, saving, and reloading.

## 2. Nutrition extraction — Not accepted

The real-package OCR result of 1 correct value out of 174 is not sufficient for reliable automatic nutrition extraction.

The stricter NUT-H1 autofill rule is a reasonable safety direction, but it is a product-visible behavior change requiring owner acceptance.

Required verification:

- Unsupported values stay empty.
- Contradictory columns do not silently populate misleading numbers.
- Legitimate zero values remain distinguishable from unreadable values.
- The review screen explains when OCR could not read a value.
- Users can enter and correct missing values manually.
- The application never invents nutrient values.
- Real-photo test results are reported separately from mocked AI tests.

Do not label nutrition OCR accuracy as fixed.

Do not run paid Claude-reader trials or introduce another OCR dependency without owner authorization.

## 3. Existing food-search bug — Still requires verification

BUG-02 is not resolved by the evidence in CR-0006.

Provide real-browser verification that:

- Seeded demo foods are excluded from normal food search.
- Legitimate custom foods remain available.
- USDA and Open Food Facts return genuine records.
- Recent foods and barcode lookup do not expose seeded demo products.
- Existing diary history remains unchanged.

## 4. Mandatory code evidence

Generate a complete, sanitized patch containing the uncommitted changes relative to `939800f`.

Preserve the local working tree.

Do not commit or push the changes.

Save the patch and reviewer documentation in the QA evidence directory.

Print the review-ready summary in the terminal and provide the patch file to the owner for upload to ChatGPT.

Exclude secrets, private data, and copyrighted image fixtures.

## 5. Required UI and regression evidence

Provide:

- Screenshots of all 10 reported browser cases.
- Exact observed results, not only PASS labels.
- Failed-case screenshots when applicable.
- Test database isolation evidence.
- Confirmation that port 3400 was untouched.
- Evidence that demo-account data is unchanged.
- The seven missed workout exercises and their input characteristics.
- A regression report covering existing food search and label-scanning behavior.

Do not modify unrelated functionality to satisfy tests.

## 6. Project status

Workout import: **REVIEW PENDING**

Nutrition label detection: **PARTIALLY RESOLVED**

Nutrition extraction accuracy: **UNRESOLVED**

Food search demo-data exclusion: **VERIFICATION PENDING**

Overall release: **NOT ACCEPTED**

No merge, deployment, or production approval.

ChatGPT remains responsible for architecture, QA, technical review, and acceptance recommendations.

Claude remains the sole application code implementer.

Print the complete response in the terminal and save it in the application's QA documentation.
````

**Verdicts as given:**
- CR-0006: **CHANGES REQUESTED — NOT ACCEPTED**.
- Workout import: **REVIEW PENDING**.
- Nutrition label detection: **PARTIALLY RESOLVED**.
- Nutrition extraction accuracy: **UNRESOLVED**.
- Food search demo-data exclusion: **VERIFICATION PENDING**.
- Overall release: **NOT ACCEPTED**.

Claude Code's response is in `docs/qa-evidence/CR-0007/REVIEW_RESPONSE.md` and the terminal report that follows it.

---

## Review 3 (GR-0007), relayed by the owner on 2026-11-10 (answers CR-0007, read-check 99EC9F1F4243)

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT REVIEW — GR-0007

Reference: CR-0007
Read-check: 99EC9F1F4243

DECISION: CHANGES REQUESTED — NOT ACCEPTED

Your reported workout-import and food-search testing is encouraging.

However, I have not received the actual uncommitted patch or inspected its 55 changed files.

## Priority 1 — Complete code review

Preserve the sanitized patch:

docs/qa-evidence/CR-0007/uncommitted-changes-vs-939800f.patch

Keep it available for owner upload into ChatGPT.

Do not claim independent code approval until I have inspected it.

## Priority 2 — Fix WI-D16b

A retry containing changed muscle or equipment metadata must not silently reuse a previous save as though the payload were identical.

Include these fields in the appropriate semantic comparison, respecting the existing behavior for reused library exercises.

Return a conflict when a material change would otherwise be silently discarded.

Add concurrency and retry regression tests.

## Priority 3 — BUG-01: Nutrition scanning

This remains unresolved.

Use the owner's original Real Good Foods photograph as a mandatory regression fixture.

Verify the latest development build, not only port 3400.

Determine:
- Whether the genuine nutrition label is detected.
- Which printed values are extracted correctly.
- Which values are unreadable.
- Whether the UI accurately explains incomplete extraction.

Do not claim extraction accuracy is fixed based on successful label detection.

NUT-H1 is recommended for owner approval as a conservative safety behavior. Owner acceptance has not been granted.

## Priority 4 — MEAL-AI-01

The same packaging photograph produced the incorrect identification "pad thai".

Investigate the actual model pipeline.

Packaging without visible prepared food must not generate an unsupported dish name.

Add real-image browser regression testing and verify unknown/unsupported handling.

Do not use mocked model results as evidence of real identification accuracy.

## Priority 5 — BUG-02

Retain the reported demo-food exclusions.

Verify:
- No seeded demo records in normal food search.
- Genuine custom foods remain searchable.
- Existing diary entries remain unchanged.
- Barcode and Recent workflows behave correctly.

## Priority 6 — Testing integrity

Investigate the intermittent WebKit prefetch failure. Passing on retry does not establish that a flaky test is fixed.

Preserve the original failing evidence.

## Restrictions

No paid AI trial has been approved.

No additional OCR dependencies, migrations, merges, deployment, or production changes without owner authorization.

ChatGPT does not write application code. Claude remains the sole implementer.

## Deliverables

Print the full report in the terminal and save it in the project's QA documentation.

Include:
- Actual Git diff location
- Root causes
- Files changed
- Real browser screenshots
- Passing and failing tests
- Remaining known defects
- Exact build and server version tested
- Confirmation that protected data remains unchanged

Do not mark OWNER ACCEPTED.

Overall release status: NOT READY.
````

**Verdicts as given:**
- CR-0007: **CHANGES REQUESTED — NOT ACCEPTED**.
- Overall release status: **NOT READY**.
- NUT-H1: recommended for the owner's approval; not granted.

Claude Code's response is in `docs/qa-evidence/CR-0008/REVIEW_RESPONSE.md` and the terminal report that follows it.

---

## Review 4 (GR-0008), relayed by the owner on 2026-11-10 (answers CR-0008, read-check C605998A3450)

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT REVIEW GR-0008

Reference: CR-0008
Read-check: C605998A3450

STATUS: CONDITIONAL PASS — CODE APPROVAL WITHHELD

Your reported fixes demonstrate progress.

WI-D16b, multi-sheet import, workout OCR, food-search exclusions, and packaging recognition appear to pass their reported regression checks.

However, the actual 60-file Git patch has not yet been received or independently inspected.

## Required next steps

1. Preserve both patch files and all evidence. Do not commit, merge, or deploy.

2. BUG-01: Correct misleading UI wording. A nutrient visibly printed on the photograph but missed by OCR must be described as unreadable, not absent from the image.

3. Keep nutrition extraction accuracy explicitly marked UNRESOLVED. Detecting a label does not establish accurate nutrient extraction.

4. MEAL-AI-01: Expand negative-image testing to include unrelated objects, menus, grocery packaging, food labels, and ambiguous images. Confirm that packaging suppression does not incorrectly reject genuine meals.

5. Do not describe the meal model as generally accurate based on 23/35 top-one results.

6. Preserve all currently passing workout-import and food-search behavior.

7. Keep NUT-H1 pending owner acceptance. Do not conduct paid AI trials without owner authorization.

8. Make the actual uncommitted patch available for independent ChatGPT code review. No additional implementation summary can substitute for the patch.

9. Print complete findings in the terminal and save them in project QA documentation.

FINAL STATUS:
- Workout import: CODE REVIEW PENDING
- BUG-02: CODE REVIEW PENDING
- MEAL-AI-01: IMPROVED, RELEASE ACCEPTANCE PENDING
- BUG-01 detection: REPORTED FIXED
- BUG-01 accuracy: FAILED
- Overall release: NOT ACCEPTED

OWNER ACCEPTED remains exclusively the owner's decision.
````

**Verdicts as given:**
- **CONDITIONAL PASS — CODE APPROVAL WITHHELD.**
- Workout import: CODE REVIEW PENDING.
- BUG-02: CODE REVIEW PENDING.
- MEAL-AI-01: IMPROVED, RELEASE ACCEPTANCE PENDING.
- BUG-01 detection: REPORTED FIXED.
- BUG-01 accuracy: **FAILED**.
- Overall release: **NOT ACCEPTED**.

Claude Code's response is in `docs/qa-evidence/CR-0009/REVIEW_RESPONSE.md` and the terminal report that follows it.

---

## Review 5 (GR-0009), relayed by the owner on 2026-11-10 (answers CR-0009)

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT TECHNICAL REVIEW — GR-0009

Reference: CR-0009

DECISION: IMPLEMENT EXPERIMENTAL IMPROVEMENTS. RELEASE NOT ACCEPTED.

## 1. Meal recognition

Proceed with implementing the measured container-meal and broader non-food classification options in the development branch.

Preserve the original meal-ranking implementation unless changes are separately justified.

Do not hardcode exclusions for individual photographs.

The change must distinguish:

- Prepared meals
- Meals inside containers
- Sealed product packaging
- Nutrition labels and barcodes
- Menus and printed food photographs
- Unrelated objects and scenes
- Ambiguous or unrecognizable images

A genuine meal in a lunch box must not be rejected simply because a container is present.

A package showing a picture of food must not be treated as a photograph of an actual prepared meal.

## 2. Remaining hallucination failures

MEAL-AI-03 remains open.

The proposed variant still misidentifies objects as dishes, including a soda can, wrappers, a printed photograph, and a plant.

Investigate a reliable abstention mechanism that can return "Unable to identify a meal" when evidence is insufficient.

Evaluate image classification and identification separately.

Do not assume that the highest-ranking dish is correct.

Do not create unsupported nutrition estimates or silently save an AI suggestion.

## 3. Independent validation

Build a new evaluation dataset with at least:

- 100 genuine meal photographs, including meals in containers
- 100 negative photographs spanning packaging, labels, menus, unrelated objects and ambiguous scenes

Track separate results for:
- False meal detections
- Genuine meals incorrectly rejected
- Correct dish identification
- Incorrect dish identification
- Unknown/abstained results

Preserve the original held-out results.

Do not repeatedly tune against the new held-out dataset and continue calling it independent.

Report per-category failures and include examples.

## 4. BUG-01

Rebuild the latest development version on the isolated test server.

Verify that the original Real Good Foods photograph:

- Is accepted as a nutrition label
- Shows "Couldn't read" for values OCR failed to extract
- Allows manual completion
- Saves the manually verified values correctly

Continue reporting nutrition extraction accuracy as unresolved.

No paid reader trial or new dependency is authorized.

## 5. Temporary test files

Archive the useful test results and methodology.

Confirm that zz-neg.test.ts and zz-neg2.test.ts are temporary files created solely for this investigation.

Remove only those confirmed temporary files after preserving their evidence. Do not perform broad or recursive deletion.

Ensure the normal test suite runs cleanly afterward.

## 6. Code review and reporting

Preserve all previous patches.

Generate an updated complete patch relative to 939800f, including the latest changes.

Print the complete results in the terminal and save them in the project's QA documentation.

Keep application changes uncommitted.

No merge, deployment, migration, paid AI request or owner acceptance.

ChatGPT performs architecture, QA, code review and acceptance recommendations. Claude remains the sole application code implementer.

FINAL STATUS:
- MEAL-AI-01: IMPROVED, NOT ACCEPTED
- MEAL-AI-02: EXPERIMENTAL FIX AUTHORIZED
- MEAL-AI-03: UNRESOLVED
- BUG-01 DETECTION: REPORTED FIXED
- BUG-01 EXTRACTION ACCURACY: UNRESOLVED
- BUG-02: CODE REVIEW PENDING
- OVERALL RELEASE: NOT READY
````

**Verdicts as given:**
- MEAL-AI-01: IMPROVED, NOT ACCEPTED.
- MEAL-AI-02: EXPERIMENTAL FIX AUTHORIZED.
- MEAL-AI-03: UNRESOLVED.
- BUG-01 detection: REPORTED FIXED.
- BUG-01 extraction accuracy: UNRESOLVED.
- BUG-02: CODE REVIEW PENDING.
- Overall release: **NOT READY**.

Claude Code's response is in `docs/qa-evidence/CR-0010/REVIEW_RESPONSE.md` and the terminal report that follows it.

---

## Review 6 (GR-0010), relayed by the owner on 2026-11-10 (answers CR-0010, read-check 03D1336A5FEC)

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT TECHNICAL REVIEW — GR-0010

Reference: CR-0010
Read-check: 03D1336A5FEC

DECISION: CHANGES REQUIRED — NO RELEASE APPROVAL

## 1. Preserve implemented improvements

Keep the workout import fixes, food-search corrections, conservative nutrition validation, and experimental meal classification changes.

Do not merge, deploy, or mark them owner-accepted.

## 2. Reconcile the independent evaluation

The reported V3 dataset contains 282 photos.

However:
- 105 genuine meals + 148 non-meals = 253.
- Explain the remaining 29 photographs.
- Of 105 genuine meals, 73 were named, 22 abstained, and 1 rejected.
- Explain the remaining 9 outcomes.

Produce a mutually exclusive, collectively exhaustive outcome table.

Distinguish:
- Meal classification
- Dish naming
- Abstention
- False rejection
- False positive
- Correct identification

Do not combine classification recall with usable dish-identification accuracy.

Recalculate all relevant metrics with explicit denominators.

## 3. MEAL-AI-03 remains a release blocker

The model incorrectly names 24 of 73 dishes.

Some errors have high model confidence, so a simple confidence threshold cannot reliably solve the problem.

Investigate the existing model's limitations and provide an evidence-based architecture recommendation.

Evaluate two product options:

A. Keep dish naming as explicitly experimental suggestions requiring user confirmation.

B. Disable automatic dish naming while retaining photo classification, manual food selection, and other functioning features.

Do not implement a new paid reader, paid-model trial, or additional dependency without owner approval.

Do not invent nutrition values.

## 4. BUG-01 nutrition extraction

Continue treating nutrition accuracy as unresolved.

The original photograph must:
- Pass label detection.
- Show "Couldn't read" for unreadable values.
- Never imply unreadable text is absent from the image.
- Support manual completion.
- Preserve manually verified values after saving and reloading.

Preserve the 2/7 accuracy measurement.

Do not describe the OCR problem as fixed.

## 5. NUT-H1

Retain the stricter autofill implementation.

My recommendation is to approve the safety principle: contradictory or unsupported values must remain empty rather than being automatically filled.

This recommendation is not owner acceptance.

## 6. Mandatory code review

Preserve the complete 63-file patch:

uncommitted-changes-vs-939800f.patch

Expected SHA-256:
f69dddbee988e4c53b2675ae17bc3822de3a857f599c713a880ffd60e31bd156

The owner will upload it into ChatGPT.

No independent code approval is possible until that actual patch is inspected.

## 7. Reporting

Print the complete findings in the terminal and save the same report in project QA documentation.

Do not produce another claim of final approval based only on passing tests.

Claude writes application code.

ChatGPT handles architecture, project management, QA and code review.

STATUS:
- Workout import: CODE REVIEW PENDING
- BUG-02: CODE REVIEW PENDING
- BUG-01 detection: REPORTED FIXED
- BUG-01 extraction: UNRESOLVED
- MEAL-AI-03: UNRESOLVED
- OVERALL RELEASE: NOT READY
````

**Verdicts as given:**
- **CHANGES REQUIRED — NO RELEASE APPROVAL.**
- Workout import: CODE REVIEW PENDING.
- BUG-02: CODE REVIEW PENDING.
- BUG-01 detection: REPORTED FIXED.
- BUG-01 extraction: UNRESOLVED.
- MEAL-AI-03: UNRESOLVED.
- Overall release: NOT READY.
- NUT-H1: ChatGPT recommends approving the safety principle; this is not owner acceptance.

Claude Code's response is in `docs/qa-evidence/CR-0011/REVIEW_RESPONSE.md` and the terminal report that follows it.


## Review 7 (GR-0011), relayed by the owner on 2026-11-10 (answers CR-0011, read-check 87503E34ED09)

Relayed in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CHATGPT DIRECTIVE — GR-0011
## IMPLEMENT REAL FIXES. STOP REPEATING UNSOLVED ANALYSIS.

Reference: CR-0011
Read-check: 87503E34ED09

**STATUS: REJECTED AS A COMPLETED FIX.**

The analysis is acknowledged. The application remains below acceptable quality.

You are the sole application developer. ChatGPT is the project manager, architect, technical reviewer and QA lead.

The owner expects functioning software, not another round of reports explaining why it doesn't work.

### 1. CHANGE YOUR EXECUTION APPROACH

Stop treating these activities as completion:

- Running tests that reproduce already-known failures.
- Adjusting confidence thresholds without improving actual identification.
- Adding warnings while the underlying feature remains inaccurate.
- Passing tests based on mocked AI responses.
- Disabling malfunctioning features and presenting that as a successful fix.
- Reporting improvements on a few selected images without independent validation.
- Requesting repeated decisions when the next safe engineering step is already clear.

Instead:

1. Investigate the actual root cause.
2. Identify technically viable solutions.
3. Implement the best solution permitted by existing project constraints.
4. Test against real examples.
5. Measure improvement.
6. Correct failures and regressions.
7. Stop only when acceptance criteria pass or a genuine authorization/technical blocker is documented.

Do not assume success.

### 2. PRIORITY 1 — NUTRITION LABEL SCANNER

BUG-01 remains a critical failure.

Current accuracy: 1/174 reference values across 21 real packaging photos.

This is not an acceptable OCR capability.

Required engineering work:

- Inspect preprocessing, orientation, cropping, OCR configuration, text recognition, parser and validation separately.
- Identify which stage loses each reference value.
- Evaluate meaningful improvements to the current reader.
- Investigate better free/local OCR approaches, including label-region detection and suitable recognition engines.
- Reuse existing dependencies and capabilities where possible.
- Implement improvements with evidence that they materially increase real-world accuracy.
- Preserve exact printed units and nutrient values.
- Never invent or approximate missing nutrition values.

The owner's original Real Good Foods photograph is a mandatory regression case.

Expected printed values:
- Serving size: 112 g
- Servings per container: 5
- Calories: 170
- Protein: 23 g
- Carbohydrates: 5 g
- Fat: 6 g
- Fiber: 1 g
- Sodium: 310 mg, although sodium storage remains outside approved schema scope.

Do not hardcode these values.

Use them only for verification against OCR output.

If reliable extraction demonstrably requires a different dependency, model download, paid reader or migration, produce a concrete comparison with performance evidence, licensing, cost, privacy effects and required owner approval. Do not implement unapproved changes.

### 3. PRIORITY 2 — MEAL IMAGE IDENTIFICATION

MEAL-AI-03 and MEAL-AI-04 remain release blockers.

Current dish accuracy: 49/73 correct named dishes.

The current model produces confident wrong answers.

Required engineering work:

- Investigate alternatives to the existing CLIP zero-shot dish-ranking architecture.
- Evaluate whether a better model or recognition approach can solve the measured failures.
- Distinguish prepared food, packaging, labels, printed food pictures and unrelated objects.
- Support mixed meals and dishes outside the model's current vocabulary.
- Prevent incorrect names from automatically steering food search.
- Preserve manual food selection and verified database nutrition.

Do not keep stacking arbitrary prompt choices or thresholds when the underlying model cannot solve the problem.

Do not automatically disable the entire feature or claim that disabling it fixes recognition. Feature retirement requires a separate owner decision.

### 4. TEST USING REAL APPLICATION BEHAVIOR

Every correction must be tested in the actual browser.

Required workflow:

1. Start the latest development build against an isolated test database.
2. Upload genuine example photographs.
3. Run the real OCR or local model.
4. Inspect the actual output.
5. Verify the displayed result.
6. Complete the user workflow.
7. Capture screenshots and logs.
8. Verify saved data where applicable.
9. Rerun relevant regression tests.

Do not substitute unit-test success for real UI correctness.

Maintain separate development and untouched evaluation datasets.

Report accuracy using explicit denominators, including incorrect outputs, false positives, false negatives and abstentions.

Set acceptance criteria before evaluating a new held-out dataset. Do not tune on that dataset and still call it independent.

### 5. PRESERVE THE WORKING FEATURES

Do not break:

- Workout importing
- Workout scheduling
- Exercise matching
- Existing workout history
- USDA food search
- Open Food Facts search
- Barcode lookup
- Manual food entry
- Historical nutrition records

Complete the outstanding independent code-review evidence for the workout and food-search fixes.

Do not modify protected data or the existing application on port 3400 without authorization.

### 6. NO MORE ANALYSIS-ONLY CYCLES WITHOUT A BLOCKER

The next development report must identify:

- The exact root causes investigated
- Actual implementation changes
- What measurably improved
- What still fails
- Real browser test results
- Regression test results
- Exact code diff
- Remaining genuine blockers

An analysis-only response is justified only when implementation is blocked by a specific technical constraint or required owner authorization. Name the blocker and provide the evidence.

Do not invent progress to satisfy this requirement.

### 7. ENGINEERING AND APPROVAL BOUNDARIES

Follow CLAUDE.md and DEVELOPMENT_WORKFLOW.md.

No unapproved:
- Paid AI calls
- New dependencies or model downloads
- Database migrations
- Production deployment
- Git merge
- Changes to protected user data

NUT-H1 remains pending owner acceptance.

Keep all changes uncommitted pending review.

### 8. COMMUNICATION

Print the COMPLETE report in the Claude terminal.

Save the same report, test evidence and updated bug tracker in the project documentation.

Include a COPY TO CHATGPT section.

Do not claim completion because automated tests pass.

**The next milestone is demonstrated improvement in the actual application, not another explanation of existing failures.**

ChatGPT will independently review the resulting code and evidence.

OWNER ACCEPTED remains the owner's decision.
````

Claude Code's response is in `docs/qa-evidence/CR-0012/REVIEW_RESPONSE.md` and the terminal report that follows it.


## Review 8 (architecture directive FOOD V2.6.1), relayed by the owner on 2026-11-10 (answers CR-0012, read-check 157C0EE2E55F)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
ARCHITECTURE DIRECTIVE — FOOD V2.6.1

FitWorkoutFoodTracker

Status: APPROVED FOR IMPLEMENTATION, NOT FOR DEPLOYMENT

You are implementing Food Architecture V2.6.1.

This replaces the existing food-data architecture as our target design. It does NOT authorize a complete application rewrite, database migration execution, paid AI usage, or production deployment.

Act as Principal Software Architect, Staff Backend Engineer, Database Architect, Security Engineer and QA Lead.

1. Read and preserve the current work

Work in:
C:\Users\Aseel\Desktop\FitWorkoutFoodTracker-ux2

Branch: feature/owner-fixes.

Review CR-0012 and all existing uncommitted changes before editing.

Preserve:

* BUG-01 improvements.
* BUG-02 fixes.
* Meal-photo no-steering behavior.
* Workout-import improvements.
* Existing USDA and Open Food Facts integrations.
* Existing food-entry snapshots and idempotency protection.
* All user and demo records.
* Existing QA evidence and historical reports.

Do not discard changes, reset the branch, bypass file-access hooks, or blindly merge the newer GitHub branch.

2. Architecture announcement

Food Architecture V2.6.1 is now the selected target.

Required processing flow:

INPUT
Manual search / Barcode / Label image / PDF / Meal photograph
↓
INPUT VALIDATION
↓
EXTRACTION AND CANDIDATE GENERATION
↓
UNIFIED FOOD RESOLVER
↓
LOCAL INDEXED FOOD CATALOG
↔ USDA FoodData Central
↔ Open Food Facts
↓
NORMALIZATION + PROVENANCE + VALIDATION
↓
IMMUTABLE FOOD REVISION
↓
VERSIONED NUTRITION PROFILES AND SERVINGS
↓
USER REVIEW OF FOOD AND QUANTITY
↓
TRANSACTIONAL DIARY WRITE
↓
FOOD ENTRY SNAPSHOT + DURABLE LOG RECEIPT
↓
DIARY / HISTORY / PROGRESS

This architecture must integrate into the existing Next.js, TypeScript, Prisma and PostgreSQL application.

Do not introduce microservices or a separate database merely to implement this design.

3. Required architectural changes

A. Unified Food Resolver

Create a single backend resolution interface used by search, barcode lookup, label extraction and meal suggestions.

Return typed food candidates with source, identity, nutrition basis, provenance, freshness and missing fields.

OCR and AI outputs must be treated as untrusted suggestions.

B. Local Food Catalog

Implement indexed lookup of existing trusted USDA, Open Food Facts and user-owned custom foods.

Reuse valid cached records and reduce unnecessary provider calls.

Preserve existing provider rate limits, error handling and circuit breakers.

Do not silently substitute stale or untrusted records.

Distinguish provider authenticity from data freshness and nutritional accuracy.

C. Immutable Food Revisions

Design FoodRevision so external source refreshes create a new revision when meaningful data changes.

Preserve previous revisions.

Bind each nutrition profile and serving definition to its exact revision.

A food entry must never silently use a changed serving amount or updated nutrient values from another revision.

D. Nutrition Profiles

Explicitly support:

* Per 100 g
* Per 100 ml
* Per serving

Preserve source units and original values.

Do not invent mass, density or missing nutrients.

If a source reports per-serving nutrition without a reliable gram/ml equivalent, retain the per-serving basis rather than fabricating per-100 values.

Use deterministic arithmetic and controlled rounding.

E. Barcode Resolution

Validate standard GTIN check digits server-side.

Preserve separately validated user-defined custom barcode handling.

Check trusted local matches before requesting external records.

Handle multiple conflicting candidates explicitly.

Never silently choose the wrong food.

F. Durable Logging

Extend the existing create-entry idempotency mechanism instead of duplicating it.

Design persistent LogReceipt records with request fingerprints and an atomic connection to the food-entry write.

Retries of identical requests must not create duplicates.

Retries with changed payloads must produce a conflict, not overwrite prior values.

Add optimistic edit-version checks to prevent stale clients from overwriting newer edits.

Preserve immutable historical nutrient snapshots.

G. Image Integration

Integrate existing nutrition-label and meal-photo readers through the unified candidate contract.

Never put raw OCR noise into user-visible food fields.

Never automatically choose a food based only on an uncertain meal photograph.

Never fabricate calories or nutrients.

The user must confirm the exact food, serving and quantity before saving.

V2.6.1 does not itself improve Tesseract or CLIP accuracy. Keep recognition interchangeable so stronger readers can be introduced later.

4. Begin implementation immediately

Execute in stages:

STAGE 1 — SAFE CODE CHANGES

Implement:

* Shared resolver interfaces.
* Canonical candidate and provenance types.
* Nutrition-basis validation and conversions.
* Server-side GTIN validation.
* Local catalog resolution improvements.
* Revision-aware contracts.
* Deterministic calculations.
* Focused unit and integration tests that do not require schema mutation.

Do actual coding, not just another architecture report.

STAGE 2 — PREPARE DATABASE CHANGES

Prepare an additive Prisma migration design for:

* FoodRevision.
* Version-bound nutrition and serving profiles.
* Durable LogReceipt.
* FoodEntry revision references and edit versions.
* Required search indexes.

Reuse existing tables and fields wherever appropriate.

Preserve all existing Food, FoodServing and FoodEntry IDs, historical entries, and data.

Produce a compatibility and rollback plan.

Do not apply the migration to any database until the owner explicitly authorizes it.

STAGE 3 — WIRE EXISTING WORKFLOWS

Implement code paths behind feature flags where necessary.

Keep the legacy persistence path functioning until the new schema is approved and available.

Do not claim runtime verification for new schema-dependent behavior before it has been tested.

5. Mandatory test scenarios

Test:

1. Provider refresh changes a serving amount.
2. User logs from an older food revision.
3. Source reports only per-serving nutrition.
4. Two users log the same external food concurrently.
5. Same save request is retried multiple times.
6. Same idempotency key is reused with different values.
7. Older browser tab attempts a conflicting edit.
8. Barcode has an invalid check digit.
9. Local and external barcode candidates disagree.
10. USDA or Open Food Facts becomes unavailable.
11. Cached record is stale or has an untrusted origin.
12. Food is deleted after a successful log.
13. OCR produces incomplete or incorrect candidate fields.
14. Meal model suggests the wrong dish.
15. Existing history remains numerically unchanged.

Use focused tests and a dedicated disposable environment. Do not modify protected databases.

6. CR-0012 review decision

BUG-01 remains unresolved.

38/217 correct values on held-out label photos is insufficient for reliable autofill.

MEAL-AI-04 no-steering behavior should be preserved.

MEAL-AI-03 recognition remains unresolved.

Do not spend another cycle tuning the same OCR settings without new evidence.

Prepare a separate recognition-engine evaluation plan covering PaddleOCR and the existing paid reader. Do not download models, install new dependencies, or send photographs to a provider without explicit approval.

7. Required evidence

Create:

docs/architecture/FOOD_ARCHITECTURE_V2.6.1.md
docs/architecture/FOOD_V2.6.1_IMPLEMENTATION.md
docs/architecture/FOOD_V2.6.1_MIGRATION_PLAN.md

Update existing project status, decision records, bug tracker and QA evidence without overwriting historical entries.

For each implemented component, report:

* Actual files changed.
* Test results.
* Existing behavior preserved.
* Remaining architectural gaps.
* Schema dependencies.
* Explicit approval requirements.

8. Execution restrictions

No changes to personal or demo data.
No unauthorized migrations.
No new dependencies or model downloads without approval.
No paid API usage without approval.
No production deployment.
No merge to main.
No claim of completion without execution evidence.

Keep all application changes uncommitted pending independent review.

9. Final expected result

Complete all safe Stage 1 implementation work.

Prepare Stage 2 without executing schema changes.

Implement all schema-independent Stage 3 improvements possible.

Stop at the first operation that actually requires a prohibited approval, without discarding completed work.

Report:

* What was implemented.
* What was tested.
* What still requires a migration.
* What remains blocked by recognition quality.
* Whether V2.6.1 is ready for independent code review.

Do not return only an implementation plan.

START IMPLEMENTING V2.6.1 NOW.
````

Claude Code's response is in `docs/qa-evidence/CR-0013/REVIEW_RESPONSE.md` and the terminal report that follows it.

## Review 9 (CR-0014: FOOD V2.6.1 FIX AND FINISH), relayed by the owner on 2026-11-10 (answers CR-0013, read-check 61F52CFEB989)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
CR-0014 — FOOD V2.6.1 FIX AND FINISH

Priority: Barcode + Manual Search

Decision: Narrow the release scope. Preserve the architecture.

Claude, act as Principal Architect, Senior Backend Engineer, Frontend Lead, QA Lead and Product Owner.

We reviewed CR-0013.

VERDICT: CHANGES REQUESTED FOR RELEASE.
The schema-independent architecture is promising. Stop expanding it and finish the two user-facing features.

Do not restart or discard your work.

WORKTREE:
FitWorkoutFoodTracker-ux2
Branch: feature/owner-fixes

THE ONLY TWO FOOD LOOKUP METHODS FOR THIS RELEASE

1. Barcode scanning and lookup.
2. Manual food search.

Everything must work from lookup through successful diary logging.

Nutrition-label OCR, meal-photo identification and food PDF import are deferred. Preserve their existing code, but do not spend time improving them.

TASK 1 — FINISH BARCODE LOOKUP

Fix FOOD-261-5: replace invalid synthetic test barcodes with mathematically valid GTIN fixtures. Preserve legitimate custom barcode behavior.

Finish and verify:

* Camera barcode scanning.
* Manual barcode entry.
* GTIN check-digit validation.
* UPC-A, UPC-E and EAN-13 handling.
* Correct product identification.
* Product names, brands, nutrition and serving options.
* Custom food barcode matching.
* Local and external provider conflicts.
* Unknown barcodes.
* Provider outages.
* Duplicate scans.
* Saving exactly one diary entry.

Activate FOOD_RESOLVER_V2 only in the isolated QA environment after fixing its fixtures and regressions.

Test the entire user interface with the flag enabled. The flag-off tests do not establish that the new barcode workflow works.

Do not activate the flag in production or on the protected localhost:3400 instance.

TASK 2 — FINISH MANUAL FOOD SEARCH

Verify the entire existing search implementation before deciding what to change.

The user must be able to:

1. Open Food.
2. Type a food name.
3. See accurate results from USDA, Open Food Facts and their own foods.
4. Select the correct food.
5. Review nutritional information.
6. Choose a serving or enter grams/ml.
7. Confirm the quantity.
8. Save to the diary.
9. Reload and see exactly the same nutrition values.
10. Edit or delete the entry successfully.

Ensure manual search follows the relevant V2.6.1 safeguards without introducing unnecessary complexity.

Do not force every manual-search request through an additional resolver layer if the existing implementation already provides the required correctness.

Test common foods, packaged foods, multiple-word searches, incomplete nutrition records, empty results, source failures and misspellings.

Keep seeded demo products out of normal search results. Preserve existing demo history.

TASK 3 — FIX THE REMAINING CORE DEFECTS

Address:

* FOOD-261-5: invalid barcode fixtures.
* The barcode “Choose” screen not fully browser-tested.
* serving_removed not reloading the affected food in place.
* Stale food data being presented without a clear warning.
* Potential mismatches between selected servings and saved amounts.
* Duplicate logging or incorrect retries.
* Incorrect serving and nutrient conversions.
* Race conditions in food selection and diary edits.

Review the existing timestamp-based edit protection for correctness under concurrent updates.

Fix confirmed defects, not hypothetical problems.

TASK 4 — KEEP V2.6.1 SIMPLE

Preserve:

* Canonical food identities.
* Provider provenance.
* Revision fingerprints.
* Food-change detection.
* Existing diary nutrition snapshots.
* Idempotent logging.
* Optimistic edit protection.
* Validated units and serving quantities.
* User isolation.

POSTPONE:

* FoodRevision database migration.
* RevisionServing migration.
* LogReceipt migration.
* Per-serving-only persistence expansion.
* pg_trgm unless search performance demonstrably requires it.
* New OCR engines.
* New AI models.
* New commercial food databases.

Preserve migration drafts for later.

Do not execute any database migrations.

TASK 5 — REAL END-TO-END ACCEPTANCE TESTING

Test the latest build, not older candidate code.

Use a disposable, explicitly marked test database and real provider endpoints.

BARCODE:

* At least 10 known real products, where provider records are available.
* Invalid check digits.
* Unknown products.
* Custom food barcodes.
* UPC-A / EAN-13 equivalence and UPC-E expansion.
* Duplicate scan attempts.
* Full barcode-to-diary workflow.

MANUAL SEARCH:

* At least 20 representative searches.
* Generic foods and branded products.
* Search result relevance and identities.
* Actual serving quantities.
* Correct nutrition and arithmetic.
* Diary create, edit, delete and persistence.
* Missing nutrients and provider failures.

Compare retrieved product identity and nutritional values with the original provider data independently of the app’s normalized response.

Test desktop and mobile layouts.

Test actual camera scanning on a physical phone if such a device is accessible. Otherwise mark physical-camera verification BLOCKED, not PASS.

Use real-browser automation for all other UI journeys.

TEST STANDARDS:

* 100% pass on executed critical acceptance cases.
* Zero silent product substitutions.
* Zero incorrect nutrition or serving arithmetic.
* Zero duplicate logs.
* Zero unauthorized cross-user access.
* No hidden or weakened tests.
* No claims that unknown barcodes must exist in the databases.

If a critical case fails, fix it and rerun the affected cases.

If a required test is inaccessible, record BLOCKED and explain the release consequence.

TASK 6 — USER EXPERIENCE

Keep the food interface simple.

The main food entry screen must prioritize:

1. Scan Barcode
2. Search Food

Make source identity, serving and nutrition readable.

Do not show internal OCR diagnostics, unnecessary architecture terminology or experimental AI suggestions.

A user must clearly understand what they are logging.

Preserve deferred feature code without letting it interfere with the core food experience.

TASK 7 — DELIVERY

Implement safe fixes now. Do not return another architecture-only proposal.

Create:
docs/qa-evidence/CR-0014/REVIEW_RESPONSE.md
docs/qa-evidence/CR-0014/FOOD_ACCEPTANCE_MATRIX.md

Include:

* Every defect fixed.
* Exact files changed.
* Real provider comparisons.
* Barcode and manual-search test outcomes.
* Browser screenshots.
* Test database cleanup.
* Outstanding blockers.
* A patch against CR-0013 suitable for independent review.

Update existing project documentation and communication history append-only.

Do not modify protected data.
Do not introduce paid services.
Do not install new dependencies without approval.
Do not commit or merge application changes.
Do not deploy.

FINAL VERDICT MUST BE ONE OF:
PASS — core food acceptance requirements verified.
FAIL — one or more required tests failed.
BLOCKED — required testing cannot be completed.

Report the result without claiming owner acceptance.

Start fixing and testing now.
````

Claude Code's response is in `docs/qa-evidence/CR-0014/REVIEW_RESPONSE.md`, with the acceptance results in `docs/qa-evidence/CR-0014/FOOD_ACCEPTANCE_MATRIX.md`, and the terminal report that follows them.

## Review 10 (CR-0015: DATABASE-FIRST FOOD LOOKUP), relayed by the owner on 2026-11-10 (answers CR-0014, read-check CCB73E749960)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
CR-0015 — DATABASE-FIRST FOOD LOOKUP

FitWorkoutFoodTracker V2.6.1

Implementation and Performance Verification

Claude, continue from CR-0014.

Act as Principal Architect, Senior Backend Engineer, Database Performance Engineer, QA Lead and Security Reviewer.

DECISION:
The two core food features are barcode scanning and manual search.

CR-0014 reports 75 passing browser tests and correct real-provider comparisons. Preserve these results.

Our next priority is reducing unnecessary USDA and Open Food Facts API calls.

Do not restart the architecture, introduce new features or redo completed work.

WORKTREE:
FitWorkoutFoodTracker-ux2
Branch: feature/owner-fixes

1. DATABASE FIRST

Implement this lookup order where appropriate:

1. User-owned custom foods.
2. Trusted, fresh PostgreSQL food records.
3. Valid, fresh search-response cache.
4. USDA or Open Food Facts only when needed.

BARCODES:

* Check the user’s foods first.
* Check trusted local records by canonical GTIN.
* Return a fresh exact match without a provider request.
* Preserve UPC-A, UPC-E and EAN-13 equivalence.
* Never automatically choose between conflicting products.
* Respect product revisions and nutrition accuracy.
* Unknown products should reach the provider unless covered by a valid, short-lived negative cache.

MANUAL SEARCH:

* Search user-owned foods and indexed local catalog records.
* Reuse fresh cached search responses.
* Contact providers when local coverage is insufficient or records need refreshing.
* Do not assume that a few local matches represent the entire food catalog.
* Preserve relevant USDA and Open Food Facts discovery results.
* Maintain source attribution, correct ranking and user isolation.
* Keep incomplete nutrition fields null, never zero.

2. CACHE DESIGN

Distinguish:

A. PostgreSQL food details

* Persistent normalized records.
* Provider identity and source.
* Fetch timestamp.
* Nutrition and servings.
* Revision and trust metadata.

B. Search-result cache

* Normalized query and selected source.
* Freshness and expiry.
* Bounded size.
* Correct invalidation.
* No accidental cross-user exposure.

Use the existing cache infrastructure wherever practical.

Do not introduce Redis or another infrastructure dependency.

Respect Open Food Facts licensing obligations.

3. PREVENT DUPLICATE API REQUESTS

Implement or reuse single-flight behavior.

When multiple users request the same uncached public barcode or search simultaneously, prevent redundant provider requests where technically possible.

Do not share private custom-food results across users.

Preserve provider rate limits, circuit breakers and error handling.

4. STALE DATA AND FALLBACK

If a cached food is stale:

* Mark it clearly.
* Refresh when permitted.
* Never silently claim stale values are current.
* Never substitute an untrusted record.
* Never silently select between conflicting records.

Preserve the existing CR-0014 warnings and food_changed safeguards.

5. MEASURE ACTUAL API SAVINGS

Use an isolated QA environment.

Measure:

* Cold barcode lookup.
* Repeated identical barcode lookup.
* Repeated manual search.
* Database hit.
* Cache hit.
* Cache miss.
* TTL expiry.
* Concurrent identical requests.
* Server restart.
* Provider outage.
* Unknown barcode.
* Search result completeness.

Acceptance:

* Fresh exact barcode database hits make zero external requests.
* Repeated searches with valid complete cached results make zero additional external requests.
* Concurrent identical requests do not cause unnecessary duplicate calls within the supported deployment configuration.
* Missing results still reach the appropriate external provider.
* No incorrect product identification.
* No incorrect nutrition calculations.
* No history changes.

Report actual provider-request counts before and after each tested optimization.

6. REGRESSION TESTING

Run focused tests for changed functionality.

Verify:

* Barcode → product → serving → diary.
* Search → food → quantity → diary.
* Retry does not create duplicate entries.
* Same-serving edits retain correct grams.
* Changed food revisions are detected.
* Private foods remain private.
* Rate limits and outages remain correct.
* Feature flag ON and OFF behave as expected.

Reuse CR-0014 evidence rather than rerunning unrelated test suites.

Physical-phone camera testing remains BLOCKED until a real phone is available. Do not claim it passed.

7. LIMITS

No database migrations.
No paid services.
No new dependencies without approval.
No production changes.
No modifications to protected personal or demo data.
No merging or deploying.
Keep application changes uncommitted pending independent review.

Keep FOOD_RESOLVER_V2 enabled only in the isolated QA environment.

Do not work on nutrition-label OCR or meal-photo AI.

8. REPORT

Create:

docs/qa-evidence/CR-0015/REVIEW_RESPONSE.md
docs/qa-evidence/CR-0015/CACHE_PERFORMANCE_REPORT.md

Include:

* Confirmed problems and fixes.
* Exact files changed.
* Before/after API call counts.
* Database and cache hit rates.
* Query performance.
* Real-browser verification where behavior changed.
* All failures and blockers.
* Regression test results.
* Patch since CR-0014.

Update existing project records append-only.

Do not claim 100% success without evidence.

FINAL RESULT:
PASS / FAIL / BLOCKED.

Begin implementing the missing database-first behavior now.
````

Claude Code's response is in `docs/qa-evidence/CR-0015/REVIEW_RESPONSE.md`, with the measurements in `docs/qa-evidence/CR-0015/CACHE_PERFORMANCE_REPORT.md`, and the terminal report that follows them.

## Review 11 (physical-iPhone acceptance preparation, Tailscale Serve), relayed by the owner on 2026-11-10 (answers CR-0015, read-check 68C96AF32646)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
CR-0015 is complete. Prepare private physical-iPhone acceptance testing.

Use Tailscale Serve, not Funnel.

Set up an isolated HTTPS preview of the latest CR-0015 build, preferably on port 3410, with a disposable QA account and isolated test database.

Preserve localhost:3400 and the protected demo account.

Verify that authentication, cookies, CSRF/origin validation, camera permissions and barcode logging work through the Tailscale HTTPS hostname.

Check the actual server startup arguments. The previously published demo-server.cjs does not support the documented –origin option.

Do not migrate, commit, merge or deploy.

Provide the exact commands and private URL format for connecting my iPhone.

After setup, I will test real UPC-A, EAN-13 and UPC-E packages and the complete barcode-to-diary workflow.
````

Claude Code's response is in `docs/qa-evidence/PHONE-PREVIEW/README.md` and the terminal report that follows it.

## Review 12 (PHONE-2, iPhone login failure), relayed by the owner on 2026-11-10 (answers CR-0016, read-check 6210E33961F4)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
PHONE-2 — iPhone login failure

The real iPhone successfully connects over Tailscale HTTPS, but the QA account receives “Incorrect email or password.”

Account: qa-phone-202611102346@example.test

Verify that this account exists in fitdb_test_isolated and that its stored password hash matches the password in qa-test-accounts.local.md.

Check authentication logs, account status, and database configuration.

If necessary, safely reset only this disposable QA account’s password and update the git-ignored local credentials file.

Do not print or expose the password. Do not modify protected demo data, migrations, or localhost:3400.

Verify a successful login through the real Tailscale HTTPS address.
````

Claude Code's response is in `docs/qa-evidence/PHONE-PREVIEW/README.md` (section "PHONE-2") and the terminal report that follows it.

## Review 13 (CR-0018: REAL IPHONE USER FEEDBACK), relayed by the owner on 2026-11-10 (answers CR-0017, read-check AFB40DF6CD7C)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
CR-0018 — REAL IPHONE USER FEEDBACK

Principal Architect + Product Owner + UX Lead + QA Lead

Claude, we have real owner feedback from the iPhone version of FitWorkoutFoodTracker.

This is a defect-fixing and usability round, not an architecture expansion.

Worktree: FitWorkoutFoodTracker-ux2
Branch: feature/owner-fixes

Preserve all CR-0013 through CR-0017 work, including database-first caching, barcode reliability, HTTPS preview and existing history.

Audit existing functionality first. Implement only confirmed missing behavior.

PRIORITY 0 — FOOD NUTRITION ACCURACY

The owner photographed an ice-cream nutrition label.

Visible label values:

* 3 servings per container.
* Serving size: 2/3 cup (87 g).
* Calories: 100 per serving.
* Calories: 300 per container.

The app diary shows a Halo Top entry with:

* 3 × 1 serving.
* 85 g per serving.
* 270 kcal total.

FIRST: Verify the exact product identity, flavor, barcode and provider record. Do not assume the photographed container and logged database record are identical.

If they are the same product, investigate and fix the mismatch.

Acceptance:

* Correct serving amounts and calories.
* Proper source attribution.
* No guessed nutrition values.
* No silent changes to existing diary entries.
* User confirmation when provider and package disagree.

Verify that 3 × 87 g at 100 kcal per serving logs 300 kcal.

PRIORITY 1 — CREATE MY FOOD

Audit how custom foods are saved and logged.

The published implementation creates a private Food record and FoodServing records. Confirm this remains correct locally.

Improve the creation flow:

1. When selecting “Create my own” from an existing food, prepopulate all trustworthy available values.
2. Show serving size, measurement units, calories and macronutrients clearly.
3. Support nutrition-label values entered per serving.
4. Calculate per-100 g/ml normalization accurately.
5. Show a live preview for one serving and the entire container.
6. Clearly distinguish creating a reusable food from logging it to today’s diary.
7. Allow editing values before saving.
8. Never overwrite an original provider record.

For label photos, assess whether existing OCR can provide reliable suggestions.

Prefill only values supported by a trustworthy reading, mark unverified values for review, and leave uncertain fields empty. No automatic saving from OCR.

Do not install a new OCR model or purchase an AI service.

Test the supplied ice-cream example.

PRIORITY 2 — FOOD MEASUREMENT UNITS

Audit existing serving controls before adding anything.

Support clearly:

* Grams and ounces for weight.
* Milliliters and fluid ounces for volume.
* Product-specific servings.
* Cups, tablespoons, pieces and containers only when their actual amount is known.

Never convert grams to milliliters without a supported density.

Never invent a serving size.

Improve diary presentation so a user can distinguish:

* Number of servings.
* Size of each serving.
* Total quantity consumed.
* Calories per serving.
* Total calories consumed.

Preserve the nutrient snapshot and revision protections.

PRIORITY 3 — SWIPE TO EDIT OR DELETE FOOD

Implement a mobile interaction on each logged diary item.

Swipe left to reveal:

* Edit.
* Delete.

Reuse the existing editing and deletion APIs. Do not create duplicate backend functionality.

Requirements:

* Deletion requires confirmation.
* Swipe never deletes automatically.
* Tapping the food still opens its details.
* Provide accessible actions for users who cannot swipe.
* Prevent accidental activation while scrolling.
* Preserve existing concurrent-edit and idempotency protections.

Test on mobile Safari dimensions and desktop.

PRIORITY 4 — WORKOUT PDF AND IMAGE IMPORT

The owner uploaded a three-column workout program:

PUSH | PULL | FULL BODY

Each column contains exercises, sets and repetitions.

The current importer produces corrupted text and reports 17–30 lines it couldn’t understand. It combines exercise names from different columns and presents gibberish as possible exercises.

This is a confirmed user-facing failure.

Investigate the complete pipeline:

* PDF text extraction and reading order.
* Scanned PDF handling.
* Image OCR output.
* Table and column reconstruction.
* Exercise matching.
* Sets and repetitions extraction.
* Review-screen rendering.

Do not simply hide the broken output while leaving extraction broken.

Fix the underlying problem wherever practical.

Expected behavior:

1. Recognize independent workout columns or sections.
2. Preserve each exercise’s correct sets and repetitions.
3. Recognize exercise names without joining neighboring columns.
4. Keep Push, Pull and Full Body separate.
5. Handle timed exercises such as a 30-second plank.
6. Never fabricate unreadable values.
7. Never automatically save an unverified imported program.

Use positional PDF text information or existing OCR layout metadata when available rather than blindly concatenating text.

Provide a clean manual correction path for incomplete imports.

Use the original plan as a regression fixture when the owner supplies it to the local environment. The screenshots are available in the ChatGPT review, but do not assume those files are accessible in your Windows worktree.

PRIORITY 5 — REMOVE OCR JUNK FROM THE REVIEW UI

Do not show long lists of corrupted text with “Add as an exercise” beside every fragment.

Default presentation:

* Recognized workouts.
* Recognized exercises.
* Sets and repetitions.
* Items requiring correction.

Hide unreadable OCR fragments from the ordinary review.

Offer a collapsible technical details section for troubleshooting, without recommending garbage text as an exercise.

Never silently turn an unreadable fragment into an actual exercise.

If extraction is too poor, explain that the plan couldn’t be read reliably and provide manual entry instead.

PRIORITY 6 — FULL-SCREEN BARCODE CAMERA

Redesign the iPhone barcode scanner for a full-screen camera experience.

Requirements:

* Camera uses the available mobile viewport.
* Clear scanning guide.
* Close control.
* Camera permission and failure states.
* Manual barcode entry fallback.
* Correct safe-area handling around the notch and Home indicator.
* No obscured camera preview.
* Reuse the proven CR-0014 barcode-reading logic.

Do not redesign or replace the barcode resolver.

Verify actual iPhone operation separately; browser simulation is not physical-device acceptance.

PRIORITY 7 — CALORIE CALCULATOR

The owner asked why the calorie-needs calculator is missing.

The published project intentionally removed BMR/TDEE suggestions in Phase 4.0.1, Decision 9.

Audit the current implementation and document:

* What was removed.
* The original problems.
* What manual calorie-target functionality still exists.
* What safeguards are required to provide a voluntary calorie-needs estimate.

Do not automatically restore an old unsafe estimator.

Prepare a small, separate proposal for an optional informational calculator that does not overwrite targets.

Leave implementation pending owner review.

QUALITY ASSURANCE

For each issue:

* Reproduce the problem first.
* Identify the actual root cause.
* Apply the smallest safe fix.
* Add regression tests.
* Test in the isolated QA database.
* Verify the affected workflow in a real browser.
* Preserve protected data and existing diary history.
* Capture before/after screenshots.

For import, test PDF, scanned PDF, JPEG, PNG and multi-column tables.

For food, test serving conversion, product mismatches, custom-food creation, edit/delete, reload and duplicate prevention.

Do not weaken assertions or manufacture test successes.

RESTRICTIONS

No database migrations.
No paid AI.
No new dependencies without approval.
No commits or merges of application changes.
No production deployment.
No modification to the protected demo account.
Keep localhost:3400 unchanged.
Do not expose the private Tailscale preview publicly.

DELIVERABLE

Create:
docs/qa-evidence/CR-0018/REVIEW_RESPONSE.md
docs/qa-evidence/CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md

Include:

* Each owner-reported issue.
* Confirmed root cause.
* Changes made.
* Exact test evidence.
* Screenshots.
* Items that remain unresolved.
* Whether the original workout plan was available for testing.
* Patch against the previous approved review baseline.
* Overall PASS / FAIL / BLOCKED.

Do not claim owner acceptance.

Begin with the ice-cream nutrition mismatch and workout-import reproduction before implementing broad changes.
````

Claude Code's response is in `docs/qa-evidence/CR-0018/REVIEW_RESPONSE.md`, `docs/qa-evidence/CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md` and the terminal report that follows them.

## Review 14 (CR-0018: COMPLETE OWNER FEEDBACK RECONCILIATION), relayed by the owner on 2026-11-10 (answers CR-0018, read-check 6671EBA6EBB4)

Given in the Claude Code chat, pasted below exactly as received. The last line is the owner's own message sent with it. Claude Code did not write, shorten or rephrase it.

````text
CR-0018 — COMPLETE OWNER FEEDBACK RECONCILIATION

Review the entire owner feedback history and reconcile it with the CR-0018 final report.

Do not treat CR-0018 as complete merely because the existing test suite passes.

The report covers most original issues, but the subsequent food-correction request must also be included.

MISSING REQUIREMENTS:

1. Investigate Open Food Facts Labne Kefir Cheese, barcode 0603608000931. The iPhone displayed 2 kcal, 1 g protein, 2 g carbohydrates and 6 g fat for 30 g. Reproduce and determine whether the inconsistency originates with the provider, our normalization or the UI.

2. Add a visible "Nutrition incorrect?" action to the food details screen.

3. Allow the user to report incorrect nutritional information or create a corrected private version.

4. Prepopulate trustworthy existing values, allowing correction of calories, protein, carbohydrates, fat, fiber and serving size. Preserve accurate units and show live calculations.

5. Save corrections as private, user-owned CUSTOM food records in PostgreSQL without overwriting Open Food Facts or USDA data.

6. Verify corrected foods can be found again by name and barcode, with clearly labeled original and corrected versions. Never silently select one when ambiguity remains.

7. Confirm the user can edit an existing custom food without changing historical diary nutrition snapshots.

8. Add nutritional consistency checks that flag severe contradictions without rejecting legitimate rounding or nutritional differences.

9. Add regression tests for correction, save, reload, edit, duplicate prevention, owner isolation and diary logging.

10. Explicitly report the remaining nutrition-label OCR failure (2/7 fields). Do not mark label recognition as fixed.

RECONCILE ALL PREVIOUS ISSUES:

- Ice cream label and serving mismatch.
- Serving units and container quantities.
- Custom-food creation and persistence.
- Swipe-to-edit and swipe-to-delete.
- Workout image/PDF column parsing.
- Suppression of unreadable OCR fragments.
- Full-screen barcode scanning.
- Calorie calculator removal and separate design decision.
- Physical iPhone test requirements.

For each item, record: IMPLEMENTED, PARTIAL, BLOCKED or DEFERRED, with evidence.

Preserve all existing functionality, test data and CR-0013 through CR-0018 changes.

Do not introduce a new architecture, migration, paid AI provider or dependency without a justified review.

Do not merge, deploy or claim owner acceptance.

Update the CR-0018 acceptance checklist and produce a consolidated report. Implement the missing food-correction scope, then test it independently.

 DO THE WORK FULLY DONT BE LAZY I NEED THEM ALL TO BE IMPLIMNETED AND WORKED WORCEECTLY DONT STOP TILL YOU FIX ALL OF THE ISSUES
````

Claude Code's response is in `docs/qa-evidence/CR-0018/CONSOLIDATED_REPORT.md` and the terminal report that follows it.

## Review 15 (CR-0020: COMPLETE ARCHITECTURE, FEATURES, DEFECTS AND OWNER ACCEPTANCE REVIEW), relayed by the owner on 2026-11-10 (answers CR-0019, read-check 0D769EE625DF)

Given in the Claude Code chat, pasted below exactly as received. Claude Code did not write, shorten or rephrase it.

````text
# CR-0020 — COMPLETE ARCHITECTURE, FEATURES, DEFECTS AND OWNER ACCEPTANCE REVIEW

## Mandatory instructions for Claude Code

**Project:** FitWorkoutFoodTracker
**Worktree:** FitWorkoutFoodTracker-ux2
**Branch:** feature/owner-fixes
**Architecture baseline:** Food Architecture V2.6.1
**Previous work:** CR-0013 through CR-0019

This instruction supersedes the fragmented review requests previously sent.

The owner requires one complete, evidence-based review of the architecture, features, defects, and outstanding acceptance requirements.

**Do not repeat completed work. Do not redesign working systems. Do not mark a requirement complete without evidence.**

Your latest report states:
- 2,663 unit tests passed.
- Independent tests passed 70/70 after four defects were fixed.
- Guarded suites passed with FOOD_RESOLVER_V2 enabled and disabled.
- The corrected-food functionality is implemented.
- The iPhone preview runs build GhNqXkaflWbyfYOOA3zdu.
- All application changes remain uncommitted.
- Physical iPhone acceptance and certain source-file checks remain outstanding.

Treat those as reported results to verify, not as permission to repeat every test or rebuild features unnecessarily.

---

# PHASE 1 — ESTABLISH THE ACTUAL BASELINE

Before writing application code:

1. Inspect the local worktree, current branch, changed files, available evidence and active preview build.
2. Read all existing CR-0013 through CR-0019 reports.
3. Locate the authoritative Food Architecture V2.6.1 design and associated decisions.
4. Inspect the current Prisma schema, service layer, APIs, feature flags, database migrations, UI and relevant tests.
5. Identify which work is implemented, partial, missing, deferred or unverified.
6. Identify what is already covered by existing passing tests.
7. Preserve previous functionality.

If the complete V2.6.1 specification is unavailable, explicitly say so. Do not invent requirements or claim full architectural compliance.

Do not rebuild features merely because this instruction mentions them.

---

# PHASE 2 — COMPLETE FOOD ARCHITECTURE V2.6.1 AUDIT

Verify every relevant architectural requirement against actual implementation.

## A. Food identity and data modeling

- Canonical food identity.
- USDA FoodData Central identity and source IDs.
- Open Food Facts identity and barcodes.
- User-created food identity.
- Original-versus-corrected food relationships.
- FoodCandidate representation.
- NutritionProfile normalization.
- FoodRevision and revision fingerprints.
- RevisionServing behavior.
- FoodEntry snapshots.
- LogReceipt and idempotent logging.
- FoodEntry editVersion and concurrency controls.
- Provider provenance.
- User ownership and isolation.
- Duplicate food and barcode handling.

Determine which proposed V2.6.1 tables and fields exist in the deployed schema, which exist only in draft migrations, and which are replaced by temporary compatibility code.

Do not apply deferred migrations without approval.

## B. Food resolution

Audit both legacy and V2 resolver paths:

- Database-first retrieval.
- Local custom-food lookup.
- PostgreSQL saved food details.
- USDA search and detail lookup.
- Open Food Facts search and detail lookup.
- Barcode lookup.
- UPC-A, UPC-E, EAN-13 and GTIN normalization.
- Check-digit validation.
- Equivalent barcode matching.
- Search result ranking.
- User-owned correction visibility.
- Ambiguous search results.
- Provider disagreement.
- Unknown results.
- Stale provider records.
- Source outages.
- Provider timeouts.
- Negative caching.
- Cache expiration and invalidation.
- Request deduplication and concurrent lookups.
- Rate limits and user isolation.
- Fallback behavior.
- FOOD_RESOLVER_V2 on/off compatibility.

Confirm that a user correction and an original provider food can appear together without the application silently selecting the wrong version.

Document any differences between the two resolver paths.

## C. Food nutrition accuracy

Verify:

- Calories per serving.
- Calories per 100 g or 100 ml.
- Protein, carbohydrates, fat and fiber.
- Serving-to-basis normalization.
- Total quantity consumed.
- Multiple-serving calculations.
- Container calculations.
- Rounding behavior.
- Nutrient values reported as missing versus zero.
- Impossible or contradictory nutrient values.
- Legitimate energy differences caused by rounding, fiber or other constituents.
- Provider-reported changes.
- Conflict and stale-edit handling.
- Historical diary integrity.

Never infer unknown nutrients, overwrite provider data or silently rewrite existing diary entries.

## D. Architecture integrity

Examine specifically:

1. `Food.dataType = "Correction:SOURCE:id"` being used to store the relationship to a corrected provider record.
2. Whether that relationship remains valid after barcode changes or provider revisions.
3. Whether user corrections survive subsequent provider refreshes.
4. Whether correction editing preserves optimistic concurrency and retry safety.
5. Whether a stale browser tab can overwrite newer edits.
6. Whether existing idempotency guarantees remain valid.
7. Whether current implementation conflicts with deferred V2.6.1 schema changes.
8. Whether migration to dedicated correction/revision fields will be safe later.
9. Whether local-first caching can return misleading or outdated nutrition without visible source information.
10. Whether an invalid provider value can enter the diary without an appropriate warning.

Classify issues as immediate defects, release blockers or deferred technical debt.

Do not introduce a new architecture unless a demonstrated defect makes the existing design inadequate.

---

# PHASE 3 — COMPLETE FOOD FEATURE INVENTORY

Review every feature below against the existing implementation.

## F-01 — Ice cream nutrition discrepancy

Original observation:

Provider entry:
- 85 g serving.
- 90 kcal per serving.
- Three servings = 270 kcal.

Owner's package:
- 87 g serving.
- 100 kcal per serving.
- Three servings = 300 kcal.

Requirements:

- Preserve the distinction between provider data and package data.
- Confirm the exact barcode, flavor and product identity before treating them as the same item.
- Verify that 3 × 87 g at 100 kcal produces exactly 300 kcal.
- Preserve the existing historical entries unless the owner explicitly edits them.
- Verify the corrected-food workflow can represent the package accurately.
- Do not mark the physical packaging discrepancy fully verified without the actual product barcode.

## F-02 — Labne Kefir Cheese incorrect nutrition

Product barcode: `0603608000931`

Observed 30 g serving:
- 2 kcal.
- 1 g protein.
- 2 g carbohydrates.
- 6 g fat.

Claude reported that the inconsistent values originate from Open Food Facts and that the provider already flags the contradiction.

Verify:
- Actual source data.
- Normalization and rounding.
- Contradiction warning.
- Search result warning.
- Barcode result warning.
- Product details warning.
- Correction form behavior.
- Persistence of the original provider record.

Do not change provider values simply to make the test pass.

## F-03 — "Nutrition incorrect?"

Confirm that food details include the requested action.

For eligible provider foods, users must be able to:

1. Report incorrect nutritional data.
2. Create their own corrected version.

Reporting must not automatically change USDA or Open Food Facts records.

Do not send a user's diary, credentials or private personal information to the reporting endpoint.

Preserve the official Open Food Facts correction link where appropriate.

## F-04 — User-corrected foods

Confirm:

- Corrected food is private to its creator.
- Original provider record remains unchanged.
- Source and original identity remain traceable.
- Reliable values can be prepopulated.
- Unreliable nutrients are not prepopulated.
- Missing nutrients remain missing, never silently zero.
- Serving size can be corrected.
- Nutritional values can be corrected.
- Severe contradictions are clearly explained and require explicit confirmation before saving.
- Live nutrition preview updates correctly.
- Save, reload and search work.
- Corrected foods can be found by name and barcode.
- Original and corrected versions are labeled distinctly.
- Neither version is silently selected when they conflict.
- User A cannot access or modify User B's correction.
- Correction editing is retry-safe and revision-safe.

## F-05 — Custom food creation

Confirm the complete workflow:

- Create a reusable food.
- Create from an existing provider product.
- Prefill verified information.
- Enter or correct serving size.
- Enter calories and macronutrients.
- Enter container quantities.
- Review per-serving values.
- Review per-100 g/ml values.
- Review per-container values.
- Save to My Foods only.
- Save and log to the diary.
- Search and reuse saved foods.
- Edit an existing custom food.
- Delete a user-owned custom food safely.

Determine whether creating a custom food produces a PostgreSQL `Food` record, the necessary `FoodServing` records, and no diary entry unless logging is selected.

Verify historical diary snapshots remain unchanged when the source food is subsequently edited or deleted.

## F-06 — Serving units and measurements

Check support for:

- Grams.
- Ounces by weight.
- Milliliters.
- US fluid ounces.
- Product-specific servings.
- Cups, tablespoons, pieces and containers only when their actual quantity is known.
- Multiple servings.
- Total grams or milliliters consumed.
- Serving quantities with decimals.
- Correct nutritional conversions.

Never convert grams to milliliters without a verified density.

Check that changing a serving basis cannot silently reuse nutritional values that belong to the old serving.

## F-07 — Food diary editing

Verify:

- Swipe left exposes Edit and Delete.
- Deletion requires confirmation.
- Tapping the row still opens details.
- Normal vertical scrolling does not trigger an action.
- Fast swipes work.
- Accessible non-swipe alternatives remain available.
- Editing quantities recalculates totals correctly.
- Editing serving units preserves valid quantities.
- Reloading shows persisted changes.
- Deletion updates diary totals.
- Concurrent edits and retries behave safely.
- Existing diary history is protected.

## F-08 — Nutrient and source presentation

Verify that the UI clearly displays:

- Product name and brand.
- Source and correction status.
- Serving size and units.
- Serving count.
- Total quantity.
- Calories per serving.
- Total calories.
- Protein, carbohydrates, fat and fiber where known.
- Unknown values without pretending they are zero.
- Nutrition inconsistency warnings.
- Stale provider information when relevant.

Avoid misleading duplicate serving labels.

---

# PHASE 4 — IMAGE AND DOCUMENT RECOGNITION

## I-01 — Nutrition-label photographs

**This is a known unresolved defect.**

Claude reported that the existing label reader correctly extracted only 2 of 7 values from the owner's example.

Do not classify label OCR as implemented successfully simply because the upload and extraction endpoints work.

Investigate:

- Image preprocessing.
- Orientation.
- Resolution.
- Text segmentation.
- Label layout.
- OCR recognition.
- Serving-size extraction.
- Calories and nutrient extraction.
- Unit identification.
- Multi-column labels.
- PDF page rendering.
- Recognition confidence.
- Validation against the extracted label.
- Mapping results into the food-creation form.

Requirements:

- Establish the current accuracy with reproducible fixtures.
- Identify the actual failures.
- Improve the existing local extraction pipeline where practical.
- Compare before/after extraction.
- Never invent missing nutrition.
- Never auto-save unverified recognized values.
- Allow user correction.
- Report results field by field, not just whether an extraction request succeeded.

If reliable extraction is not achievable under current constraints, state the exact blocker and propose the smallest viable solution.

No paid AI, external image transmission or new model without explicit approval.

## I-02 — Workout PDF/image import

The owner supplied screenshots of a workout organized into three columns:

**PUSH | PULL | FULL BODY**

Claude reports that the updated parser recovers five exercises per column in a synthetic equivalent.

Verify the original intended behavior:

- Preserve each day or section.
- Extract exercise names accurately.
- Preserve sets.
- Preserve rep ranges.
- Preserve weights and units.
- Preserve rest periods where present.
- Preserve notes and supersets.
- Handle timed sets and planks without inventing repetitions.
- Correctly recognize multiple columns.
- Support text PDFs.
- Support scanned PDFs.
- Support PNG.
- Support JPEG.
- Maintain DOCX, XLSX, CSV and TXT compatibility.

Do not confuse adjacent table columns.

Do not convert malformed text into exercise names.

Do not claim verification against the owner's original workout file until it is actually available and tested.

## I-03 — Remove unreadable import junk

The ordinary review UI must show:

- Workout or program name.
- Workout days.
- Recognized exercises.
- Sets and repetitions.
- Values requiring correction.
- Clear manual-edit controls.

Unreadable OCR fragments must not be presented as exercise recommendations.

Keep diagnostic fragments under collapsed technical details when useful.

If import quality is insufficient, state that clearly and provide manual entry.

Do not silently lose exercises or fabricate missing values.

---

# PHASE 5 — IPHONE AND MOBILE FUNCTIONALITY

## M-01 — Full-screen barcode camera

Verify:

- The camera uses the available iPhone viewport.
- Preview is not unnecessarily confined to a small box.
- A clear aiming guide is present.
- Close control is accessible.
- Safe areas around the notch and Home indicator are respected.
- Camera permission errors are handled.
- Camera failure has a manual-entry fallback.
- Barcode detection remains accurate.
- Scanner stops when hidden or closed.
- Reopening does not leak camera resources.
- Correct barcode matches reach the proper food selection flow.

Preserve CR-0014 barcode-decoding improvements.

## M-02 — Physical iPhone testing

Validate:

- Real Safari login.
- HTTPS secure context.
- Camera permission.
- UPC-A scan.
- UPC-E scan.
- EAN-13 scan.
- Food selection.
- Serving selection.
- Food correction.
- Custom-food creation.
- Diary save/reload/edit/delete.
- Swipe near the screen edge.
- Full-screen scanner orientation and safe areas.
- Workout import review.
- Mobile responsive layouts.
- Error and loading states.

Browser emulation is supplementary evidence, not physical-device acceptance.

Keep untested items marked BLOCKED or UNVERIFIED until the owner tests them.

## M-03 — Mobile installation

Preserve the existing PWA:

- Installable through Safari's Add to Home Screen.
- Correct manifest and icon.
- Standalone mobile layout.
- Functional navigation.
- No desktop-only controls blocking core functions.

Do not confuse this with a native App Store application.

A native iOS or Android application is outside the current release unless separately approved.

---

# PHASE 6 — CALORIE CALCULATOR

The owner asked why the calorie calculator disappeared.

Current finding: the BMR/TDEE-based estimator was intentionally removed in Phase 4.0.1, Decision 9, because of identified safety and accuracy problems.

Verify the actual code and decision record.

Document:

- Why it was removed.
- Which defects originally justified removal.
- What manual calorie targets still work.
- Whether any unsafe automatic suggestions remain.
- What would be needed for an optional informational calculator.

A future estimator must not automatically overwrite calorie targets.

Keep implementation deferred pending an explicit product decision.

Do not restore the removed implementation without reviewing its original defects.

---

# PHASE 7 — SECURITY AND DATA PROTECTION

Verify the current phone preview continues to enforce:

- Tailscale Serve, not public Funnel.
- Private `ts.net` HTTPS origin.
- Valid HTTPS certificate.
- Loopback-only local preview.
- Isolated `fitdb_test_isolated` database.
- Correct database marker.
- Secure, HttpOnly and SameSite session cookies.
- CSRF and Origin validation.
- Isolated preview-only registration.
- No registration bypass on production.
- Funnel protection and rechecking.
- No passwords or signup links in logs or reports.
- No public API keys or database credentials.
- Account ownership and access controls.
- No sharing of private diary contents through public food reporting.

Preserve:

- localhost:3400.
- Protected demo account.
- Existing owner QA entries.
- Historical nutrition records.
- Existing migrations and database contents.

Do not reset databases or recreate accounts unnecessarily.

---

# PHASE 8 — REGRESSION AND ACCEPTANCE GATES

Reuse valid existing test evidence. Run additional tests only where needed for new findings, changed code, or unverified requirements.

Required coverage:

### Food data
- USDA and Open Food Facts.
- Local-first caching.
- Provider fallback and outage.
- Negative cache.
- Request deduplication.
- GTIN and equivalent barcode formats.
- Original versus corrected versions.
- Stale and conflicting records.
- Food revision and ownership.
- Idempotent logging.
- Nutrient normalization.
- Exact ice-cream calculations.
- Labne inconsistency warning.
- Corrected-food editing.
- Historical snapshots.

### Workout imports
- Column-preserving extraction.
- Five exercises under each of PUSH, PULL and FULL BODY in the representative fixture.
- Sets and repetitions.
- Timed plank behavior.
- Unreadable fragments.
- Missing values.
- PDF, scanned PDF, PNG and JPEG.
- Original owner file when available.

### Mobile
- Responsive layout.
- Swipe gestures.
- Accessible actions.
- Scanner presentation.
- Camera lifecycle.
- Manual barcode fallback.
- PWA behavior.
- Physical-device blockers.

### Security
- Owner isolation.
- Unauthorized editing.
- Concurrent edits.
- Retry handling.
- Session security.
- Private preview.
- No data leakage.

### Both resolver configurations
- FOOD_RESOLVER_V2=0.
- FOOD_RESOLVER_V2=1.

For each test, identify whether the result is from unit, integration, API, browser emulation or a real physical iPhone.

Do not label simulated mobile testing as physical iPhone verification.

---

# PHASE 9 — COMPLETE REQUIREMENT RECONCILIATION

Produce a single matrix covering every section above.

Required columns:

| Requirement ID | Requirement | Implementation status | Evidence | Missing behavior | Release impact | Action |
|---|---|---|---|---|---|---|

Allowed statuses:

- IMPLEMENTED
- PARTIAL
- MISSING
- DEFERRED
- BLOCKED
- UNVERIFIED

Every requirement must have a status.

Reference existing CR-0013 through CR-0019 evidence rather than reproducing entire previous reports.

Explicitly distinguish:

1. Implemented and tested.
2. Implemented but not physically verified.
3. Built using temporary architectural compatibility.
4. Defective or partially implemented.
5. Deferred by product decision.
6. Blocked by unavailable source material or hardware.

Never report overall completion based only on a passing unit-test count.

---

# PHASE 10 — EXECUTION RULES

Follow this order:

1. Reconcile all requirements.
2. Validate V2.6.1 architecture.
3. Identify genuine missing work.
4. Rank defects by severity.
5. Fix only verified issues that are within the existing approved scope and constraints.
6. Add targeted regression tests.
7. Run affected tests and final consistency checks.
8. Produce a consolidated report.

Do not automatically build every deferred feature.

Do not change architecture to solve cosmetic UI issues.

Do not apply new migrations.

Do not introduce paid AI, dependencies or infrastructure without approval.

Do not merge, deploy or commit application changes.

Do not modify protected demo data or localhost:3400.

Do not silently correct historical food entries.

Do not claim owner acceptance.

If a change requires architectural approval, record the rationale and leave it pending rather than silently implementing it.

---

# FINAL DELIVERABLE — ONE REPORT ONLY

Create:

`docs/qa-evidence/CR-0020/CONSOLIDATED_ARCHITECTURE_AND_FEATURE_REVIEW.md`

Include:

1. Executive assessment.
2. Exact implementation baseline.
3. Complete V2.6.1 architecture compliance matrix.
4. CR-0013 through CR-0019 reconciliation.
5. Complete feature inventory.
6. All owner-reported defects.
7. Root causes and changes made.
8. Test results, with evidence paths.
9. Remaining nutrition-label OCR accuracy issues.
10. Architectural shortcuts and technical debt.
11. Deferred migration requirements.
12. Remaining security risks.
13. Physical iPhone acceptance blockers.
14. Actual-product and original-workout-file verification blockers.
15. Calorie calculator decision status.
16. Prioritized remaining work, excluding completed tasks.
17. Release recommendation.

At the end, include a concise section titled:

**COPY TO CHATGPT — CR-0020 FINAL HANDOFF**

That section must summarize:
- What was already correct.
- What was newly fixed.
- What remains missing.
- What remains deferred.
- What requires the owner's physical verification.
- Any architectural compliance failures.
- Whether release is READY or BLOCKED.

**Completion standard: Every architecture requirement, feature, defect, test limitation and unresolved owner request has been accounted for. No silent omissions. No duplicate development. No unsupported claims of success.**
````

Claude Code's response is in `docs/qa-evidence/CR-0020/CONSOLIDATED_ARCHITECTURE_AND_FEATURE_REVIEW.md` and the terminal report that follows it.

## Review 16 (CR-0020 REVIEW: FINAL GAP REGISTER AND NEXT ACTIONS), relayed by the owner on 2026-11-11 (answers CR-0020; it doesn't quote the read-check code F358CC261201)

Given in the Claude Code chat, pasted below exactly as received, in the same message as review 17. Claude Code did not write, shorten or rephrase it.

````text
CR-0020 REVIEW — FINAL GAP REGISTER AND NEXT ACTIONS

Claude, the CR-0020 handoff has been reviewed.

ACCEPT AS REPORTED, SUBJECT TO OWNER VERIFICATION:
- CR20-D1 through D4 fixes.
- 2,667 passing unit tests.
- 13/13 guarded suites with FOOD_RESOLVER_V2 off.
- 6/6 guarded suites with FOOD_RESOLVER_V2 on.
- Previously implemented food-correction, custom-food, swipe, scanner, import and PWA functionality.

Do not rerun completed work or rewrite completed features without a new defect.

Maintain ONE consolidated outstanding-requirements register, linked to the CR-0020 report.

OPEN ITEMS:

1. I-01 — Nutrition-label OCR:
   - Owner image: 6/7 fields correctly extracted, one missing.
   - Held-out set: 38/217 values extracted.
   - Keep this PARTIAL, not PASS.
   - Record the proposed PaddleOCR benchmark as PENDING OWNER APPROVAL.
   - Do not install anything or download models yet.
   - The proposed comparison must use identical images and measure accuracy, coverage, latency, memory and deployment compatibility.

2. FOOD ARCHITECTURE V2.6.1:
   - Keep the deferred schema migrations explicitly documented.
   - Track FoodRevision, NutritionProfile, RevisionServing, LogReceipt, editVersion, correction-link columns, per-serving fields and OFF quality tags.
   - Track CR14-D2 candidate integration across search, label and meal.
   - Identify which gaps are release blockers versus post-release technical debt.
   - Do not claim that the full V2.6.1 architecture is implemented.
   - Do not apply migrations or implement deferred integration without approval.

3. MIDNIGHT TEST FLAKINESS:
   - Verify whether the hardening suite depends on the changing system date.
   - Identify the smallest deterministic test-fixture correction.
   - Do not change production date or diary behavior to make the test pass.

4. PHYSICAL IPHONE:
   - Keep F.2, F.13–F.16, N.1–N.12, W.1 and G.1–G.3 open.
   - Include camera permission, full-screen scanning, hidden-page camera shutdown, swiping, deletion, custom-food editing and correction persistence.
   - Do not claim browser emulation constitutes physical acceptance.

5. ACTUAL USER DATA:
   - Keep the pint's barcode/flavor unverified.
   - Keep the original workout file unverified.
   - Preserve existing diary entries.

6. PRODUCT AND SECURITY:
   - Calorie calculator remains deferred under Decision 9.
   - Track Decision 23 pre-beta safeguards.
   - Preserve isolated preview registration, HTTPS, Tailscale Serve and Funnel protection.
   - Keep localhost:3400 and protected demo data unchanged.

HANDOFF REQUIREMENTS:
- No repeated completed tasks.
- No speculative new development phases.
- No new dependency or model without owner authorization.
- No schema migrations, merge, production deployment or application commits.
- One consolidated register with owner blockers, technical blockers and deferred decisions clearly separated.
- Preserve the running iPhone preview unless maintenance is necessary.

Next development work must be selected from verified outstanding requirements, not from previously completed CR tasks.

Report only changes to the outstanding register, new defects and owner decisions. Do not reproduce CR-0013 through CR-0020 histories.
````

## Review 17 (CR-0020 ADDENDUM: EXERCISE LIBRARY EXPANSION AND MANUAL WORKOUT FALLBACK), relayed by the owner on 2026-11-11 (answers CR-0020; it doesn't quote the read-check code F358CC261201)

Given in the Claude Code chat, pasted below exactly as received, in the same message as review 16. Claude Code did not write, shorten or rephrase it.

````text
# CR-0020 ADDENDUM — EXERCISE LIBRARY EXPANSION AND MANUAL WORKOUT FALLBACK

**Project:** FitWorkoutFoodTracker
**Worktree:** FitWorkoutFoodTracker-ux2
**Branch:** feature/owner-fixes
**Priority:** P1 — Workout usability and import reliability

This addendum is part of the existing consolidated CR-0020 requirements. It does not replace the existing Food Architecture V2.6.1 review, food features, OCR requirements, security requirements or owner acceptance checklist.

Do not repeat completed CR-0013 through CR-0020 work.

## 1. OWNER REQUIREMENT

The owner wants a more complete exercise library so users can reliably build workouts even when PDF or image recognition fails.

The application must not depend on successful OCR to create a workout.

Users must always have a functional manual alternative.

## 2. AUDIT THE CURRENT EXERCISE LIBRARY

The published feature branch contains 47 built-in exercises in `prisma/seed.ts`.

However, the current local worktree and database may contain additional exercises.

Inspect:
- `prisma/seed.ts`
- Current exercise records in the isolated QA database
- `src/lib/movement-patterns.ts`
- `src/lib/workout-import/match.ts`
- `src/components/workouts/exercise-picker.tsx`
- `src/components/workouts/plan-import.tsx`
- Exercise APIs and validation
- Exercise alternatives and gym-equipment rules
- Existing exercise-related tests

Produce an inventory of:

- Existing built-in exercises.
- Existing user-created exercises.
- Missing common exercises.
- Duplicate names.
- Equivalent exercise aliases.
- Unrepresented movement patterns.
- Missing equipment variations.
- Gaps in manual workout creation.

Do not confuse a missing alias with a missing exercise.

Do not recreate a user-owned exercise as a global built-in record.

## 3. EXPAND THE EXERCISE LIBRARY

Evaluate the following candidates and add those genuinely absent from the local built-in catalog.

### CHEST

- Pec Deck Fly
- Dumbbell Chest Fly
- Incline Dumbbell Fly
- Incline Machine Chest Press
- Decline Barbell Bench Press
- Decline Dumbbell Press
- Smith Machine Bench Press
- Smith Machine Incline Press
- Cable Chest Press
- Low-to-High Cable Fly
- High-to-Low Cable Fly
- Incline Push-Up
- Decline Push-Up
- Close-Grip Bench Press

### BACK

- Neutral-Grip Lat Pulldown
- Wide-Grip Lat Pulldown
- Underhand Lat Pulldown
- Single-Arm Lat Pulldown
- Assisted Pull-Up
- Assisted Chin-Up
- T-Bar Row
- Landmine Row
- Single-Arm Cable Row
- Machine High Row
- Straight-Arm Cable Pulldown
- Dumbbell Pullover
- Inverted Row
- Pendlay Row

### SHOULDERS

- Arnold Press
- Machine Shoulder Press
- Standing Dumbbell Shoulder Press
- Reverse Pec Deck
- Bent-Over Dumbbell Reverse Fly
- Cable Rear Delt Fly
- Front Dumbbell Raise
- Cable Front Raise
- Landmine Shoulder Press
- Pike Push-Up

### BICEPS AND FOREARMS

- EZ-Bar Curl
- Incline Dumbbell Curl
- Preacher Curl
- Machine Preacher Curl
- Concentration Curl
- Spider Curl
- Bayesian Cable Curl
- Rope Hammer Curl
- Reverse Curl
- Wrist Curl
- Reverse Wrist Curl

### TRICEPS

- Rope Triceps Pushdown
- Straight-Bar Triceps Pushdown
- Single-Arm Cable Triceps Extension
- Dumbbell Overhead Triceps Extension
- Lying Dumbbell Triceps Extension
- Close-Grip Push-Up
- Assisted Dip
- Machine Triceps Extension

### QUADRICEPS

- Goblet Squat
- Dumbbell Squat
- Smith Machine Squat
- Belt Squat
- Split Squat
- Reverse Lunge
- Forward Lunge
- Step-Up
- Smith Machine Split Squat
- Single-Leg Leg Press
- Sissy Squat

### HAMSTRINGS

- Dumbbell Romanian Deadlift
- Single-Leg Romanian Deadlift
- Stiff-Leg Deadlift
- Nordic Hamstring Curl
- Standing Leg Curl
- Single-Leg Seated Leg Curl
- Good Morning

### GLUTES

- Glute Bridge
- Machine Hip Thrust
- Single-Leg Hip Thrust
- Cable Pull-Through
- Hip Abduction Machine
- Cable Hip Abduction
- Hip Adduction Machine
- Frog Pump

### CALVES AND LOWER LEGS

- Single-Leg Standing Calf Raise
- Dumbbell Standing Calf Raise
- Leg Press Calf Raise
- Donkey Calf Raise
- Tibialis Raise

### CORE

- Side Plank
- Dead Bug
- Bird Dog
- Pallof Press
- Ab Wheel Rollout
- Reverse Crunch
- Bicycle Crunch
- Decline Crunch
- Hollow Body Hold
- Russian Twist
- Lying Leg Raise

### FULL BODY AND CONDITIONING

- Trap-Bar Deadlift
- Sumo Deadlift
- Kettlebell Goblet Squat
- Dumbbell Thruster
- Kettlebell Clean and Press
- Farmer's Carry
- Burpee
- Bodyweight Squat
- Medicine Ball Slam

This is a candidate list, not an instruction to insert duplicates or incompatible records.

Prioritize common strength-training exercises first.

Do not silently represent time-based or distance-based movements as repetitions. The current workout model is primarily repetition-based, and duration support remains deferred. Document these limitations and preserve accurate workout semantics.

## 4. EXERCISE DATA QUALITY

For each new built-in exercise, verify:

- Canonical name.
- Primary muscle group.
- Equipment type.
- Movement pattern.
- Whether it is unilateral.
- Whether it requires repetitions, duration or distance.
- Whether a similarly named existing exercise is genuinely different.
- Whether it is appropriate for the existing workout schema.

Use existing enums wherever accurate.

Do not add unsupported attributes or schema columns without approval.

Do not create separate exercise records for spelling differences or common abbreviations.

Preserve stable exercise IDs for existing records.

Do not overwrite or delete user-created exercises or exercise history.

## 5. SEARCH ALIASES AND MATCHING

The owner should find an exercise whether they type its formal name or common gym terminology.

Test examples:

- RDL → Romanian Deadlift
- DB RDL → Dumbbell Romanian Deadlift
- DB Bench → Dumbbell Bench Press
- Incline DB Press → Dumbbell Incline Press
- Lat Pull Down → Lat Pulldown
- Bulgarian Squat → Bulgarian Split Squat
- Rope Pushdown → Rope Triceps Pushdown
- Pec Fly Machine → Pec Deck Fly
- Seated Hamstring Curl → Seated Leg Curl
- Leg Raises → Relevant leg-raise choices

Distinguish true aliases from different exercise variants.

An alias should not create a duplicate exercise.

Ambiguous or fuzzy matches should be presented as suggestions requiring user confirmation.

Never silently replace an imported exercise with a different movement.

Preserve the existing exact-match behavior and exercise-selection safeguards.

## 6. MANUAL WORKOUT CREATION — REQUIRED FALLBACK

If importing a PDF or image fails, the user must still be able to complete the workout.

The fallback must allow users to:

1. Start a new workout program manually.
2. Give the program a name.
3. Add workout days.
4. Name each day, such as Push, Pull, Legs or Full Body.
5. Search the complete exercise library.
6. Filter by muscle group.
7. Filter by equipment where supported.
8. Select an existing exercise.
9. Create a custom exercise if genuinely missing.
10. Set the number of sets.
11. Set repetition targets or ranges.
12. Set weight and units when applicable.
13. Set rest periods.
14. Add notes.
15. Reorder exercises.
16. Edit or remove exercises before saving.
17. Save the workout program.
18. Optionally add it to the weekly schedule.
19. Reopen and edit the saved program.

Do not automatically modify the user's existing schedule.

Reuse existing program, workout-template, exercise and scheduling APIs wherever possible.

No duplicate implementation of existing manual workout functionality.

## 7. IMPORT FAILURE RECOVERY

Preserve the existing CR-0018 multi-column PDF/image import improvements.

When an import fails or produces an incomplete result:

- Show a clear message identifying the problem.
- Preserve reliably recognized exercises for review.
- Let the user manually correct recognized exercise names.
- Allow adding missing exercises from the library.
- Allow removing corrupted items.
- Allow creating a day that OCR failed to identify.
- Permit switching to a blank manual plan.
- Keep available validated draft content while the user corrects it.
- Do not automatically save invalid exercise data.
- Do not create exercises from unreadable OCR fragments.
- Do not automatically schedule imported workouts.
- Never invent sets, repetitions, weights or rest periods.

Keep raw OCR fragments under collapsed technical details rather than showing them as exercise candidates.

The fallback must work when OCR returns no usable exercises at all.

## 8. WORKOUT ALTERNATIVES AND MOVEMENT PATTERNS

The published project has an explicit movement-pattern map for its original built-in exercise library.

Adding exercises may break that mapping.

For every newly added built-in exercise:

1. Assign an accurate movement pattern when supported.
2. Update the existing movement-pattern mapping.
3. Preserve existing tested exercise alternatives.
4. Preserve gym-specific equipment availability.
5. Distinguish a true alternative from an unrelated movement targeting the same muscle.
6. Preserve records of previously selected substitutions.
7. Preserve existing workout and progressive-overload history.

Examples:

- Dumbbell Romanian Deadlift and Barbell Romanian Deadlift may be related hinge alternatives.
- Pec Deck Fly and Cable Fly are related fly variations.
- Leg Extension is not automatically an alternative to every squat.
- A lateral raise is not equivalent to an overhead press.

Review mappings manually. Do not generate alternatives solely from shared muscle groups.

## 9. SEARCH AND PERFORMANCE

The published `/api/exercises` implementation currently uses a 200-record retrieval limit.

Verify that expanding the library will not silently hide exercises beyond that limit.

If the expanded catalog exceeds the existing limit, use the smallest compatible search or pagination adjustment.

Do not introduce new search infrastructure solely for this feature.

Maintain usable search speed and keyboard interactions on mobile Safari.

Ensure custom exercises remain discoverable.

## 10. DATABASE AND SEED SAFETY

Use the existing exercise schema and idempotent seed process where possible.

Requirements:

- Seed only genuinely missing built-in exercises.
- Do not duplicate exercises when the seed runs repeatedly.
- Avoid case-only naming duplicates.
- Preserve stable IDs.
- Preserve custom exercises.
- Preserve workout history and references.
- Do not modify protected demo data.
- Do not reset existing tables.
- Do not execute the expanded seed against protected databases without approval.
- Test changes in the isolated QA database.

If an addition requires a migration, stop and document the proposed change.

## 11. TESTING

Create targeted tests for:

### Exercise library
- All intended built-in exercises are available.
- No duplicate canonical exercise names.
- Correct muscle classifications.
- Correct equipment classifications.
- Movement-pattern coverage.
- Appropriate alternative recommendations.
- User-created exercises remain untouched.
- Repeated seeding creates no duplicates.

### Search
- Canonical name search.
- Common abbreviations.
- Spelling differences.
- Equipment variants.
- Ambiguous matches.
- More than 200 exercise results where relevant.
- Mobile search usability.

### Workout creation
- Manual creation without uploading a file.
- Manual creation when OCR fails.
- Partial OCR recovery.
- Adding an exercise.
- Editing sets and repetitions.
- Removing and reordering exercises.
- Saving and reloading programs.
- Editing existing programs.
- No accidental schedule changes.
- No fabricated repetitions for timed exercises.

### Regression
- Existing imported workout programs.
- PUSH/PULL/FULL BODY column extraction.
- Existing exercise alternatives.
- Gym equipment filtering.
- Workout history.
- Progressive overload.
- Previous CR-0018 and CR-0020 fixes.

Use unit and API tests plus actual browser workflows.

Browser emulation is not physical iPhone acceptance.

## 12. PROJECT SAFETY

Preserve all existing CR-0013 through CR-0020 changes.

Do not:
- Rebuild completed food features.
- Redesign Food Architecture V2.6.1.
- Replace the existing workout architecture without evidence.
- Add paid AI.
- Install new dependencies without approval.
- Apply unapproved migrations.
- Delete or overwrite protected data.
- Change localhost:3400.
- Merge or deploy.
- Commit unapproved application changes.
- Stop the iPhone preview unnecessarily.

If Windows memory pressure occurs, use sequential testing and restart the preview after maintenance.

## 13. COMPLETION AND REPORTING

Add this as an extension to the existing consolidated CR-0020 outstanding-requirements register.

Report:

1. Number of exercises before and after.
2. Exact list of exercises added.
3. Candidate exercises already present and therefore skipped.
4. Aliases added.
5. Movement-pattern changes.
6. Exercise alternatives verified.
7. Manual fallback functionality verified.
8. OCR failure recovery verified.
9. Tests passed and failed.
10. Screenshots of exercise search and manual program creation.
11. Remaining schema limitations, particularly timed exercises.
12. Physical iPhone acceptance blockers.

Do not duplicate the complete food architecture report.

Finish with:

**COPY TO CHATGPT — EXERCISE LIBRARY AND MANUAL FALLBACK HANDOFF**

Include only actual changes, evidence, unresolved defects and owner verification requirements.

**Acceptance standard:** A user can create and save a complete, accurate workout even if workout image/PDF recognition fails completely. The exercise catalog covers the missing common movements without duplicate records, incorrect substitutions, broken history or unapproved schema changes.
````
