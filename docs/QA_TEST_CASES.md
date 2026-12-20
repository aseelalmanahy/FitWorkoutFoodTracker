# QA test cases: UI inventory and acceptance criteria

Started 2026-11-10 by Claude Code, under the owner's permanent instruction: every application feature is tested in a real browser (clicks, forms, valid and invalid input, navigation, visible feedback, save and reload, console and network errors, desktop and phone), and recorded as PASS, FAIL or BLOCKED in `docs/QA_TEST_RESULTS.md`.

- **Inventory:** each screen of the app (36 pages under `src/app`) and what must be true of it.
- **Detailed cases:** written for BUG-01 and BUG-02 below. The other areas list their acceptance criteria and are expanded into numbered cases when they are next changed or tested.
- **Results:** this file says what to test; `QA_TEST_RESULTS.md` says what was actually run. A case with no result there has **not been run** in this cycle.
- **Earlier manual steps:** `docs/MANUAL_UI_TESTING_GUIDE.md` keeps the owner's step-by-step checks (A.1–A.24, X.1–X.13).
- **Data rules:** test with a throwaway account made through sign-up on a temporary server, deleted through the app afterwards. The demo account is only ever read (every write blocked). The owner's data is never changed.
- **Viewports:** desktop 1280 × 900, phone 390 × 844; layout checks also at 320 px where noted.

## Inventory by area

| Area | Pages | Acceptance criteria (summary) | Related automated suites | Detailed cases |
|---|---|---|---|---|
| Sign-up and sign-in | `/register`, `/register/complete`, `/login`, `/forgot-password`, `/reset-password`, `/onboarding` | Emailed link completes sign-up; wrong password refused with a message; reset link sets a new password once; onboarding confirms the date of birth; no account enumeration in messages | e2e-smoke, production-security-e2e, privacy-e2e | To write |
| Account and privacy | `/account`, `/account-deleted`, `/account-restricted`, `/privacy`, `/terms`, `/profile` | Export downloads the person's data only; delete needs password and "DELETE", signs out everywhere, and the account can't sign in again; profile edits save and reload | account-data-e2e, privacy-e2e, profile-minimization-e2e | ENV-2 (deletion) used as clean-up below |
| Today | `/dashboard` | Today's workout, exceptions explained (UI-06B), nutrition summary; nothing changes by itself | ux-e2e, readiness-e2e | Manual guide A.14 |
| Workouts and programs | `/workouts`, `/workouts/plans/new`, `/workouts/plans/[id]`, `/workouts/programs/new`, `/workouts/programs/[id]`, `/workouts/programs/[id]/activate`, `/workouts/schedule`, `/workouts/import` | Create, edit, reorder and remove; Add existing workout and Remove from program ask first and Cancel changes nothing (UI-05B/C); schedule draft saves only on Save; import never invents exercises | ux-e2e, workout-import, e2e-smoke | Manual guide A.10–A.16 |
| Logging a workout | `/workouts/session/[id]`, `/workouts/history`, `/workouts/history/[id]` | Sets save and survive reload; One exercise / Full workout keep inputs (UI-10); swap and switch back (GYM-01); Finish is held while a set saves; history is read-only | ux-e2e, gyms-e2e, workout-sets | Manual guide A.17–A.18 |
| Gyms | `/workouts/gyms` | Gyms and machines saved per person; alternatives marked by equipment, never hidden | gyms-e2e | To write |
| Nutrition diary | `/nutrition`, `/nutrition/history`, `/nutrition/targets` | Entries add, edit, delete and survive reload; unknown values shown as "—", never 0; targets apply from their date; date navigation | e2e-nutrition, nutrition-targets-e2e | B1-5, B2-U1, B2-U4, B2-U6, B2-U7 below |
| Food search and barcode | `/nutrition/add` | Only genuine USDA, Open Food Facts and the person's own foods; no seeded demo food; provider failures said plainly, never replaced; barcodes checked before lookup | e2e-nutrition, provider suites (API) | **BUG-02 cases below** |
| Label scan | `/nutrition/scan` | Valid labels accepted, also photographed on a whole package; nothing invented; values not found are described truly; non-labels and bad files refused; values checked and confirmed before saving | label-local, label-scan, label-pdf | **BUG-01 cases below** |
| Meal photo | `/nutrition/meal` | Candidates only, each confirmed by the person; no invented amounts | label-local (meal checks) | To write |
| Progress and weight | `/progress`, `/progress/[exerciseId]`, `/progress/weight` | Charts match logged data; weight entries save and reload; no claim of more precision than the method | weight-e2e | Manual guide X.9 |
| Feedback | `/feedback`, `/admin/feedback` | Feedback sends and Back returns to the page it came from (UI-11); admin page only for admins | feedback-api (API) | Manual guide A.19 |
| Navigation and layout | every page | Side bar on desktop, bottom bar on phones with 6 items fitting at 320 px; no sideways scrolling; nothing hidden under the bottom bar; light and dark readable | ux-e2e, csp-e2e | Manual guide A.21, X.8, X.13 |

