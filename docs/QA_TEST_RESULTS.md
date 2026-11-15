# QA test results

What was actually run, in a real browser or by the automated suites, with PASS, FAIL or BLOCKED. Cases are defined in `docs/QA_TEST_CASES.md`. Append new runs at the end; never edit an earlier one.

---

## Run 2026-11-10 (01:40–01:55 EST): BUG-01 and BUG-02, real browser

**Run by:** Claude Code. **Not reviewed** by ChatGPT or the owner yet.

**Code:** uncommitted changes in `FitWorkoutFoodTracker-ux2`, branch `feature/owner-fixes`, base commit `939800f`, production build of those changes.

**Environment:**
- **QA server:** temporary `next start` on `127.0.0.1:3410`, against the marked test database `fitdb_test`, with:
  - the real USDA FoodData Central (key from `.env.test`, never printed) and the real Open Food Facts;
  - on-device OCR (`LABEL_OCR=local`) and no paid AI;
  - test sign-up open, with mail to a local folder.
- **Failure server:** a second temporary server on `127.0.0.1:3411`, the same except that USDA and Open Food Facts point at a closed local port (`127.0.0.1:9`).
- **Browser and sizes:** Playwright Chromium at 1280 × 900 (desktop) and 390 × 844 (phone).
- **Unchanged:** the owner's app on `localhost:3400` was not touched.

**Data:**
- The demo account was only read; every write was blocked in the browser (B2-D-writes).
- Everything else used a throwaway account, `qa-bug0102-<time>@example.test`, made through sign-up and deleted through Profile → Delete my account (ENV-2).
- Afterwards: 0 `qa-bug0102-` accounts, 0 of their foods; the demo account still has 191 food entries and its 17 seeded foods; its programs, schedule and workouts are unchanged since the previous check.

**Watched in every case:**
- console errors and page errors;
- failed requests, and every HTTP status of 400 or more except the ones the case expects (for example 422 for a non-label).

Any of these makes the case FAIL.

### Final results: 38 PASS, 0 FAIL, 0 BLOCKED

| Case | Viewport | Result | What was seen | Screenshot (`docs/screenshots/qa-2026-11-10/`) |
|---|---|---|---|---|
| ENV-1 | desktop | PASS | Signed up through the emailed link, onboarded | ENV-1-desktop.png |
| B1-1 | desktop | PASS | Original photo accepted; calories 170, servings per container 5; protein, carbs, fat, fibre empty (none wrong) | kept out: shows the retailer's photo |
| B1-2 | desktop | PASS | 5 "Not found on photo" badges, no "Not on label"; blockers say "It wasn't found on the photo, so it won't be guessed"; Save disabled | kept out: shows the retailer's photo |
| B1-3 | desktop | PASS | Fat "abc" and "-5" → "Fat: Enter a number, such as 12."; Save disabled | kept out: shows the retailer's photo |
| B1-4 | desktop | PASS | After entering the values and ticking "I compared these values…": "Saved to My foods. It hasn't been added to your diary." | kept out: shows the retailer's photo |
| B1-5 | desktop | PASS | Found under My foods, added to Lunch; 170 kcal there after two reloads | B1-5-desktop.png |
| B1-6 | desktop | PASS | Workout-plan picture → HTTP 422 "This doesn't look like a nutrition label…" | kept out: third-party picture |
| B1-7 | phone | PASS | Photo cropped to the panel accepted; all five values empty (the two readings disagreed; nothing wrong shown) | kept out: shows the retailer's photo |
| B1-8 | phone | PASS | Original photo accepted, calories 170; no sideways scrolling at 390 px | kept out: shows the retailer's photo |
| B1-9 | phone | PASS | A text file named .jpg refused in the browser ("Photo or PDF of a nutrition label: JPEG, PNG, WebP or PDF") | B1-9-phone.png |
| B1-10 | phone | PASS | 20 × 20 image refused: "The selected area is too small to read." | B1-10-phone.png |
| B2-D1 | desktop, phone | PASS | Demo account: Recent lists no "(demo)" food | B2-D1-*.png |
| B2-D2.1–.4 | desktop, phone | PASS | "chicken breast", "banana", "whole egg", "rolled oats": 25 USDA + 25 Open Food Facts each; no "(demo)" food; no test-data notice | B2-D2.*.png |
| B2-D3 | desktop, phone | PASS | My foods filter, "banana": "None of your foods match", count 0 | B2-D3-*.png |
| B2-D-writes | desktop, phone | PASS | No write attempted by the demo phase | — |
| B2-U1 | phone | PASS | Own custom food "My protein oats (demo)" with barcode 2942900071224 created and logged to Breakfast | B2-U1-phone.png |
| B2-U2 | phone | PASS | Search "protein oats": 1 My foods + 25 USDA + 25 Open Food Facts; own "(demo)" food found | B2-U2-phone.png |
| B2-U3 | phone | PASS | Typed barcode 2942900071224 → that custom food ("My food") | B2-U3-phone.png |
| B2-U4 | phone | PASS | Typed 3017620422003 → Nutella, Open Food Facts, 539 kcal/100 g; logged to Snacks | B2-U4-phone.png |
| B2-U5 | phone | PASS | "123" and "3017620422004" (wrong check digit) refused before any lookup | B2-U5-phone.png |
| B2-U6 | phone | PASS | USDA foods "banana": 25 USDA records; "Banana, raw" logged | B2-U6-phone.png |
| B2-U7 | phone | PASS | Recent lists the account's own foods; 4 entries (1,227 kcal) unchanged after reload | B2-U7-phone.png |
| B2-U8 | desktop | PASS | Diary entries shown; "chicken breast" 25 + 25, no "(demo)" | B2-U8-desktop.png |
| B2-F1 | desktop, phone | PASS | Providers unreachable: "USDA foods … couldn't be searched: Could not reach the food database" (then, after repeated failures, "temporarily unavailable"), the same for Open Food Facts; 0 records shown, nothing substituted | B2-F1-*.png |
| B2-F2 | desktop, phone | PASS | Barcode with Open Food Facts unreachable: "Could not reach the food database." / "This food database is temporarily unavailable."; no product shown | B2-F2-*.png |
| ENV-2 | desktop | PASS | Throwaway account deleted through Profile → Delete my account; signing in again refused | ENV-2-desktop.png |

