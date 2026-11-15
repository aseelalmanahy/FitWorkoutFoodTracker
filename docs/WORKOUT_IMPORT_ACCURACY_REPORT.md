# Workout import accuracy: screenshots, photos, PDF, DOCX, XLSX, CSV and TXT

**2026-11-10, Claude Code.** For independent review; nothing here is owner-accepted.

**Code:** uncommitted, in `FitWorkoutFoodTracker-ux2` (branch `feature/owner-fixes`, base `939800f`).

**Constraints kept:** no new dependency, no migration, no paid AI.

## 1. The pipeline as it is (audited read-only, then changed only where defects were shown)

| Stage | Where | What it does |
|---|---|---|
| 1. File validation | `src/lib/workout-import/documents.ts` (`sniffPlanFile`, limits); images: `src/lib/server/images/validate.ts` | Kind decided by content, size limits; ZIP bombs and encrypted parts refused |
| 2. Text extraction | In the browser (`src/lib/client/plan-extract.ts`): TXT; CSV (`readCsv`); DOCX (`readDocx`); XLSX (`readXlsx`, first sheet); PDF (pdf.js text layer; scanned pages are drawn and sent as images). Images: the server's OCR (`recognizePlanText`, tesseract.js) | Documents never leave the browser; images are read on the server and not kept |
| 3–4. Regions and reading | OCR rows split into cells at wide gaps (`splitOcrRow`); up to 4 orientations; a second reading fills only rows both agree on (`fillMissingReps`) | |
| 5. Structured extraction | `src/lib/workout-import/parse.ts` (`parseWorkoutText`, `parseWorkoutTable`, `parseExerciseLine`) | Days, exercises in order, sets, reps and ranges, weight and unit, rest, notes |
| 6. Units and consistency | `parse.ts` | Only values written with their unit; ranges, pyramids, AMRAP, %, RPE and weight ranges kept as notes |
| 7. Matching | `src/lib/workout-import/match.ts` | Library match only on the exact name or the same words; otherwise up to 5 suggestions for the person to choose; unknown names are never substituted |
| 8. Review | `src/components/workouts/plan-import.tsx` | Every row shows its status; saving is blocked until each row is matched, chosen, made new or skipped. The program and schedule are shown before saving, with "Nothing already on your schedule is removed or replaced" |
| 9. Persistence | `POST /api/workouts/import` (`src/lib/server/workout-import.ts`) | One transaction: a new program and new days; schedule entries only if chosen, added beside existing ones (at most 3 a day); nothing existing is updated |

**Fields stored today:** program name, day names and notes, exercise order, sets, rep range, weight (as kg), rest, notes, weekday.

**Not storable without a migration** (the product review says flag them, never force them): supersets (kept as a note, "Superset A"), timed or AMRAP sets, per-set reps, % of 1RM, RPE, multi-week programs.

## 2. Corpus and measures (`src/lib/workout-import/import-corpus.test.ts`, committed)