## BUG-01: nutrition label recognition

Fixture: the owner's original photo, the back of a Realgood chicken bag (1,500 × 1,500), whose printed values are: serving 4 oz (112 g), 5 servings, 170 kcal, protein 23 g, carbohydrate 5 g, fat 6 g, fibre 1 g, sodium 310 mg. These are what the app's output is checked against; they are never given to the app.

| ID | Viewport | Steps | Acceptance criteria |
|---|---|---|---|
| B1-1 | Desktop | Scan a label → choose the original photo → Continue → Use this | Accepted (HTTP 200), not "doesn't look like a nutrition label". Every value shown equals the printed one or is empty; none is a different number |
| B1-2 | Desktop | Look at the fields left empty | Each says "Not found on photo", never "Not on label" or "isn't on the label"; the blockers say "wasn't found on the photo… If the label shows it, enter it"; Save is disabled |
| B1-3 | Desktop | Type "abc", then "-5", in Fat | Each is refused with a message; Save stays disabled |
| B1-4 | Desktop | Enter name, 112 g, protein 23, carbs 5, fat 6, fibre 1; tick "I compared these values…"; Save | Saved to My foods; not added to the diary |
| B1-5 | Desktop | Search the saved food, add it to Lunch, reload the diary twice | Found under My foods; the entry and 170 kcal are there after each reload |
| B1-6 | Desktop | Scan a picture that isn't a label (a workout plan) | Refused: "This doesn't look like a nutrition label…" (HTTP 422) |
| B1-7 | Phone | Scan the photo cropped to the panel | Accepted; every value equal to the printed one or empty |
| B1-8 | Phone | Scan the original photo | Accepted, calories 170; no sideways scrolling at 390 px |
| B1-9 | Phone | Choose a text file named .jpg | Refused with a message; no scan |
| B1-10 | Phone | Choose a 20 × 20 image | Refused: too small to read; no scan |

## BUG-02: no demo results in food search

| ID | Viewport | Steps | Acceptance criteria |
|---|---|---|---|
| B2-D1 | Desktop, phone | Demo account (read only) → Add food, before typing | Recent lists no seeded "(demo)" food |
| B2-D2 | Desktop, phone | Demo account → search "chicken breast", "banana", "whole egg", "rolled oats" | Only USDA and Open Food Facts records; no "(demo)" food; no test-data notice |
| B2-D3 | Desktop, phone | Demo account → My foods filter → "banana" | "None of your foods match", count 0 |
| B2-U1 | Phone | Test account → + Custom food "My protein oats (demo)" with a barcode → Save and continue → add to Breakfast | Created and logged: a person's own food is never hidden, whatever its name |
| B2-U2 | Phone | Search "protein oats" | Found under My foods, beside USDA and Open Food Facts results |
| B2-U3 | Phone | Scan a package → type that barcode → Look up | Finds that custom food |
| B2-U4 | Phone | Type 3017620422003 → Look up → confirm → add to Snacks | Nutella, from Open Food Facts; logged |
| B2-U5 | Phone | Type "123", then "3017620422004" (wrong check digit) | Each refused before any lookup |
| B2-U6 | Phone | USDA foods → "banana" → add one | Genuine USDA records; logged |
| B2-U7 | Phone | Add food (Recent), then the diary, reload | Recent lists the person's own foods; all 4 entries kept after reload |
| B2-U8 | Desktop | Same diary and a search at 1280 px | Entries shown; no "(demo)" food |
| B2-F1 | Desktop, phone | Server with both providers unreachable → search "banana" | Each source says it couldn't be searched; no records substituted; no demo food |
| B2-F2 | Desktop, phone | Same server → type a valid barcode → Look up | Says the food database couldn't be reached; no product shown |
| ENV-1 / ENV-2 | Desktop | Sign up a throwaway account; at the end delete it through Profile → Delete my account | Account usable for the tests; afterwards it can't sign in, and its foods and entries are gone |

