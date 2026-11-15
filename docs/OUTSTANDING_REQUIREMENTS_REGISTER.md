# Outstanding requirements register

**The one list of what's still open.** It starts from the CR-0020 consolidated review, [`qa-evidence/CR-0020/CONSOLIDATED_ARCHITECTURE_AND_FEATURE_REVIEW.md`](qa-evidence/CR-0020/CONSOLIDATED_ARCHITECTURE_AND_FEATURE_REVIEW.md), whose requirement IDs it uses. Completed requirements aren't listed: the report holds their evidence.

**Status words:** OPEN, BLOCKED (waits on the owner), PENDING OWNER APPROVAL, DEFERRED (a decision to wait), PARTIAL, FIXED (verified here; still not owner-accepted).
**Release impact:** RELEASE BLOCKER (no real users until it's closed) or POST-RELEASE (debt that's safe to carry).

Nothing here is OWNER ACCEPTED. Browser emulation is never physical acceptance.

## 1. Owner blockers (only the owner can close these)

| ID | Item | Status | Release impact | What closes it |
|---|---|---|---|---|
| OB-1 | **Physical iPhone checklist:** `CR-0018/OWNER_FEEDBACK_ACCEPTANCE.md` F.2, F.13–F.16, N.1–N.12, W.1, and `MANUAL_UI_TESTING_GUIDE.md` G.1–G.3. It must cover: camera permission; full-screen scanning; the camera turning off when the page is hidden (M-01.9: in the code, not browser-tested); swiping; deletion; custom-food editing; persistence of corrections | BLOCKED | RELEASE BLOCKER | The owner runs it on the phone preview and says which steps pass |
| OB-2 | **The ice cream pint** (F-01.2): its barcode and flavour, to compare with the provider's record | BLOCKED (unverified) | RELEASE BLOCKER for F-01 sign-off only | The owner's barcode and label photo. Existing diary entries stay as they are (270 kcal × 2) |
| OB-3 | **The original workout plan file** (I-02.8) | BLOCKED (unverified) | RELEASE BLOCKER for I-02 sign-off only | The owner's file, read in the app (W.1) |
| OB-4 | **PaddleOCR benchmark** for label reading (I-01) | PENDING OWNER APPROVAL. Nothing installed or downloaded | Decides I-01 (below) | The owner approves or declines. Plan in section 5 |
| OB-5 | **Exercise library: which candidates to add** (CR-0020 addendum, step 5) | PENDING OWNER APPROVAL of the classification table `qa-evidence/CR-0020/EXERCISE_CANDIDATE_DISPOSITION.md` (81 to add, 9 aliases, 6 excluded, 12 deferred). Seeding `fitdb_test_isolated` is approved for the list the owner approves (2026-11-11) | POST-RELEASE (the manual fallback works without it) | The owner approves or changes the table |
| OB-7 | **Question for the owner: one ice cream entry is gone from your QA account.** At 04:44 UTC on 2026-11-11 it held two 270 kcal entries; at 07:14 UTC it held one (the one created at 00:39:37 UTC). The database keeps no deletion log. None of this round's tests or scripts signs in to that account: they use their own new accounts, and deleting is limited to the signed-in person's own entries (API-tested). Did you delete it on the phone (for example trying swipe to delete, F.9)? Nothing was restored or changed | OPEN (needs your answer) | None, if it was you | Your confirmation |
| OB-6 | **Physical check of the new workout screens** (manual guide E.1–E.4): New program → Build the days here; search with gym shorthand; the import picker; a failed file offering "Enter the plan by hand" | BLOCKED (on the phone preview, build `LlAoLl0NY3zF-FJy1_ny2`) | RELEASE BLOCKER for this scope's acceptance | The owner's iPhone check |

## 2. Technical blockers (release)

| ID | Item | Status | Release impact | Next action |
|---|---|---|---|---|
| TB-1 | **Pre-beta safeguards** (`PRODUCT_STRATEGY.md`), including **Decision 23** (warnings or confirmation on manual calorie targets) | OPEN | RELEASE BLOCKER (no real users) | Its own reviewed phase |
| TB-2 | **I-01 label photo reading: PARTIAL.** Owner's photo 6 of 7 fields, 0 wrong (serving size missing). Held-out set 38 of 217 values, 0 wrong. Development set 37 of 304. Never invents, never auto-saves | PARTIAL, not PASS | Product-quality blocker for calling label scanning done. It isn't a safety blocker: missing values stay empty | OB-4 |
| TB-3 | **DEP-01:** a fresh database has no built-in exercises until it's seeded | OPEN (deployment step) | RELEASE BLOCKER for a new deployment | Seed as a reviewed deployment step, with approval |