23 inputs, each with its ground truth, run through the same functions as the import screen:
- **Typed text:** 7 inputs (TXT).
- **Tables:** 3 CSV, 2 DOCX, 1 XLSX.
- **Rendered images, through the real OCR:** 6 (clean table, dark-mode phone screenshot, photo-like tilted/blurred/JPEG, handwriting-style font, weekday list, 420 px low-resolution).
- **Unrelated images:** 2 (nutrition label, receipt).
- **Real plan images:** 2, run locally only (the owner's two Desktop images, never committed; ground truth typed from viewing them).

Each exercise is scored separately on name read, sets, reps, weight and day, plus extra rows (noise accepted as exercises) and the library match.

**Before** is the parser at `939800f`. **After** is the code now.

| Measure (172 exercises in the corpus) | Before | After |
|---|---|---|
| Exercises found | 157 | **162** |
| Extra rows (not in the plan) | 9 | **3** |
| Sets correct / missing / **wrong** | 154 / 3 / 0 | 162 / 0 / **0** |
| Reps correct / missing / **wrong** | 152 / 5 / 0 | 160 / 2 / **0** |
| Weight correct / **wrong** | 157 / 0 | 162 / **0** |
| Exercise in the right day | 136 | **150** |
| Library autofill correct / **wrong** / left for the person | 134 / **0** / 23 | 137 / **0** / 25 |

Per input, after (found of truth; extra rows):

| Input | Found | Extra | Notes |
|---|---|---|---|
| T1–T2 text, "Day N"/weekday headers | 9/9, 9/9 | 0 | |
| T3 "Chest & Triceps" style day titles | 9/9 (days 9/9, was 3/9) | 0 | Defect D1 fixed |
| T4 "3 sets of 10", "4 × 6", unusual spellings | 4/4 | 0 | "Benchpress", "RDL" kept as written, matched by the person |
| T5 missing sets/reps/weights | 2/4 | 0 | "Plank" and "Squat 5 reps" listed for the person to add; nothing invented |
| T6 instruction and note lines | 2/2 | 0 (was 3) | D4 fixed |
| T7 ranges, AMRAP, % | 3/3 (was 1/3) | 0 (was 2) | D3, D5 fixed; kept as notes |
| C1 CSV with day and weight | 9/9 | 0 | |
| C2 "Exercise Name,Sets,Reps" | 3/3 (was 0/3) | 0 | D7 fixed |
| C3 combined "Sets x Reps" | 3/3, sets and reps now read (were missing) | 0 | D7 fixed |
| D1 DOCX heading + table per day | 6/6, days 6/6 (was 3/6) | 0 (was 1, "Exercise") | D2, D8 fixed |
| D2 DOCX paragraphs; X1 XLSX | 9/9, 9/9 | 0 | |
| I1 clean image; I2 dark screenshot; I4 handwriting style; I5 weekday list; I6 420 px | 9/9 each | 0 | |
| I3 photo-like (tilt, blur, shadow, JPEG 60) | 5/9 | 0 | Reps missing on 2 |
| U1 nutrition label; U2 receipt | 0 | 0 | Safe rejection |
| R1 real three-day image | 17/18 | 1 ("Lying Log Curls", OCR misread of "Leg") | Needs the person's choice; never auto-matched |
| R2 real three-session image | 18/21; day 6/18 | 2 (garbled names "SREB A BESS DOWN", "QUEER TRICEPS EXTENSION") | Session headings in red over a photo aren't read; the review's "start a new day here" is the recovery |

**Safety asserted:** no exercises from unrelated images, and no wrong library autofill.

**Field accuracy:** no wrong sets, reps or weights anywhere in the corpus. Before or after, every field was either correct or empty.

## 3. Defects found and fixed (each with a regression test that fails on the old code)

The audit reproduced each defect with the real functions. Tests: `parse.test.ts` "import audit (2026-11-10)", 9 tests (all 9 fail at `939800f`); `documents.test.ts`.

| ID | Severity | Reproduction (before) | Fix |
|---|---|---|---|
| D1 | High | "My Program / Chest & Triceps / Bench 3x8 / Back & Biceps / Pull-ups 3x8" gave one day | A title-shaped line followed directly by an exercise starts a day (typed text and documents, not OCR) |
| D2 | High | DOCX: tables came before every paragraph, so headings lost their tables and a header became exercise "Exercise" | Body order kept; paragraphs are one-cell rows; repeated header rows skipped |
| D3 | High | "Bench Press 3-4 x 8-10" gave name "Bench Press 3" and 4 sets | Sets range gives no sets, note "Sets as written: 3-4"; the name is clean |
| D4 | Medium | "Notes: Do 3 sets of each", "Rest 60s between 3 sets", OCR "FOLLOW @COACH 4 x 4" became exercises | Exercise names must read as words; instructions, notes, labels and "@" refused |
| D5 | Medium | "Bench 3x8 + 1xAMRAP" gave name "Bench 3x8 +", 1 set | The first sets phrase wins; the extra kept as a note |
| D6 | Medium | "Day 1: Bench Press 3x8" gave exercise "Day 1: Bench Press" | Split into the day and its first exercise |
| D7 | Medium | CSV "Exercise Name,Sets,Reps" read nothing; "Sets x Reps" column not split | Header synonyms; combined column parsed |
| D8 | Medium | A table row "Day 1,," became an exercise | A lone title row starts a day |
| D10 | Medium | "3 x 8, 10, 12" read as 8 reps | Kept as a note; no rep range invented |
| D11–D14 | Low | "60-70kg" read as 70 kg; "@ 75%" dropped; "rest 1:30" not read; "Squat 100kg 5x5" named "Squat 100kg" | Weight range as a note; % kept; 1:30 is 90 s; rest ranges as notes; weight out of the name |
| D9 | Medium (UX) | Days over 30 exercises were cut silently | A visible warning names the day and the limit (`plan-import.tsx`) |
| D15 | Low (UX) | "Add as an exercise" marked "Added" when the last day was full and nothing was added | Refused with a message |
| NOISE | Medium (UX) | The "couldn't read" list showed OCR fragments ("ITNESS", "Gy swvconsister…"); the program name was prefilled from an image's slogan or garbage | Unreadable fragments counted, not shown; a name read from an image isn't filled in, and the field asks for one |

**Changed expectations in existing tests:** `documents.test.ts` "in order" used to expect tables before the paragraphs that precede them. That was the D2 defect; it now expects document order, with a comment explaining why.

**How the work was done:** a development agent began this fix, but a file-access hook refuses specialist agents' edits to this worktree. Its partial `parseExerciseLine` rewrite was reviewed and kept; the main session finished the work and wrote the tests.

## 4. Real browser (temporary server; throwaway account deleted afterwards)

| Case | Result | What was seen |
|---|---|---|
| WF-1 CSV | PASS | 3 days, 9 rows all matched → program named → scheduled Mon/Wed/Fri with the preview → saved; read back from the server exactly as reviewed (names, sets × reps, kg) |
| WF-2 DOCX | PASS | Days "Monday - Push", "Thursday - Pull" in order, 6 rows; saved without schedule: "Your weekly schedule wasn't changed" |
| WF-3 PDF (text layer) | PASS | 3 days, 9 rows |
| WF-4 receipt image | PASS | No rows; "No exercises with sets and repetitions were found…" |
| WF-5 real image (local only) | PASS | 18 rows read, 12 matched; the rest skipped by the person; saved 12, all 3 × 8–12; no program name filled from the image |
| WF-6 phone, table image | PASS | 3 days, 9 rows; no program name filled; scheduled Monday "added beside Day 1, which stay"; both Monday plans kept; no sideways scrolling |

**First run:** WF-1 and WF-6 timed out. My test chose a file before the exercise library had loaded, while the input was still disabled. I fixed the test (wait for the input) and re-ran on a fresh account: 11 of 11 browser cases pass (with the 4 nutrition cases).

Screenshots: `docs/screenshots/import-2026-11-10/WF-*.png`. WF-5 is kept out because it shows a third-party image's text.

## 5. Remaining limitations and open defects

- **Garbled OCR names:** they can appear as rows ("SREB A BESS DOWN"). They never auto-match, so the person must choose or skip, but they are shown as text.
- **Section headings in coloured text over a photo** aren't read, so days merge. Recovery: "start a new day here" in the review.
- **Photo-like images lose rows** (I3: 5 of 9).
- **D16 (not fixed):** if a save succeeds but its response is lost, edits made afterwards are discarded on retry.
- **D17 (not fixed):** XLSX reads the first sheet only.
- **Not stored:** supersets, timed/AMRAP sets, per-set reps, %1RM and RPE. They are kept as notes; storing them needs a migration (owner approval).
- **Untested:** real camera photos of paper plans with perspective and glare.
- **Feature requests (not defects):** "3x8 Bench Press" (sets first); "Sets: 3, Reps: 10" key-value lines; "8-12 reps" without sets read as an exercise; multi-week programs.

## 6. Round 2 (2026-11-10, later the same day): fixes in implementation mode

The owner's request "Fix the import system". No migration, no new dependency, no paid request. Nothing above is rewritten: the D16 and D17 entries in section 5 were open then and are fixed here.

### Fixed

| ID | What was wrong | Fix | Proof |
|---|---|---|---|
| D16 | A save whose answer was lost, then an edit, then Save: the server returned the first save, and the edit was silently dropped | The server compares a retry with what the first attempt stored (program, days, notes, every exercise, schedule). The same values: the same save (`repeated`), with its real schedule. Different values: **409**, naming the saved program; nothing is made or changed. The review keeps every edit and offers **View the saved program** or **Save my changes as a separate program** | API: 2 new tests (5 kinds of edit refused, nothing changed, separate save exact; a retried new exercise isn't duplicated). Browser: WF-D16a, WF-D16b |
| Garbled OCR names | "SREB A BESS DOWN" was shown as an exercise name, and offered as "New exercise: Sreb A Bess Down" | From an image, a name with a word that isn't a word of exercise names (the library's, plus a fixed list; a one-letter slip allowed) is shown as **Unclear text**: "Read from the image, not clearly: …". It's never offered as a name: a new exercise needs a name typed by the person. Typed text and documents are never questioned | Unit tests; corpus (R1 "Lying Log Curls" now unclear); browser WF-OCR-FIX |
| Known misreadings | "TRIGEP", "GURL" (C read as G) gave no or poor suggestions | One known letter confusion is repaired only when exactly one repair is a word of exercise names. A repaired name is **never matched on its own**: the library's exercise is suggested first, and the hint says what was read ("Read from the image as “LEG GURL”, which looks like “LEG CURL”") | Unit tests; browser WF-OCR-FIX |
| Coloured day headings | Red "SESSION 2" headings drawn over the row above were lost, merging the days, and the overlap garbled those rows | When an image has coloured text (0.5% or more strongly coloured pixels), it's read twice more: the dark text alone, and the coloured text alone. The dark-text reading replaces the first only if more of its rows read as exercise names; only day headings are taken from the coloured reading, placed by their position on the image | Unit tests; corpus I7, I8, R2; browser WF-PHOTO |
| D9 | Days over 30 exercises were cut silently (fixed in round 1, not shown in a browser then) | Browser-tested now: the warning names the day and the limit | WF-D9-D15 |
| D15 | "Add as an exercise" said "Added" when the last day was full (fixed in round 1, browser-tested now) | Refused with a message; added, and only then marked Added, once there's room | WF-D9-D15 |
| D17 | XLSX: only the first sheet was read | Every visible sheet, in the workbook's order (hidden sheets left out; at most 20; the sheets together limited). A one-day sheet takes its sheet's name ("Push", "Monday", with its weekday); several sheets of several days are named "Week 1 – Day 1"; empty sheets are named in a warning. The review offers **Sheets to import**: all, or one | Unit tests; corpus X2; browser WF-D17 |

### Measured (the same corpus harness; names scored as the review shows them)

On the same 23 inputs as section 2 (172 exercises):

| Measure | At `939800f` | End of round 1 | **Now** |
|---|---|---|---|
| Exercises found | 157 | 162 | **165** |
| Extra rows shown as exercise names | 9 | 3 | **0** (1 more is shown as unclear text) |
| Exercise in the right day | 136 | 150 | **165** |
| Sets correct / missing / wrong | 154 / 3 / 0 | 162 / 0 / 0 | 165 / 0 / **0** |
| Reps correct / missing / wrong | 152 / 5 / 0 | 160 / 2 / 0 | 163 / 2 / **0** |
| Weight correct / wrong | 157 / 0 | 162 / 0 | 165 / **0** |
| Library autofill correct / **wrong** / left for the person | 134 / 0 / 23 | 137 / 0 / 25 | 138 / **0** / 27 |

Three inputs were added (27 exercises, all found, in the right day, no wrong values):
- **X2:** a workbook with Push, Notes, Pull, a hidden sheet and Legs.
- **I7:** red "SESSION N" headings over the row above.
- **I8:** a plan printed in blue with red headings, which is the case where separation must not hurt.

All 26 inputs: 192 of 199 found; 0 wrong sets, reps, weights or library matches.

| Input | Round 1 | Now |
|---|---|---|
| R2, the owner's real three-session image (local only) | 18 of 21 found; 6 in the right day (1 day of 3); 2 garbled rows shown as names | **21 of 21**, all in the right day (3 of 3: SESSION 1, 2, 3); all sets and reps right; 0 garbled rows |
| R1, the owner's real three-day image (local only) | 17 of 18; "Lying Log Curls" shown as a name | 17 of 18; that row is shown as unclear text |
| I3, synthetic photo-like (tilt, blur, shadow, JPEG 60) | 5 of 9 | 5 of 9 (unchanged) |

**Time:** R2 takes 1.9 s instead of 0.9 s (two more readings, only for images with coloured text); images without colour are unchanged.

### Remaining

- I3-style blurred, tilted photos still lose rows (5 of 9).
- An unclear row still needs the person to choose the exercise: the app doesn't guess it.
- Not tested: real camera photos of paper plans (perspective, glare).
- Not stored without a migration: supersets, timed or AMRAP sets, per-set reps, %1RM, RPE.
- XLSX formulas are read as their saved values only.

**Tests:** Full unit suite: 2,488 passed, 3 failed, 2 skipped (paid evaluations). The 3 were route tests that expected unsupported values to be returned as read; they were changed to the stricter rule, and the file then passed 65 of 65, so 2,491 pass and 2 are skipped. Guarded suites `workout-import-api` (16 of 16, including the 2 D16 tests) and `workout-import` pass. Browser: section 4 of `docs/QA_TEST_RESULTS.md` (run 2026-11-10, round 2).

## 7. Review 2 of CR-0006: the seven missed exercises

192 of 199 were found in round 2's corpus. The 7 missed, and why:
- **T5, typed text: 2.** "Plank" (no sets or reps) and "Squat 5 reps" (no sets). Both are listed for the person to add; nothing is invented.
- **I3, synthetic photo-like image (3° tilt, blur, shadow, JPEG 60): 4.**
  - Dumbbell Curl: read as "Dumbbell Curl 3s";
  - Back Squat: read without its numbers;
  - Romanian Deadlift: read as "Romanian Deadiif", without its numbers;
  - Leg Press: not read at all.
- **R1, the owner's real image: 1.** "Lying Leg Curls" was read as "Lying Log Curls" with its 3 × 8–12. It's shown as unclear text for the person to choose, and never auto-matched.

The verification of WI-D16, WI-D17 and WI-OCR1 to 3 is in `docs/qa-evidence/CR-0007/REVIEW_RESPONSE.md`.