## Added 2026-11-10, round 2

- **BUG-01 synthetic matrix** (`src/lib/server/labels/label-ocr-matrix.test.ts`, automated, real OCR): 10 label scenes and 6 non-label scenes.
  - Labels: a US panel on a package at 16, 12 and 9 px print; on the right side; an EU two-column table; turned 90 and 180 degrees; tilted 3 degrees at JPEG 60; cropped at 12 and 9 px.
  - Non-labels: a package back without its panel, front-of-pack claims, a receipt, a workout plan, a recipe, no text.
  - Acceptance: 0 wrong values in every label scene; every non-label rejected; accuracy recorded per scene, not asserted, except that the 16 px package is accepted.
- **Browser (desktop):**
  - R2-L4a: name and brand badges say "Enter from the label".
  - R2-L4b: the manual column claims nothing about the photo.
  - R2-L1: nothing from a "per bar" column is pre-filled.
  - R2-A2: invalid fibre is refused.
  - R2-A4: a 7-digit custom barcode is found by search.
  - R2-REG: a search and a reload regression.
  - B2-H1 (desktop, phone): the demo account's diary history with seeded foods is still shown.

## Added 2026-11-10: image and document import accuracy

- **Workout import corpus** (`src/lib/workout-import/import-corpus.test.ts`, automated). 23 inputs, scored per exercise on name, sets, reps, weight, day, extra rows and library match:
  - 7 text, 3 CSV, 2 DOCX, 1 XLSX;
  - 6 rendered images, through the real OCR;
  - 2 unrelated images;
  - 2 real images (local only).
  - Acceptance: no exercise from an unrelated image; no wrong library autofill; accuracy recorded per input.
- **Label OCR:**
  - the synthetic matrix (above);
  - the real-photo evaluation (`src/lib/server/labels/eval/real-photos.test.ts`, local photos): 0 values disagreeing with the reference; recall recorded.
- **Browser, nutrition:**
  - NF-1: package label → review (only supported values, no OCR text) → complete → save exactly → log → reload;
  - NF-2: per-bar label (no per-bar values; "100 g" serving name);
  - NF-3: non-label refused;
  - NF-4: USDA filter + barcode message.
- **Browser, workouts:**
  - WF-1: CSV → schedule preview → save, read back exactly;
  - WF-2: DOCX days in order;
  - WF-3: PDF text layer;
  - WF-4: unrelated image;
  - WF-5: real image (local only);
  - WF-6: phone, image → schedule beside an existing plan.

## Added 2026-11-10, round 2: import system fixes

- **Workout corpus additions:**
  - X2: a workbook with Push, Notes, Pull, a hidden sheet and Legs;
  - I7: red day headings over the row above;
  - I8: a plan in blue, with red headings.
  - Names are scored as the review shows them; unclear rows are counted apart and never as found.
- **API** (`workout-import-api.test.cjs`):
  - D16: a retry with any of 5 kinds of edit is refused (409, naming the program), with nothing made or changed;
  - a separate save is exact;
  - a retried new exercise isn't duplicated.
- **Browser (`qa-import2`):**
  - NF-1: nutrition photo → review (only supported values) → save → diary → reload;
  - BASE: an existing scheduled program;
  - WF-D16a: a lost answer, then an edit, then Save → refused, edit kept → separate save, both exact;
  - WF-D16b: a lost answer, then Save unchanged → the same save, no duplicate;
  - WF-D9-D15: a 35-exercise day is limited with a warning; adding to a full day is refused, then allowed once there's room;
  - WF-D17: a workbook's sheets, then one chosen sheet saved exactly;
  - WF-OCR-FIX: an unclear row and a repaired name, corrected by hand, saved exactly;
  - WF-PHOTO (phone): red day headings → 3 days → scheduled → the existing slots kept;
  - EXISTING: the earlier program, schedule and diary unchanged.
- **Label hold-back** (`label-extraction.test.ts`, `anthropic.test.ts`): unsupported, negative, impossible and contradictory values are held back; kJ is kept as printed; applying it twice changes nothing; the provider path works end to end with a mocked answer.

## Added 2026-11-10, round 3: for review 2 of CR-0006