## 3. Deferred decisions (the owner decides when)

| ID | Item | Status | Release impact |
|---|---|---|---|
| DD-1 | **Calorie calculator:** stays removed under Decision 9 (CR18-D6, POSTPONE). No automatic target exists | DEFERRED | POST-RELEASE |
| DD-2 | **CR14-D2:** candidate integration for search, label and meal routes. Today only the barcode route returns candidates, with the flag on | DEFERRED | POST-RELEASE (each route has its own tested safeguards) |
| DD-3 | **Food V2.6.1 migration, nothing applied.** From the draft: `FoodRevision`, `NutritionProfile`, `RevisionServing`, `LogReceipt`, `FoodEntry.editVersion`, `FoodEntry.foodRevisionId`, per-serving fields. Not in the draft yet: **correction-link columns** (moving the link out of `Food.dataType`, with a backfill) and **Open Food Facts quality tags**. The full V2.6.1 architecture is **not** implemented | DEFERRED, needs approval | POST-RELEASE. Today's stand-ins are safe: snapshots, `updatedAt`, the idempotency key, the link in `dataType` (CR-0020 §3, §10, §11) |
| DD-4 | **Timed and distance exercises:** no duration or distance field; times are kept in notes, never as reps | DEFERRED (migration) | POST-RELEASE |
| DD-5 | pg_trgm index for name search of cached foods | DEFERRED (optional) | POST-RELEASE |
| DD-6 | A second "own version" of the same record makes a new food, rather than opening the existing one | DEFERRED (product decision) | POST-RELEASE |

## 4. Post-release technical debt

| ID | Item | Status |
|---|---|---|
| PD-1 | Two separate energy checks (label scan and `consistency.ts`), not compared case by case | OPEN |
| PD-2 | Label reading takes 10–40 s per photo on this PC | OPEN (part of OB-4) |
| PD-3 | The camera turning off on a hidden page has no browser test | OPEN (OB-1 covers it on the phone) |
| PD-5 | The import browser suite timed out once (the file input not ready within 15 s) and passed on every re-run. A timing flake in the test, not seen again | OPEN (watch) |
| PD-6 | One disposable test account (`qa-cr20-ex-webkit-…@example.test`, no data) remains on `fitdb_test_isolated`: the scratch WebKit run can't sign in over http to delete it through the app (the known Secure-cookie limit) | OPEN (low). Not deleted by hand |
| PD-7 | **Independent review** of the exercise search and fallback changes, as the model router recommends for a change across several parts of the app | OWED |
| PD-4 | **Seven other test suites read or log on "today"** (`e2e-label-pdf`, `e2e-label-scan`, `e2e-meal`, `e2e-nutrition`, `e2e-pwa`, `e2e-ux`, `nutrition-api`). They could fail if a run crosses midnight, as hardening did. **Test-only. The app's dates are correct** | OPEN (low). The fix is the same as T-1, applied when each is next touched |

## 5. OB-4: the proposed label-reader benchmark (not started)

**What's proposed:** PaddleOCR (PP-OCR detection and recognition, ONNX), run on this PC. Nothing leaves it.
**What it needs:** one direct dependency (`onnxruntime-node`, already present under `@huggingface/transformers`) and a model download of tens of MB.
**Until approved:** nothing is installed or downloaded.

**The comparison**, current reader against the candidate:
- **Same images:** your photo, the 52 development and 39 held-out photos (CR-0012), and the 21 Open Food Facts photos.
- **Same rules:** a value is given only when it's read with certainty; nothing is saved without you.

| Measure | How |
|---|---|
| Accuracy | Wrong values given, of values given. Must stay 0, or say exactly which |
| Coverage | Values read right out of the reference values, per field (kcal, protein, carbs, fat, fiber, serving size) and in total |
| Latency | Median and 90th percentile per photo, on an otherwise idle PC, with the same warm-up for both |
| Memory | Peak working set of the server process while reading |
| Deployment compatibility | Windows and Linux; native binary availability for the server's Node version; model size and licence; no network at run time; behaviour when the model is missing |

