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

## QA-1217 fixes (2026-12-17)

Worktree `strange-blackburn-636b7c`, from `c2ac637`, uncommitted. Database: `fitdb_test`, throwaway accounts, all removed. Food services stubbed; no paid request.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| Unit tests | **3,319 passed, 0 failed, 26 skipped** |
| `next build` | PASS |
| Guarded suites (30 of them) | PASS. label-scan failed once: its step expected the food search after "Add to diary", and a first version of the QA17-13 fix opened the amount step instead. The fix was narrowed and the suite now also checks the day and meal |
| Findings checked again in the running app (Chromium, or its API for 7, 12, 18, 20 and 22) | PASS for QA17-1 to 7, 10 to 13, 16 to 20, 22, 24, 25, 27, 28 and 32; QA17-9 still reproduces |

- **Unit tests only:** QA17-8, 14, 15, 21, 23, 26, 29, 30. **Type check and reading only:** QA17-31.
- **After the last edits** (the label link, and the lock order when a plan is deleted) the build was remade and label-scan, label-pdf, ux-e2e, workout-sets, e2e-smoke and program-builder-api were run again; the other 24 suites ran on the build before.
- **Not done:** the physical iPhone; the change-password form with scripts off; a combined run with the uncommitted CR-0036 work.

## QA-1217 final scope: results on the combined QA-1217 + CR-0036 build (2026-12-17)

Built from: this worktree (QA-1217 with decisions A, B, E and the repeat-target correction) merged three ways over `c2ac637` with the owner's uncommitted CR-0036 work in the main folder, plus decision C applied on top. Built in a scratch copy, so neither original folder was changed. Database: fitdb_test only. Nothing was committed, merged, pushed or deployed.