- **D16 concurrency** (`workout-import-api.test.cjs`): 5 identical saves at once give 1 program, 1 plan, 1 slot and 1 new exercise. Two different payloads at once with one key give one 200 and one 409, and the stored values are the winner's.
- **D17 safety** (`documents.test.ts`):
  - External, `..` and missing workbook links are skipped, and nothing is fetched;
  - broken workbook XML falls back to the sheet files;
  - no sheet gives a clear error;
  - a lying, oversized or encrypted sheet is refused.
- **Review rows** (`review-row.test.ts`):
  - unclear names are never a name, choice or match;
  - repaired names are only suggested;
  - what was read is kept;
  - nothing missing is filled in.
- **Zeros** (`label-extraction.test.ts`): a printed 0 stays read and fills "0"; an unreadable value stays empty with its reason; a 0 its text doesn't show is held back.
- **Browser:**
  - NF-ZERO;
  - NF-CONFLICT;
  - FS-U1: a custom "(demo)" food is found by search, by barcode and in Recent;
  - FS-U2: USDA and Open Food Facts records match each provider's own public API;
  - FS-D1 to FS-D3: the demo account, read only: Recent, search of the seeded names, "My foods", barcode;
  - WF-OCR-RELOAD.

## Added 2026-11-10, round 4: for review GR-0007

- **WI-D16b** (`workout-import-api.test.cjs`):
  - a retry changing a created exercise's muscle, equipment, or name case with a muscle is refused (409), and nothing is changed;
  - a reused exercise (own or library) is the same save;
  - saves racing on one key that differ only in muscle → one 200 and one 409;
  - 5 identical at once → 1 exercise.
- **BUG-01, mandatory fixture:** with `REQUIRE_OWNER_PHOTO=1`, the owner's original photo must be present (it is never committed). A field-by-field report is written with `OWNER_PHOTO_REPORT_OUT`.
- **MEAL-AI-01** (`local-clip.test.ts`, real model):
  - the owner's package photo names no dish;
  - none of the 21 real Open Food Facts package photos is named as a dish;
  - the 35 real meal photos keep the measured rate.
- **Browser:**
  - BUG01-DESK and BUG01-PHONE: the owner's photo, field by field, as shown;
  - BUG01-SAVE: the missing values entered, saved, logged, kept after a reload;
  - MEAL-PKG: the package photo, with no dish named and the message;
  - MEAL-REAL: a real meal still suggested;
  - WF-D16B: a lost answer, then a muscle change, then Save → refused;
  - FS-D1 to FS-D3 (demo account, read only), FS-U1, FS-U2.
- **WebKit:** interrupted prefetches reproduced on purpose (`qa-r4.cjs webkit`). The browser tests ignore only that message, with or without a query before `_rsc`.

## QA-1217 fixes (2026-12-17): the 32 findings of the whole-app bug hunt

- **Unit tests:**
  - `units.test.ts`: quarter-plate weights, an unchanged weight stored exactly in both units, no "12 in" (QA17-4, 29);
  - `overload.test.ts`: the comparison during a workout (QA17-17); `exercise-progress.test.ts`: 0-rep sets (QA17-21);
  - `program-run.test.ts`: a deleted plan's workouts, one performance per workout, extending an ended period (QA17-3, 15, 30);
  - `active-program.test.ts`: what's still to do today (QA17-6);
  - `validation.test.ts`: label rounding accepted, impossible labels still refused, sign-in password (QA17-7, 24);
  - `parse.test.ts`: a weight after the reps, thousands separators, rep ranges unchanged (QA17-8);
  - `time.test.ts`: every day of 2026 in 9 time zones (QA17-23);
  - `api.test.ts` (client and server): messages in words, null characters (QA17-22, 24);
  - `access.test.ts`: signing in right after a reset that followed failed tries (QA17-14);
  - `converted-quantity.test.ts` (QA17-26).
