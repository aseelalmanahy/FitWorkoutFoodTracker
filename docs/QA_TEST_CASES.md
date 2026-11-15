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