| Check | Result |
|---|---|
| `npx tsc --noEmit`, combined build and worktree | PASS, both |
| Unit tests, combined build | **3,349 passed, 0 failed, 26 skipped** |
| Unit tests, worktree alone | **3,330 passed, 0 failed, 26 skipped** |
| `next build`, combined | PASS |
| Every applicable guarded suite on the combined build (61 suites) | **60 PASS, 1 FAIL**. The fail is mig-04-refusals: 97 of 103 pass, and the 6 that fail stop at "STOP: prisma/ has uncommitted changes". That refusal is intended: the migration tool won't run while `prisma/` holds uncommitted work, and the QA17-9 migration is uncommitted until the owner approves a commit. The guard was not loosened. |
| Not runnable with one test database | safety-no-marker and db-guard-scoped both need `fitdb_test_other`, which isn't prepared, by decision. |
| On demand only, not in the default run | migration-snapshot, migration-verify, profile-migration-snapshot, profile-migration-verify, demo-account-e2e (retired demo account) |
| workout-lifecycle-e2e (CR-0036, including decision C's deleted-set and stalled, lost and offline Finish cases) | PASS in the full run, and 3 of 3 separate runs. The first run found QA17F-1 (below), which was fixed. |
| Browser regression, Chromium and WebKit, two throwaway accounts on the combined build | **6 of 6 PASS in each browser, no page errors** (see below) |
| me@fit.test and wife@fit.test against their snapshot from before this work | **Unchanged, every row**, for both. 2 users. fitdb and fitdb_test both exist. |
| Whole-table fingerprint against the one taken before the migration | Only Food (+4) and FoodServing (+4) differ. They are shared catalogue rows the suites cache (for example "Shared food …" and the stubbed "Nutella") and belong to no account. Every throwaway account and token from the browser check was removed. |

**Browser regression steps (both browsers):**
1. Workouts: started a plan in the browser, logged sets, added an exercise outside the plan, finished. The logger, History and Today all say the added exercise's target isn't recorded ("1 of 2 exercises completed · 1 of 1 performed, target not recorded"), and it isn't counted as completed.
2. CR36-6: a second page was left open on a workout that was then finished elsewhere. A set changed on that page got 409, the page showed "This workout is already finished" with a link to the finished workout, the typed value went back, and the stored workout was unchanged.
3. Repeat targets: after the plan went from 3 and 2 sets to 5 and 4, repeating the old workout gave the targets it recorded (3, and none for the added exercise). Starting from the plan gave 5 and 4. History still showed 3/3.
4. Programs: the Activate page (regression 1) kept the running period by default. A period was finished, and its report stayed the same after its plan was deleted. History was unchanged.
5. Food: a 1 g serving with 1.4 g fat was refused (400), a 13.6 g tablespoon of oil with 14 g fat was saved, and Add food opened for another day and meal kept that day and meal.
6. Account isolation: the second account got 404 for the first account's workout (History and the logger pages), its period report, and the API reads, renames, discards, repeats and period actions. It couldn't find the first account's custom food in search.

**The seven regressions reported before, checked again on the combined build:** the Activate page key including dates (browser step 4), the repeat rule for exercises swapped in (session-targets), planned load in pounds (units tests), commas in imports (parse tests), the meal-photo link keeping its day (browser step 5, label-scan, label-pdf), the Profile lock taken first when a period finishes (session-targets race test), and mig-04's list of migrations (now read from the folder; passes). All pass.

**Found and fixed during this run:**
- **QA17F-1:** in WebKit, Finish's "check what the server has" fallback could leave the page waiting after the server had already finished the workout. The report now opens, or after 10 seconds the "already finished" notice appears. Covered by workout-lifecycle-e2e.

**Tests changed on purpose by these decisions (not loosened):**
- The workout rename test now expects the lock and status check inside the transaction (decision B).
- The client test that pinned "Finish has no deadline" now expects a bounded deadline (decision C).
- workout-lifecycle-e2e ignores WebKit's `_rsc … due to access control checks` prefetch line, as 13 other browser suites already do. A real page error still fails it.

**Browser checks not done:** a physical iPhone. WebKit stood in for Safari; for WebKit, the two accounts were created through the guarded test-user helper and not through the sign-up form, because the shared sign-up limit was used up by then. Chromium signed both of its accounts up through the form.
## Nutrition audit integration: results on the combined QA-1217 + CR-0036 + NUT-AUD build (2026-12-18)

Built in worktree `claude/cool-hermann-c74964` from `c2ac637`: the final combined patch (sha256 `88ce8410…a35a`, its diff reproduced exactly) plus the Nutrition audit's changes, merged three ways (11 conflicts, resolved as in BUG_TRACKER "Nutrition audit integration"). Build `iF4qKGTX97POGLMn0Xlky`. fitdb_test only. Nothing committed, merged, pushed or deployed.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| Unit tests | **3,353 passed, 0 failed, 26 skipped** (128 files: 125 passed, 3 skipped) |
| The four OCR, image and import files, started from `src/` | Before: OCR files ran 0 tests and hung (stopped after 25 min). After: 146 passed, 9 skipped, 0 failed |
| The same, from a project folder with no `node_modules` of its own (packages from the parent) | 146 passed, 9 skipped, 0 failed (plan-ocr rerun after copying `scripts/` into the scratch layout) |
| `next build` | PASS |
| Guarded suites (every default suite; fitdb_test_other isn't prepared, by decision) | **61 run: 60 PASS, 1 FAIL.** mig-04-refusals 97 of 103; the 6 stop at "STOP: prisma/ has uncommitted changes", the migration guard working as designed. Same as QA-1217's run |
| New browser steps | e2e-nutrition: unit switched before the food's servings arrive, held back on purpose: still 60 g, 519 kcal after Save. e2e-label-scan: a scan opened for a past day's Dinner, saved, opens that food on that day and meal, logging nothing. e2e-meal: a second photo chosen while the first is being prepared is kept (Chromium, Firefox, WebKit). **Shown to fail on the code before the O6 fix** (the earlier photo, 2576 x 1932, replaced it), then passed after it was restored and rebuilt |
| me@fit.test and wife@fit.test | **Identical** before and after: md5 of every row in 21 tables (User, Session, AccountToken, BodyMetric, Profile, Exercise, programs, runs, plans and their exercises, schedule, workouts, exercises and sets, Food, FoodServing, FoodEntry, NutritionTarget, Feedback, gyms and equipment). 2 users. Migrations unchanged. Databases: fitdb, fitdb_test, postgres |
| Earlier fixes | Covered by the passing suites: workout-lifecycle(-e2e), session-targets, workout-sets, program-builder, ux-e2e, label-scan, label-pdf, meal, nutrition-api, nutrition-targets(-e2e), food-v261, hardening and the rest |

**Not done:** a physical iPhone; hands-on owner walkthrough (guide N.1 to N.10); previews 3400 and 3410 weren't rebuilt.
## NUT-SCAN-3: label reader benchmark, Tesseract vs PaddleOCR (2026-12-18)

Architect decision: Option B, a local PaddleOCR benchmark only; no integration. 21 Open Food Facts photos, each classified and its printed values verified by eye (`src/lib/server/labels/eval/label-groundtruth.json`): 18 readable panels with 129 verified values and 13 printed serving sizes; 3 photos with no readable panel. Both engines go through the upload's validation, the app's own parser (`parseLabelText`) and `parseLabelExtraction`, unchanged. A value counts as correct only if it equals the printed number in the right column. Run twice; identical readings both times. Windows 11, Intel i9-14900K, Node 24.21.0, onnxruntime-node 1.21.0 (CPU, 4 threads).

PaddleOCR: PP-OCRv4 detection (4.7 MB) and recognition (10.9 MB, `ch`; and PP-OCRv3 `en`, 9.0 MB), direction classifier (0.6 MB). ONNX conversions by RapidOCR (huggingface.co/SWHL/RapidOCR, Apache-2.0; SHA-256 matches the published LFS hashes); character lists from PaddleOCR's own repository (release/2.7). Stored in the gitignored `.cache/paddleocr`. Benchmark code: `src/lib/server/labels/eval/paddle-ocr.bench.ts`, `label-engines.bench-run.test.ts` (runs only with LABEL_BENCH=1).

| Measure | tesseract | paddle_ch_v4 | paddle_en_v3 |
|---|---|---|---|
| Readable panels recognized as labels | 11/18 | 15/18 | 15/18 |
| Photos without a readable panel, correctly rejected | 3/3 | 3/3 | 3/3 |
| Values returned on photos without a readable panel | 0 | 0 | 0 |
| **Correct values / verified values** | **6/129 (5%)** | **34/129 (26%)** | **15/129 (12%)** |
| **Incorrect values / returned values** | **0/6** | **1/35** | **0/15** |
| Correct, but in a column whose basis wasn't recognized (not usable as read) | 2 | 4 | 0 |
| Coverage: kcal | 4/31 | 9/31 | 2/31 |
| Coverage: protein | 0/28 | 6/28 | 1/28 |
| Coverage: carbs | 1/31 | 5/31 | 5/31 |
| Coverage: fat | 1/27 | 6/27 | 4/27 |
| Coverage: fiber | 0/12 | 8/12 | 3/12 |
| Coverage: serving size (correct / printed) | 2/13 | 4/13 | 3/13 |
| Serving size read wrong | 0 | 1 | 0 |
| Missed: not recognized as a label | 47 | 16 | 16 |
| Missed: the number isn't in the engine's text (recognition) | 41 | 6 | 12 |
| Missed: the number was read, but not on its row (layout) | 2 | 21 | 17 |
| Missed: the number is on its row; the parser didn't take it (parsing) | 33 | 52 | 69 |
| Time per photo, median | 11.7 s | 1.5 s | 2.7 s |
| Time per photo, 95th percentile | 34.1 s | 6.9 s | 11.4 s |
| Peak memory (process RSS) | 456 MB | 1244 MB | 1227 MB |

### tesseract: incorrect values
None.

### paddle_ch_v4: incorrect values
- 50184453 per100 carbs: read 1.2 g from "1.2g", printed 30
- 5000159461122 serving size: read 150 g from "150g", printed 50 g

### paddle_en_v3: incorrect values
None.


**Verdict: PaddleOCR is not adopted.** It fixes recognition (numbers never read: 41 → 6; numbers present in its text: 107 of 129, against 41 for Tesseract), but it fails two acceptance criteria: it returned an incorrect value (Marmite carbohydrate 1.2 for 30, on a panel whose values sit half a row above their names) and an incorrect serving size (Snickers 150 g for 50 g), neither flagged by the review checks; and 26% of verified values is not enough. Peak memory is also higher (1.24 GB against 0.46 GB). The limit has moved from recognition to the parser and row layout: 52 values were on the right row and not taken (unit in its own column, a reference-intake third column, "(g)" in the row name) and 21 were read but not on their row. Not run: Linux (the production image already ships the same runtime for meal reading), a physical phone.

## NUT-SCAN-3: position-aware parser prototype benchmark (2026-12-18)

Under the architect's second NUT-SCAN-3 decision: an isolated prototype of the parser in `NUT_SCAN_3_PARSER_DESIGN.md`, benchmarked only. The app does not use it, and `text-parse.ts` and `local-ocr.ts` are unchanged from c2ac637. Files:
- `src/lib/server/labels/eval/positional-parse.proto.ts` (the parser);
- `positional-ocr.proto.ts` (Tesseract words with positions);
- `positional-parse.proto.test.ts` (23 rule fixtures);
- `label-groundtruth-heldout.json` (the held-out set);
- harness switches `LABEL_BENCH_PARSER=positional` and `LABEL_BENCH_SET=heldout`.

Both parsers get the same readings from each engine. The production safeguards apply to the prototype's output:
- the vote across readings;
- the lost-decimal, misread-"g" and zero-energy guards, applied to each reading;
- the split calorie figure and the stroke before a servings count (copied);
- a cross-check between columns, which only ever removes values.

An independent read-only review (security-review-agent) found 3 high-, 4 medium- and 2 low-severity paths that could return an uncertain value. All were fixed before the final runs, each with its own fixture. Thresholds and rules were tuned on the 21-photo set only, then frozen; the files' hashes were recorded before the final runs and checked after.

Final runs: uncached, timed, run one after another on Windows x64. The scorer counts a value as correct only if it matches in a column whose basis was recognized. A kJ figure where kcal is expected counts as incorrect, as does any value in a column whose basis wasn't recognized that doesn't match.

### Development set: the 21 photos the rules were tuned on (not acceptance evidence)

| Measure | tesseract | tesseract+positional | paddle_ch_v4 | paddle_ch_v4+positional |
|---|---|---|---|---|
| Readable panels recognized as labels | 11/18 | 11/18 | 15/18 | 16/18 |
| Photos without a readable panel, correctly rejected | 3/3 | 3/3 | 3/3 | 3/3 |
| Values returned on photos without a readable panel | 0 | 0 | 0 | 0 |
| **Correct values / verified values** | **6/129 (5%)** | **5/129 (4%)** | **34/129 (26%)** | **39/129 (30%)** |
| **Incorrect values / returned values** | **0/6** | **0/5** | **1/35** | **0/39** |
| Correct, but in a column whose basis wasn't recognized (not usable as read) | 2 | 0 | 4 | 0 |
| Coverage: kcal | 4/31 | 2/31 | 9/31 | 8/31 |
| Coverage: protein | 0/28 | 2/28 | 6/28 | 9/28 |
| Coverage: carbs | 1/31 | 0/31 | 5/31 | 7/31 |
| Coverage: fat | 1/27 | 1/27 | 6/27 | 8/27 |
| Coverage: fiber | 0/12 | 0/12 | 8/12 | 7/12 |
| Coverage: serving size (correct / printed) | 2/13 | 0/13 | 4/13 | 3/13 |
| Serving size read wrong | 0 | 0 | 1 | 0 |
| Time per photo, median | 12.4 s | 11.8 s | 1.5 s | 1.2 s |
| Time per photo, 95th percentile | 33.0 s | 34.0 s | 6.9 s | 6.9 s |
| Peak memory (process RSS) | 441 MB | 460 MB | 1257 MB | 1245 MB |

Incorrect values:
- Tesseract and Tesseract + prototype: none.
- PaddleOCR + current parser: Marmite carbohydrate 1.2 for 30; Snickers serving size 150 g for 50 g.
- PaddleOCR + prototype: none.

### Held-out set: 29 photos, verified by eye before any parser work and never used for tuning

| Measure | tesseract | tesseract+positional | paddle_ch_v4 | paddle_ch_v4+positional |
|---|---|---|---|---|
| Readable panels recognized as labels | 19/27 | 22/27 | 23/27 | 22/27 |
| Photos without a readable panel, correctly rejected | 2/2 | 2/2 | 2/2 | 2/2 |
| Values returned on photos without a readable panel | 0 | 0 | 0 | 0 |
| **Correct values / verified values** | **29/162 (18%)** | **23/162 (14%)** | **56/162 (35%)** | **63/162 (39%)** |
| **Incorrect values / returned values** | **0/29** | **0/23** | **4/60** | **1/64** |
| Correct, but in a column whose basis wasn't recognized (not usable as read) | 3 | 4 | 3 | 1 |
| Coverage: kcal | 10/35 | 8/35 | 12/35 | 5/35 |
| Coverage: protein | 4/35 | 2/35 | 12/35 | 17/35 |
| Coverage: carbs | 5/36 | 4/36 | 13/36 | 17/36 |
| Coverage: fat | 6/32 | 6/32 | 11/32 | 13/32 |
| Coverage: fiber | 4/24 | 3/24 | 8/24 | 11/24 |
| Coverage: serving size (correct / printed) | 8/18 | 6/18 | 13/18 | 7/18 |
| Serving size read wrong | 0 | 0 | 1 | 0 |
| Time per photo, median | 13.2 s | 11.5 s | 1.6 s | 1.7 s |
| Time per photo, 95th percentile | 32.9 s | 28.9 s | 4.7 s | 7.9 s |
| Peak memory (process RSS) | 449 MB | 458 MB | 1257 MB | 1257 MB |

Incorrect values:
- Tesseract and Tesseract + prototype: none.
- PaddleOCR + current parser:
  - 00427920 protein 9.1 for 7.1;
  - 0048001213487 calories 6 for 90;
  - 5021185201223 serving size 100 g for 20 g;
  - 7610900299072 266 kJ (see below);
  - 8005110413520 fat 1 g in a column whose basis wasn't recognized, where none is printed.
- PaddleOCR + prototype: 7610900299072 only, 266 kJ in a column whose basis wasn't recognized. The label prints "Energy 266kJ/64kcal"; OCR misread "kcal" as "kcol", so the kcal was unreadable and the kJ figure was returned with its unit. That figure is printed on the label, not invented, but under the strict rule it counts as incorrect.

Regression checks:
- `npx tsc --noEmit` passes.
- `npx vitest run`: 127 files passed, 3 skipped; 3388 tests passed, 17 skipped.
- `git diff HEAD` on `text-parse.ts` and `local-ocr.ts` is empty.
- Nothing outside `src/lib/server/labels/eval/` imports the prototype.
- No database, account, app data, paid call, download, commit, push or deployment.

**Verdict (recommendation, for the architect): REJECT the prototype parser for adoption.**
- On Tesseract, the app's engine, it lowers coverage. On the held-out set it reads 23/162 values against 29/162 for the current parser, kcal 8 against 10, and serving sizes 6/18 against 8/18. On the development set it reads 5/129 against 6/129.
- It adds no safety there, because the current parser already returned no incorrect value.
- Its gains appear only on PaddleOCR text, which is not accepted for integration (NS3-D2):
  - held-out 63/162 against 56/162, and incorrect accepted values down from 5 to 1 (that one a printed kJ figure);
  - development 39/129 against 34/129, with 0 incorrect.
- Even there it fails "zero incorrectly accepted values" under the strict scoring, and coverage stays below 40%.
- Its 7 fewer kcal values on the held-out PaddleOCR run (5/35 against 12/35) also show the energy rules decline more than the current parser's.

The prototype, rule fixtures, held-out ground truth and raw results are kept as evidence. NUT-SCAN-3 stays OPEN.

## Page-by-page review at phone width (2026-12-18)

Owner request: review each page, find each bug, fix them and list them. 41 pages reviewed at 375x812 as me@fit.test, view only (nothing submitted or saved; the program wizard was walked through all 6 steps and left unsaved). Signed-out pages were checked in a separate cookie-less headless browser (no horizontal overflow on any).

- 11 defects found and fixed: PR-1218-1 to PR-1218-11 (BUG_TRACKER, "Page-by-page review at phone width"). All are presentation or wording fixes, plus the account's default weight unit in plan import (PR-1218-5) and the closed sign-up form (PR-1218-11). No product behaviour changed, no migration.
- `npx tsc --noEmit` passes. `npx vitest run`: 127 files passed, 3 skipped; 3388 tests passed, 17 skipped.
- fitdb_test fingerprint before and after: UNCHANGED (21 tables, every row identical, no migration).
- Phone preview rebuilt: port 3410 serves build `IC_x7atlXJ6VG9czPDEVy`, Tailscale Serve tailnet only (Funnel off). Verified on the rebuilt app: the same-day left-open notice, the styled file pickers, the wrapped titles and the target dates.
- Not owner accepted: the owner checks these on the phone.

## PR-1218 final verification (2026-12-18, architect conditions)

Against the final PR-1218 source and the preview build `IC_x7atlXJ6VG9czPDEVy` (port 3410, tailnet only). No database, migration, seed, account change, commit or deployment.

- Unit suite on the final source (including PR-1218-9, PR-1218-11 and the New program icon): 127 files passed, 3 skipped; 3388 tests passed, 17 skipped. `tsc` passes. No regression.
- All 11 corrections PASS on the preview build: 1 report list "Nov 21 – Nov 21, 2026 · Stopped"; 2 "Covers 1 day"; 3 pickers styled (44 px); 4 "Day 1 · 1 ex." / "3 ex."; 5 units (below); 6 titles (below); 7 "from earlier today"; 8 "since Oct 24, 2026", "2,150 kcal" and "2,300 kcal"; 9 "Nov 9, 2026"; 10 "Achieved Thu, Oct 29" and the New program "+"; 11 closed notice.
- File pickers: import, label (images and PDF) and meal (camera input `capture="environment"`, `accept="image/*"`, and photo) keep their accept, capture and label attributes, are enabled and keyboard-reachable (Tab from Back reaches the import picker, 2 px focus ring). In a separate Chromium on the app's CSS, a mouse click, Enter and Space each open the file chooser. Choosing a plan file (TXT) on Import reads it (3 exercises). A real phone's picker is for the owner's check.
- Registration: closed (preview) shows the notice and no form. Enabled, on a temporary loopback test server (127.0.0.1:3411, the same build, sign-up gate open, GET only, stopped afterwards), the normal email form, "Send sign-up link" button and privacy line are shown.
- Units (account in lb): on Build a program a new row defaults to lb; on Import, weights without a unit default to lb while "100 kg" in the file stays kg. Saving still converts with the unchanged `review-state.ts` (lb to kg, kg kept), so stored weights are unchanged.
- Time zone (account America/New_York): a report stopped at 03:45 UTC on Nov 22 is shown ending Nov 21 (New York); the open workout started 05:12 UTC (00:12 New York) Dec 18 and is "earlier today"; feedback and rep-PR dates match their New York day.
- Titles: "Group plans into a program", "Set as active program" and "Seated Dumbbell Shoulder Press" are not cut off and nothing overflows horizontally, at 320, 375 and 390 px.
- Integration: base c2ac637 plus the approved integrated patch (`nutaud-integrated-preview-20261218.patch`, PNGs excluded) compared with the current source. The only differences are PR-1218, the later NUT-SCAN-1/2 barcode fixes, the eval-only NUT-SCAN-3 files (not imported by the app) and line endings. No approved change lost.
- Accounts: me@fit.test and wife@fit.test both have passwords and 31 workouts each. The fitdb_test fingerprint is UNCHANGED against both the pre-review and pre-verification baselines.
- Owner acceptance: pending.

## E2E-1218-3 cleanup (2026-12-18, architect decision E2E18-D2)

Guarded runner on fitdb_test, temporary users only. Shared catalogue before every run: 155 foods / 203 servings.

| Path | account-data | provider-malformed | Shared catalogue after the suite → after the backstop | Fingerprint |
|---|---|---|---|---|
| Success | PASS 26/26 | PASS 4/4 | 155/203 → 155/203 (backstop removed 0) | UNCHANGED |
| A test fails (`FIT_CLEANUP_PROBE=fail`) | FAIL 26/27 (by design) | FAIL 4/5 (by design) | 155/203 → 155/203: the suites' own `after()` ran | UNCHANGED |
| Test process force-killed (`taskkill /T /F`) once its food existed | killed | killed (`FIT_CLEANUP_PROBE=hang`) | 156/204 → 155/203; the gate **failed** the suite ("its own cleanup left shared foods behind"), and the backstop removed exactly that run's 1 food | UNCHANGED |
| Runner timeout (an earlier attempt, 302 s) | | killed by the runner | 156/204 → 155/203, backstop removed 1 | UNCHANGED |

The fingerprint compared against a baseline taken before the fix. Final run: `catalogue-cleanup` 4/4, `account-data` 26/26, `provider-malformed` 4/4, `barcode` and `account-data-e2e` PASS, `guard` 60/60 (both new scripts classified). Afterwards Food and FoodServing counts were unchanged (189 / 237). The one difference was `fetchedAt` on 3 shared stand-in products that `barcode` refreshes every run (same ids and names), which is expected cache behaviour.

**Dependencies (step 4).**
- Only `FoodServing.foodId` (ON DELETE CASCADE) and `FoodEntry.foodId` (ON DELETE SET NULL) reference Food.
- No FoodEntry points at any of the 109 rows, including the permanent accounts' entries, and no unlinked snapshot carries their names.
- The only JSON column, `ProgramRun.plan`, holds workout templates.
- In code, only the two suites, e2e-barcode's fixed code `7700000000019` and the stand-in provider name these rows.

**Dry run (step 6–7):** `scripts/catalogue-residue-report.cjs --confirm=fitdb_test` (read-only transaction, test-marker check, refuses any other database) wrote `docs/E2E_1218_3_CATALOGUE_DRY_RUN.md`.
- 108 candidates: 53 account-data and 55 provider-malformed, with 108 servings and 0 entries.
- e2e-barcode's reused fixture is listed but is not a candidate.
- Expected counts: Food 189 → 81, FoodServing 237 → 129, shared foods 155 → 47, FoodEntry 382 → 382, users 2 → 2.
- Nothing was deleted.

## BH-1219 bug hunt (2026-12-19)

| Check | Result |
|---|---|
| Type check | PASS |
| Unit suite | 3,431 passed, 17 skipped, 0 failed (127 files, 3 skipped) |
| Production build | PASS; no app file changed after it |
| Guarded suites | 30 suites besides `bug-hunt-e2e`, all PASS at their last run. `plan-concurrency` first failed 1 of 4: the test didn't allow "Complete your profile first" from a request whose account was deleted partway. Test corrected, 4/4 |
| `bug-hunt-e2e` | PASS, 12 of 12 flows, after corrections to the new test itself (no app change) |
| Permanent accounts | Same fingerprint before and after the suites; 2 users |

**Not run:** the Docker image, deployment scripts and staging rehearsal; a physical iPhone; the guarded suites not named in the run (among them mig-04-refusals, which refuses while `prisma/` is uncommitted). **Not browser-tested:** BH-10, the builder's weight message, the machine link, the swipe, and log out or account deletion forgetting the gym.

## BH-1219 final verification (2026-12-19)

**Identity:** base commit `c2ac637`, uncommitted. Build `z_Qy1oudbbeSR0we1jVDZ`. Git trees: `src` `803ec7cf6714a59c5258c1ed1021f8178433b024`, `prisma` `7b0c7e11e3500e2d7e739ef78e9031de19abc894`, `public` `265cd02ca3fe1a4ff95b0d4003873f119a03402e`. The whole tree was `7c7dc2b19592e16a58f29eb5462cf70a51f48833` both before the build and after the last suite; only documents changed after that.

| Check | Result |
|---|---|
| Build, type check | PASS |
| Unit suite | 3,431 passed, 17 skipped, 0 failed |
| Guarded suites | 38 of 38 PASS |
| `bug-hunt-e2e` | PASS, 24 of 24: 12 flows at 390 and 1280 wide, Chromium |
| `plan-concurrency` | Final build 4 of 4 PASS. Code from before the hunt (tree `11fe23f0`, build `y2stCHTePzNdALwGicexx`): 4 of 4 FAIL in 3 of 3 runs |
| Permanent accounts | 2 users. Every per-account table is identical. `FoodServing`, compared as a whole, has 237 rows before and after, with shared stand-in foods refreshed by the suites; none belongs to either account or is logged |

The six new flows, on each build:

| Flow | Before the hunt | Final |
|---|---|---|
| "Use plan as written" asks first; Cancel keeps everything | FAIL | PASS |
| Machine chooser goes once a warm-up is logged | FAIL | PASS |
| A machine exercise in History opens that machine's history | FAIL | PASS |
| The tap after a short swipe opens the workout | FAIL by touch; PASS by mouse, which never had the bug | PASS |
| Builder's weight message; nothing cut to 1000 | FAIL | PASS |
| Saved gym forgotten on log out and account deletion | FAIL, on deletion | PASS |

Two flows first failed on the final build because of the test itself: touch events sent one by one make no click in Chromium, and the gym picker the test looked for is on no page. The app wasn't changed.

**Not run:** Docker image, deployment scripts, staging rehearsal, GitHub Actions, a physical iPhone, mig-04-refusals, safety-no-marker, db-guard-scoped, and the other guarded suites not named in the run. Touch was emulated in Chromium, not tried in Safari.

## BH-1219 private preview update (2026-12-19)

Targeted checks of the running preview, not a regression run. Port 3410 now serves build `z_Qy1oudbbeSR0we1jVDZ` (was `IC_x7atlXJ6VG9czPDEVy`).

| Check | Result |
|---|---|
| Build and source | The private address serves that build, the old build's files answer 404, and the source trees match the tested ones |
| Database | Every database connection of the preview is to `fitdb_test` |
| Protections | Signed-out pages and APIs, a forged cookie, an unknown account and another site's request are all refused |
| Sign-up | Closed: the usual neutral answer, with no link or account made |
| Login | Both permanent accounts sign in, open four pages and sign out; the old cookie is then refused |
| Accounts | 2 users. The checks changed nothing. One sign-in and three plans of `me@fit.test` came from app use at the time |
| Funnel | Off; tailnet only |
| Migrations, seeds | None: 14 migrations, the last from 2026-12-17; 128 built-in exercises |

**Not run:** any regression suite (not needed, same build), and a physical phone.

## Phase 2: fixes QF-1 to QF-11 and prototypes (2026-12-19)

**Targeted testing, not a full regression.** Base `c2ac637`, uncommitted. Fixed build `9Q3y-vmMauzCWBfyFMcY7`, built in a separate folder whose `src` is identical to this worktree's.

| Check | Why | Result |
|---|---|---|
| Type check | TypeScript changed | PASS |
| `validation.test.ts`, `program-run.test.ts` | QF-11, period dates | 56 passed, 0 failed, 0 skipped |
| `bug-hunt-e2e` | Holds the six new flows and their neighbours | PASS |
| `program-builder-api`, `program-builder-e2e` | Activation and periods (QF-1, QF-4, QF-6, QF-7) | 6 of 6; PASS |
| `session-targets`, `plan-concurrency` | Read or lock the active program | 11 of 11; 4 of 4 |
| `e2e-nutrition` | Totals (QF-3) | PASS |
| `responsive`, `ux-e2e` | Field size and layout touch every page (QF-8, QF-10) | PASS; PASS |
| Muscle Explorer check | Prototype | PASS, Chromium and WebKit |
| Concepts, catalogue checks | Prototypes | PASS |

**Proof the new flows catch the bugs:** on the old build `z_Qy1oudbbeSR0we1jVDZ` all 11 runs of the six flows fail; on the fixed build all pass. `reportTruth` stops on a label that didn't exist before, so for QF-3, QF-9 and QF-10 the old failure alone doesn't show the bug.

**Preserved:** the account fingerprint is identical before and after, 2 users, the same 14 applied migrations; `prisma/`, `public/` and the package files are unchanged; the phone preview still serves `z_Qy1oudbbeSR0we1jVDZ`.

**Not run:** the full unit suite, the other guarded suites, Docker, deployment, CI, a real iPhone, a screen reader.

## Phase 2: QF-12, integration check and preview update (2026-12-19)

**Targeted testing, not a full regression.** Base `c2ac637`, uncommitted. Build `5834w5_u6YsajWgGuOLOt`, made in `out/p2r1`; its `src`, `prisma` and `public` are identical to this worktree's. Source tree `719521db82c0`, prisma `7b0c7e11e350`, public `265cd02ca3fe`.

| Check | Why | Result |
|---|---|---|
| Type check | TypeScript changed | PASS |
| `program-run.test.ts`, `validation.test.ts` | QF-12, QF-11 | 57 passed, 0 failed, 0 skipped |
| `session-targets` | QF-12 in the API and reports | 12 of 12 |
| `program-builder-api`, `program-builder-e2e` | Programs and periods | 6 of 6; PASS |
| `workout-lifecycle` | Workouts that a report counts | 13 of 13 |
| `bug-hunt-e2e` | All QF and BH flows | PASS |
| `e2e-nutrition`, `responsive`, `ux-e2e` | The other pages changed by QF fixes | PASS; PASS; PASS |
| Muscle Explorer and catalogue checks | Prototype files changed | PASS |

**Old build against new**, 13 behaviour flows (25 runs: 13 phone, 12 desktop): on `z_Qy1oudbbeSR0we1jVDZ` all 25 fail, each with the bug itself, such as "0 days early" or a missing report. On `5834w5_u6YsajWgGuOLOt` all 25 pass. `session-targets` on the old build fails only its QF-12 test, with 404 for the report. This replaces the earlier note about `reportTruth`.

**Integration:** before Phase 2, `src`, `prisma` and `public` were byte-for-byte the accepted BH-1219 trees. Compared line by line with the main folder's uncommitted CR-0036 work and the QA-1217, Nutrition and PR-1218 worktrees: every difference is a later fix, or a conflict already settled in BUG_TRACKER. Nothing was lost.

**Preview update.** The new build first ran beside the old one on port 3411, then replaced it on 3410.

| Check | Result |
|---|---|
| Build | The private address serves `5834w5_u6YsajWgGuOLOt`; the old build's files answer 404 |
| Database | `fitdb_test` only; 14 migrations, 128 built-in exercises |
| Protections | Signed-out pages and APIs, a forged cookie, an unknown account and another site's request are all refused |
| Sign-up | Closed: the usual neutral answer, with no link or account made |
| Login | Both permanent accounts sign in, open four pages and sign out |
| Accounts and data | 2 users; the data fingerprint is identical to the one from before Phase 2 |
| Funnel | Off; tailnet only |

**Going back:** stop the preview, and start `scripts/qa-phone-preview.cjs` from this worktree's root, where `z_Qy1oudbbeSR0we1jVDZ` is still in `.next`. No data needs undoing.

**Not run:** the full unit suite, the other guarded suites, Docker, CI, a real iPhone, a screen reader.

## Phase 3, step 1: Exercise Explorer filters (2026-12-19)

**Targeted testing, not a full regression.** Base `c2ac637`, uncommitted. Build `k5RFBa0gvKFUMi2HmBfoh`, in `out/p3s1`.

| Check | Why | Result |
|---|---|---|
| Type check | TypeScript changed | PASS |
| Unit: filter, search, patterns, gyms, swap, plan import, hygiene, colours | The new code, and all that shares the search | 557 passed, 0 failed |
| `exercise-explorer-e2e` (new) | The feature | PASS, twice; 3 browsers |
| `gyms-e2e`, `workout-import`, `program-builder-e2e`, `bug-hunt-e2e` | The other screens that use the picker | PASS, all four |
| Muscle Explorer prototype, catalogue | They now read the app's mapping | PASS; the catalogue is unchanged |

**Found and fixed while testing:** in Firefox the row of buttons was an extra Tab stop; after Clear, or on reopening, the chosen button could be off-screen. **Not an app fault:** plan import first failed because the test copy had no text-recognition data; with it, it passes.

**Preserved:** the account data fingerprint is identical before and after; `prisma/` and `public/` are unchanged; the phone preview still serves `5834w5_u6YsajWgGuOLOt`.

**Not run:** the full unit suite and the other guarded suites, a real iPhone, VoiceOver or another real screen reader, forced colours.

## Phase 3: step 1 in the preview, and step 2 (2026-12-19)

**Targeted testing, not a full regression.** Base `c2ac637`, uncommitted.

**Step 1 and Safari.** Expected behaviour, not a failure. WebKit doesn't focus a button that's tapped or clicked, so there's nothing to go back to, and the browser's own `<dialog>` does the same. Opened by keyboard, focus returns. In all cases focus enters the picker and the page is usable afterwards. The source matched build `k5RFBa0gvKFUMi2HmBfoh`, which then replaced `5834w5_u6YsajWgGuOLOt` in the private preview: both accounts sign in, 128 exercises, 14 migrations, Funnel off.

**Step 2,** build `8zCTdCW8gTmZK6hIFkawh`:

| Check | Why | Result |
|---|---|---|
| Type check | TypeScript changed | PASS |
| Unit: map, filter, search, patterns, gyms, plan import, hygiene, colours | The new code, and all that shares the filters | 588 passed, 0 failed |
| `exercises-page-e2e` (new), `exercise-explorer-e2e` | The feature, in 3 browsers | PASS |
| `gyms-e2e`, `workout-import`, `program-builder-e2e`, `bug-hunt-e2e`, `ux-e2e` | Other screens with the picker, and Workouts | PASS, on the build just before; only the map's focus colour changed after |
| Muscle Explorer prototype | It reads the app's drawing | PASS |

**Found and fixed:** "All" was narrower than 44px in Firefox; "Did you mean" moved the figure from under the finger; the focus ring hid the chosen colour on narrow muscles; arrow keys could reach muscles out of sight when zoomed.

**Not run:** the full unit suite and the other guarded suites, a real iPhone, a real screen reader.

**Preserved:** the account data fingerprint is identical before and after; `prisma/`, the seed and `public/` are unchanged.

## Phase 3, step 2: final build in the private preview (2026-12-19)

**Targeted testing, not a full regression.** Build `nB4npceafChitSfmhYr6Q`, source matched before the switch. All on this final build:

| Check | Result |
|---|---|
| Type check; 233 unit tests (map, filters, search, hygiene, colours) | PASS |
| `exercises-page-e2e`: 3 browsers, with the new tap test (595 taps in Chromium, 370 in WebKit) | PASS |
| `exercise-explorer-e2e`, `gyms-e2e`, `workout-import`, `program-builder-e2e`: the shared picker | PASS |

**On the preview itself:** right build; only `fitdb_test`; Funnel off; both accounts sign in; the Exercises page, filters and all four views work for both, with no request that writes. Account data identical before and after. The scripted "sign-up closed" line reads FAIL because the server gives everyone the same neutral answer; sign-up is closed.

**Not run:** the full unit suite, the other guarded suites, a real iPhone, a real screen reader.

## Phase 4, Stage 1 (2026-12-19)

**Targeted testing, not a full regression.** Build `1Pfq6H3m4gssXd8_VH8TD`. Type check, 179 unit tests, `exercises-page-e2e`, `exercise-explorer-e2e`, `gyms-e2e`, `program-builder-e2e` and `workout-import`: PASS. `workout-import` first failed on the old and new builds, because a copied build lacked the text reader's language file. Other screens are pixel-identical. Account data identical. Details and what wasn't run: [STAGE1_REPORT.md](phase4/STAGE1_REPORT.md).

### Stage 1 in the private preview (2026-12-19)

Build `1Pfq6H3m4gssXd8_VH8TD` replaced `nB4npceafChitSfmhYr6Q`. Build and source matched first; only `fitdb_test`; tailnet only, Funnel off. In the preview, at phone size, with `me@fit.test` in WebKit and `wife@fit.test` in Chromium: sign-in, Exercises, muscle, equipment and gym filters, all four body views and a tap on Lats, and the picker up to choosing an exercise: PASS, with no errors and no writes. Account data identical before and after. The script's "sign-up closed" line reads FAIL, as before: the server gives everyone the same answer, and no account was made. Not run: full regression, a real phone.

### Body map in the picker (2026-12-19)

**Targeted, not a full regression.** Build `B_P9OZaks1po-WOrpZNYh`: type check, 171 unit tests, `exercise-explorer-e2e` (3 browsers), `exercises-page-e2e`, `gyms-e2e`, `workout-import`, `program-builder-e2e`: PASS. An earlier run failed in WebKit at 320px because the test itself scrolled wrongly; the app was right.

**In the preview (2026-12-19):** build `B_P9OZaks1po-WOrpZNYh` replaced `1Pfq6H3m4gssXd8_VH8TD`. Both accounts: sign-in, filters, and the body map on the Exercises page and in the picker: PASS. Only `fitdb_test`; Funnel off; account data identical before and after.

### Every place an exercise is chosen (2026-12-19)

**Targeted, not a full regression.** Build `2026-12-20-942abc54c1`. PASS: type check, 186 unit tests, `exercise-entry-points-e2e`, `exercise-explorer-e2e`, `exercises-page-e2e`, `gyms-e2e`, `workout-import`, `program-builder-e2e`, `ux-e2e`, `pwa`, `csp-e2e`. FAIL, in a script this change didn't touch: `test-target-guard.test.cjs`, 1 of 60, for `e2e-bug-hunt.cjs`.

**Live preview, over Tailscale, writes blocked:** 10 places with me@fit.test, 12 with wife@fit.test. An empty workout wasn't opened live, as starting one would change the account. Account data identical before and after. Not checked: the owner's iPhone.

## TEXT-1 and the merge into `main` (2026-12-20)

**Merged code (`main` at `8a37f4f`, local, not pushed).** The default guarded run at `0743669`: 66 of 67 suites passed. The one failure, `guard` (59/60), was `e2e-bug-hunt.cjs` sending a request outside the guarded client. With that fixed (test script only), `guard` passed 60/60 and `bug-hunt-e2e` passed.

**Simplified text (`feature/simple-text`, build `2026-12-20-ec4aecd764`).** 35 guarded suites, mostly for the changed screens: 34 passed in the end. Failures on the way: `e2e-nutrition`, `ux-e2e`, `weight-e2e`, `bug-hunt-e2e` and, at first, `label-scan` looked for old wording, so their checks were updated. Two were app faults in the new wording, fixed in the app: "Enter your password" shown twice in the download dialog, and "verified" used about a food the person checked. Most suites passed on an earlier build of the same branch; after the last wording fixes only the affected ones and a few others were repeated.

Unit tests: 3,489 passed, 27 skipped, 1 timed out under load (`body-figure.test.ts`, 35/35 when run alone). `tsc` is clean.

**Not run:** `demo-account-e2e` (the 35th: it needs the private demo file, which isn't in this worktree), `safety-no-marker` and `db-guard-scoped` (they need `fitdb_test_other`), and a real phone. Not OWNER ACCEPTED.

## TEXT-1 corrections (2026-12-20, build `2026-12-20-431ac28843`)

**Fixed:** "Finish or discard this one first" was said twice on an unfinished workout, and the exercise note named help text that no longer existed. Both now have a check, in `e2e-workout-lifecycle.cjs` and `e2e-smoke.cjs`.

**Restored, in short form:** documents read in the browser and not uploaded; no location used; the download holds personal information; what deleting an own food or the active program means; days becoming rest days when a plan leaves the schedule; where a food report goes; the limits of the weight trend; the other name an imported exercise was matched by.

**Targeted, not full regression.** Guarded suites for the changed screens, 10 of 10 passed: `guard` (60/60), `e2e-smoke`, `ux-e2e`, `workout-lifecycle-e2e`, `gyms-e2e`, `workout-import`, `program-builder-e2e`, `weight-e2e`, `account-data-e2e`, `bug-hunt-e2e`. Unit tests in `src/lib/workout-import` and `src/components`: 353 passed, 2 skipped. `tsc` is clean.

**Phone size (390 x 844, Chromium and WebKit), 47 views each:** both defects are gone, and nothing is wider than the phone. The check still ends as failed on five flags seen before this fix: a closed date dialog's label on the nutrition page (both browsers), and three WebKit page-preload errors, similar to WK-RSC-1.

Both permanent accounts' data was identical before and after. **Not run:** the full unit and guarded runs, `demo-account-e2e` (its account is retired, so the suite is obsolete), and a real phone. Not OWNER ACCEPTED.

## TEXT-1 final review conditions (2026-12-20, build `2026-12-20-89eb26b4ef`)

**Restored, in the architect's words, after checking the code:**

| Line | Where | Checked against the code |
|---|---|---|
| Nothing is saved until you press Save. | Import a plan (file chooser); Build a program (by hand) | Their exercise picker adds new exercises only at Save. **Left off the guided builder and New program:** there, “Create and add” saves a new exercise at once |
| Completed workouts and progress stay unchanged. | Set as active program | Activating changes the schedule, the active program and program periods only; `ux-e2e` now compares completed workouts before and after |
| Results are compared only with this machine. | A workout's and a finished workout's machine line | Previous results and records are looked up by exercise and machine |

**Display code (not wording) in TEXT-1:** Paragraphs and spans emptied by the cut are no longer rendered; `compact` on the schedule-exceptions notice and the barcode reader's name went with the text that used them; unused imports went. None changes focus, state or what is saved. The cut removed the help paragraphs of both note boxes, and their `aria-describedby` is now the save status only. The notice's sentence on the dashboard and Workouts was shortened. Three leftovers were tidied (blank lines, a stray space, a trailing `;`); nothing else was reverted, as nothing else was outside TEXT-1.

**demo-account-e2e retired** (no longer in the runner; the script stays, marked retired). Its account no longer exists. Checks only it made now live in: `e2e-production-security` (a wrong password is refused in words and stays on the login page), `e2e-weight` (the chart is drawn, with a change), `e2e-nutrition-targets` (Current target), `e2e-smoke` (History counts completed workouts) and `e2e-workout-lifecycle` (a workout with a logged set is discarded whole). Its other checks were already elsewhere (schedule, Improved and Down, sessions of another account, nutrition history, CSP); its Recent PRs heading no longer exists on Today. No account was made.

**Targeted, not full regression.** Guarded: 14 of 14 passed in the end: `guard` (60/60), `demo-account` (39/39), `e2e-smoke`, `ux-e2e`, `workout-lifecycle-e2e`, `gyms-e2e`, `workout-import`, `program-builder-e2e`, `weight-e2e`, `nutrition-targets-e2e`, `production-security-e2e`, `exercise-entry-points-e2e`, and `bug-hunt-e2e`, which first failed waiting for “On Rack 3” alone and passed once updated. Unit tests in `src/lib/workout-import`, `src/components` and the data inventory: 421 passed, 2 skipped. `tsc` clean.

**Phone size, Chromium and WebKit, 11 affected views each:** each restored line shows once; nothing is wider than the phone. **The run is FAILED**, on the same five flags as before, recorded separately: A11Y-DP1 (once in each browser) and WK-RSC-1 (three WebKit RSC fallbacks).

Both permanent accounts' data was identical before and after. **Not run:** full regression, the full unit run (the earlier `body-figure.test.ts` timeout stands), a real phone. Not OWNER ACCEPTED.

## Integrated baseline `3703f8f`: full regression (2026-12-20)

Local `main` fast-forwarded from `8a37f4f` to `3703f8f` with the owner's authorization; not pushed (remote `main` `c2ac637`). Run once, on a clean checkout of `3703f8f`.

| Check | PASS | FAIL | SKIP | NOT RUN |
|---|---|---|---|---|
| TypeScript | clean | 0 | – | – |
| Unit suite (3,517) | 3,489 | 1 (`body-figure.test.ts`, 5,075 ms over its 5,000 ms limit) | 27 | – |
| Build | ok | – | – | – |
| Guarded suites (73) | 67 (703 node tests, 0 failed) | 0 | 0 | 6: `safety-no-marker`, `db-guard-scoped` (need `fitdb_test_other`, not created); 4 migration-snapshot suites (only around a migration) |
| Migration and safety guards | `guard` 60/60, `mig-04-refusals` 103/103, `guard-browser` 30/30, `server-lifecycle`, `live-identity`, `release-workflow`, `account-facts` | 0 | – | – |
| Phone check, Chromium and WebKit, 11 views | – | FAILED: A11Y-DP1 (once per browser), WK-RSC-1 (three WebKit messages) | – | – |

**Not a clean full regression.** Both permanent accounts and the shared food catalogue were identical before and after. A read-only scan of the 9 unpushed commits found no secret or sensitive file. Open: BH-O1, A11Y-DP1, WK-RSC-1, the unit timeout. Not OWNER ACCEPTED.

## Release-candidate stabilization on `stabilize/rc-3703f8f` (2026-12-20, targeted)

The full regression above stays as recorded: not clean. These are targeted checks of the corrections, not a full regression.

| Item | Change | Targeted result |
|---|---|---|
| `body-figure.test.ts` timeout | Test only: the figure is drawn once and reused, instead of about 117 times (each drawing grid-searches every region's inner point). All assertions kept; no timeout changed | Alone 2,083 ms → 35 ms. Three full unit runs: **3,490 passed, 0 failed, 27 skipped** each; this test 9–102 ms |
| A11Y-DP1 | `date-picker.tsx`: the dialog names its title only while open, as the title exists only then. Date selection unchanged | New `ux-e2e` check: no broken label closed, open or closed again; named "Choose date"; focus inside; Escape returns focus to the button; keyboard choice works. `ux-e2e` PASS, `guard` 60/60, `tsc` clean, build ok. Phone check: no longer reported |
| WK-RSC-1 | None in the app. Investigated: 18 runs (WebKit and Chromium; a forced page load, a forced load after the network settles, and the app's own links; three times each) | Account loaded and worked every time; no data changed; every failed request was a Next.js link **prefetch** cancelled by a forced load, none a navigation. Only forced loads mid-prefetch produced messages (WebKit 2 of 3; Chromium cancels silently). **Classified as a test-harness issue, not an application defect** |
| Phone check, now a maintained suite: `phone-views-e2e` (`scripts/e2e-phone-views.cjs`), the 11 views TEXT-1 changed at 390 x 844 in Chromium and WebKit, with temporary accounts | Before each forced load it waits, at most 5 s, for link prefetches in flight. No error is filtered: every console and page error still fails it. `PROBE=1` logs one on purpose | **3 runs PASS, 0 problems**, in both browsers. WebKit never reached the 5 s limit; Chromium did once a run (5 to 7 prefetches it never reports as ended), with no error. The probe run was caught in both browsers. `guard` 60/60 (it now lists the new script), `release-workflow` 8/8 |

Both permanent accounts were identical before and after each run. **Still to run:** the full eligible regression on the final committed source, where `phone-views-e2e` makes 68 default suites. Not run here: `safety-no-marker` and `db-guard-scoped` (need `fitdb_test_other`, which isn't created), and the four migration-snapshot suites (only around a migration). Owner acceptance pending; not OWNER ACCEPTED.

---

## Run 2026-12-25 to 2026-12-26: production readiness

**Run by:** Claude Code. **Not reviewed** by ChatGPT or the owner yet. **Code:** `c18603e`, then `31a3a69` (tests only).

- **Windows:** types PASS; unit 3,496 passed, 0 failed, 27 skipped; build PASS; guarded suites 68 of 68 PASS on `fitdb_test`.
- **Linux, clean clone:** every CI step PASS; unit 3,493 passed, 0 failed, 30 skipped. With real Arial: 3,496 passed, 27 skipped. The first Linux run FAILED 6 tests: see PROD-B3 and [release/READINESS_REPORT.md](release/READINESS_REPORT.md).
- **Production image:** 14 of 14 smoke checks; both photo readers work offline.
- **NOT RUN:** `safety-no-marker`, `db-guard-scoped`, 4 migration-snapshot suites, the staging rehearsal, G1, real phones.
- **Data:** both permanent accounts and all their records unchanged. 17 shared test foods were rewritten by the suites; no diary entry uses them.

---

## Run 2026-12-26: workout-only release, migrations and recovery

**Run by:** Claude Code. **Not reviewed** by ChatGPT or the owner yet. **Code:** `4f17236`, then `c537ca9` (one rehearsal check only).

- **Recovery rehearsal, `4f17236`: FAILED, 43 of 44.** The schema comparison sorted by an internal number; the restored schema itself was right (shown on a separate throwaway database).
- **Recovery rehearsal, `c537ca9`: PASS, 44 of 44.** Evidence: `FitWorkoutFoodTracker-backups/diagnostics/recovery/2026-12-27T01-20-02-322Z`.
- **Unapproved migrations refused:** PASS, 4 of 4, and again inside each full run.
- **GitHub settings:** applied, then read back: PASS.
- **Secrets:** the 13 commits before `4f17236` not yet on GitHub, no leaks found.
- **Full regression on `8fd3c73`: INCOMPLETE,** stopped on the owner's order. Everything up to the guarded suites passed; 36 suites had passed, none failed, and `workout-import` was cut off. G1 hadn't started. Its 17 leftover test accounts were removed by exact name; both permanent accounts are unchanged.
- **Full regression and G1, complete:** run on the final commit, so their results are in the integration report, not here.
- **NOT RUN:** real phones, real email, a real server or bucket, GitHub's rehearsal, `safety-no-marker` and `db-guard-scoped`.