- **Browser, throwaway account, production build, stubbed food services:** the original reproduction of each finding, run again, plus:
  - Today with two workouts scheduled, one finished and several others done that day;
  - a period kept when weekdays change, ended when its program is deleted, and its report before and after a plan is deleted;
  - a failed log out, a failed set edit, a failed start with a new gym then a retry under another name;
  - a diary entry's unit changed while its food is held back; a failed food source searched again;
  - a page left open past midnight (the browser's clock moved on); the units changed while a weight is typed;
  - `/login`, `/register` and `/forgot-password` with scripts off.

## QA-1217 final scope (2026-12-17): decisions A to E

- **Unit tests:** `exercise-progress.test.ts` (no target: performed, never completed; counted apart; History text), `validation.test.ts` (a 1 g serving refuses 1.4 g of fat; each rounding step at its boundary; real labels and converted sizes accepted), `server/workout-sets.test.ts` (renaming holds the workout; a finished one isn't renamed), combined copy only: `api.test.ts` (a deadline without `AbortSignal.timeout`), `workout-sets.test.ts` (a changed last set is refused).
- **Guarded, real database and server** (`workout-sets`): every edit (add, remove, reorder, note, rest, change set, delete set, rename, workout notes, discard) on a finished workout from either device → 409, nothing changed; someone else's → 404; in progress → saved; an edit waiting behind the finish → refused; an edit ahead of it → in the finished workout; both sent at once, 4 rounds each → either saved first or refused, and the answer says which; two devices deleting the same set or exercise; four exercises added at once get their own places.
- **Guarded** (`session-targets`): a repeat keeps the recorded numbers after the plan changes or is deleted; starting the plan uses it as it is now; an old workout shows "Target not recorded" in History and on Today, and repeating it records none.
- **Combined copy** (`workout-lifecycle`, `e2e-workout-lifecycle` in Chromium and WebKit): a deleted set's time is never offered or saved, deleted on the phone or on another device; a Finish that stalls, loses its answer, or has no connection frees the dialog within about 30 s, says what's known, and finishes once.

## BH-1219 bug hunt (2026-12-19)

- **Unit:** `parse.test.ts` (rests, several weights, weeks), `review-state.test.ts` (long notes, unreadable weight), `progress-programs.test.ts` (warm-up-only), `gym-compare.test.ts` (0 reps), `food-change.test.ts` (ounces), `gtin.test.ts` (UPC-E), `own-version.test.ts` (quantities), `correction-draft.barcode.test.ts` (unit), `pwa.test.ts` (old files), `time.test.ts`, `units.test.ts`, `deploy-config.test.ts`.
- **Guarded, real database and server:** `plan-concurrency` (4 tests, new); `gyms-api` (a swap of a swap restored, also after a repeat; the nth time of an exercise).
- **Browser (`bug-hunt-e2e`, new):** Chromium at 390 and 1280 wide: history paging and filters, two plans in a day, an exercise done twice, a swap of a swap, reload after logging, the plan editor's refusals, food quantities. No console error and no sideways scrolling.

## BH-1219 final verification (2026-12-19)

All in `scripts/e2e-bug-hunt.cjs`, at 390 and 1280 wide. `BUG_HUNT_FLOWS` picks flows; `BUG_HUNT_KEEP_GOING=1` reports every failure, for use against an old build.

| ID | Case | Expected |
|---|---|---|
| BHV-1 | "Use plan as written" with and without an added exercise | Asks only when something would be removed; Cancel keeps it |
| BHV-2 | Choose a machine, log a warm-up, delete it | The chooser goes, then comes back with the machine kept |
| BHV-3 | Open a machine exercise, and an ordinary one, from a past workout | That machine's history; the shared history |
| BHV-4 | Short swipe then tap; full swipe, tap, Delete, Cancel, Delete | Opens; closes; asks; keeps; deletes only that workout |
| BHV-5 | Builder weight abc, -5, 1001, 5000, 72,5 kg | A message for the first four and nothing saved; 72.5 saved |
| BHV-6 | A saved gym, then log out; then account deletion | Forgotten both times; kept while deletion isn't confirmed |
| BHV-7 | `plan-concurrency` on the code from before the hunt | Fails: it detects the original defect |

## Phase 2 fixes (2026-12-19)

Flows in `scripts/e2e-bug-hunt.cjs`, at 390 and 1280 wide unless noted.

| ID | Flow | Covers |
|---|---|---|
| QFV-1 | `periodEnds` | QF-1, QF-4 |
| QFV-2 | `periodPanel` | QF-6, QF-7 |
| QFV-3 | `newDay` | QF-2 |
| QFV-4 | `reportTruth` | QF-3, QF-9, QF-10 |
| QFV-5 | `phoneFields` (phone only) | QF-8 |
| QFV-6 | `chartMeasure` | QF-5 |
| QFV-7 | `validation.test.ts`, 4 new cases | QF-11 |
| BMP-1 | `node prototypes/body-map/muscle-explorer.check.cjs` | The Muscle Explorer prototype, Chromium and WebKit |
| CON-1 | `node prototypes/design-concepts/build.cjs <folder>` | The concepts: nothing runs past its screen, and the weight labels match the line |
| CAT-1 | `node prototypes/body-map/catalogue-report.cjs` | The catalogue: known muscles, no duplicates, real alternatives |

## QF-12, and one behaviour test for each fix (2026-12-19)

`reportTruth` (QFV-4) stopped on a label that old builds don't have, so its old failure proved nothing. Each bug now has its own flow in `scripts/e2e-bug-hunt.cjs`, using only what both builds have: `qf1`, `qf3day`, `qf3report`, `qf4`, `qf6`, `qf7`, `qf9`, `qf10`, `qf11`, `qf12`. `newDay` (QF-2), `chartMeasure` (QF-5) and `phoneFields` (QF-8) already did.

| ID | Where | Covers |
|---|---|---|
| QFV-8 | `program-run.test.ts` | QF-12: what a period becomes before, on and after its last day |
| QFV-9 | `session-targets` | QF-12: the report is the same one Finish gives; the program stays active; a second Continue is refused; later workouts and deleting the plan don't change it; an old hidden period is readable without being rewritten; another person can't open it |
| QFV-10 | `qf12` | QF-12 on the page, at 390 and 1280 wide |

## Exercise Explorer, step 1 (2026-12-19)

| ID | Where | Covers |
|---|---|---|
| EXP-1 | `exercise-filter.test.ts` | The mapping against the seed: exactly 128 exercises, 29 muscles, a main muscle each, agreeing with the group stored |
| EXP-2 | `exercise-filter.test.ts` | Every muscle and emphasis lists exactly its exercises, main and other apart, once each; every kind of equipment; gyms; all filters together; 500 matches aren't cut short |
| EXP-3 | `exercise-filter.test.ts` | A person's own exercise is never given a guessed muscle |
| EXP-4 | `exercise-filter.test.ts`, `exercise-search.test.ts` | Searching by a muscle's name; the old search results are unchanged |
| EXP-5 | `exercise-explorer-e2e` | The same in Chromium, Firefox and WebKit, by touch and mouse, with sizes, names, states, keyboard and focus |
| EXP-6 | `exercise-explorer-e2e` | Escape in the picker over the swap sheet closes only the picker |

## Exercise Explorer, step 2 (2026-12-19)

| ID | Where | Covers |
|---|---|---|
| EXP-7 | `body-figure.test.ts` | Both figures draw the same 29 muscles, and no others; each lists exactly its mapped exercises |
| EXP-8 | `exercises-page-e2e` | Every region in all four views answers a press, with the same exercises for both figures |
| EXP-9 | `exercises-page-e2e` | Map and buttons stay together; "Did you mean"; filters combine; gaps in words |
| EXP-10 | `exercises-page-e2e` | Details, similar movements, own exercises, focus in and back, and no request that writes |
| EXP-11 | `exercises-page-e2e` | Keyboard, names and states, 44px buttons, widths 320 to 1280, dark and forced colours |

| ID | Where | Covers |
|---|---|---|
| EXP-12 | `exercises-page-e2e` | On a phone the map starts closed, with filters and results in sight |
| EXP-13 | `exercises-page-e2e` | Any tap within 21px of a muscle's centre chooses it, or offers it as a 44px button |

### Phase 4, Stage 1

EXP-12 now applies to every screen size.

| ID | Where | Covers |
|---|---|---|
| EXP-14 | `exercises-page-e2e` | Filters: each choice applies at once, is named on the page, counted, and removable; focus and keyboard |
| EXP-15 | `exercise-explorer-e2e` | In the picker, equipment and gym stay in view at 320, 375 and 390px |
| EXP-16 | `exercise-explorer-e2e` | Loading, failed and empty states; gyms that can't be loaded |

| ID | Where | Covers |
|---|---|---|
| EXP-17 | `exercise-explorer-e2e` | The body map in all 8 routes to the picker, at 375px; a guard against a new, untested one |
| EXP-18 | `exercise-explorer-e2e` | The picker's map at 320, 390 and 1280px, dark, forced colours, by keyboard; Escape closes only the picker |

| ID | Where | Covers |
|---|---|---|
| EXP-19 | `exercise-entry-points-e2e` | All 13 places, phone and desktop: map button uncovered and in sight, muscle, results, choice saved. Replaces EXP-17 |
| EXP-20 | `exercise-entry-points.test.ts` | A new place can't be added without the map and a browser walk |
| PWA-NV1 | `exercise-entry-points-e2e` | An app left open offers the new version, and never reloads by itself |