## 6. OB-5: exercise library and manual fallback (CR-0020 addendum): audit findings

The audit was read-only (code and read-only SQL); nothing was changed.

| ID | Finding | Kind |
|---|---|---|
| X-1 | 47 built-in exercises, the same in `prisma/seed.ts` and on `fitdb_test_isolated`, with no case duplicates. People's own exercises: 689 across 302 accounts (nearly all test accounts), none reusing a built-in name | Inventory |
| X-2 | **FIXED (2026-11-11).** **The 200-row cap.** The exercise picker and the import review load `GET /api/exercises` once, with no query, which returns at most 200 rows by name; search then filters on the device. Once built-ins plus a person's own exercises pass 200, the later ones silently vanish from the picker, its search and import matching | **Latent defect.** Becomes real with a larger library, or a person with many own exercises |
| X-3 | **FIXED (2026-11-11):** one shared matcher for the picker and import, with reviewed aliases. Was: picker search was a plain substring match. "RDL", "DB Bench", "Lat Pull Down" and "Incline DB Press" find nothing. Abbreviations exist only in import matching, for ranking suggestions | Gap |
| X-4 | **FIXED (2026-11-11):** an equipment filter beside the search. Was: no equipment filter in the picker (muscle only) | Gap |
| X-5 | **FIXED (2026-11-11):** the shared picker, with the row's suggestions first. Was: the import review picked each exercise from a long dropdown of the whole library, with no search | Gap |
| X-6 | **FIXED (2026-11-11):** a New program start screen ("Build the days here" with no file), "Add a day", Move up and down, and "Enter the plan by hand" after a failed file too. Was: the multi-day "Enter the plan by hand" editor opened only after a file was read and found no days. There's no direct "new program from scratch": you create plans one by one, then group them | Gap |
| X-7 | Already present: the plan editor (sets, rep range, weight in kg/lb, rest, notes, reorder, remove, save, edit later); custom exercises; programs from 2+ plans; scheduling only by the person; the import review's recovery tools (CR-0018) | Existing |
| X-8 | Of the candidates, only "Bent-Over Dumbbell Reverse Fly" exists already, as "Rear Delt Fly" (an alias). Many are variants of existing exercises. Three are time- or distance-based (Side Plank, Hollow Body Hold, Farmer's Carry). Some equipment would be approximated: Smith machine, EZ-bar, trap bar, landmine, T-bar, medicine ball. There's no muscle group for the tibialis or the adductors | Data limits (no new columns without approval) |

## 7. Changes to this register

| Date | Change |
|---|---|
| 2026-11-11 | Created from CR-0020 and the owner's review 16 (gap register) and review 17 (exercise addendum) |
| 2026-11-11 | **T-1, FIXED (test-only):** the hardening suite depended on the system date. It logged on one day, then read "today", so a run across midnight failed (`0 !== 7`). It now fixes its day once from the server, opens date-taking pages on it, and reads that day and the next (the meal page has no date). **Proof:** `E2E_START_DAY_OFFSET=-1` starts it on yesterday, reproducing the after-midnight state: entries were logged on both days and the suite passed. Passes with `FOOD_RESOLVER_V2` off and on. No app date or diary behaviour changed |
| 2026-11-11 | PD-4 added: seven other suites with the same date dependency |
| 2026-11-11 | OB-5 and section 6 added: the exercise addendum is audited and awaiting product review and the owner's approval |
| 2026-11-11 | **OB-5 progressed.** The product review (`FEATURE_DECISIONS.md`) and the owner's approval of the reviewed scope. **Built:**<br>• X-2: the full list past 200;<br>• X-3: shared search and import matching with reviewed aliases;<br>• X-4: the equipment filter;<br>• X-5: the picker in the import review;<br>• X-6: New program → Build the days here, Add a day, Move up and down, and by hand after a failed file.<br>Hand-built programs are saved as the person's own (origin "manual"). The classification table is waiting for the owner (OB-5). No exercise was added or seeded. Build `LlAoLl0NY3zF-FJy1_ny2` |
| 2026-11-11 | **Two defects found by screenshot at phone width, before any release, both fixed:** the picker's search box was squashed by the new equipment filter; a hand-added exercise said "The plan says “”" |