The failure server also shows the "Test data: … small local test sample" notice, because its provider addresses are local. That notice only appears on a test-configured server.

### Earlier attempts in this run that did not pass: all traced to the test script, none to the app

| Attempt | Case | Why it didn't pass | Cause | Fix to the test |
|---|---|---|---|---|
| 1 | B2-D3 (both) | "no empty state shown" | The app showed "None of your foods match "banana""; my check looked only for other wordings | Check widened |
| 1 | B1-4, then B1-5 | Save disabled | The app requires ticking "I compared these values with the label, and they're correct" (its safeguard). My test didn't tick it | Test ticks it |
| 1 | B1-10 | Timeout | The app correctly refused the image ("too small to read") before scanning; my test waited for the next step | Test reads the refusal |
| 1–2 | B2-U1, then U2, U3, U7, U8 | Selector errors | "Name" also matched "Serving name"; the Barcode field's accessible name is "Barcode Optional" (its hint is inside the label) | Exact and prefix selectors |
| 1 | ENV-2 | Selector error | "Password" matched 3 fields | Selector scoped to the dialog |
| 1–3 | B2-F2 (both) | "no failure message" | The app said "Could not reach the food database."; my check lacked that wording, and counted the expected 502 as a failure | Check widened; expected 502 allowed |

**Clean-up incident:** after the first failed ENV-2, my script deleted its note of the throwaway account's password, although the account still existed. I recovered it through the app's own screens:
1. Forgot password (ENV-3, the first try failed on a selector);
2. the unused reset link from the local mail folder;
3. Delete my account.

The script now forgets an account only after a successful deletion. All three throwaway accounts created during the run were deleted through the app.

### Automated suites run with these changes (2026-11-10)

| Check | Result |
|---|---|
| Type check (`tsc --noEmit`, the project's lint) | Clean |
| Unit tests (`vitest run`) | 2,392 passed, 4 skipped, 0 failed |
| Production build | Clean |
| Guarded suites (throwaway database, stand-in providers) | label-local, label-scan, label-pdf, label-unconfigured, label-pdf-unconfigured, e2e-nutrition: all PASS |
| Guarded suites, earlier the same day, before the wording fix | nutrition-api 79/79, provider-protection 7/7, provider-malformed 4/4, provider-config 1/1, usda-missing-nutrients 4/4, e2e-smoke, demo-account 36/36: all PASS |

### Not run in this cycle

- Everything in `QA_TEST_CASES.md` outside BUG-01 and BUG-02.
- `demo-account-e2e`, which only runs against the owner's `fitdb_test` and writes there.
- Real camera barcode scanning (typed barcodes only).
- Browsers other than Chromium for these cases.

---

## Run 2026-11-10, round 2 (03:10–04:05 EST): answering independent review 1

**Run by:** Claude Code, after Review 1 (`docs/CHATGPT_REVIEW_HISTORY.md`). Not reviewed yet.

**Code:** still uncommitted in `FitWorkoutFoodTracker-ux2`, branch `feature/owner-fixes`, base `939800f`.

**Environment and data rules:** as in run 1.
- A temporary server on `127.0.0.1:3410`, with real USDA and Open Food Facts, on-device OCR, no paid AI.
- One throwaway account, deleted through the app; the demo account only read.
- Afterwards: 0 test accounts and 0 test foods left. The demo account keeps 191 entries and 17 seeded foods; its programs, schedule and workouts are unchanged.

### A. Synthetic OCR matrix: safe rejection and extraction accuracy, recorded separately

`src/lib/server/labels/label-ocr-matrix.test.ts`, run through the real OCR after image validation. Rendered scenes are cleaner than real photos, so the accuracy below is an **upper bound**, not a real-world figure. The OCR problem is **not** solved: this is 16 synthetic scenes and one real photo.

**Safe rejection (asserted):** 6 of 6 non-labels rejected; 10 of 10 labels with **0 wrong values**.

**Extraction accuracy** (each label has 7 checkable values: calories, protein, carbohydrate, fat, fibre, serving size, servings per container):

| Scene (1,500 × 1,500 unless cropped) | Result | Values read correctly | Wrong | Read |
|---|---|---|---|---|
| US panel on a package, 16 px print | accepted | 4 of 7 | 0 | protein 23, fat 6, serving 112 g, 5 servings |
| US panel on a package, 12 px | accepted | 1 of 7 | 0 | calories 170 |
| US panel on a package, 9 px (small) | accepted | 1 of 7 | 0 | calories 170 |
| US panel on a package, right side, 14 px | accepted | 3 of 7 | 0 | fat 6, serving 112 g, 5 servings |
| EU two-column table on a package, 16 px | accepted | 0 of 5 | 0 | — |
| 16 px package turned 90° | accepted | 4 of 7 | 0 | as 16 px |
| 16 px package upside down | accepted | 4 of 7 | 0 | as 16 px |
| 16 px package tilted 3°, JPEG quality 60 | accepted | 4 of 7 | 0 | as 16 px |
| Cropped to the panel, 12 px | accepted | 2 of 7 | 0 | calories 170, serving 112 g |
| Cropped to the panel, 9 px (padded to the app's 200 px minimum) | accepted | 3 of 7 | 0 | calories 170, fat 6, serving 112 g |
| Package back without its panel | rejected | — | 0 | — |
| Front of pack "23g PROTEIN · 170 CALORIES" | rejected | — | 0 | — |
| Grocery receipt | rejected | — | 0 | — |
| Workout plan table | rejected | — | 0 | — |
| Recipe ingredients | rejected | — | 0 | — |
| No text | rejected | — | 0 | — |

**How the safety results changed during the round:**
- **First matrix run (before the fixes below):** the EU table gave a **wrong value**, carbohydrate 45 g for a printed "4.5 g". The same happens with the code from before any BUG-01 change, so the defect was already there (D1 below).
- **Accuracy cost of the fail-closed fixes:** after the D1 and D2 fixes, the 16 px package reads 4 of 7 instead of 6 of 7, because calories and carbohydrate lines merge with the package's own text. The EU table reads 0 instead of 1.
- **The owner's photo** (local only) still reads calories 170 and 5 servings, with nothing wrong.

### B. Real browser, round-2 fixes (desktop 1280 × 900): 7 PASS, plus 2 history checks PASS

| Case | Result | What was seen | Screenshot (`docs/screenshots/qa-2026-11-10-round2/`) |
|---|---|---|---|
| ENV-1 | PASS | Throwaway account signed up and onboarded | ENV-1-desktop.png |
| R2-L4a | PASS | Owner photo: name and brand say "Enter from the label"; nutrients "Not found on photo"; no "Not on label"; calories 170 | kept out: shows the retailer photo |
| R2-L4b | PASS | "Enter the values myself": empty fields say "Enter from the label" | kept out: shows the retailer photo |
| R2-L1 | PASS | Synthetic "Per bar (40g) / Per 100g" label: calories, protein, carbohydrate and fat all empty, "This line has more amounts than the label's columns…"; Save blocked | R2-L1-desktop.png |
| R2-A2 | PASS | Custom food with fibre "abc": "Fiber must be a number (0 or more), or left empty…"; no request sent | R2-A2-desktop.png |
| R2-A4 | PASS | Custom food with barcode 1234567 found by typing it | R2-A4-desktop.png |
| R2-REG | PASS | "chicken breast": 25 USDA + 25 Open Food Facts; entry kept after reload | R2-REG-desktop.png |
| B2-H1 | PASS (desktop, phone) | Demo account, 2026-11-08 (read only): all 12 seeded-food entries still shown; no writes, no console errors | B2-H1-desktop.png, B2-H1-phone.png |
| ENV-2 | PASS | Account deleted through the app; signing in refused | ENV-2-desktop.png |

Run 1's 38 browser cases were not repeated. Their code paths only changed where the round-2 cases test them.

### C. Automated suites on the final code

| Check | Result |
|---|---|
| Type check | Clean |
| Unit tests | 2,427 passed, 4 skipped, 0 failed |
| Production build | Clean |
| Guarded suites | label-local, label-scan, label-pdf, label-unconfigured, label-pdf-unconfigured, nutrition-api 79/79, e2e-nutrition, provider-protection 7/7, provider-malformed 4/4, e2e-smoke: all PASS |
| Owner-photo tests | Without `fixtures/local/`: 3 skipped, 6 pass. With it: 9 pass |

---

## Run 2026-11-10, image and document import accuracy

**Run by:** Claude Code. Not reviewed yet.

**Code:** uncommitted in `FitWorkoutFoodTracker-ux2`, base `939800f`.

**Environment:** a temporary server (`127.0.0.1:3410`) on a fresh production build, `fitdb_test`, real USDA and Open Food Facts, on-device OCR, no paid AI.
- One throwaway account was deleted through the app.
- A first browser run's account was also deleted, after its test faults were fixed.
- Afterwards: 0 test accounts; the demo account keeps its 191 entries and 17 seeded foods; its programs, schedule and workouts are unchanged.

| Check | Result |
|---|---|
| Type check | Clean |
| Unit tests | 2,466 passed, 2 skipped (paid-AI evaluations) |
| Production build | Clean |
| Guarded suites | label-local, label-scan, nutrition-api 80/80 (with the new A5 test), e2e-nutrition, workout-import, workout-import-api 14/14, e2e-smoke: PASS. label-pdf: FAIL once (WebKit prefetch race, unrelated), then PASS twice |
| Workout corpus | See `docs/WORKOUT_IMPORT_ACCURACY_REPORT.md`, section 2: 0 wrong field values; 162 of 172 found |
| Label matrix | 0 wrong; 6 of 6 non-labels rejected; 25 of 68 values (37%) |
| Real label photos | 1 of 174 reference values read; 0 disagreeing |
| Browser | 11 of 11 PASS: NF-1–4, WF-1–6, ENV-1. Screenshots in `docs/screenshots/import-2026-11-10/`, WF-5 kept out |

**First browser run:** 8 of 11. The three failures were all test faults, fixed and re-run:
- WF-1 and WF-6 chose a file before the library had loaded;
- NF-4 matched the message in two elements.

---

## Run 2026-11-10, round 2: import system fixes

**Run by:** Claude Code. Not reviewed yet.

**Code:** uncommitted in `FitWorkoutFoodTracker-ux2`, base `939800f`.

**Environment:** a temporary server (`127.0.0.1:3410`) on a fresh production build, `fitdb_test`, on-device OCR, no paid AI.
- One throwaway account was made through sign-up and deleted through the app.
- Before and after, the demo account's data was fingerprinted (counts and hashes of food entries, plans, plan exercises, schedule, programs and workouts): **identical**. 191 food entries and 17 seeded foods; 0 test accounts left.
- 3410 stopped afterwards; 3400 up.

| Check | Result |
|---|---|
| Type check / production build | Clean / clean |
| Unit tests | Full unit suite: 2,488 passed, 3 failed, 2 skipped (paid evaluations). The 3 were route tests that expected unsupported values to be returned as read; they were changed to the stricter rule, and the file then passed 65 of 65, so 2,491 pass and 2 are skipped |
| Guarded suites | workout-import-api 16/16, workout-import, label-scan, label-pdf, label-local, nutrition-api 80/80, provider-malformed 4/4, provider-protection 7/7, label-unconfigured, label-pdf-unconfigured, e2e-smoke: **PASS**. label-scan and label-pdf first failed on 3 steps encoding the old fill-and-warn behaviour; those steps were changed to the stricter behaviour, then passed |
| Workout corpus | `docs/WORKOUT_IMPORT_ACCURACY_REPORT.md` section 6: 0 wrong values; 192 of 199 found |
| Lint | Not run: the project has no ESLint configuration |

**Browser (`docs/screenshots/import-2026-11-10-round2/`):**

| Case | Viewport | Result |
|---|---|---|
| ENV-1 sign-up and onboarding | desktop | PASS |
| NF-1 nutrition photo → review → save → diary → reload | desktop | PASS: kcal 170, protein 23, fat 6 and fibre 1 filled in; carbohydrate left empty and entered; every value the server returned was supported by its printed text; saved exactly; in the diary after reload |
| BASE existing program scheduled Mon/Wed/Fri | desktop | PASS |
| WF-D16a lost answer → edit → Save → refused → separate save | desktop | PASS: the edit was kept; the first program had 4 sets, the separate one 5 |
| WF-D16b lost answer → Save unchanged | desktop | PASS: `repeated`, one program |
| WF-D9-D15 35-exercise day; add to a full day | desktop | PASS (second attempt; see below) |
| WF-D17 workbook's sheets; one sheet saved | desktop | PASS |
| WF-OCR-FIX unclear and repaired names corrected by hand | desktop | PASS: saved exactly "Barbell Bench Press 3x8-12, Tricep Press Down 2x10-12, Seated Leg Curl 3x10-12" |
| WF-PHOTO red headings → 3 days → schedule Tue/Thu/Sat | phone | PASS: existing 3 slots kept; no sideways scroll |
| EXISTING earlier program, schedule and diary unchanged | desktop | PASS |
| ENV-2 account deleted through the app | desktop | PASS |

**Test faults, not app faults:**
- The first run didn't give the script its mail folder, so sign-up couldn't finish and every case failed. No account was made. Re-run with the folder.
- WF-D9-D15 then failed because the test clicked inside a collapsed list (it is collapsed by design when days were found). The test now opens it first; the case passed on the same account.

---

## Run 2026-11-10, round 3: review 2 of CR-0006 (CR-0007)

**Run by:** Claude Code. Not reviewed yet. Full evidence: `docs/qa-evidence/CR-0007/REVIEW_RESPONSE.md`.

**Code:** uncommitted, base `939800f`. The complete patch is `docs/qa-evidence/CR-0007/uncommitted-changes-vs-939800f.patch`.

| Check | Result |
|---|---|
| Type check | Clean |
| Unit tests | 2,501 passed, 2 skipped, 0 failed (86 files) |
| Guarded suites | nutrition-api 80/80, e2e-nutrition, label-pdf, label-local, label-unconfigured, label-pdf-unconfigured, provider-malformed 4/4, provider-protection 7/7, e2e-smoke, workout-import-api 17/17, workout-import: PASS. label-scan: FAIL once (the WebKit prefetch race of `/feedback`, also seen in round 1), then PASS twice |
| Browser, attempt 1 | 13 of 15. The 2 failures were test faults, with screenshots kept: WF-OCR-RELOAD looked on the program's page, which lists days, not exercises; EXISTING compared a diary that a later case adds to on purpose |
| Browser, attempt 2 | 15 of 15, on a new account |
| Browser, demo account (read only) | 4 of 4: Recent foods, search of the seeded names, barcode, and no write |
| Demo data | Fingerprint identical before and after; 0 QA accounts left |
| Port 3400 | The same process before and after (PID 53584, started 2026-11-09 17:47:37); answering |

**New browser cases:** NF-ZERO (a printed 0 stays 0), NF-CONFLICT (contradictory columns left empty, with the reason), FS-U1 and FS-U2 (custom "(demo)" food; USDA and Open Food Facts checked against their public APIs), FS-D1 to FS-D3 (demo account, read only), WF-OCR-RELOAD (a corrected plan after a reload).

**Screenshots:** `docs/screenshots/import-2026-11-10-round3/`.

---

## Run 2026-11-10, round 4: review GR-0007 (CR-0008)

**Run by:** Claude Code. Not reviewed yet. Full report: `docs/qa-evidence/CR-0008/REVIEW_RESPONSE.md`.

**Build tested:** a Next.js 15.5.28 production build of `FitWorkoutFoodTracker-ux2` (BUILD_ID `3ndCXg0gcsKpKKtyYDxnA`; base `939800f` plus uncommitted changes), on `127.0.0.1:3410`, against `fitdb_test`, with on-device OCR and the on-device meal model and no AI key. Port 3400 was not used for testing and wasn't touched.

| Check | Result |
|---|---|
| Type check | Clean |
| Unit tests (`REQUIRE_OWNER_PHOTO=1`) | 2,506 passed, 1 skipped (paid evaluation), 0 failed |
| Guarded suites | workout-import-api 20/20, workout-import, meal, meal-unconfigured, label-local, label-scan, label-pdf, nutrition-api 80/80, e2e-nutrition, e2e-smoke: all PASS |
| Browser, throwaway account | 9/9: BUG01-DESK, BUG01-SAVE, BUG01-PHONE, MEAL-PKG, MEAL-REAL, WF-D16B, FS-U1, FS-U2, ENV-1; then ENV-2 (deleted) |
| Browser, demo account (read only) | 4/4: FS-D1, FS-D2, FS-D3, no write |
| BUG-01, the owner's original photo | Detected as a label. 2 of 7 values read, both right (calories 170, servings 5); protein and carbohydrate "Couldn't read" with a reason; serving size, fat and fibre "Not found on photo". 0 wrong. **Accuracy not fixed** |
| MEAL-AI-01 | The owner's package photo: no dish (it was "pad thai"); real package photos named as a dish 20/21 → 0/21; real meals unchanged (23/35 first, 30/35 among three) |
| Demo data | Fingerprint identical before and after; 0 QA accounts |

**Screenshots:** `docs/screenshots/import-2026-11-10-round4/`. Those showing the owner's retailer photo are kept locally only (`.cache/qa-screenshots/round4-owner-photo/`, git-ignored).

---

## Run 2026-11-10, round 5: meal recognition false positives and false negatives (review GR-0008)

**Run by:** Claude Code. Not reviewed. Full results: `docs/qa-evidence/CR-0009/MEAL_RECOGNITION_TESTS.md`.

**What was tested:** the real on-device model on real public photos.
- Tuning set: 74 non-meal photos and meals in containers, the 22 label photos, and the 35 meals.
- Held-out 1: 33 photos.
- Held-out 2: 40 photos, new, never used to choose anything.

All photos were checked by eye before labelling. No application file was changed for this testing.

| Measure | Before (`939800f`) | Current code (CR-0008) | Containers + broad (measured, **not implemented**) |
|---|---|---|---|
| Genuine meals rejected, held-out 1 + 2 (false negatives) | 0 / 18 | **4 / 18** | 0 / 18 |
| Non-meal photos named as a dish, held-out 2 (false positives) | 8 / 28 | 4 / 28 | 4 / 28 |
| Labels named as a dish (tuning, 22) | 21 | 0 | 0 |
| Non-food objects named as a dish, held-out 1 + 2 | 10 / 34 | 7 / 34 | 3 / 34 |

**Found:** MEAL-AI-02. The CR-0008 packaging pass rejects genuine meals in containers (lunch boxes, an airline meal, a school tray). Not fixed.

**The samples are too small for release approval**, and the model can't be called generally accurate.

---

## Run 2026-11-10, round 6: meal classification and identification, and BUG-01 (review GR-0009)

**Run by:** Claude Code. Not reviewed. Full report: `docs/qa-evidence/CR-0010/REVIEW_RESPONSE.md`.

**Independent validation set (V3):** 282 photos, labelled before the model ran, with the code frozen; scored once.

| Measure | Result |
|---|---|
| False meal detections | 10 / 148 negatives (6.8%; 95% CI 3.7–12.0%) |
| Genuine meals incorrectly rejected | 1 / 105 (1.0%; 95% CI 0.2–5.2%) |
| Correct dish identification | 49 / 73 named and labelled (67%) |
| Incorrect dish identification | 24 / 73 (33%) |
| Abstained | 22 / 105 meals; 15 / 148 negatives |

**BUG-01, the owner's photo, on build `Gf2SAlY9UNoQNzjz2zTrE` against `fitdb_test_isolated`:**
- accepted as a label;
- every unread value says "Couldn't read";
- completed by hand, saved exactly, logged, and kept after a reload;
- 7 / 7 browser cases.

Extraction accuracy is **unresolved**.

**Normal unit suite**, after removing the two confirmed temporary files: 2,505 passed, 3 skipped, 0 failed.

## Run 2026-11-10, round 7: reconciliation of V3 and the MEAL-AI-03 investigation (review GR-0010)

**Run by:** Claude Code. Not reviewed. Full report: `docs/qa-evidence/CR-0011/REVIEW_RESPONSE.md`.

**No application code changed, and nothing was re-run.** The existing V3 results were re-read with a read-only script (`docs/qa-evidence/CR-0011/v3-reconcile.cjs`; output `v3-reconciliation.md`).

**All 282 photos, each in one outcome:**

| Group | Total | Outcomes |
|---|---|---|
| Genuine meals | 105 | rejected 1, abstained 22, named and right 49, named and wrong 24, named with no single-dish answer 9 |
| Non-meals | 148 | dish named 10, abstained 15, rejected 123 |
| "Either" (food that isn't a meal to log, set before the run) | 29 | named 12, abstained 11, rejected 6 |

**Classification and identification, with their own denominators:**

| Kind | Measure | Result |
|---|---|---|
| Classification | Meals classified as meals | 104 / 105 (99.0%) |
| Classification | Non-meals classified as meals | 25 / 148 (16.9%) |
| Naming | Non-meals given a dish name | 10 / 148 (6.8%) |
| Identification | Precision of a named dish | 49 / 73 (67.1%, CI 55.7–76.8%) |
| Identification | Usable identification, end to end | 49 / 82 labelled meals (59.8%, CI 48.9–69.7%), in-vocabulary dishes only |

**Confidence:**
- AUROC for right versus wrong names: 0.81.
- Wrong names reach p = 0.74.
- At p ≥ 0.5, 4 of 37 shown names are still wrong, and 16 of 49 right names are lost.
- The right dish is in the top two for 58 / 73.

**Product review** (read-only agent): A REJECT, B MODIFY (meal photos off end to end), the multiple-choice variant POSTPONE.

**Patch:** f69dd… verified. All 54 code files are identical to the patch.

**Environment:**
- Demo fingerprint unchanged.
- localhost:3400 answers 200.


## Run 2026-11-10, round 8: real fixes for label reading and meal photos (directive GR-0011)

**Run by:** Claude Code. Not reviewed. Full report: `docs/qa-evidence/CR-0012/REVIEW_RESPONSE.md`.

**Criteria:** set before the held-out runs (`ACCEPTANCE_CRITERIA.md`, sha256 9bb67f0f…, comms commit c4203c5).

**Label reader,** held-out (40 Open Food Facts photos, references by an independent annotator; run once, code frozen):

| | Previous reader | New reader |
|---|---|---|
| Values read right (of 217) | 18 | 38 |
| Values wrong | 0 | 0 |
| Legible labels recognized (of 38) | 19 | 28 |
| Serving sizes right / wrong (of 29) | 3 / 1 | 10 / 1 |
| Median time per photo | 6.7 s | 10.8 s |

Criteria: LH1, LH4, LH5 and LH6 pass. **LH2 and LH3 fail.**

**Development set** (52 photos, 304 values by eye): previous 15 right, new 37 right, 0 wrong.

**Owner's photo:** 6 of 7 values read, none wrong.

**Meal photos,** V4 held-out (116 Wikimedia Commons photos, labelled by an independent annotator; run once, code frozen):

| # | Criterion | Result |
|---|---|---|
| MV1 | No steering | PASS (browser) |
| MV2 | Right dish among the guesses | 25/25, PASS |
| MV3 | Non-meals named | 3/28, **FAIL** |
| MV4 | Meals rejected | 0/87, PASS |
| MV5 | Visible extra foods | 2/4, PASS at the limit |
| MV6 | Single dishes given an extra | 5/25, PASS at the limit |
| MV7 | Out-of-vocabulary dishes named | 8/22, reported |

**Real browser,** build `IwVyWbkqzm4y9oTOL1L79`, `127.0.0.1:3410`, `fitdb_test_isolated`:
- **Every case passed** in the end, including the owner's photo (6/7, then saved, logged and kept after a reload), no-steering, pick-and-log, type-your-own, mixed plates, the package refusal, and phone layouts.
- **Two earlier failures** were faults in the test script, both kept as `-FAIL-` screenshots:
  - no amount was typed;
  - the field was labelled "Servings".
- Two throwaway accounts were deleted through the app.

**After the held-out runs:**
- **Three label safety fixes:** R9 (serving size), R10 (package back taken for a label) and R11 (shared misread "g").
- **Final build:** `2ZM7-0tg4NQwLTb-0Fko4`. Every browser case was repeated on it, and all passed.
- **Unit suite:** 2,529 passed, 0 failed.
- **Guarded suites:** 15 / 15 pass.
- **Final reader** on the same held-out photos (a re-run, not independent): 38 right, 0 wrong, serving sizes 10 / 0.

## Run 2026-11-10, round 9: Food Architecture V2.6.1 (schema-independent stage)

**Run by:** Claude Code. Not reviewed. Full report: `docs/qa-evidence/CR-0013/REVIEW_RESPONSE.md`.
- **Final build:** `4skO6dVvK2PFhkQhWSJJq`.
- **Type check:** clean.
- **Unit suite:** 2,563 passed, 4 skipped, 0 failed.
- **Guarded suites:** 19 / 19, including the new `food-v261` (9/9: scenarios 1, 2, 4, 5, 6, 7, 8, 9, 12 and 15, plus the retried-edit and same-serving rules).
- **Real browser,** on the isolated database: V261-CHANGED-IN-PLACE and V261-STALE-EDIT pass; throwaway accounts deleted.
- **The migration is not applied.** No schema-dependent behaviour is claimed.

## Run 2026-11-10, round 10: barcode and manual search, real providers (directive CR-0014)

**Run by:** Claude Code. Not reviewed. Full results: `docs/qa-evidence/CR-0014/FOOD_ACCEPTANCE_MATRIX.md`.
- **Final build:** `TfKP6iAW-9Abt0j6-3ryd`.
- **Type check:** clean. **Unit suite:** 2,568 passed, 4 skipped, 0 failed (93 files).
- **Guarded suites:** 19 / 19 pass with `FOOD_RESOLVER_V2` on for every app; 19 / 19 pass with it off. `food-v261` now has 14 tests.
- **Real browser, real providers** (`127.0.0.1:3410`, `fitdb_test_isolated`): 75 passed, 0 failed. 17 real products compared field by field with Open Food Facts' own records; 24 searches; desktop and phone; camera via Chromium's fake camera.
- **Physical-phone camera:** BLOCKED.
- **Clean-up:** throwaway accounts deleted through the app; this run's fixture and cached provider records removed.

## Run 2026-11-10, round 11: database-first lookup and provider-request counts (directive CR-0015)

**Run by:** Claude Code. Not reviewed. Full results: `docs/qa-evidence/CR-0015/`.
- **Measurement** (isolated QA, stub providers counting every request, 300 ms delay, flag on and off, before and after): 32 → 17 provider requests (flag on), 34 → 17 (flag off); history unchanged in every run.
- **Final build:** `C80ENWt04t-f6gmC_mFSa`. **Type check** clean. **Unit:** 2,585 passed, 4 skipped, 0 failed (17 new in `lookup.test.ts`).
- **Focused guarded suites:** 13 / 13 pass (food-v261 after its fixture fix) (flag on); 13 / 13 pass (food-v261 after its fixture fix) (flag off).
- **Real browser:** 10 of 10 passed: stub-backed (environment, UI1–UI3, clean-up) and real providers (environment, RP1–RP3, clean-up) (stub-backed: barcode in the search box, outage list, stale marking; real providers: Cheerios UPC-A twice, Nutella and USDA to the diary).
- **Physical-phone camera:** BLOCKED (unchanged).

## Run 2026-11-10, round 12: real iPhone feedback (directive CR-0018)

- **Build:** `qvTfFhARpKinuCnKm24uO`, isolated test database. Before: `MKwwasWz63eLIr8HDkAMc`.
- **Unit:** 2,633 passed, 4 skipped, 0 failed. Type-check clean.
- **Guarded suites:** flag off, 12 / 12 pass; flag on, 5 / 5 pass. Suites run: workout-import, workout-import-api, ux-e2e, barcode, e2e-nutrition, hardening, nutrition-api, food-v261, meal, production-security, production-https, production-startup.
- **New checks (Chromium, Firefox and WebKit):** the package-mismatch flow (3 × 87 g at 100 kcal stored as exactly 300 kcal), swipe Edit/Delete, the three-column import, poor-read manual entry, fluid ounces. Chromium only: the full-screen camera.
- **BEFORE → AFTER, browser:**
  - three-column plan: 1 merged day with 10 of 15 exercises lost (text PDF), or a lost exercise plus fragments (images) → PUSH 5, PULL 5, FULL BODY 5 in all four formats;
  - diary "3 × 1 serving · 1 serving (85 g)" → "3 × 1 serving (85 g) = 255 g · 90 kcal each";
  - scanner 358 × 268 in a sheet → 390 × 844 full screen.
- **Protected data:** demo fingerprint unchanged; the owner's QA entries unchanged.
- **Not tested here:** the physical iPhone, the owner's original plan file, the photographed pint's barcode.
- **Result:** BLOCKED on owner acceptance (`docs/qa-evidence/CR-0018/`).

## Run 2026-11-10, round 13: owner-feedback reconciliation (Labne, "Nutrition incorrect?")

- **Build:** `GhNqXkaflWbyfYOOA3zdu`.
- **Unit:** 2,663 passed, 4 skipped, 0 failed.
- **Guarded:** flag off, 15 / 15 pass (including csp-e2e, responsive, feedback-api); flag on, 5 / 5 pass.
- **New coverage:**
  - consistency check: 21 cases, including erythritol, alcohol and missing values;
  - correction API (flag off and on);
  - edit, retry, stale tab, race and owner isolation;
  - browser `correction` test in three engines;
  - the real Labne record in a browser.
- **Independent black-box test:** 64 / 70, with 4 bugs found (I1–I4), all fixed; then 70 / 70.
- **Protected data:** unchanged.
- **Label OCR:** still 2 / 7 (unresolved).
- **Result:** BLOCKED on owner acceptance (`docs/qa-evidence/CR-0018/CONSOLIDATED_REPORT.md`).

## Run 2026-11-11, round 14: CR-0020 consolidated review

- **Build:** `w-55t2ybo1Z2NFPPKqXGM`.
- **Unit:** 2,667 passed, 4 skipped, 0 failed (98 files). The first run had 1 failure: an assertion on the old exact barcode query, which D1 changes on purpose. Updated.
- **Guarded, flag off: 13 / 13 pass:**
  - nutrition-api 85/85, food-v261 15/15;
  - ux-e2e, barcode, e2e-nutrition, hardening;
  - pwa, csp-e2e, responsive;
  - production-security 14/14, production-https 3/3, label-local, meal.
- **Guarded, flag on: 6 / 6 pass:** nutrition-api, food-v261, ux-e2e, barcode, e2e-nutrition, hardening. The first hardening run failed (`0 !== 7`) only because it ran across midnight and read the next day's empty diary. Re-run: pass.
- **Not re-run** (unchanged code): workout-import, workout-import-api, feedback-api, production-startup (CR-0019 results stand).
- **New coverage:**
  - own foods by every GTIN form (4 unit tests; the API under both flags);
  - corrections survive a provider refresh;
  - delete keeps the diary;
  - a seeded demo food can't be deleted or edited;
  - the edit-mode serving-size rule and confirmed delete in three browsers.
- **Label reading [REAL]:**
  - owner's photo 6 / 7, 0 wrong;
  - development 37 / 304 and held-out 38 / 217, 0 wrong, identical row for row to CR-0012;
  - Open Food Facts photos 5 agree of 7 read, 0 disagree.
- **Correction:** rounds 12 and 13 above say label OCR is "2 / 7". That was out of date: it's 6 / 7.
- **Protected data:** demo account, the owner's QA entries and the Labne record unchanged; 3400 untouched.
- **Interruption:** Claude Code stopped one run and the phone preview for low memory. At the owner's choice, the rest were re-run one at a time, then the preview was restarted.
- **Result:** BLOCKED on owner acceptance (`docs/qa-evidence/CR-0020/`).

## Run 2026-11-11, round 15: CR-0020 addendum (exercise search and manual fallback) and the midnight test fix

- **Build:** `LlAoLl0NY3zF-FJy1_ny2`.
- **Unit:** 2,712 passed, 4 skipped, 0 failed.
  - 45 new: the matcher and alias table, including negative controls for every alias rule, and the ranking.
  - 7 corpus entries now give their expected exercise: they're correct new automatic matches by an approved alias or spacing. The "wrong matches must be 0" check is unchanged.
- **Guarded suites, on the final build:**
  - workout-import, three engines: new by-hand build and failed-read checks; the dropdown steps now use the picker;
  - workout-import-api 22/22, with the new cap and origin tests;
  - ux-e2e, e2e-smoke, gyms-e2e, responsive.
- **Guarded suites, on the first build of this round (`8Lp35azTOCYMImtqJG7Ka`, before the ranking, picker-layout and wording fixes, which are client-only):**
  - csp-e2e, workout-sets 25/25, hardening;
  - nutrition-api 85/85, on `CcVlowgbB5SVrGyiRuQUF` (before the layout and wording fixes).
- **Hardening across midnight:**
  - fixed in the test: it fixes its day once and reads that day and the next;
  - proven by starting it on yesterday (`E2E_START_DAY_OFFSET=-1`);
  - passes with the flag off and on.
- **Screenshots at 390 px** (`docs/qa-evidence/CR-0020/exercise-screens/`): two defects found and fixed (CR20-U1, CR20-U2); everything then fits.
- **Flake:** workout-import timed out once waiting for the file input. It passed on every re-run (register PD-5).
- **Not done here:** the physical iPhone (E.1–E.4); adding library exercises (waiting for the owner's approval of the classification table).

## CR-0022: exercise library (128) and final review preparation (2026-11-11)

Final build `H5rCLVN2FaLorQB1jtwJP`; every suite on `fitdb_test_isolated` only (the guarded runner, real production build, resolver V2 on).

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| `next build` (lint and types) | PASS |
| Unit tests (`npx vitest run`) | **2735 passed, 0 failed, 4 skipped** (99 files, 2 skipped files) |
| workout-import-api | PASS 23/23 (new F3 and wildcard test) |
| gyms-api | PASS 24/24 |
| workout-sets | PASS 25/25 |
| workout-import (browser) | PASS (new F1 and F3 browser checks) |
| gyms-e2e (browser) | PASS (after CR22-T1: it failed once on an inexact locator, a test defect) |
| ux-e2e (browser) | PASS |
| nutrition-api / food-v261 / e2e-nutrition | PASS 85/85, 15/15, PASS: food unchanged |
| Seed | Two runs at once: 81 and 0 created; a third: 0. 128 built-ins, 0 duplicates by case or punctuation; the 47 original ids and names unchanged; sessions 3090, sets 4229, custom exercises 1151, plan exercises 7010, gym equipment 646, all as before |

**Not done:** the physical iPhone (L.1–L.6); the swap sheet's "needs …" wording is unit-tested (findAlternatives) and type-checked, not seen in a browser.
