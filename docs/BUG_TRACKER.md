# Bug tracker

**User-facing defects found by the owner or by hands-on testing, and where each stands.** The full defect history, including engineering defects, stays in [DECISION_REGISTER.md](DECISION_REGISTER.md) §7; release evidence stays in [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md). "Fixed" means fixed and verified by tests; **only the owner's own confirmation is acceptance**.

**States** (from 2026-11-09): OPEN → IN PROGRESS → FIXED / PENDING OWNER REVIEW → VERIFIED / CLOSED. Only the owner moves an item to VERIFIED / CLOSED.

| ID | Found by | Defect | Severity | Status | Evidence |
|---|---|---|---|---|---|
| **UI-03** | Owner, 2026-11-09; **re-reported 2026-11-09** in acceptance testing | Weekly schedule controls were unclear. Then, confirmed by the owner: Tuesday → **Add workout** opened with **Lower Body B** apparently selected | High | **FIXED / PENDING OWNER REVIEW** (the re-report). Cause: the dialog put keyboard focus on the first workout, which looked selected and was chosen by one key press | See "Owner acceptance testing" below |
| **UI-04** | Owner, 2026-11-09 | Weekly schedule layout was broken: workout selectors shrank to tiny empty boxes, the Move control took most of the row, names couldn't be read | High | **FIXED / PENDING OWNER REVIEW**. The owner's desktop and phone visual check passed (layouts, Change and Move dialogs, draft and Discard changes); acceptance pending | See below |
| **UI-05** | Owner, 2026-11-09; **re-reported 2026-11-09** | Management actions were hard to find. Then: **Take out** removed Upper Body A from the active program at once, with no confirmation (4 workouts became 3) | Medium | **FIXED / PENDING OWNER REVIEW**: now **Remove from program**, with a confirmation; nothing is sent before Confirm. Upper Body A investigated: intact, see below. **Not restored**: the owner decides | See "Owner acceptance testing" below |
| **UI-06** | Owner, 2026-11-09 | No single active training program: the weekly schedule could mix plans from any program, and nothing said which program it followed | High | **FIXED / PENDING OWNER REVIEW**. The owner's check of the activation preview passed (Removed, Added and Unchanged correct); acceptance pending. Added the line "Select one or more days. Select a day again to remove it." | See below |
| **UI-07** | Owner, 2026-11-09 | Nutrition: no way to jump to a date other than one day at a time | Medium | **VERIFIED / CLOSED**: accepted by the owner, 2026-11-09 | See below |
| **UI-08** | Owner, 2026-11-09 | Nutrition history: only whole weeks, one at a time; no custom date range | Medium | **VERIFIED / CLOSED**: accepted by the owner, 2026-11-09 | See below |
| **UI-09** | Owner, 2026-11-09 (phone view) | Program management on a phone: workout names squeezed into a column a few letters wide (11 px at 320 px), words broken over several lines, Edit, Take out and the reorder arrows crowded together and too small (12 controls under 40 px) | Medium | **FIXED / PENDING OWNER REVIEW**, with the final phone polish of round 3 (title wraps, tighter spacing, 44 px Back link) | See "Owner acceptance testing" below |
| **BUG-01** | Owner, 2026-11-09 (photo and screenshot) | A real Nutrition Facts panel, photographed on the back of its package, was rejected: "This doesn't look like a nutrition label" | High | **FIXED / PENDING OWNER REVIEW**. Accepted now; on that photo calories (170) and servings (5) are read, the other amounts are left for the person (see below) | See "BUG-01 and BUG-02" below |
| **BUG-02** | Owner, 2026-11-10 | Food search showed the demo account's made-up "(demo)" foods first, above real USDA and Open Food Facts records | High | **FIXED / PENDING OWNER REVIEW**. The demo foods are kept, but no longer offered in search, Recent or barcode lookup | See below |
| **UI-06B** | Owner, 2026-11-09 (screenshot) | After Remove from program, the schedule showed Lower Body B (Mon) and Upper Body A (Wed) as "outside" the active program with no explanation or way to resolve them, and the screens didn't say it the same way | High | **FIXED / PENDING OWNER REVIEW**. Your data was left as it is | See "Consolidated owner fixes, round 3" below |
| **UI-05B** | Owner, 2026-11-09 | No way to add an existing individual plan to a program (to put a removed workout back) | High | **FIXED / PENDING OWNER REVIEW**. Upper Body A and Lower Body B not restored: your choice | See below |
| **UI-05C** | Owner, 2026-11-09 | Remove from program didn't say what happens to the weekly schedule | Medium | **FIXED / PENDING OWNER REVIEW** | See below |
| **UI-10** | Owner, 2026-11-09 | During a workout, every exercise is on one long page; no one-exercise-at-a-time view | Medium: a missing view | **FIXED / PENDING OWNER REVIEW** | See below |
| **GYM-01** | Owner, 2026-11-09 | Check gyms and exercise alternatives end to end | Medium | **Investigated: all present and tested except switching back after a swap, now FIXED / PENDING OWNER REVIEW** | See below |
| **UI-11** | Owner, 2026-11-09 | Feedback was only reachable from Profile | Low | **FIXED / PENDING OWNER REVIEW** | See below |
| **UI-12** | Owner, 2026-11-09 | Food amounts: only servings, grams or ml | Medium | **Grams, ml and part servings already worked. Ounces added: FIXED / PENDING OWNER REVIEW** | See below |
| **UI-01** | Owner, 2026-11-09 | Imported plans were mixed with unrelated plans: each imported day became its own plan named "Program – Day", listed among the person's own plans, and was put on the weekly schedule whenever the file named a weekday | High | **Fixed** in `bd86e47`; owner review pending | See below |
| **IM-02** | Owner, 2026-11-09 | A text import ("workout 1.txt") saved exercises that weren't in the file | High | **Fixed** in `bd86e47` (cause found and closed); owner review pending | See below |
| **UI-02** | Owner, 2026-11-09 | Progress had no view by program: workouts couldn't be followed program by program and month by month; then (2026-11-09) no expandable exercise history | Medium: a missing view, nothing wrong | **VERIFIED / CLOSED**: Progress and exercise history accepted by the owner, 2026-11-09 | See below |
| **IMG-01** | Owner, 2026-11-09 | A real plan image gave "No exercises with sets and repetitions were found" | High | **Fixed** in `2411496`, `7fec302`. The owner confirmed the reading works; **full acceptance is still separate** | [DECISION_REGISTER.md](DECISION_REGISTER.md) §7 |
| CON-01 | Owner, 2026-11-09 (Chrome console) | "Banner not shown: beforeinstallpromptevent.preventDefault() called" | None: an information message, by design | **Not a defect, no change.** The install flow was verified | See below |
| CON-02 | Owner, 2026-11-09 (Chrome console) | Repeated "A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received" | None for the app: it comes from a browser extension | **Not an app defect, no change.** Reproduced only with an extension | See below |
| WT-01 … WT-09 | Walkthrough, 2026-11-09 | Nine defects from the hands-on walkthrough | Medium to cosmetic | Fixed in `cb346ff`, except WT-07 (not reproduced, monitored) | [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) Part 12 |

## UI-01: programs

**Cause.** The import saved one plan per day, named `${program} – ${day}`, with no record that the days belonged together, so the Workouts page could only list them one by one among individual plans. It also scheduled every day the file gave a weekday, with no choice offered.

**Fix.**
- **Data.** A program groups plans as ordered days. It's a new `WorkoutProgram` table plus two nullable columns on `WorkoutTemplate`, from migration `20261110120000_workout_programs` (MIG-PROG).
  - The migration only adds; existing plans stay individual plans.
  - Deleting or ungrouping a program keeps its plans, schedule and workout history.
- **Import.**
  - Saves one program, with its days named by day.
  - Changes the schedule only when "Also add these days to my weekly schedule" is ticked. The proposed weekdays, and what each day already holds, are shown first, and existing slots are never removed.
  - A retried save doesn't duplicate anything.
- **Workouts page.** The sections are This week, My programs, Individual plans, then Recent workouts.
  - Each program shows its name once, its numbered days, Edit and Start for each day, View and rename, Schedule, and its imported and scheduled status.
  - A program page renames, reorders, takes a day out or ungroups.
  - Plans saved before this change are left as they are. "Group into a program" lets the person group them by hand; nothing is grouped by guessing from names.

**Verified.**
- The import API and program tests: one program per import, in order, with no schedule change by default; opt-in scheduling; no duplicate on retry; rename, reorder, take out, ungroup keeping history; manual grouping; another person's plans refused.
- The import browser test in Chromium, Firefox and WebKit.
- Account export and deletion include programs.
- The full guarded regression, 56/56.
- Screenshots: [docs/screenshots/ui01](screenshots/ui01).

**On the owner's demo account since 2026-11-09.** MIG-PROG was applied to `fitdb_test` with the owner's approval; every existing row was unchanged. The new version runs at http://localhost:3400 ([PROJECT_STATUS.md](PROJECT_STATUS.md)).

## IM-02: wrong exercises from a text import

**What was found, not assumed.** The same file was opened on both running builds (3400 and 3401) without saving. In the preview:
- **Parsing:** 3 days, all 18 exercises, in order, with their sets and reps.
- **Matching:** only 4 exercises were chosen automatically, all correctly (Romanian Deadlift, Dumbbell Lateral Raise, Hanging Leg Raise, Chest-Supported Row).
- **Suggestions:** for the other 14, the right exercise was offered first, and both exercises of an "A or B" row were offered.
- **Requests:** nothing was sent before Save.

So the wrong exercises in the saved plans (for example Barbell Curl for "Romanian Deadlift or Trap Bar Deadlift", or Cable Crunch for "Lat Pulldown or Pull-ups") were entered at the manual choice step. There, 14 rows had to be picked from the whole library, there was no way to skip a row, and nothing set the plan's words beside each choice before saving.

**One parsing defect** was also found: "3 sets x 30–60 seconds" (a plank) was read as 30–60 repetitions.

**Fix.**
- Each exercise shows **Matched**, **Needs confirmation**, **Chosen by you** or **Skipped by you**.
- "Skip: don't save this exercise" leaves an exercise out.
- An "A or B" row says the plan gives a choice.
- Before Save, every choice is listed beside the plan's own words, with counts.
- Timed sets are kept as written, and never read as repetitions.

**Verified.**
- A unit test on the owner's file checks the 3 days, all 18 exercises in order with their sets and reps, the timed set, and that every automatic match names the same exercise.
- The browser test checks the statuses, the choices summary and skip.

**Not changed.** The demo account's three plans saved from that import on 2026-11-09 still hold the wrong exercises. They are the owner's records: delete them, or correct them in the plan editor.

**Remaining limits.**
- A row naming two exercises at once ("Bicep Curls & Tricep Pushdowns (Superset)") is one row: one exercise is chosen, and the other can be added in the plan editor.
- A timed set needs its repetitions typed in, or the exercise skipped, as plans store sets and repetitions only.

## CON-01 and CON-02: Chrome console messages

Checked on 2026-11-09 against http://localhost:3400 (`fd6f67b`), as the demo account, over 5 pages (dashboard, workouts, nutrition, progress, profile), in the Chromium bundled with Playwright 1.63, with a fresh browser profile. Nothing was saved.

**CON-01 is intended.** `src/components/pwa/install-help.tsx`, on the Profile page, catches Chrome's `beforeinstallprompt` and calls `preventDefault()`. It keeps the event so that the page's own **Install now** button can open Chrome's install dialog when the person asks, rather than Chrome showing its banner unprompted. Chrome then logs this information-level message; it isn't an error or a warning. The install flow was checked:
- Chrome reported no installability errors (`Page.getInstallabilityErrors`), and the service worker was registered.
- Chrome fired the real event on the Profile page, and **Install now** appeared.
- Choosing it called `prompt()` once, and the button went away.
- Chrome's own install icon in the address bar is unaffected.

**CON-02 comes from a browser extension, not the app.**
- **Without extensions:** 0 occurrences over the 5 pages.
- **With a minimal test extension** that does what many extensions do (a content script sends a message on each page, and the background listener returns `true` but never answers): 12 occurrences over the same pages, with exactly the owner's text, as `Uncaught (in promise) Error: …`.
- **The app can't produce it.** The message belongs to Chrome's extension messaging (`chrome.runtime`). Neither the source nor the built bundles (`.next/static`, `public/`) use `chrome.runtime`, and the app's service worker (`public/sw.js`) has no message listener.
- **To confirm in your own Chrome:** open http://localhost:3400 in an Incognito window with extensions off. The message doesn't appear. Turning extensions back on one at a time shows which one sends it; password managers, translators and ad blockers commonly do.

**Tests:** the PWA unit tests passed (`src/lib/pwa.test.ts` and related, 127 passed). The browser PWA suite wasn't run, as it starts its own app server.

## UI-02: Progress views

**Owner design decision (2026-11-09), recorded as given.**
- **The existing exercise cards and their badges stay.** The owner explicitly approved them: **Improved** (green), **Down** (orange), **Matched** (blue) and **Baseline** (neutral).
- **Unchanged:** their colours, appearance, comparison calculations, and the link to each exercise's detail page.
- **The new organization is an added view, not a replacement.**

**The Progress page has three views, as tabs:**
1. **Training programs** (the default, `/progress`): by program, then month, then workout date, then exercises.
2. **Exercise progress** (`/progress?view=exercises`): the existing cards and badges, from the same code, unchanged.
3. **Body weight**: opens the existing weight log, `/progress/weight`.

**How the Training programs view works.** There's no database change. A workout's program comes from its plan: workout → plan → program.
- **Grouped by each plan's current program,** and the page says so. Grouping or ungrouping a plan moves its past workouts with it. Storing the program on each workout would need a schema change, which the owner asked to avoid.
- **Workouts with no program** (from individual plans, empty workouts or deleted plans) are in one group, **Not in a program**. Nothing is grouped by guessing from names or dates.
- **Each exercise on a date** gets the same badge calculation as Exercise progress. It compares that workout with the previous workout of the same exercise, on the same machine or none (WT-03), across every program, so switching programs never gives a false Baseline. The latest workout's badge equals the exercise card's (unit-tested).
- Each workout links to its history page. Each exercise links to its progress detail, on its machine if it had one.

**Product review** (`product-strategy-agent`, MODIFY).
- **Adopted:** its points on the "Not in a program" label, the current-program note, the per-date comparison and the Body weight link.
- **Not adopted:** its suggestion to open on Exercise progress while there are no programs. The owner explicitly chose Training programs as the default.

**Verified.**
- **Unit tests** (`src/lib/progress-programs.test.ts`, 7), covering:
  - grouping and order;
  - months by local date;
  - comparison across programs, but never across machines;
  - the latest badge equal to the card's;
  - an exercise done twice in a workout counted as one;
  - no badge without working sets.
- **Browser tests:**
  - `gyms-e2e` passed. It now also checks the default view, the Not in a program group, and a machine exercise's link. Its card checks run on `?view=exercises`.
  - `csp-e2e` passed.
- **On the demo account** (`fitdb_test`, read-only):
  - Exercise progress: the 21 cards were **identical** to the previous page's, in markup, classes and links.
  - Training programs: 32 workouts under the program the owner made, across 3 months. Badges: Improved 73, Matched 30, Down 29, and Baseline 21 (one per exercise's first session).
  - No page errors, and no sideways scrolling at 390 px.
- **Screenshots:** [docs/screenshots/ui02](screenshots/ui02).

**Limits.**
- A workout from a plan that was later moved to another program shows under the plan's current program, not the one it had then.
- With years of workouts, the view lists them all, by month, with only the latest month open.

## BUG-01 and BUG-02 (2026-11-10): label photos on a package, and no demo foods in search

Bug fixes, so no product review was needed (CLAUDE.md). **No migration, no new dependency, no paid AI, no data changed.**

**BUG-01, root cause** (reproduced with the owner's original photo, `src/lib/server/labels/fixtures/owner-label-on-package.jpg`, 1,500 × 1,500):
- The panel is about a sixth of the photo's width, and its print is about 7 px high. Read at the photo's size (on-device OCR, `local-ocr.ts`), most of the panel's rows came out as noise ("hms 15%", "Viamodoreg 0%"), and the package's own text beside it was read into the same lines. Only "Calories 170" was read as a nutrient.
- The parser needs at least two nutrient lines to call it a label (`text-parse.ts`, `isNutritionLabel: found >= 2`), so it was rejected (route: `label-scans/route.ts`).
- A photo 1,200 px wide or more is never enlarged, and enlarging the whole photo (tried at 2×) didn't help: the rows were still mixed with the package's text.

**BUG-01, the fix** (`local-ocr.ts`):
- If no orientation reads as a label, but one of them read a panel's heading ("Nutrition Facts", or "Nutrition information", "Nährwertangaben", "Voedingswaarde"), the region under the heading is cut out, enlarged 3× and read twice (at 3× and 2.25×). As before, a value counts only if both readings agree on it. Without such a heading, nothing more is tried, so an image that isn't a label is still turned down.
- A small photo (a cropped panel) is enlarged to 2,000 px but no more than 3×: at 8× the print read worse.
- When the black-and-white second reading loses the label altogether, the second reading is made in grey at three-quarters the size instead, so the values aren't all thrown away; they still have to agree.
- Unchanged: image validation and its clean copy, nothing stored, no network, the person checks every value, nothing invented.

**BUG-01, what is read from the owner's photo:** calories **170** and **5** servings per container. Fat, carbohydrate, protein, fibre and the serving size are left empty for the person to type: at this size the OCR reads "6g", "5g", "23g" and "1g" as "60", "59", "239" and "19" (the "g" read as a digit), and the parser rightly refuses an amount without its unit. Nothing is read as a different number. Sodium isn't a field the app stores. Cropped to the panel, the photo is accepted too; there the two readings disagreed on calories ("170" and "70"), so it is shown with both for the person to check.

**BUG-02, root cause:** the demo account's 17 seeded foods (`scripts/lib/demo-account-data.cjs`, ids `demo-food-<slug>`, names ending "(demo)", values made up for demonstration) are that account's own custom foods. Search returns a person's own custom foods first, as "My foods" (`customFoodWhere` in `foods/service.ts`), so "chicken breast" showed "Chicken breast, cooked (demo)" above the USDA records. They were never shown to another account. The rest of search was already genuine: USDA and Open Food Facts are asked live on every search; a cached copy is reused only if the provider configured now produced it (`isTrustedFood`), so the test database's stand-in records (origin `localhost:<port>`) are never served; a provider that fails is reported as such in the search, with nothing put in its place; stand-in providers can only be configured for tests (`production-config.ts` refuses them in production).

**BUG-02, the fix:** seeded demo foods are no longer offered by search, the Recent list or the barcode lookup. They stay in the database with the entries that use them, so the demo account's history is unchanged. They are recognized by the seed's id, which a food a person makes can never have (a random or hashed id), not by the name.

**Tests:** `owner-label.test.ts` (the original photo, uncropped and cropped, through image validation and the real OCR; the same package without its panel is still rejected; where a panel is), `custom-search.test.ts` and `search-requests.test.ts` (no seeded demo food by words, serving or barcode; Recent), `trust.test.ts` (stand-in records never served as real). Before the fix, the original photo gave `isNutritionLabel: false`.

### Update 2026-11-10 (later): misleading "Not on label", and real browser testing

**BUG-01, message corrected.**
- **The problem:** values the on-device OCR didn't find were labelled "Not on label", and the blockers said "Fat isn't on the label" and "It isn't on the label, so it won't be guessed". On the owner's photo they are on the label; the OCR just couldn't read them.
- **The cause:** the review screen used one wording for every reader (`ORIGIN_LABELS.missing`, `missingMessage` and the serving message in `src/lib/label-review.ts`, and the "Other columns" table in `label-review.tsx`).
- **The fix:** `MISSING_LABEL` in `src/lib/processing.ts`, by reader, beside the existing `READ_LABEL`:
  - this server's OCR: badge "Not found on photo", sentence "wasn't found on the photo. If the label shows it, enter it from the package…";
  - a PDF's own text: "Not found in PDF", "wasn't found in the PDF's text";
  - the AI provider: unchanged ("Not on label"), as it reports what it judges isn't printed.
- **Unchanged:** saving is still blocked until the value is entered, and "Don't enter 0 unless the label says 0" stays.
- **Tests:** `label-review.test.ts` (new case); `scripts/e2e-label-pdf.cjs` updated to the PDF wording.

**Real browser testing:** 38 cases, all PASS, on desktop and phone. They include:
- save, reload and logging;
- invalid inputs and files;
- typed barcodes;
- providers unreachable;
- a throwaway account deleted afterwards.

Earlier attempts failed on faults in the test script, each traced. Results: `docs/QA_TEST_RESULTS.md`; cases: `docs/QA_TEST_CASES.md`; screenshots: `docs/screenshots/qa-2026-11-10/`.

**Status:** BUG-01 and BUG-02 remain **FIXED / PENDING INDEPENDENT REVIEW**. No ChatGPT review has been relayed yet, and nothing is owner-accepted.

**Images needing the owner's authorization before any commit:**
- the fixture `src/lib/server/labels/fixtures/owner-label-on-package.jpg` (a retailer's package photo), which the BUG-01 regression test needs;
- screenshots showing it, or the third-party workout-plan picture. These were kept out of `docs/screenshots/` and are only in the local scratchpad and the local communication folder.

### Round 2 (2026-11-10): answering independent review 1 (BUG-01 CHANGES REQUESTED, BUG-02 REVIEW PENDING)

**What was done:**
- The retailer photo is now local only and git-ignored (`src/lib/server/labels/fixtures/local/`); its tests skip without it.
- A committed synthetic matrix (`label-ocr-matrix.test.ts`) measures safe rejection separately from extraction accuracy. Results: `docs/QA_TEST_RESULTS.md`, round 2.
- The food workflow was audited by two read-only agents, and every candidate was reproduced or checked by Claude Code before being listed here.

No migration, no new dependency, no paid AI.

**Confirmed defects, fixed (each with a regression test):**

| ID | Severity | Area | Reproduction (before the fix) | Root cause | Fix | Regression test |
|---|---|---|---|---|---|---|
| D1 | High | Label OCR | Synthetic EU table, "Carbohydrate 4.5 g" per 100 g, read as **45 g** with both readings agreeing (also with the pre-BUG-01 code) | OCR on small print drops decimal points but keeps the unit ("0.9 g" as "09g", "20.5 g" as "205g", "6.0 g" as "60g"); the parser accepted any amount with a unit | `distrustLostDecimal` (`text-parse.ts`). When a reading shows a lost point (leading zero, over 100 g in 100 g, or macros' calories above the printed calories), every amount that could have lost one (two or more digits, no separator) is made unreadable, in every column. Never corrected or filled in | `text-parse.test.ts` "a lost decimal point"; matrix EU scene |
| D2 (L1) | High | Label OCR | "Per bar (40g) Per 100g" with rows "Fat 8.0g 20g" gave one per-100 g column holding the bar's values (190 kcal, 8 g fat), saved as 190 kcal/100 g, with no warning | The heading "Per bar" isn't recognized, so there was one column, and the first amount of each row was taken | With more amounts on a line than columns recognized, none is taken (`nutrientFor`), as the PDF reader already does | `text-parse.test.ts` "audit L1"; browser R2-L1 |
| D3 (L2) | Medium | PDF reading | "Energy (kJ) 1580" read with no unit, pre-filled as 1580 kcal | `fieldFromGroup` kept a unitless energy value | The unit comes from the row's label (kcal/calories, or kJ), else unreadable (`label-text.ts`) | `label-text.test.ts` "audit L2" |
| D4 (L3) | Medium | Label OCR (new BUG-01 code) | A panel region over 1,066 px wide was read twice at 2,400 px, identically, so the two-readings check agreed with itself | Both readings capped separately at the same width | `panelReadWidths`: the second is always 3/4 of the first | `owner-label.test.ts` "audit L3" |
| D5 (L4) | Low | Label review (BUG-01 wording) | Name, brand and the "Enter the values myself" column showed "Not found on photo", though nothing looks for them | One "missing" badge for every empty field | `missingBadge`: fields a reader never reads say "Enter from the label" | `label-review.test.ts` "audit L4"; browser R2-L4a/b |
| D6 (A1) | Medium (latent) | Recent foods (BUG-02 code) | Once the demo seed adds about 5 days of entries, the newest 15 distinct foods are all seeded ones; filtered after the limit, Recent comes back empty. Today the window holds 13 demo foods and the 2 real ones, so it isn't visible yet | Filter applied after `take: 15` | Excluded in the query, before the limit | `custom-search.test.ts` "A1" |
| D7 (A2) | Low | Custom food form | Fibre "abc" saved as "not reported", with no message | `NaN` sent as `null` by JSON | Refused with "Fiber must be a number..." | Browser R2-A2 |
| D8 (A4) | Low | Custom search | A custom food with barcode 1234567, typed in search, wasn't found | Only 8 to 14 digits counted as a barcode | 6 or 7 digits match the barcode or words, for the person's own foods only | `custom-search.test.ts` "A4"; browser R2-A4 |

**Changed expectations in existing tests (stricter, not looser):** `text-parse.test.ts` "on the EU label". "62g" carbohydrate and "90g" fibre (a printed "9,0 g") are now unreadable. They used to be read, with "90g" only flagged on the review screen. The review screen's own check for such a value is still tested, by putting it back by hand.

**Confirmed defects, not fixed this round (reported, for the owner and reviewer):**

| ID | Severity | Reproduction | Why not fixed now |
|---|---|---|---|
| A3 | Low | "USDA foods" filter with a barcode says "No product matches barcode ... in USDA foods", though USDA is never searched by barcode | Needs a client change and new wording; a server-only fix would leave the page waiting forever (`covers` in `food-search-view.ts`) |
| A5 | Low | Logging quantity 0.3333: nutrients are for 99.99 g but the stored quantity is 0.333 (99.9 g); an edit of only the meal recomputes them | An error of 0.1 g or less. The fix (round before computing) is small but changes stored values, so it waits for approval |
| A6 | Low | If Open Food Facts changes a product from g to ml, editing an old entry could apply ml to per-100 g values | Needs a provider-side change to occur; not reproduced |
| L5 | Low | "Use 100 g as the serving" saves the serving name "100 g (100 g)" | Cosmetic; needs a browser check of its own |

**Checked, not defects:**
- `GET /api/foods` lists all of a person's custom foods, seeded demo foods included. No screen calls it, so it's left as the complete list.
- `GET /api/foods/[id]` and logging by id still accept a demo food's id. Only an existing demo entry being edited uses that, which keeps diary history editable.
- Meal-photo suggestions and package-word matching go through `searchFoods`, so demo foods are already excluded.

**Feature requests (not defects):**
- recognize more per-unit headings ("per bar / biscuit / slice / pot");
- edit custom foods;
- repeat a meal;
- mark history averages that include incomplete days;
- choose deterministically between two custom foods with the same barcode.

**Remaining limitations of BUG-01 (not solved):**
- Accuracy on real photos is unmeasured beyond one photo.
- A lost decimal point with no other sign on the same reading ("45g" that fits the calories) can't be detected. This is documented as a test ("KNOWN LIMIT").
- The fail-closed rules blank some genuine values, and package text merging into a panel's lines blanks more.
- On the per-bar label, the column is still titled "Per 100 g", with every value empty.

**Status:** BUG-01 FIXED / PENDING INDEPENDENT REVIEW (round 2). BUG-02 FIXED / PENDING INDEPENDENT REVIEW. Nothing committed or owner-accepted.

## Directive GR-0011 (2026-11-10): real fixes, measured on held-out photos

ChatGPT's directive GR-0011, relayed by the owner. Full report: `docs/qa-evidence/CR-0012/REVIEW_RESPONSE.md`. The acceptance criteria were recorded before either held-out set ran (`docs/qa-evidence/CR-0012/ACCEPTANCE_CRITERIA.md`; comms commit `c4203c5`, 13:46:49).

| ID | Status | Evidence |
|---|---|---|
| BUG-01 extraction (label OCR) | **IMPROVED, STILL UNRESOLVED** | Held-out, 40 photos, 217 values by eye: right 18 → **38**, wrong 0 → **0**, labels recognized 19 → 28 of 38. Pre-registered criteria: LH1, LH4, LH5 and LH6 pass; **LH2 (at least 3× better) and LH3 (at least 25% of values) fail**. Owner's photo: 2 → **6 of 7**, none wrong |
| BUG-01 serving-size defect (found on held-out) | **FIXED / PENDING REVIEW** (after the held-out run; not counted in it) | "Serving size … Incl. 4g Added Sugars" gave 4 g. The scan route refused that photo, so it was never shown. Unit test added; development re-check unchanged |
| BUG-01: two regressions found by the full unit suite after the held-out run | **FIXED / PENDING REVIEW** | (1) A package back without a panel was taken for a label, because "TOTAL CARBS" was repaired to a nutrient name. Repaired names now count only beside a panel heading. (2) A Verdana label's "(55g)" was read "(559g)" by two readings. A gram amount is now left empty when another reading saw it without the last 9. Final code on the same held-out photos (a re-run, no longer independent): 38 right, 0 wrong, serving sizes 10 right and 0 wrong |
| Test robustness (not app defects) | **FIXED** | `e2e-ux.cjs`: an exception-notice check raced the page refresh, and WebKit's interrupted-prefetch messages were counted as page errors. Same filter as TEST-WK1. Unchanged app code |
| MEAL-AI-04 (wrong dish steering the search) | **FIXED / PENDING REVIEW** (the steering, not the recognition) | Names are now choices. None is pre-filled, and only a picked or typed name is searched (browser: MEAL-NO-STEER, MEAL-PICK-LOG, MEAL-TYPE) |
| MEAL-AI-04 (dish recognition itself) | **UNRESOLVED** (same model) | V4: first guess right 30/36; right dish among the guesses 34/36; no guess for 31 of 87 meals; dishes outside the vocabulary get wrong guesses (8 of 22) |
| MEAL-AI-03 (non-meals named) | **UNRESOLVED; criterion MV3 FAILED** | V4: 3 of 28 non-meals named (10.7%, limit 10%): an old advert, a menu, a dairy tub's label |
| Mixed meals | **EXPERIMENTAL** | Another food seen in part of the photo is offered as its own item. V4: 2 of 4 on mixed plates were visible (MV5 at its limit); 5 of 25 single dishes got one (MV6 at its limit) |
| NUT-H1 | Owner acceptance **not granted** | Unchanged |

## Review GR-0010 (2026-11-10): V3 reconciled; meal naming investigated

ChatGPT's review GR-0010, relayed by the owner: CHANGES REQUIRED, NO RELEASE APPROVAL. Overall release **NOT READY**. Full report: `docs/qa-evidence/CR-0011/REVIEW_RESPONSE.md`. No code changed this round.

| ID | Status | Evidence |
|---|---|---|
| MEAL-AI-03 (non-meals named as dishes) | **UNRESOLVED**, release blocker | 10 / 148 non-meals named (6.8%); 25 / 148 classified as meals |
| MEAL-AI-04 (a wrong dish named for a real meal; GR-0010 discusses it under MEAL-AI-03) | **UNRESOLVED**, release blocker | 24 / 73 named dishes wrong. End to end, 49 / 82 right (59.8%), in-vocabulary dishes only. AUROC 0.81; wrong names reach p = 0.74; a threshold doesn't solve it |
| Product options | **Owner decision pending** | Product review: A REJECT; B MODIFY (meal photos off end to end); multiple choices POSTPONE. Claude Code leans to B with the product review's change. Nothing implemented |
| Local meal model (commit `15fdaa4`, `@huggingface/transformers`) | **Owner confirmation needed** | Not on `main`; no record in `FEATURE_DECISIONS.md` |
| BUG-01 detection | REPORTED FIXED | Unchanged since the CR-0010 browser check; the code is byte-identical |
| BUG-01 extraction | **UNRESOLVED** | 2 / 7 values on the owner's photo |
| NUT-H1 | Retained | The reviewer recommends approving the principle. **Not owner-accepted** |

## Review GR-0009 (2026-11-10): meal classification implemented; independent results

| ID | Status | Independent result (V3, 282 photos) |
|---|---|---|
| MEAL-AI-02 (meals in containers rejected) | **EXPERIMENTAL FIX IMPLEMENTED / PENDING REVIEW** | Genuine meals rejected 1 / 105 (one in a container: rice balls in seaweed) |
| MEAL-AI-03 (non-meals named as dishes) | **UNRESOLVED** | 10 / 148 negatives named as a dish: packaging 5 / 21, labels 2 / 13, printed 1 / 19, objects 0 / 73, ambiguous 2 / 22. Abstention added: "Unable to identify a meal" |
| MEAL-AI-04 (wrong dish named) | **OPEN, newly measured** | 24 / 73 named dishes wrong (pho → ramen, omelette → breakfast burrito…), some at high probability; identification is not reliable |
| BUG-01 wording | Verified in the browser on the isolated server | "Couldn't read" everywhere OCR failed; manual completion saved exactly |
| BUG-01 extraction accuracy | **UNRESOLVED** | — |

## Review GR-0008 (2026-11-10): found while testing meal recognition

| ID | Severity | Summary | Status |
|---|---|---|---|
| MEAL-AI-02 | High (genuine meals rejected) | The CR-0008 packaging pass rejects meals in containers: on held-out photos, 4 of 8 (two lunch boxes, an airline meal, a school lunch tray). "A food package" captures food in a container | **OPEN.** A measured remedy ("meal in a container" choices that count as food, with broader non-food choices) had 0 of 18 false negatives on held-out photos, but isn't implemented; it needs the go-ahead |
| MEAL-AI-03 | Medium (a wrong dish named) | Non-meal photos are still named as dishes: objects ("club sandwich" for a bicycle), menus, shelves, cans. The model's top choice is a dish in these | **OPEN.** Partly reduced by the measured remedy; some can't be caught by a second pass |
| BUG-01 wording | Medium (UX) | "Not found on photo" claimed a printed value was absent | **FIXED / PENDING REVIEW**: "Couldn't read" / "couldn't be read from the photo". Unit tests pass; the browser re-check is pending a new build |

## Review GR-0007 (2026-11-10): what was fixed, and what wasn't

ChatGPT's review GR-0007, relayed by the owner: CHANGES REQUESTED, NOT ACCEPTED; overall release **NOT READY**. Full report: `docs/qa-evidence/CR-0008/REVIEW_RESPONSE.md`.

| ID | Severity | Root cause | Status |
|---|---|---|---|
| WI-D16b | Low | A retry compared a new exercise by name only; whether the save had created or reused it wasn't recorded | **FIXED / PENDING REVIEW**: created exercises get an id from the key; their muscle and equipment are compared; reused ones keep the existing behaviour |
| MEAL-AI-01 | High (a wrong dish named) | Zero-shot meal model with no packaging choice: a package was forced onto its nearest dish ("pad thai"; 20 of 21 real package photos named as dishes) | **FIXED / PENDING REVIEW**: a packaging pass; 0 of 21; real meals unchanged |
| TEST-WK1 | Test (intermittent false failure) | 3 of 9 browser scripts ignored WebKit's interrupted-prefetch message only as `?_rsc=`; the feedback link's prefetch is `&_rsc=` | **FIXED** in the 3 scripts; original failures preserved in `docs/qa-evidence/CR-0008/webkit-flake/` |
| BUG-01 accuracy | High | On-device OCR on a small panel in a package photo: units and rows lost | **UNRESOLVED**: owner's photo 2 of 7 values, 0 wrong, the rest explained. Needs the owner's decision on a stronger reader |
| NUT-H1 | — | — | Owner acceptance **not granted** |
| BUG-02 | — | — | Verified again in a real browser on the latest build (FS-D1 to D3, FS-U1, FS-U2) |

## Review 2 of CR-0006 (2026-11-10): statuses and what it found

ChatGPT's review 2, relayed by the owner (`docs/CHATGPT_REVIEW_HISTORY.md`): **CHANGES REQUESTED, NOT ACCEPTED**.

| Item | Status as given by the review | Evidence since (CR-0007) |
|---|---|---|
| Workout import (WI-D16, WI-D17, WI-OCR1 to 3) | REVIEW PENDING | All requested checks pass (`docs/qa-evidence/CR-0007/REVIEW_RESPONSE.md` sections 2 to 4), with one low gap below |
| Nutrition label detection | PARTIALLY RESOLVED | — |
| Nutrition extraction accuracy | **UNRESOLVED** | Real photos: still 1 of 174 values. Not claimed as fixed |
| NUT-H1 | Needs the owner's acceptance (product-visible) | Its requested checks pass (section 5) |
| BUG-02 food search demo-data exclusion | VERIFICATION PENDING | Real-browser evidence in section 6 |
| Overall release | NOT ACCEPTED | — |

**Found while verifying (reported, not fixed):**

| ID | Severity | Summary |
|---|---|---|
| WI-D16b | Low | On a retry after a lost answer, a new exercise's muscle and equipment aren't compared. The first save reuses an existing exercise of the same name, so the stored ones can legitimately differ. Changing only those between the lost answer and the retry returns the first save without the change |

**Hardening:** `documents.ts` skips workbook links that are External or point outside the file.

## Import system fixes, round 2 (2026-11-10)

The owner's request "Fix the import system: implementation mode". No migration, no new dependency, no paid request. The section below ("Image and document import accuracy") is kept as it was: WI-D16 and WI-D17 were open then, and are fixed here.

| ID | Area | Severity | Summary | Status |
|---|---|---|---|---|
| WI-D16 | Workout import save | High (silent data loss) | A retry after a lost answer returned the first save and dropped later edits. Now the server compares the retry with what was stored: the same values are the same save; different values get a 409 naming the saved program, with nothing changed; the review keeps the edits and offers a separate save | FIXED / PENDING REVIEW |
| WI-D17 | XLSX | Medium | Only the first sheet was read. Now every visible sheet, in order, with sheet names as day names and a choice of one sheet | FIXED / PENDING REVIEW |
| WI-OCR1 | Workout image review | Medium (UX) | Garbled OCR names were shown as exercise names. Now shown as unclear text, never offered as a name | FIXED / PENDING REVIEW |
| WI-OCR2 | Workout image OCR | High (wrong days) | Coloured day headings over the rows were lost (days merged) and garbled those rows. Now read separately by colour | FIXED / PENDING REVIEW |
| WI-OCR3 | Workout image matching | Low | Known letter confusions ("TRIGEP") gave poor suggestions. Now repaired for suggestions only, never auto-matched, with what was read shown | FIXED / PENDING REVIEW |
| WI-D9, WI-D15 | Workout review | Medium / low | Fixed in round 1; now browser-tested | VERIFIED IN BROWSER |
| NUT-H1 | Label review (all readers) | High (fail-open) | A value whose number isn't in its printed text, an impossible value, or values the columns contradict about were filled in (with a warning). Now left empty with a reason; contradictions hold back both values | FIXED / PENDING REVIEW |

**Changed tests (stricter):** these expected unsupported values to be filled in (or returned as read) and flagged; they now expect them left empty with their reason.
- `e2e-label-scan.cjs` steps 10 and 20;
- the `e2e-label-pdf.cjs` conflict step;
- 3 tests in `src/app/api/nutrition/label-scans/route.test.ts`.

**Measured:** workout corpus, same 23 inputs: found 162 → 165 of 172; extra rows shown as names 3 → 0; right day 150 → 165; 0 wrong values. The owner's real three-session image: 18 → 21 of 21, days 1 → 3 of 3. Full results: `docs/WORKOUT_IMPORT_ACCURACY_REPORT.md` section 6, and `docs/IMAGE_IMPORT_ACCURACY_REPORT.md` section 8.

**Not fixed:**
- real package photos still read poorly with the on-device OCR. A measured trial of the existing Claude reader needs the owner's approval (under $1; the command is ready).
- blurred, tilted plan photos lose rows.

**Status:** nothing is owner-accepted, and nothing is committed.

## Image and document import accuracy (2026-11-10)

The owner's request "Complete Image and Document Import Accuracy". The product review (`product-strategy-agent`) recommended:
- reject reading the product name and brand by OCR;
- flag what the schema can't store, never force it into a field;
- treat 0 wrong values as the deciding measure.

A recommendation is not approval. No migration, no new dependency, no paid AI. Full results:
- `docs/IMAGE_IMPORT_ACCURACY_REPORT.md`
- `docs/WORKOUT_IMPORT_ACCURACY_REPORT.md`

**Confirmed defects fixed (each has a regression test that fails on the old code):**

| ID | Area | Severity | Summary |
|---|---|---|---|
| IMG-N1 | Label OCR | High (fail-open) | "g5kcal" (95 kcal) gave 5 kcal: a number glued to letters is no longer an amount |
| IMG-N2 | Label OCR | Medium | "kcal" read as "keal" lost calories; the unit spelling is accepted, the number never changed |
| IMG-N3 | Label OCR | Low | "Energi" rows and "Per: 100ml" headings recognized |
| IMG-N4 | Label OCR | Medium | kcal on the line after kJ (UK cans) joined to the energy row |
| IMG-N5 | Label review | Medium (UX) | Raw OCR text no longer shown beside unreadable values or quoted in reasons |
| A3 | Food search | Low | A barcode is never said to be searched in USDA |
| A5 | Diary | Low | Quantity rounded to its stored precision before computing; a meal-only edit keeps stored nutrients |
| L5 | Custom foods | Low | "100 g (100 g)" serving names |
| D2 wording | Label review | Low | Shorter reason for a line with more values than columns |
| WI-D1–D8, D10–D14 | Workout import | High to low | Day titles, DOCX order, set ranges, instruction lines, AMRAP, "Day 1: …", CSV headers, section rows, pyramids, weight ranges, %, rest |
| WI-D9, D15, NOISE | Workout review | Medium/low (UX) | Silent truncation, false "Added", OCR fragments and an OCR program name |

**Measured:**
- **Workout corpus (172 exercises):** found 157 → 162; extra rows 9 → 3; correct day 136 → 150; 0 wrong sets, reps, weights or library matches, before and after.
- **Labels:** synthetic package scenes give 0 wrong values, 37% recall (upper bound), and 6 of 6 non-labels rejected. **Real photos: 1 of 174 reference values read (0 wrong).** The free OCR can't reach acceptable accuracy on real photos.

**Not fixed (reported):**
- WI-D16, idempotent retry after a lost response;
- WI-D17, XLSX first sheet only;
- garbled OCR names shown as rows (never auto-matched);
- A6 (needs a provider-side change).

**Owner decisions:**
- a measured trial of the existing Claude label reader on the 21 real photos (estimated under $1);
- other OCR engines (new dependencies);
- storing supersets, timed sets or sodium (migrations).

**Test notes:**
- `label-pdf` failed once in 3 runs on a WebKit prefetch race ("Fetch API cannot load …/feedback?…_rsc=… due to access control checks"), unrelated to these changes; it passed twice on re-run.
- Specialist agents can't edit this worktree (a file-access hook), so the main session made the changes.

**Status:** all FIXED / PENDING INDEPENDENT REVIEW. Nothing is owner-accepted, and nothing is committed.

## Consolidated owner fixes, round 3 (2026-11-09): UI-06B, UI-05B, UI-05C, UI-10, GYM-01, UI-11, UI-12, UI-09

Built on `feature/owner-fixes`, then integrated into `feature/multi-gym-exercise-alternatives`. **No migration.** Reviewed first by `product-strategy-agent` (BUILD or MODIFY for each; its points adopted: exceptions worked out, never stored; Remove's choice only when the day is scheduled and the program is active, with nothing preselected; another program's day never moved silently; ounces only for foods measured by weight; never ml from grams; the logger's state kept in one place for both views). **Your account was only read:** the owner's programs, schedule and in-progress Lower Body B workout were not changed.

**UI-06B, exceptions.** A workout on the weekly schedule that isn't in the active program is an **exception**: kept, never removed or hidden by itself. One rule (`scheduleExceptions`) feeds every screen:
- **Workouts:** This week says "with N exceptions outside it", each day marks it **Exception**, and a notice names them with **Resolve on the program page** and **Weekly schedule**.
- **Today:** today's workout, if it's an exception, says so, with **Resolve**.
- **Weekly schedule:** each exception says "Keep it, remove it from this day, or add it to <program>"; Remove is the usual draft-and-Save.
- **The active program's page:** "Also on your schedule, outside this program", each with **Add to this program** and **Remove from schedule…**.

**UI-05B, Add existing workout.** On a program's page, **+ Add existing workout** lists your individual plans (in no program), with their schedule; you choose one and its **position**. The dialog says what happens to the schedule (unchanged; in the active program it's no longer an exception, or, if unscheduled, that adding doesn't schedule it). The plan is moved in, never copied; its exercises and history are untouched. The server refuses a plan from another program (409, "Remove it from that program first") and another person's plan (404). This is how Upper Body A or Lower Body B can go back into "my current training program", when you choose.

**UI-05C, Remove and the schedule.** For a scheduled day of the **active** program, the confirmation asks, with neither preselected and Confirm disabled until you choose:
- **Remove from program and weekly schedule** (its days become rest days, unless something else is on them), in the same transaction;
- **Remove from program, keep it scheduled**, shown as an exception.
Both keep the plan, its exercises, completed workouts and progress. Cancel changes nothing. For an unscheduled day, or another program, the confirmation is as before.

**UI-10, workout views.** At the top of a workout: **One exercise** | **Full workout**.
- **One exercise** (the default until you choose): one exercise card, with "Exercise 2 of 6", the working sets logged against those planned, a progress bar, **‹ Previous** and **Next ›**, and **Jump to** (each exercise with its sets, ✓ when done). The card is the full card: sets, weights, reps, previous performance, target, Swap, machine, note, rest settings.
- **Full workout:** the logger as before.
- Every card stays loaded and only the others are hidden, so switching never resets typed values, logged sets, swaps, notes or the rest timer. Finish, notes and the rest timer are where they were. The choice is remembered on this device only (browser storage); set data is only ever on the server.
- Also: the logger's elapsed clock no longer reports a harmless server/browser difference of a second as a page error (seen in WebKit).

**GYM-01, gyms and alternatives: what already worked** (code read, with existing tests in `gyms-api` and `gyms-e2e`):
- choosing a gym before or during a workout, or none; it's stored on the workout;
- the gym's machines offered for an exercise (before its first set) and in a swap;
- alternatives ranked and marked by the gym's equipment ("not listed at this gym"), never hidden; with no gym, availability isn't claimed;
- a swap adds the replacement after the original, which keeps its sets; the plan changes only with "also change my plan";
- history and comparisons kept per machine;
- workouts with no gym.

**Added: switching back.** A swapped-in exercise with nothing logged has **Switch back to <original>**: the replacement goes and the original is the one to log again (or swap again). With sets logged on the replacement, it's refused and says why: no logged set is ever deleted, and the original can still be logged. The plan isn't changed back. Tests: `gyms-api` (owner only, not for an unswapped exercise, refused with sets or after Finish, plan untouched) and `ux-e2e` in three browsers.

**UI-11, Feedback.** **Feedback** is in the side bar and the bottom bar (now six items; every label measured to fit at 320, 375 and 390 px). It opens the existing `/feedback` page, told which page it came from, and that page now has **Back** to it. Same submissions, same permissions; the Profile link stays.

**UI-12, food amounts: what already worked:** any number of grams (or ml, for a food measured in ml), part servings such as 1.5, the food's own servings, and the totals before logging, with unreported values shown as "—" and never counted as 0. **Added: ounces**, for foods measured by weight only: "4 oz = 113.4 g (1 oz = 28.35 g)" with the calories and macros before logging. It's stored like any serving ("oz", 28.35 g, quantity 4), so the food's USDA, Open Food Facts or custom record is never changed, and an entry can be edited in ounces. A food measured in ml isn't offered ounces, and no density is invented to turn ml into grams or back.

**UI-09, final phone polish.** The program's title wraps (a little smaller on a phone) instead of being cut off; tighter padding on phones; the Back link is a 44 px target without adding height; the bottom bar was checked not to cover the last control. Tested at 320 and 375 px.

**Screenshots:** `docs/screenshots/round3/`.

## Owner acceptance testing (2026-11-09): UI-03, UI-05, UI-09

Built on `feature/owner-fixes` from `feature/ux-consolidated`, then integrated into `feature/multi-gym-exercise-alternatives`. No migration.

**UI-03, Add workout appeared to choose a workout.**
- **Reproduced** on the demo account in Chromium and Firefox, without saving anything: on opening, nothing was checked, but `showModal()` puts keyboard focus on the dialog's first control, the radio of the program's first workout, **Lower Body B**. Its focus ring looked like a selection, and a single Space or arrow key press then checked it.
- **Fix:** the dialog focuses its title on opening, so no workout is focused or chosen until the person picks one. **Choose** stays disabled until then. Each opening starts afresh: Cancel or Escape, then reopening, shows nothing selected. **Change** still opens with the current workout selected.
- **Tests** (`e2e-ux`, three browsers): the title has focus; Space and ArrowDown choose nothing; Choose is enabled only after picking; reopening is empty; Change keeps its current workout.

**UI-05, Take out removed a workout from the program without asking.**
- **The owner's data, read only, on `fitdb_test`:** **Upper Body A** still exists as an individual plan with its 5 exercises; its **Wednesday** schedule assignment is in place; its **7 completed workouts** (21 Sep to 2 Nov 2026, 36 logged exercises) are intact. Only its program link was cleared. "oldest training program" is still the active program, with Lower Body B, Lower Body A and Upper Body B. The account still has 4 plans, 30 completed workouts, 519 logged sets, 4 schedule entries and 190 food entries: nothing else was deleted. **It hasn't been put back:** that's the owner's decision. The program page has no button to add a plan back; with the owner's approval it can be put back in its old place through the app's own program update, which changes only its program link.
- **Fix:** the button is now **Remove from program**, and it opens a confirmation naming the program, saying that the plan and its exercises, its weekly schedule assignment (with its days) and its completed history are all kept, and, for the active program, that the schedule will mark it as outside the program. **Cancel** and **Remove from program**. Nothing is sent until it's confirmed. A program's only workout isn't offered for removal; **Delete** (which keeps every plan) covers that.
- **Tests** (`e2e-ux`, a disposable user): the dialog's wording; no request before confirming; Cancel changes nothing in the database; Confirm sends one request and keeps the plan, exercises, schedule entry, completed workouts and sets, clearing only the program link.

**UI-09, program management on a phone.**
- **Fix:** each workout gets a two-line row on phones and tablets: the number and the **full-width name** (wrapping between words), with exercises and weekdays below; then a separate **action row**: **↑** and **↓** (labelled "Move … up/down", in a group named "Reorder …"), **Edit**, **Remove from program**, all at least 44 by 44 px. On a wide screen (1024 px and up) the actions sit beside the name again.
- **Tests** (`e2e-ux`) at 320, 375, 390 and 1280 px: no sideways scrolling; every control at least 44 px; actions inside the row; on phones the name has at least 60 % of the row and the actions are on their own row; the labels are present. **Measured on the demo account:** the first name's width at 320 / 375 / 390 px went from 11 / 66 / 81 px to the full row; controls under 40 px went from 12 to 0.

**Screenshots:** `docs/screenshots/owner-fixes/`, before and after, demo account, read-only (opened and cancelled; nothing saved). `before-add-workout-chooser.png` shows the first workout focused after opening and one arrow-key press choosing the next. Code: `25ef753`, `a842cc9`; live on 3400.

## UI-03 to UI-08, and the rest of UI-02 (consolidated owner fixes, 2026-11-09)

Built on `feature/ux-consolidated`, then integrated into `feature/multi-gym-exercise-alternatives`. Reviewed by `product-strategy-agent` for UI-06 (MODIFY). Its points are adopted:
- check the preview is still current;
- clear "active" on deletion, keeping the schedule;
- never remove a schedule entry without confirmation;
- an editable default spread;
- no automatic choice for the demo account;
- say why standalone plans aren't offered while a program is active.

**UI-06, one active program.**
- **Data:** `Profile.activeProgramId`, nullable and unique, cleared if that program is deleted. It comes from migration `20261111120000_active_program` (**MIG-ACTIVE**), which only adds; no program is made active by it.
- **Nothing is ever chosen for the person.** On Workouts, "Choose your active program" asks once.
- **Set as active** opens a preview:
  - each workout day gets weekdays, kept from the current schedule where it has some, otherwise spread (3 days: Mon, Wed, Fri); all of them can be changed;
  - every schedule entry that would be removed or added is listed;
  - nothing changes until it's confirmed.
- **Confirmation** sets the program and the schedule in one transaction. It's refused if the schedule changed since the preview, or if a day would hold more than 3 workouts.
- **On Workouts:**
  - the active program is shown first, then other programs, then individual plans;
  - This week names the active program, and flags any entry from outside it.
- **While a program is active,** only its workouts can be added to the schedule, enforced on the server as well. Entries already on the schedule may stay.
- **Deleting the active program** keeps its plans and the schedule, and leaves no program active.
- Completed workouts and progress are never changed.

**UI-03/UI-04, weekly schedule.**
- Each day shows its workouts by name (wrapping), program and exercise count, with labelled **Change**, **Move** and **Remove** buttons, or "Rest day".
- **Add workout** opens a chooser with nothing preselected: program, then workout.
- A day holds one workout by default. **Add another workout to this day** (up to 3) is a separate, deliberate link.
- **Move** offers the other weekdays, with full days disabled.
- **Remove** takes a workout off the schedule only.
- Everything is a draft until **Save schedule**. **Discard changes** returns to the saved week, and leaving with unsaved changes warns.
- The dialogs are native `<dialog>` elements: Escape closes them and focus returns to the opener. Changes are announced to screen readers.

**UI-05, management.**
- Every individual plan and program day has **Start**, **Edit** and **Delete**. Every program has **Set as active**, **Manage** and **Delete**.
- Every deletion opens a dialog that says:
  - which schedule days lose the plan;
  - how many logged workouts stay;
  - that a workout in progress carries on.
- Deleting a program keeps its plans, as individual plans.
- The program page has the same Set as active and Delete.

**UI-02, completed.** Program, then month, then **workout date**, each collapsible; then the exercises actually performed. An exercise expands to show:
- its logged sets, with warm-ups marked, and the machine;
- the previous comparable workout (same exercise and machine context, strictly before that date) and the numerical comparison;
- its recent history, with each badge **as it stood on its own date**;
- a link to the full chart.

The Improved/Down/Matched/Baseline badges and the Exercise progress cards are unchanged; that view's code is byte-for-byte identical. Workouts are still grouped by each plan's *current* program, as the page says.

**UI-07, Nutrition day.**
- Previous day | the date (opens a calendar) | next day.
- **Jump to today** whenever another day is shown.
- Days after today can't be chosen, and an empty day loads like any other.

**UI-08, Nutrition history.**
- Previous week | the period (opens a calendar with Start and End) | next week. **Back to this week** whenever another period is shown.
- A custom range of up to 92 days drives the averages (the existing logged-day rules), the day list and the daily chart, which is labelled by date when longer than a week.
- A reversed, invalid, future or over-long range is refused with the reason, and this week is shown instead.
- The trend stays an **8-week** chart, labelled with the exact weeks it covers (ending with the period's last day).
- Error messages use neutral colours, keeping the rule that nutrition never shows "down" colours.

**Verified (disposable data only; nothing on the demo account was changed by tests).**
- **Unit tests** passed for the activation rules, the period rules and the Progress history (as of each date, separate per machine).
- **API tests** (`workout-import-api`, 13 of 13) cover:
  - a preview that changes nothing;
  - a stale preview refused, with nothing removed;
  - too many workouts on a day, and plans outside the program, refused;
  - a confirmation that sets both the schedule and the active program;
  - the schedule limited to the active program's workouts;
  - another person's program refused;
  - deleting the active program, and deleting a plan with history and a workout in progress.
- **New browser suite `ux-e2e`:**
  - in Chromium, Firefox and WebKit: activation with its preview, and the schedule editor (add with nothing preselected, Escape, discard, change, move, remove, save);
  - in Chromium: UI-02 expansion, UI-05 dialogs, the UI-07 calendar and UI-08 ranges;
  - at 375 px: a long name wraps, and nothing scrolls sideways.
- Results of the wider regression are in [PROJECT_STATUS.md](PROJECT_STATUS.md) and the delivery report.

**Database.** MIG-ACTIVE was rehearsed on a restored copy of the backup `fitdb_test-pre-mig-active-20261109T203220Z.dump`, in the throwaway cluster. Results:
- every existing row in 20 tables was unchanged;
- 0 of 4,801 profiles active;
- no drift from the schema.

**Applied to `fitdb_test` on 2026-11-09 with the owner's approval**, after a fresh backup (`fitdb_test-pre-mig-active-apply-20261109T205108Z.dump`): every existing row unchanged against the fingerprint taken just before, 0 profiles active, no drift; the demo account's counts identical before and after. Not applied to any other database.

**Limits.**
- A workout's program in Progress is its plan's *current* program.
- A day taken out of the active program stays on the schedule, flagged, until removed.
- A program with more than 7 days gets no suggested weekday for its 8th day onwards; the person can add one.

## Food Architecture V2.6.1 (2026-11-10): defects found and fixed while building it

**Full report:** `docs/qa-evidence/CR-0013/REVIEW_RESPONSE.md`. Uncommitted, not owner-accepted.

| ID | Severity | Defect (verified in code) | Status |
|---|---|---|---|
| FOOD-261-1 | Medium (a wrong logged amount) | A provider refresh updates a cached food's serving amount in place, under the same serving id. A save made after the person opened the food silently logged the new grams | **FIXED / PENDING REVIEW:** saves are bound to the revision shown. A change gives 409 `food_changed`, and the dialog reloads in place showing what changed |
| FOOD-261-2 | Medium (lost edits) | An edit from an older tab silently overwrote a newer edit | **FIXED / PENDING REVIEW:** an optional `expectedVersion`, checked atomically; a retried own edit still succeeds |
| FOOD-261-3 | Low | An edit that only changed the quantity re-read the serving's *current* grams | **FIXED / PENDING REVIEW:** the same serving keeps its logged grams |
| FOOD-261-4 | Low | Barcodes weren't check-digit validated, so a mistyped code was sent to the provider | **FIXED behind `FOOD_RESOLVER_V2`** (off by default). It includes UPC-E. A person's own codes are unchanged |
| FOOD-261-5 | Test data | The stub provider's barcodes (3017624010966, 8800000000103, 1234567890123, 8800000000127) and some fixtures have invalid check digits | **OPEN:** must be moved to valid GTINs, with no assertion loosened, before the flag is turned on |

## CR-0014 (2026-11-10): barcode and manual search finished

**Full report:** `docs/qa-evidence/CR-0014/REVIEW_RESPONSE.md`; results: `docs/qa-evidence/CR-0014/FOOD_ACCEPTANCE_MATRIX.md`. Uncommitted, not owner-accepted. FOOD-261-5 above is now fixed.

| ID | Severity | Defect (how it was confirmed) | Status |
|---|---|---|---|
| FOOD-261-5 | Test data | The stub provider's barcodes had invalid check digits, so nothing could be tested with `FOOD_RESOLVER_V2` on | **FIXED / PENDING REVIEW:** every stub code is a valid GTIN (3017624010961, 1234567890128, 8800000000015/022/107/114/121, 0000000000505, 0000000000604); generated codes get a computed check digit; codes meant to be invalid stay invalid (3017624010962). No assertion loosened |
| CR14-1 | High (behind the flag) | With `FOOD_RESOLVER_V2` on, an unknown barcode answered 503 "unavailable" instead of 404, and a person's rate limit lost its 429 and Retry-After. The resolver only understood `ExternalFoodError`, but the existing lookup throws `HttpError` (found by running the barcode suites with the flag on) | **FIXED / PENDING REVIEW:** the provider's own error is kept and answered exactly as the legacy route does (404, 429, 502, 503, 504) |
| CR14-2 | Medium (blocked saving) | After "changed in another tab" (409 `stale_edit`), the edit dialog kept the old version, so **every** later save was refused until it was closed (code review, then browser) | **FIXED / PENDING REVIEW:** the dialog reloads the entry in place and the next save is bound to the current version |
| CR14-3 | Medium (wrong saved amount) | After a provider refresh changed a serving's grams, the edit dialog listed two servings with the same label; picking the refreshed one saved the **old** grams while showing the new (code review, API test) | **FIXED / PENDING REVIEW:** a serving changed in an edit is bound to the food's revision (`expectedRevision`, 409 `food_changed` if it has changed) and saved at the amount shown; only a serving the person changed is sent; the logged one is labelled "as logged" |
| CR14-4 | Low | `serving_removed` didn't reload the food in place (amount sheet and edit dialog) | **FIXED / PENDING REVIEW:** both reload the current servings and say what changed; nothing is saved |
| CR14-5 | Low | When the chosen serving disappeared, the quantity stayed the same number but became grams (1 serving became 1 g) | **FIXED / PENDING REVIEW:** the amount is converted to grams (or ml), and shown |
| CR14-6 | Medium (stale data unmarked) | A provider record past the cache age, kept through an outage, was shown without a warning | **FIXED / PENDING REVIEW:** `FoodDto.stale` and `fetchedAt`; a "may be out of date … last updated N days ago" warning on the scanner card, the choose list and the amount sheet; never chosen automatically |
| CR14-7 | Medium (feature broken) | Camera scanning of **UPC-E** never worked with the app's own reader: it gives the expanded 13-digit code, which `productCode` refused (found by the real-browser camera test) | **FIXED / PENDING REVIEW:** an expanded code is accepted and check-digit validated; unit test with the reader's real output |
| CR14-8 | Low (UX) | The barcode flow linked to the deferred label reader even where it isn't set up (a dead end) | **FIXED / PENDING REVIEW:** shown only where label scanning is set up |
| CR14-9 | Hardening | The scanner had no guard against an earlier lookup's late answer replacing a later one. Not reachable through today's screen (the camera and inputs are hidden while looking up), so not a confirmed defect | Guard added (latest lookup wins) |
| CR14-10 | Medium (UX) | On a phone, the barcode choose list clipped a long record name, hiding its source and kcal (found by reviewing the run's screenshots; my check had only tested the page width) | **FIXED / PENDING REVIEW:** each choice wraps (name and brand; source and per-100 values; "May be out of date"); the check now verifies what a person can see |
| CR14-11 | Low (UX) | After an edit was refused, the notice read "Now: 120 × g (120 g)" | **FIXED / PENDING REVIEW:** written as the diary writes it ("Now: 120 g, Breakfast.") |
| CR14-T1 | Test (my error, caught) | My fixture swap made the barcode suite's deliberately invalid code valid; the suite failed with the flag on | **FIXED:** restored to an invalid code before any result was claimed |

**Reviewed, no defect found:** the timestamp edit protection. The update is atomic (`updateMany … where updatedAt`), so two concurrent edits from the same version can't both win (tested: exactly one 200 and one 409). Its only theoretical weakness, two writes in the same millisecond, can't happen through the API (each edit is a separate HTTP round trip after the previous one's answer), so it isn't changed. The explicit `editVersion` column stays in the postponed migration.

## CR-0015 (2026-11-10): database-first food lookup

**Full report:** `docs/qa-evidence/CR-0015/REVIEW_RESPONSE.md`; measurements: `docs/qa-evidence/CR-0015/CACHE_PERFORMANCE_REPORT.md`. Uncommitted, not owner-accepted. Every problem below was confirmed by measurement (exact provider-request counts on the isolated QA environment) or by a unit test, before it was fixed.

| ID | Severity | Problem (how it was confirmed) | Status |
|---|---|---|---|
| CR15-1 | Medium (cost) | Concurrent lookups of one uncached barcode, or opens of one uncached USDA record, each called the provider (measured: 6 requests for 6 lookups) | **FIXED / PENDING REVIEW:** one request per record at a time, shared; the database is checked again inside it. Measured: 6 → 1 |
| CR15-2 | Medium (cost) | A barcode typed in the search box always called Open Food Facts, never the saved record (measured: 2 requests for 2 searches) | **FIXED / PENDING REVIEW:** answered from PostgreSQL by any GTIN form; else asked once and stored. Measured: 2 → 0 |
| CR15-3 | Medium (cost; flag off, the default) | A 12-digit UPC cached under its 13-digit form (as Open Food Facts keys it) was asked for again on every lookup; a UPC-E sent to the API got a wrong 404 (measured: 1 request each time) | **FIXED / PENDING REVIEW:** a cached record is found by any form of its GTIN, if exactly one matches (several: none is chosen). Measured: 1 → 0 |
| CR15-4 | Low (cost) | A barcode Open Food Facts doesn't have was asked again on every lookup (measured: 3 + 1 requests) | **FIXED / PENDING REVIEW:** remembered for 15 minutes (only a real "not found"; never an error). Measured: 3 + 1 → 1 + 0 |
| CR15-5 | Low (fairness) | Someone who joined another person's in-flight search got that person's own rate-limit refusal (code review; unit test) | **FIXED / PENDING REVIEW:** they make their own attempt; provider failures are still shared |
| CR15-6 | Low (resilience) | A search during an outage offered nothing, although records were saved in PostgreSQL (measured) | **FIXED / PENDING REVIEW:** saved records matching every word are offered, labelled "Saved earlier in this app … these aren't every match", stale ones marked |
| CR15-7 | Low (efficiency) | The search re-looked up the ids of results already read from PostgreSQL, and overwrote them (unit test) | **FIXED / PENDING REVIEW:** only results without an id are looked up |

**Known limits, not defects:** the search cache and the negative cache are in memory, per server process: a restart empties them (measured: the first search after a restart asks the providers). Single-flight is per process. Both need shared storage (a migration or a new service) to go further, and neither was in scope.

## Phone preview (2026-11-10)

**Full report:** `docs/qa-evidence/PHONE-PREVIEW/README.md`. Uncommitted, not owner-accepted.

| ID | Severity | Defect (how it was confirmed) | Status |
|---|---|---|---|
| PHONE-1 | High (on a phone, behind any HTTPS proxy) | Signed out, a protected page redirected to `https://localhost:<port>/login`: the middleware built it from the server's own listening address (HTTPS preflight through a local Tailscale Serve stand-in). The home-screen app starts at `/dashboard`, so it would have hit this signed out | **FIXED / PENDING REVIEW:** the redirect goes to `APP_ORIGIN` + `/login` (configuration, never a header); unchanged without `APP_ORIGIN`. 4 unit tests; preflight 9/9; 8 guarded suites pass |
| DOC-ORIGIN | Low (docs) | The guide's phone note said "start the server with `--origin`" without naming the script; `demo-server.cjs` has no `--origin` (it's `review-server.cjs`'s) | **CORRECTED** (appended to the guide) |

## PHONE-2 (2026-11-10): "Incorrect email or password" on the iPhone

| ID | Severity | Finding | Status |
|---|---|---|---|
| PHONE-2 | Low (test setup, not an app defect) | The QA account exists in `fitdb_test_isolated`, onboarded, with no lock. Its stored argon2id hash matched the file's password, and that password signed in through the real Tailscale address (200). The iPhone's attempts were refused because the password typed didn't match: a 25-character random mixed-case string is error-prone on a phone keyboard. After 5 misses, the throttle spaces attempts (up to 30 s; "Too many attempts. Try again later.") | **RESOLVED:** this account's password was changed through the app's own change-password endpoint to lowercase words and digits (easy to type), and the git-ignored file updated. Verified: hash matches the new one, not the old; API sign-in 200; WebKit at iPhone size signs in through the form. `--create-account` now makes passwords of that kind |

## CR-0018 (2026-11-10): real iPhone feedback

**Full report:** `docs/qa-evidence/CR-0018/REVIEW_RESPONSE.md`. Uncommitted, not owner-accepted. "Browser re-check pending" means the fix passes unit tests but this round's build hasn't been run in a browser yet (see the report).

| ID | Severity | Finding (how it was confirmed) | Status |
|---|---|---|---|
| CR18-P0 | High (wrong calories for that package) | Halo Top "Light Ice Cream Vanilla Flavored", Open Food Facts `0858089003050`: the record says 1 serving = 85 g = 90 kcal (105.882 kcal/100 g); the owner's package says 87 g = 100 kcal. The diary's 3 × 85 g = 270 kcal is the record's own arithmetic, done correctly. **Provider data differs from the package; not an arithmetic defect.** The photographed container wasn't available here, so that it carries this barcode is UNVERIFIED (the entry came from a scan). Logged twice (two separate Adds, 20 s apart) | **Root cause confirmed.** No entry changed. Correction path: P1 |
| CR18-P1 | High (no way to fix it) | There was no way to correct a record against the package: the custom food started empty, with no container serving, preview, or choice to save without logging | **FIXED / PENDING REVIEW**: "Create your own version", prefilled from the record, with a container serving and a live preview; save, or save and log. Unit and API tests pass; browser re-check pending |
| CR18-P2a | Low (UX) | Serving shown as "1 serving · 1 serving (85 g)" (Open Food Facts' text already starts "1 serving") | **FIXED / PENDING REVIEW** (display only; stored names unchanged) |
| CR18-P2b | Medium (UX) | Diary row "3 × 1 serving · 1 serving (85 g)": no total amount or per-serving kcal | **FIXED / PENDING REVIEW**: "3 × 1 serving (87 g) = 261 g · 100 kcal each" |
| CR18-P2c | Medium (missing unit) | No fluid ounces for foods measured in ml | **FIXED / PENDING REVIEW**: fl oz (29.574 ml) for ml foods only; never g↔ml |
| CR18-P3 | Medium (missing behaviour) | No swipe to edit or delete diary rows | **FIXED / PENDING REVIEW**: swipe-left Edit/Delete, delete always confirmed, inert while closed |
| CR18-P4 | **High (silent data loss)** | A three-column plan (PUSH \| PULL \| FULL BODY) was read across the page. Text PDF: 1 day, 5 lines each joining three exercises, matched to the first, so **10 of 15 exercises were silently lost**. PNG, JPEG and scanned PDF: 1 day, the bench press lost, 3 fragments offered as exercises. Reproduced in a browser on build `MKwwasWz63eLIr8HDkAMc` | **FIXED / PENDING REVIEW**: read column by column from PDF positions or OCR word boxes. Unit tests and the real recognizer pass; browser re-check pending |
| CR18-P5 | Medium (UX) | Unreadable OCR fragments were listed with "Add as an exercise" beside each | **FIXED / PENDING REVIEW**: closed "Technical details", nothing addable. Library names without sets are offered separately; "Add an exercise" per day; poor-read message with manual entry |
| CR18-P6 | Medium (UX) | The barcode camera was a 4:3 picture inside a sheet (358 × 268 px on a 390 px phone) | **FIXED / PENDING REVIEW**: full screen with safe areas, guide, state, close, typed entry. Reading logic unchanged. Physical iPhone: BLOCKED (owner) |
| CR18-P7 | n/a (proposal) | Calorie calculator removed in 4.0.1 (Decision 9) | **PROPOSAL ONLY**: `docs/qa-evidence/CR-0018/CALORIE_CALCULATOR_PROPOSAL.md`. Not implemented |
| CR18-ORIG | Info | The owner's original three-column plan isn't on this PC (Desktop, Downloads and Pictures checked by name and date only). A synthetic plan of the same layout is the fixture | Supply it locally for a real-file check |

### CR-0018: defects found while verifying (2026-11-10)

| ID | Severity | Finding (how it was confirmed) | Status |
|---|---|---|---|
| CR18-V1 | Medium (my regression, never shipped) | **Fast swipe left the row shut.** The release step read the drawn position, which is React state, so a flick that ended before a redraw snapped closed. Found in WebKit, whose test events arrive within ~10 ms: a WebKit probe tracing the row's transform opened 1–2 of 3 | **FIXED / PENDING REVIEW**: the release step uses the gesture's last position. Probe: 4 of 4 open |
| CR18-V2 | Medium (my regression, never shipped) | **A photo chosen while the camera was failing could be lost.** The full-screen view had its own copy of the photo input, which was replaced when the camera failed. Found by `barcode` with the flag on: WebKit's photo was never looked up | **FIXED / PENDING REVIEW**: one photo input stays mounted across both, with a label in each place |
| CR18-V3 | Low (my regression, never shipped) | **Hidden swipe actions used `inert`,** which clashed with the hardening check that no sheet leaves `inert` behind (9 ≠ 0) | **FIXED**: hidden with `visibility` instead |
| CR18-V4 | Low (my regression, never shipped) | **The full-screen scanner's wrapper had no height,** so `barcode-scan` read as hidden | **FIXED**: a status line behind the camera ("The camera is open full screen …") |
| CR18-V5 | Low (test) | **New ux-e2e checks typed or swiped before WebKit hydrated the page,** so React reset the typed input and dropped early pointer moves. A person can't act within milliseconds of load | **FIXED in the test**: it waits for hydration and an idle network |
| CR18-V6 | Low (harness) | **The scratch script's WebKit sign-up fails over `http://localhost`.** The production session cookie is `Secure` and WebKit drops it over plain HTTP | **Not an app defect** (the iPhone uses HTTPS). WebKit is covered by the guarded suites, which inject a non-Secure cookie |
| CR18-SEC | Medium (process) | **The sign-up link path could put live tokens into an agent's transcript.** The first `--open-signup` printed links to any output, and the owner's doc said "ask Claude Code" (security review) | **FIXED**: links print only to an interactive terminal (otherwise the file location and a masked address); the doc says never paste a link into Claude Code or ChatGPT. Two throwaway test addresses were used to prove the path, never completed, and expire within 24 h |

### CR-0018 reconciliation (2026-11-10): incorrect provider nutrition

| ID | Severity | Finding (how it was confirmed) | Status |
|---|---|---|---|
| CR18-LABNE | High (wrong values, no warning) | **The provider's record is wrong.** Labne Kefir Cheese, Open Food Facts 0603608000931, stores 6.667 kcal per 100 g with 20 g of fat (about 180 kcal of fat alone), and has no serving. Open Food Facts flags it itself (`energy-value-in-kcal-does-not-match-value-computed-from-other-nutrients`). Our normalization stored it unchanged (unit test), and the 30 g figures (2 kcal, 1 g, 2 g, 6 g) are faithful. So the cause is the provider, not our normalization or the UI. Confirmed by: the cached row in `fitdb_test_isolated`, the provider fetched directly, and a browser run | **Root cause found.** Now flagged, with "Nutrition incorrect?" → your own version, or report it. The record isn't changed |
| CR18-NOWARN | High | Nothing warned when a record's calories contradicted its macros | **FIXED / PENDING REVIEW.** A consistency check (protein and fat only; never reading a missing value as 0) runs on details, search and barcode results |
| CR18-NOEDIT | Medium | The person's own foods couldn't be edited; the only way to fix one was to delete and recreate it | **FIXED / PENDING REVIEW.** PATCH, bound to the revision; diary snapshots kept |
| CR18-SILENT | Medium | With the flag off, the barcode route silently chose the person's own food, and hid the provider's | **FIXED / PENDING REVIEW.** One shared rule for both resolvers: offered and labelled, none chosen |
| CR18-I1 | Medium (my regression, never shipped) | Independent test: a retried create with `servingsPerContainer: 1` was refused (409) | **FIXED.** The retry is compared against what was actually created (no container serving) |
| CR18-I2 | Medium (my regression, never shipped) | Independent test: a food whose own serving is named "1 container" never counted as "already saved", on retry or on a repeated edit | **FIXED.** The container lookup excludes the default serving |
| CR18-I3 | **High** (my regression, never shipped) | Independent test: the revision didn't cover the barcode or the version link. A stale tab could silently revert a barcode edit, and two barcode-only edits both won | **FIXED.** The person's own foods' revision includes them; provider revisions are unchanged |
| CR18-I4 | Medium (my regression, never shipped) | Independent test: create and edit disagreed on keeping the version link, so an edit that changed nothing unlinked it | **FIXED.** The link (where the food came from) is never dropped automatically |
| CR18-OBS | Low (existing behaviour) | Independent test: an older client that re-chooses an entry's serving **without** a revision, after the food's serving changed size, gets the new size at the entry's own per-100 values | **Unchanged** (the V2.6.1 compatibility path). This app always sends the revision and gets 409 `food_changed` |
| BUG-01 (restated) | High | Nutrition-label photo reading: **2 of 7 values** on the owner's photo, 0 wrong | **UNRESOLVED, not fixed.** Not used for corrections |

## CR-0020 (2026-11-10): consolidated review

| ID | Severity | Problem | Status |
|---|---|---|---|
| CR20-D1 | Medium | With the flag off (the default outside isolated QA), the barcode route and the food search matched the person's own foods by the typed barcode only. A corrected version saved with Open Food Facts' 13-digit code wasn't offered when the package's 12-digit UPC-A was scanned, so the record was shown alone | **FIXED / PENDING REVIEW.** Every GTIN form of a valid code (`ownBarcodeForms`), on both routes and in search; any other code only as typed. Unit and API tests, both flags |
| CR20-D2 | Medium | Editing your own food, changing its serving size kept the old size's per-serving values, so its per-100 g values changed silently | **FIXED / PENDING REVIEW.** Untyped values are cleared with a notice, and restored if the size is put back (the rule corrected versions already had). Browser test, three engines |
| CR20-D3 | Low | No way in the app to delete your own food (the API existed) | **FIXED / PENDING REVIEW.** "Delete this food" in the edit sheet, confirmed; the diary keeps its entries. The API also refuses to delete a seeded demo food now, as it refused to edit one |
| CR20-D4 | Low (QA tool) | The phone preview's banner said sign-up links "are printed here" when they weren't | **FIXED.** Wording only |
| CR20-R1 | Reporting | The CR-0018 and CR-0019 reports, and the BUG-01 restatement above, gave label reading as "2 of 7" on the owner's photo. CR-0012 had already measured 6 of 7 | **CORRECTED.** Re-measured in CR-0020: 6 of 7, 0 wrong |
| BUG-01 (CR-0020) | High | Label photo reading: 6 of 7 on the owner's photo (serving size left for the person); 37 of 304 values on 52 development photos, 0 wrong; the reader (tesseract.js) is the limiting stage | **PARTIAL, not fixed.** Needs the owner's decision on a stronger reader (CR-0012 §5) |
| CR20-T1 | Low (test only) | The hardening suite depended on the system date: a run across midnight logged on one day and read the next one's empty diary (`0 !== 7`) | **FIXED.** The suite fixes its day once and reads that day and the next; proven by starting it on yesterday (`E2E_START_DAY_OFFSET=-1`); both flags pass. Seven other suites have the same pattern: `docs/OUTSTANDING_REQUIREMENTS_REGISTER.md` PD-4 |
| CR20-X2 | Medium (latent) | The exercise picker and the import review load at most 200 exercises, then search on the device, so exercises past the 200th silently vanish from both | **OPEN.** `docs/OUTSTANDING_REQUIREMENTS_REGISTER.md` X-2 |
| CR20-X2 (update) | Medium (latent) | The 200-exercise cap | **FIXED / PENDING REVIEW (2026-11-11).** The list without a search is complete; a server search stays bounded. API test: 205 own exercises all returned, never another person's |
| CR20-U1 | Medium (found before release) | At phone width the new equipment filter squashed the picker's search box to a few pixels; the page-width check passed because the dialog clipped it. Found by screenshot | **FIXED.** The search keeps the row, the filter a fixed width beside it; re-checked by screenshot at 390 px |
| CR20-U2 | Low (found before release) | An exercise added by hand said "The plan says “”; you chose …", and the summary listed empty plan text | **FIXED.** Rows added by hand say "You chose …" and aren't set out against plan text |
| CR20-U3 | Low (ranking) | Picker search for "back cable" listed Cable Kickback first ("back" inside "Kickback") | **FIXED.** Words found only inside another word rank after name and label matches; unit test |

| CR21-F1 | Medium | Manual builder: removing every day left no way to add one (only a reload) | **FIXED / PENDING OWNER REVIEW (CR-0022).** An "Add a day" card shows when no day is left; browser test in `e2e-workout-import.cjs` |
| CR21-F3 | Low → fixed | A "new exercise" named like an existing one (any case) was saved as the existing one, with its muscle and equipment, not the person's | **FIXED (CR-0022).** Refused with 409 `exercise_exists`, naming the existing one; flagged in the review before Save; the same new name twice with different values is 400. API and browser tests |
| CR22-R1 | Medium (found in independent review, pre-existing) | Prisma's case-insensitive `equals` is SQL ILIKE, so `_` and `%` were wildcards: "Lat%" matched Lat Pulldown (verified read-only). An import's new exercise "Lat_Pulldown" would have been saved as Lat Pulldown; creating "Lat%" was refused as a duplicate | **FIXED (CR-0022).** Database rows are only candidates, confirmed by the same name ignoring case (`sameNameIgnoringCase`), in the import save and in `POST /api/exercises`. API test |
| CR22-R2 | Low (independent review, pre-existing) | `ABBREVIATIONS["constructor"]` read the object prototype, so a plan or search word "constructor" would throw | **FIXED.** Own keys only (`expansionOf`); unit test |
| CR22-R3 | Low (found by the expanded library) | Picker search "RDL" also listed Forward Lunge ("fo-rdl-unge"), and listed Dumbbell RDL before Romanian Deadlift | **FIXED.** Abbreviations never match inside words; an alias's exercises keep its own order; unit tests |
| CR22-T1 | Test only | e2e-gyms clicked the dialog's "Close" by partial name, which now also matched "Close-Grip Bench Press" | **FIXED.** Exact name, in e2e-gyms and e2e-hardening |

## CR-0036 (2026-12-16): QA defects on main `c2ac637`

Not committed, and not owner-accepted, when this was written. Steps to try them: [MANUAL_UI_TESTING_GUIDE.md](MANUAL_UI_TESTING_GUIDE.md), CR-0036.

| ID | Severity | Finding and root cause | Status |
|---|---|---|---|
| CR36-1 | High (wrong data saved) | **A workout left open was saved as "576h 0m".** `finishSession` always saved "now" as the end, and the week's total added it | **FIXED / PENDING REVIEW.** A workout open over 12 hours, or with nothing logged for over 4, isn't finished until the person says when it ended, or that they don't know (saved with no end). The start never changes. One rule, `src/lib/workout-time.ts`, for the server and every screen; a saved length over 24 hours shows as not recorded |
| CR36-2 | High | **Two devices could start two workouts.** `POST /api/sessions` looked for an open workout outside any transaction, and none of its three ways of creating one held a lock | **FIXED / PENDING REVIEW.** `src/lib/server/start-workout.ts` is the only place one is created: it locks the person's row and looks again in the same transaction. 30 requests at once, every way of starting: one workout |
| CR36-3 | Medium | Packaged foods showed "xx:Topco". Open Food Facts' search now puts a language code before every brand | **FIXED / PENDING REVIEW.** Only the code is removed. A brand the provider gives as a slug ("xx:lay-s") shows as "lay-s", as its real spelling isn't in the answer |
| CR36-4 | Medium (tooling) | `npm run local` refused to start without the retired demo account. `demo-account.cjs --populate` and `qa-phone-preview.cjs --create-account` could leave a third account | **FIXED / PENDING REVIEW.** The launcher checks for the two permanent accounts, and neither script makes one |
| CR36-5 | Dependencies | 5 advisories (4 high, 1 moderate): `next`, `effect` with the two Prisma packages above it, `tar` | **4 FIXED**: next 15.5.31, effect 3.22.6. **`tar` REMAINS**: every full fix is in its next major version. Only onnxruntime-node's install script uses it, for a GPU download the image skips; the running app never loads it |
| CR36-6 | Medium (data integrity) | **A finished workout can still be changed.** Logging a set, gyms, machines and swaps check that the workout is in progress. These don't: adding, changing, reordering or removing an exercise (`POST /api/sessions/[id]/exercises`, `PATCH` and `DELETE .../[seId]`), and changing or deleting a set (`PATCH` and `DELETE .../sets/[setId]`). The workout screen calls these, so a second device left open on a workout finished elsewhere can change its history and records. Only the person's own workouts. First reported as "exercises can be added", Low; found wider on 2026-12-16 by reading the code | **OPEN. The next data-integrity fix (owner).** Not started. Likely fix: the same lock and status check that logging a set uses, in all five |
| CR36-7 | Dependencies (development only) | `vite` 8.3.5, through `vitest`: a **critical** advisory that first appeared in `npm audit` later on 2026-12-16 (GHSA-p4f5-76q4-ffq7, a development server open to the network can be made to run code). Not in `npm audit --omit=dev`. This project starts no Vite server: the app runs on Next.js, and the tests use `vitest run` | **FIXED (owner approved, 2026-12-16).** 8.3.7, with the `rolldown` 1.2.19 it needs; nothing else changed. `npm audit` and `npm audit --omit=dev` now list only `tar` |
| CR36-8 | Info (test data) | The guarded suites left 6 more shared foods in `fitdb_test` than the backup from before this work has (174 → 180): three named "Shared food ...", three "Generated ...". Each complete guarded run adds two. They also deleted and recreated their own copies of three others (Nutella, Cola Zero, chicken breast). All come from the tests' fake food service, belong to no account, and are in no diary. Food search leaves out rows from that service | **KEPT.** Nothing was deleted |
| CR36-9 | Low (tests only) | **`profile-minimization-e2e` and `production-security-e2e` failed now and then**, on the original code too (5 of 8 and 1 of 8 rounds). The tests didn't wait: for their own record of a save; for the app's refresh after a save, before leaving or reloading (Firefox: "NS_BINDING_ABORTED", "Error in input stream"); or for Add food's recent foods (WebKit) | **FIXED / PENDING REVIEW.** They wait now (`scripts/lib/e2e-settled.cjs`), and no error is ignored. "Error in input stream", leaving straight after a save, on the original app: 12 of 300 without the wait, 0 of 450 with it. Final rounds: 12 of 12 and 40 of 40. A first version of the wait was itself faulty and timed out in 17 of 21 runs; corrected |

## QA-1217 (2026-12-17): whole-app bug hunt on `c2ac637`

Nothing was fixed. **Live** = reproduced in the running app (production build, stubbed food services, a throwaway account since deleted). **Run** = the real function was run. **Read** = found by reading the code, not reproduced. The uncommitted CR-0036 work doesn't touch these, except that its own items (CR36-1 to CR36-9) are left out here.

| ID | Severity | Finding | Where | Evidence |
|---|---|---|---|---|
| QA17-1 | High | Changing the weekdays of an active timed program ends its period, with no warning: the form starts on "Ongoing", and every activation marks the running period SWITCHED | `activate-program.tsx:32`, `program-runs.ts:34` | Live |
| QA17-2 | High | Deleting the active program strands its running period: still ACTIVE, absent from the reports list, and its report is a 404 | `programs.ts:66`, `program-runs.ts:47,135` | Live |
| QA17-3 | High | Deleting a plan removes its finished workouts from period reports (2 done, 100% became 1 done, 0%) | `program-runs.ts:57`, `schema.prisma` (SetNull) | Live |
| QA17-4 | High | A weight with two decimals is rounded when the suggestion is accepted: 61.25 kg is logged as 61.3, "Improved", with 3 false PRs ("61.3 kg → 61.3 kg"). 46.25 lb reads as a decrease (Run) | `workout-logger.tsx:623`, `units.ts:18` | Live |
| QA17-5 | High | The sign-in form has no `method`, so submitting before the scripts load puts the email and password in the URL. The change-password form has the same markup | `auth-form.tsx:36`, `password-controls.tsx:39` | Live (sign-in), Read (change) |
| QA17-6 | Medium | Any workout finished today hides all of today's scheduled workouts, with no Start. With two scheduled, only the first is ever offered | `dashboard/page.tsx:112` | Live |
| QA17-7 | Medium | Real labels are refused as "not physically possible": 11 g serving with 11 g carbs (floating point), 13.6 g oil with 14 g fat, 1.9 g gum with 2 g carbs, 1 g fish oil with 1 g fat and 10 kcal (label rounding) | `validation.ts:209`, `nutrition.ts:240` | Live |
| QA17-8 | Medium | Plan import reads "3x8 - 60 kg" as 8 to 60 reps, with no warning. "1,200 lb" becomes an exercise named "Deadlift 1" at 200 lb | `workout-import/parse.ts:112` | Run |
| QA17-9 | Medium | Editing a plan rewrites finished workouts: 3/3 "Completed" became 3/4 "In progress" | `exercise-progress.ts:33` | Live |
| QA17-10 | Medium | Repeating a workout gives a swapped-in exercise the replaced one's weight (Chin-Up @ 45 kg, from Lat Pulldown). WT-04 again by another route. The machine isn't copied either (Read) | `sessions/route.ts:63`; also `start-workout.ts` in CR-0036 | Live |
| QA17-11 | Medium | Changing the unit of a diary entry before its food has loaded turns 80 g into 80 servings (3,200 g, 16,000 kcal in the preview) | `meal-list.tsx:238` | Live (delayed response) |
| QA17-12 | Medium | Simultaneous schedule saves can duplicate the week | `api/schedule/route.ts:30` | Live (2 copies) |
| QA17-13 | Medium | "Scan label" and "Identify foods in a photo" drop the chosen day and meal | `food-search.tsx:388`, `nutrition/add/page.tsx:58`, `label-review.tsx:373` | Read |
| QA17-14 | Medium | After a password reset, sign-in can stay locked for up to 15 minutes (only with trusted proxies set) | `account/access.ts:141`, `login-throttle.ts:145` | Run (throttle), Read |
| QA17-15 | Medium | A report counts an exercise done twice in a workout as two sessions, so its strength change is wrong | `program-runs.ts:143` | Run (simulated) |
| QA17-16 | Medium | Add food left open past midnight logs to the day before | `nutrition/add/page.tsx:42` | Read |
| QA17-17 | Low | A red "Down" badge shows until the last set of a workout equal to the previous one | `workout-logger.tsx:618` | Live |
| QA17-18 | Low | Renaming a food's serving to "100 g" always fails with "Already exists" | `foods/custom.ts:138` | Live |
| QA17-19 | Low | A failed log out goes to the dashboard with no message; still signed in | `account-actions.tsx:35`, `logout-button.tsx:10` | Live |
| QA17-20 | Low | Amounts under 0.0005 are saved as a 0 g, 0 kcal entry | `nutrition/entries.ts:57` | Live |
| QA17-21 | Low | A 0-rep set counts towards "7/2 sets" and "Completed", but not in the total (6) | `exercise-progress.ts` | Live |
| QA17-22 | Low | Null characters in names and notes answer 500 (J-07 is wider than IDs); `GET /api/sessions?limit=-5` answers 500 | `validation.ts`, `api/sessions/route.ts` | Live |
| QA17-23 | Low | Weeks are a day off in Santiago, Havana and the Azores, in the week the clocks change | `time.ts:51` | Run |
| QA17-24 | Low | Plain-language gaps: "weightKg: Too big: expected number to be <=1000" for a pound user; "password: Password must be at least 8 characters" at sign-in (Read) | `client/api.ts:44` | Live |
| QA17-25 | Low | A provider search that failed can't be retried for the same words | `food-search.tsx:127` | Run (check), Read |
| QA17-26 | Low | Changing unit rounds too coarsely: 3 g becomes 0.01 of a 500 g container, which is 5 g | `portion-editor.tsx` | Run |
| QA17-27 | Low | "Save and start" with a new gym sticks on "already have a gym" if the start failed | `start-workout-button.tsx:50` | Read |
| QA17-28 | Low | A set edit that failed still shows the typed value | `workout-logger.tsx:764` | Read |
| QA17-29 | Low | Heights can show as "5 ft 12 in" | `profile-form.tsx:117` | Run |
| QA17-30 | Low | An ended program's "+1 wk" can be refused, as it counts from the old end date | `program-run-panel.tsx:46` | Run (dates), Read |
| QA17-31 | Low | The sets chart says "12 reps or fewer"; the code uses 10 | `exercise-chart.tsx:56`, `overload.ts:35` | Read |
| QA17-32 | Low | A weight typed in lb is kept as kg if the units change on another device | `weight-log.tsx:31` | Read |

Checks on the same code: type check clean; 3,288 unit tests passed, 26 skipped, 0 failed; 24 pages at two sizes with no browser error or sideways scrolling. The guarded suites weren't run.

### QA-1217 fixes (2026-12-17, uncommitted, branch `claude/strange-blackburn-636b7c`)

**31 of 32 are fixed. QA17-9 is OPEN**: it needs a database change, which needs the owner's approval. Not OWNER ACCEPTED. The evidence is in [QA_TEST_RESULTS.md](QA_TEST_RESULTS.md), QA-1217 fixes.

| ID | Status | What changed |
|---|---|---|
| QA17-1 | FIXED | Confirming an active program again keeps its running period by default; ending it is a choice, and says so |
| QA17-2 | FIXED | Deleting a program ends its running period, with its report kept |
| QA17-3 | FIXED for plans deleted from now on | The period keeps which workouts were done from a plan when the plan is deleted. Plans deleted before this can't be recovered |
| QA17-4 | FIXED | An accepted suggestion is saved exactly as stored; quarter-plate weights show both decimals |
| QA17-5 | FIXED | Every form posts, so nothing typed can reach the address |
| QA17-6 | FIXED | Today shows each scheduled workout still to do, each with Start |
| QA17-7 | FIXED | Label rounding is allowed for at the label's own serving size only; impossible values are still refused |
| QA17-8 | FIXED | "3x8 - 60 kg" is 8 reps at 60 kg; "1,200 lb" is 1200 lb. "3 x 8-10 kg" stays 8 to 10 reps |
| QA17-9 | **OPEN** | Finished workouts don't store their target sets, so editing the plan still changes them. Proposed: a nullable target-sets column on a workout's exercise |
| QA17-10 | FIXED here | A repeat keeps what an exercise was swapped in for, and its machine at the same gym. **The uncommitted CR-0036 `start-workout.ts` has the same bug and needs `repeatRows` when the two are combined** |
| QA17-11 | FIXED | A unit chosen before the food loads stays chosen |
| QA17-12 | FIXED | One schedule save at a time per person |
| QA17-13 | FIXED | The day and meal are kept through label and photo scanning |
| QA17-14 | FIXED | A password reset clears the failed tries |
| QA17-15 | FIXED | One performance per exercise and machine in a workout |
| QA17-16 | FIXED | Add food, Nutrition and the photo page refresh once the day changes |
| QA17-17 to QA17-32 | FIXED | As each finding describes |

### QA-1217 final scope (2026-12-17): Principal Architect decisions A to E

Uncommitted, on `claude/strange-blackburn-636b7c`; decision C only in the combined QA-1217 + CR-0036 copy, as its code exists only in CR-0036. Not OWNER ACCEPTED. This supersedes the "QA17-9 OPEN" line above, which was true when written.

| ID | Status | What changed |
|---|---|---|
| QA17-9 | **FIXED** (migration on `fitdb_test` only, approved) | `SessionExercise.targetSets` (nullable) is recorded when a workout starts from a plan, and only that is read afterwards. 8 rows were filled from the workout's own plan link; 300 older ones stay null |
| A (QA17-9 follow-up) | **FIXED** | An exercise with no recorded target is never "Completed": it shows **Target not recorded**, and isn't counted in "X of Y exercises completed"; the summary counts it apart ("1 of 1 performed, target not recorded"). In a workout in progress it reads "Logged, no target" |
| CR36-6 | **FIXED** | Adding, removing, reordering exercises, their notes and rest, changing or deleting sets, renaming and the workout's notes all hold the workout's row from the status check to the commit, like logging a set and finishing. A finished workout answers 409 with `{ finished: true }`; someone else's stays 404. The workout screen then says it's already finished and links to it. Discard from the workout screen is refused once it's finished; Delete in History is unchanged |
| C1 (CR-0036) | **FIXED** in the combined copy | The time offered as "when I logged the last set" comes from the sets there are, on the server's clock; a deleted set never counts. The server refuses that choice (409, asked again) if the last set changed meanwhile, e.g. deleted on another device |
| C2 (CR-0036) | **FIXED** in the combined copy | Finishing has a 20 s deadline (also on browsers without `AbortSignal.timeout`), then a 10 s check of what the server has. The dialog is always usable again, says whether the workout was finished, and a retry after an unclear answer checks first, so nothing is sent twice |
| QA17-7 | **FIXED again** (the first fix allowed 1.4 g of fat in a 1 g serving) | A printed value is refused when even the least amount that rounds to it can't fit in the serving: the FDA's steps (5 kcal to 50, then 10; fat by 0.5 g under 5 g; other grams by 1 g), plus 1 kcal, 0.1 and 0.01 for other labels and converted sizes. The macros' sum the same way |
| Repeat targets | **FIXED** | Repeating a workout copies the target sets it recorded (null stays null). Starting from a plan uses the plan as it is now. The workout screen shows reps and weight to aim for only while the plan still has the very entry the row came from |
| D1 to D4 | **BACKLOG** (no schema change in QA-1217) | Goal weight, program membership, time zone, and gym and machine names are read as they are now in history and reports. One item each in [DECISION_REGISTER.md](DECISION_REGISTER.md) §7 |
| QA17F-1 | FIXED while testing | The first version of C1 cleared an old "last set" choice in a deferred effect, which could also clear a new choice made right after. Caught by the WebKit browser test; nothing wrong was ever saved, as the server check refused it. Now the choice is tied to the set time it was made for |

## Nutrition tab audit (2026-12-18)

The whole Nutrition tab was reviewed: its pages, components, nutrition APIs and the food lookup layer. Every finding below was traced in the code; the ones marked FIXED were fixed on `claude/quizzical-ishizaka-c7dce3`. Not owner-accepted.

| ID | Severity | Problem | Status |
|---|---|---|---|
| NUT-AUD-1 | **High** | Entry editor: switching the unit before the food's servings had loaded (a slow network) converted the quantity, then the late answer switched the unit back and kept the converted number. Saving turned 2 × 30 g into 60 servings (1,800 g) | **FIXED.** A late answer keeps the unit the person chose; it only refreshes the list |
| NUT-AUD-2 | Medium | "Identify foods in a photo" from the Add page of an earlier day logged the foods on today | **FIXED.** The day goes with the link and is checked on the server (the Add page's rule); the page says which day when it isn't today |
| NUT-AUD-3 | Medium | Plain label scan (from Add food, or the barcode scanner's "Scan the nutrition label"): "Add to diary" opened today's Breakfast with an empty search, so the saved food had to be found again and could land on the wrong day | **FIXED.** The scan keeps the day and meal; "Add to diary" opens the saved food's amount step there (opening it logs nothing) |
| NUT-AUD-4 | Medium | History: the averages included days whose totals were partial (some foods don't report a value) with no mark, so they read as complete and too low | **FIXED.** Such averages are marked "*", with a note that the real average may be higher; unit test |
| NUT-AUD-5 | Medium | A barcode valid both as EAN-8 and as UPC-E (about half of UPC-E codes, e.g. 01234565) was read only as EAN-8, so its UPC-A / EAN-13 records and the person's own food saved under the 12 digits were never matched, and every scan asked the provider again | **FIXED.** Such a code is looked up under both readings; `sameGtin` agrees; unit tests |
| NUT-AUD-6 | Medium | A positive quantity below 0.001 (e.g. 0.0004) passed validation, was stored as 0, and made an entry of nothing that counted as a logged day | **FIXED.** Refused with 400 |
| NUT-AUD-7 | Low | The entry editor's Delete used the browser's `confirm()` (no amount or kcal; blocked in some in-app browsers), unlike the row's Delete, despite the comment promising the same confirmation | **FIXED.** It opens the same confirmation sheet; e2e-nutrition updated |
| NUT-AUD-8 | Low | The calendar on the Nutrition date bar kept the first day chosen after the ‹ › arrows, and ignored DateNav's base path | **FIXED** |
| NUT-AUD-9 | Low | "Report incorrect nutrition": a quick double tap could send two reports | **FIXED.** One send at a time |
| NUT-AUD-10 | Low | Macro progress bars had no `aria-valuemin`, and the value could exceed `aria-valuemax` when over target | **FIXED.** A valid range and a spoken value ("120 of 170 g, …") |
| NUT-AUD-11 | Low | History's arrows were announced as "Previous/Next week" on a custom range | **FIXED** |
| NUT-AUD-12 | Low | The history API allowed 90 days, the history page 92 | **FIXED.** Both use `MAX_RANGE_DAYS` |
| NUT-AUD-13 | Low | Barcode resolver (flag on): an unexpected error (e.g. the database) put its own text, which can name hosts and files, into a 200 response | **FIXED.** A fixed message |
| NUT-AUD-14 | Low | A junk Open Food Facts id refused before any request was still added to the shared "not found" cache, so many could push out real entries | **FIXED.** Only codes the provider could have been asked about are remembered |
| NUT-AUD-15 | Low | A barcode typed in search was sent to Open Food Facts without its check digit being checked | **FIXED.** A mistyped code isn't sent (the barcode route's rule) |
| NUT-AUD-O1 | Low | Retrying a create with an old idempotency key after deleting the entry brings it back | **OPEN.** Depends on client retry timing; not reproduced |
| NUT-AUD-O2 | Low | Target Set and Stop arriving at the same moment can compute from a stale row (no transaction) | **OPEN.** Rare; needs a transaction or row lock |
| NUT-AUD-O3 | Low | Stop doesn't end today's target when the latest row is dated tomorrow after a time-zone change | **OPEN.** Rare |
| NUT-AUD-O4 | Low | A 409 "food changed" can list no change (brand, barcode or serving-label edits) | **OPEN** |
| NUT-AUD-O5 | Low | Open Food Facts may store one product under two code forms, so the older row is refetched on each lookup | **OPEN.** Needs the canonical GTIN column (Food V2.6.1 Stage 2) |
| NUT-AUD-O6 | Low | Meal and label photo pickers: a second photo chosen while the first is decoding can be replaced by the first | **OPEN** |
| NUT-AUD-O7 | Low | `GET /api/foods` lists seeded demo foods that edit and delete refuse. API only; no screen uses the list | **OPEN** |
### Nutrition audit integration (2026-12-18): on the final QA-1217 + CR-0036 build

The 15 NUT-AUD fixes were combined with the final QA-1217 + CR-0036 build (the saved patch, sha256 `88ce8410…a35a`, reproduced byte for byte) in worktree `claude/cool-hermann-c74964`. Uncommitted, not merged, not deployed, not OWNER ACCEPTED. The audit's rows above are left as written; this section updates them.

**Overlaps with QA-1217, resolved by keeping the QA-1217 version (already browser-tested on the combined build):**

| Audit fix | Same defect in QA-1217 | Resolution |
|---|---|---|
| NUT-AUD-1 (unit switched before the servings loaded) | QA17-11 | QA-1217's `addChoices` kept. Both fixes keep a unit chosen before the food loads; the audit's `servingTouched` ref was dropped as unused. Its Delete-sheet change (NUT-AUD-7) in the same file is kept |
| NUT-AUD-2 (photo identification from an earlier day logs on today) | QA17-13 | QA-1217's version kept: the link carries the day and the meal, and the photo page says which day |
| NUT-AUD-3 (plain label scan loses the day and meal) | QA17-13 | QA-1217's `destination` kept, **plus** the audit's addition: "Add to diary" now opens the saved food's amount step (`open=`) on that day and meal. Without a destination, it opens on today, as the Add page does |

**The open findings, reviewed:**

| ID | Severity | Finding | Status |
|---|---|---|---|
| NUT-AUD-O7 | Low (not a security defect) | `GET /api/foods` is filtered by the signed-in user's id, so it never returned another person's foods (`src/app/api/foods/route.ts`). It did return that user's **seeded demo foods** (`sourceId` "demo-food-…", made-up values), which search, Recent, the barcode lookup, edit and delete already leave out. Both permanent accounts own 17 such foods, used by 189 entries each; neither owns any other custom food | **FIXED.** The list uses `ownCustomFoodsWhere` (own rows, `CUSTOM`, no demo food), the rule search uses. The rows stay, and an entry that uses one can still open it by id (`GET /api/foods/[id]`). Unit test in `custom-search.test.ts` |
| NUT-AUD-O6 | Low (could send and suggest foods for the wrong photo) | Meal photo and label scan: a photo chosen while an earlier, larger one was still opening could be replaced by the earlier one when it finished (and be the one sent), or show "couldn't be opened" over the newer one; a slow PDF could switch the page back to its page list | **FIXED.** Each choice gets a number; a late step of an earlier choice changes nothing. Browser step added to `e2e-meal.cjs` (the meal photo's window is its slow preparation; the label scanner's is only the image's opening, too short to hit reliably from a test, so it is fixed by reading) |
| NUT-AUD-O2 | Low | Target Set and Stop at the same moment. Each reads the latest row and upserts one row keyed on (user, date); both compute the same date from the same read, so the later write wins. Every interleaving ends in a state one of the two orders would give. Food entries aren't read or written. Worst case: Stop answers "no target to stop" while a Set lands | **OPEN, not a data-integrity defect.** No change |
| NUT-AUD-O3 | Low | After moving to an earlier time zone, the latest target row can be dated tomorrow; Stop then writes its empty row on that date (by design, so tomorrow's row can't undo it), and today keeps the earlier target for the rest of the day. **Steps:** with a target set on an earlier day, and the profile on UTC+10: after midnight in UTC+10 (still the day before in UTC−5) change the target, so its row is dated the new day; switch the profile to UTC−5; press Stop. Today, in UTC−5, still compares with the earlier target until midnight | **OPEN.** One day's comparison only; entries unaffected. Changing it changes the target rules, so not done here |
| NUT-AUD-O1 | Low | An entry's id comes from its idempotency key. If the entry is deleted (for example on another device) while the first device is still retrying the same save after a lost answer, the retry creates it again. **Steps:** `POST /api/nutrition/entries` with `Idempotency-Key: K`; `DELETE` the entry; repeat the POST with K and the same body: 200, and the entry is back | **OPEN.** Needs a lost answer plus a delete within the retry window. **Impact:** a deleted entry can reappear once |
| NUT-AUD-O4 | Low | A save refused with 409 "food_changed" after only the brand, barcode, or another serving's label changed lists no specific change. Add food shows "Its details were updated."; nothing is saved. **Steps:** open a custom food's amount step; on another device rename its brand; press Add | **OPEN.** Message only; no data effect |
| NUT-AUD-O5 | Low | Open Food Facts can hold one product under two code forms (12 and 13 digits), cached as two rows; a lookup by one form refetches the older row each time. **Steps:** scan a UPC-A product, then look up its 13-digit form | **OPEN.** Extra provider requests only. Needs the canonical GTIN column (Food V2.6.1 Stage 2) |

**Test-path defect (QA-1218-T1, test only):** OCR, image and import unit tests read `node_modules`, `.cache` and `prisma/seed.ts` from the folder the tests were started in. Started anywhere else, or from a worktree that borrows its packages from a parent folder, the OCR tests found no language data and hung (0 tests run after 25 minutes). **FIXED in the tests only:** `src/test/paths.ts` gives the project folder from the file's own place, the test files use it, and `src/test/working-folder-setup.ts` (Vitest `setupFiles`) runs each test file from the project folder (or the folder above it whose `node_modules` holds the data). No production code, OCR algorithm, model or test expectation changed. The fourth file reported, `images/validate.test.ts`, never read a path: it failed in the audit worktree because that worktree used Next 15.5.31 (from CR-0036) with the test from before CR-0036 updated it for TIFF. The combined build has the updated test.
**Architect decision (2026-12-18, DECISION_REGISTER NA-D1 to NA-D9):** O7 accepted, Low, resolved. O2 provisionally not a data-integrity defect; a focused concurrency regression (both orders, simultaneous requests, one target row, accurate responses) is **still required**, not yet written. **O3 is a Low date/state correctness defect, OPEN** (not working as intended), for a separate reviewed change. Test-path fix accepted: the forks pool is now pinned in `vitest.config.ts`, the setup refuses to run in a worker thread, and the full unit suite gives the same result from the repository root and from `src/` (3,353 passed, 0 failed, 26 skipped each).
### Scanning investigation (owner report, 2026-12-18: barcode and label photo "don't work")

| ID | Severity | Finding | Status |
|---|---|---|---|
| NUT-SCAN-1 | High | The camera asked for no picture size, so Safari on iPhone gave 640x480. Measured with the app's own zxing-wasm on synthetic EAN-13 frames: at 640x480 a barcode is read only when it fills about 25% of the frame width (held ~10 cm away), closer than a Pro iPhone's back camera can focus (~15 cm, WebKit bug 247737); at 1920x1080 it's read at 10% (25-30 cm away), 5/5 codes, ~15 ms a frame. | FIXED: the camera asks for 1920x1080 ("ideal", never refuses a camera); the on-screen hint says to hold it about 25 cm away. `e2e-barcode` PASS |
| NUT-SCAN-2 | Medium | The stable read (two matching reads) started over on every frame where nothing was found, so a barcode at the edge of focus, found in some frames only, could never be accepted. | FIXED: empty frames don't count either way; a misread or another code still starts over; one read alone is never accepted. Unit tests updated and added |
| NUT-SCAN-3 | High | The label photo reader (LABEL_OCR=local, Tesseract) on 21 real Open Food Facts packet photos: 10 not recognized as a label, 8 of about 105 values read (6 agree with the reference, 0 disagree, 2 with no reference), ~14.5 s a photo. It never invented a value, but it rarely reads one. The pipeline is already heavily tuned; the limit is the text recognition itself. | OPEN: needs an owner decision on the reading engine (a vision provider, already built and off; or a stronger on-device recognizer, a model download). Not changed |
**NUT-SCAN-3 update (2026-12-18):** local PaddleOCR benchmarked (QA_TEST_RESULTS, "NUT-SCAN-3"): 34/129 verified values correct against Tesseract's 6/129, but 1 incorrect value and 1 incorrect serving size, so **not adopted**. Still OPEN. The remaining limit is the parser and row layout, not recognition.
**NUT-SCAN-3 (2026-12-18, architect):** PaddleOCR evaluated, **not accepted** (DECISION_REGISTER NS3-D2); Tesseract unchanged. Next: the parser design and the Claude Vision benchmark proposal, both PROPOSED and awaiting approval. Still OPEN.
**NUT-SCAN-3 (2026-12-18, parser prototype):** the position-aware parser was prototyped in isolation and benchmarked on the 21-photo set and a 29-photo held-out set (QA_TEST_RESULTS, "NUT-SCAN-3: position-aware parser prototype benchmark"). On Tesseract, the app's engine, it lowers coverage (held-out 23/162 against 29/162, 0 incorrect for both). Its gains appear only on PaddleOCR text, which is not accepted. **Recommendation: REJECT** (awaiting the architect). The app is not changed. Still OPEN.

### Page-by-page review at phone width (owner request, 2026-12-18: "review each page, find each bug, fix them")

Every page of the app reviewed at 375x812, signed in as me@fit.test (view only: nothing submitted or saved), and the signed-out pages in a separate cookie-less browser. Bug fixes only; nothing changes what the product does.

| ID | Severity | Finding | Status |
|---|---|---|---|
| PR-1218-1 | Medium | Workouts, program reports: a stopped program showed its planned end ("Nov 21 – Jan 1, 2027 · Stopped"), not the day it stopped, which the report itself uses. | FIXED: the list uses `reportEnd` (the earlier of the planned end and the day it finished) |
| PR-1218-2 | Low | Program report: "Covers 1 days". | FIXED: "1 day" / "N days" |
| PR-1218-3 | Medium | Plan import, label scan and meal photo showed the browser's raw "Choose File / No file chosen" control: small tap target, unlike the rest of the app. | FIXED: one global style makes a visible file picker's button the app's secondary button, 44 px tall (hidden pickers unaffected) |
| PR-1218-4 | Low | Build a program / import review: each day tab showed a bare number ("Day 1 1"). | FIXED: "1 ex.", as in the program wizard (screen readers still hear "1 exercise") |
| PR-1218-5 | Medium | Build a program and plan import: a weight typed or read without a unit defaulted to kg, even for an account in lb (the New plan editor already used the account's units). | FIXED: the default unit is the account's (Profile); a unit printed in the file still wins |
| PR-1218-6 | Low | Long page titles were cut off on a phone ("Group plans into a progr…", "Set as active program", long exercise names on Progress). | FIXED: those headers wrap (the existing `wrapTitle` option) |
| PR-1218-7 | Medium | Workout screen: a workout started earlier today and left idle for 4+ hours said "This workout from Friday, December 18 is still open … Training today? Discard this one first … so today's sets count today", although it is today's. | FIXED: same-day wording ("from earlier today … Still training? Keep logging below. Starting a different workout? Discard this one first."); other days unchanged |
| PR-1218-8 | Low | Nutrition targets: raw ISO dates ("since 2026-10-24") and no thousands separator in the history ("2150 kcal"). | FIXED: "Oct 24, 2026", "2,150 kcal" |
| PR-1218-9 | Low | Feedback: the sent date in the device's numeric format ("11/9/2026"), set by the browser's locale. | FIXED: "Nov 9, 2026" in the account's time zone, from the server |
| PR-1218-10 | Low | Exercise progress: the repetition-PR card wrote "Achieved: October 29, 2026" while the other record cards write "Thu, Oct 29". Workouts: "New program" had no plus sign next to "+ New plan". | FIXED: same date style; plus icon added |
| PR-1218-11 | Medium | Register, when sign-up isn't open on the server: the email form and "Send sign-up link" were offered (the server refuses with 403), with only a faint "Sign-up isn't open yet." at the bottom. | FIXED: the notice replaces the form; the form is unchanged when sign-up is open |

Reviewed with no defect found: Today, Workouts history and workout detail, weekly schedule, gyms, New plan, New program and the 6-step wizard (not saved), program manage and activate, plan edit, Nutrition day, history, Add food, Progress overview, exercise, compare gyms, weight, Profile, Account, admin (404 for a non-admin, by design), login, forgot and reset password, terms, privacy, account deleted. Console: only the in-app browser's refusal of the service worker, not an app error.

**PR-1218 (2026-12-18, architect):** PR-1218-1 to 11 are **ENGINEERING VERIFIED** and the item is closed (DECISION_REGISTER PR18-D1). Not OWNER ACCEPTED. Recorded observation PR18-O1: in one automated run, Enter after a Space test didn't open the file chooser; on a fresh page it does. Test order, not the app; not investigated further.

### Full E2E inspection (owner request, 2026-12-18; DECISION_REGISTER PR18-D5)

All guarded integration and E2E suites run on fitdb_test (temporary users, cleaned up), then a view-only dark-mode pass on the owner's real data at 375 px.

| ID | Severity | Finding | Status |
|---|---|---|---|
| E2E-1218-1 | Low (test) | `e2e-workout-import` failed after PR-1218-4: it read each day tab with `innerText`, which includes the screen-reader-only word, so the new label read "6 ex. exercises". The app is right: "6 ex." is shown and "6 exercises" is announced. PR-1218 final verification had run the unit suite only, not the guarded suites. | FIXED (test only): the suite checks the shown text ("6 ex.") and the accessible name ("6 exercises") separately; suite PASS |
| E2E-1218-2 | Info (environment) | `mig-04-refusals`: 6 of 103 failed with "STOP: prisma/ has uncommitted changes". The MIG-04 preflight correctly refuses while the approved CR-0036 migration and schema change are uncommitted in this worktree. | NOT A DEFECT: clears once the integrated build is committed; nothing changed |
| E2E-1218-3 | Low (test hygiene, pre-existing) | Guarded runs leave synthetic rows in the shared food catalogue: `account-data.test.cjs` ("Shared food <run>", USDA) and `provider-malformed.test.cjs` (generated 77… barcode products) don't delete what they create. 109 have accumulated in fitdb_test, with no user and not returned by typed food search. | OPEN: fix the two suites' cleanup, and remove the existing rows, only with the owner's approval (a database change) |

Results: 61 suites run; 59 PASS first time, `workout-import` PASS after E2E-1218-1, `mig-04-refusals` as E2E-1218-2. Not run here (need fitdb_test_other): safety-no-marker, db-guard-scoped. Dark mode on Today, Workouts, the workout screen, a program report, exercise progress, weight and Nutrition: no defect. Accounts unchanged (still 2 users); the only database difference is the test residue above (+2 Food, +2 FoodServing). No app code changed, so the preview build `IC_x7atlXJ6VG9czPDEVy` stays.

### E2E-1218-3 fix (architect decision E2E18-D2, 2026-12-18)

**Cause.** Both suites made a shared food (no owner) and never removed it. The runner's cleanup removes only accounts, and a shared food belongs to nobody, so nothing ever reached it. `account-data` created `Shared food <run>` in `before()` and its `after()` deleted only sign-up links. `provider-malformed` had the app cache a generated Open Food Facts product for a barcode made from the run's time, and had no `after()` at all.

**Fix (tests and runner only; no app code):**
- `scripts/lib/catalogue-cleanup.cjs` (new): each suite's exact signature, and `removeRunFoods`, which removes only unowned foods matching a narrowed filter and **keeps** any food that someone outside the run has logged.
- `account-data.test.cjs`: `after()` removes this run's food by its id and its `acct-shared-<run>` sourceId, in a `finally`, so it runs even if the token cleanup throws.
- `provider-malformed.test.cjs`: the run's two barcodes are named once (`CODE_OK`, `CODE_OPEN`), and a new `after()` removes the foods for exactly those two codes.
- `run-guarded-suites.cjs`, after each of these suites, whatever its outcome:
  - **Gate:** counts shared foods and their servings before and after, and fails the suite if they grew (its own cleanup left something).
  - **Backstop:** then removes rows matching that suite's signature made since the suite started (for a killed or timed-out run). Nothing older is ever touched.
- `catalogue-cleanup.test.cjs` (new, in the runner as `catalogue-cleanup`, no database): removes only this run's rows; keeps a food logged by a permanent account; never touches an older run's row, a real food, an owned food or e2e-barcode's fixed fixture.
- `FIT_CLEANUP_PROBE=fail|hang` (off by default) adds one failing or hanging test, to prove the failure and interruption paths.

**Status:** FIXED; the regression passes (QA_TEST_RESULTS "E2E-1218-3 cleanup"). The 108 historical rows are inventoried in `docs/E2E_1218_3_CATALOGUE_DRY_RUN.md` and are **not deleted** (E2E18-D3, needs owner approval).

## Bug hunt BH-1219 (2026-12-19, worktree `claude/exciting-einstein-9e90f8`)

**Base:** `c2ac637` plus the uncommitted integrated build of `claude/cool-hermann-c74964`. No migration, schema change or paid request. Not committed, not owner-accepted. "Tested" names a regression written for it; the others were checked by reading, type check and the existing suites only.

| ID | Area | Defect | Status |
|---|---|---|---|
| BH-1 | Logger | Reps typed while a weight was saving were lost; two edits of one set could land out of order; Finish didn't wait for an edit on its way | FIXED |
| BH-2 | Locks | Saving or deleting a plan, starting, repeating or resetting a workout, changing a program and deleting the account took locks in different orders and could refuse each other | FIXED, tested (`plan-concurrency`). Not proven that the suite fails on the old code |
| BH-3 | Time | A workout's end typed around a clock change could resolve to the wrong hour; programs not started yet were shown as running | FIXED, time rule tested |
| BH-4 | Plan import | "2.5 min rest" was read as 5 minutes; a range or list of weights ("60-70 kg", "135/155/175 lb", "2x20kg") became one number | FIXED, tested: kept as "Weight as written" |
| BH-5 | Plan import | Notes over 1000 characters left the review "ready" and the save refused; "12abc" lb showed "NaN kg"; a table of several weeks was joined without saying so | FIXED, tested |
| BH-6 | Workouts | With two plans today, finishing one marked the day Done and offered no Start for the other | FIXED, tested |
| BH-7 | Comparisons | An exercise done twice in a workout was compared with the wrong earlier sets, and its records shown twice | FIXED, tested |
| BH-8 | Comparisons | A warm-up-only workout made the next one a Baseline; a 0-rep set could be the best set in Compare gyms | FIXED, tested |
| BH-9 | Swaps | A swap of a swap, or one in a repeated workout, wasn't restored at that gym; "Switch back to" named the wrong exercise; a machine of another exercise could be sent | FIXED, the first two tested |
| BH-10 | Logger | "Use plan as written" removed added exercises and notes without asking; the machine chooser stayed after a warm-up set was logged, when it could only be refused | FIXED |
| BH-11 | Plan editor, builder | "8-10", "3x" and "1:30" were cut to their first digits; an unreadable or over-limit weight was dropped or capped silently | FIXED, editor tested |
| BH-12 | History | `?page=1.5` or a page past the end; a gym filter dropped the day; an empty day said "No workouts yet"; a machine exercise linked to the wrong history; a tap after a swipe could be ignored | FIXED, the first three tested |
| BH-13 | Food | Ounces were dropped when a food was refreshed; small quantities were rounded ("0.3 ×" for 0.25); late search and photo answers could land on another food; UPC-E codes missed the person's own food | FIXED, rules tested |
| BH-14 | Phone app | Every release's files stayed on the phone for good; a changed offline page or icon was never fetched again | FIXED, limit tested |
| BH-15 | Deployment | The image left out `public` (no icons, offline page or service worker); a changed Caddyfile wasn't applied; the rehearsal expected 47 exercises, not 128 | FIXED in the files; nothing was deployed, and the image wasn't built |
| BH-16 | Account, dialogs | The gym chosen for the next workout stayed on the device after log out or account deletion; a dialog could close while busy; profile unit switches lost exact values | FIXED |

**Verification, 2026-12-19 (later the same day):** BH-10, BH-11 (builder), BH-12 (machine link, tap after a swipe) and BH-16 (gym) are now browser-tested, and each test fails on the code from before the hunt. The plan and account locking is proven the same way: `plan-concurrency` fails 4 of 4 there, in 3 of 3 runs.

**Correction to BH-16:** it overstated the gym problem. No page offers the "gym for the next workout" picker any more (CR-0035 asks at the start), and logging out from Profile already forgot the gym. What was left was a gym saved by an earlier version, which account deletion didn't clear. `gym-picker.tsx` is now unused code; it was left in place.

**Left for the owner:** BH-O1 the staging rehearsal's approval list lacks `20261115120000_program_runs` and `20261217120000_session_target_sets`. BH-O2 the CI push triggers watch the retired branch `feature/multi-gym-exercise-alternatives`. BH-O3 Today and reports count a "PR" differently from the workout page.

## Phase 2 inspection (2026-12-19, worktree `claude/exciting-einstein-9e90f8`)

A focused look at areas BH-1219 didn't cover. Nothing closed was reopened. **QF-1 to QF-11 are fixed in this worktree only**: uncommitted, and not in the phone preview. Each has a browser or unit test; results are in [QA_TEST_RESULTS.md](QA_TEST_RESULTS.md).

| ID | Severity | Page and files | Reproduce | Cause | Effect | Fix |
|---|---|---|---|---|---|---|
| QF-1 | Medium | Activate a program; `active-program.ts`, `activate-program.tsx` | Have program A running, activate B | The preview didn't look for another running program | A's period ended with no warning | The page names the program that will end |
| QF-2 | Medium | Today, Workouts; `dashboard/page.tsx`, `workouts/page.tsx` | Leave the page open past midnight, come back | Only Nutrition refreshed on a new day | Yesterday's plan offered as today's | Both refresh on a new day |
| QF-3 | Medium | Nutrition, program report; `meal-list.tsx`, `nutrition/page.tsx`, `programs/reports/[id]/page.tsx` | Log a food with no calories reported | Meal totals, daily totals and report averages dropped the "incomplete" mark | A partial total read as the full one | `*`, with its explanation, wherever the total is shown |
| QF-4 | Medium | Program history; `program-runs.ts` | Let a period reach its end, then activate another program | Every running period was marked switched | A finished program was recorded as abandoned | Ended by its end date: COMPLETED; otherwise SWITCHED |
| QF-5 | Low | Exercise progress; `progress/[exerciseId]/page.tsx` | Go from a weighted to a bodyweight exercise | The chart kept its old measure | The wrong measure chosen | The chart resets |
| QF-6 | Low | Program panel; `program-run-panel.tsx` callers | Change the end date, open the panel again | Old value kept in the form | An old date could be saved back | The panel resets when the date changes |
| QF-7 | Low | Program panel | Open it on the last day | Wording assumed days were left | Confusing "Finish" text | Last-day wording |
| QF-8 | Medium | All forms on iPhone; `globals.css` | Tap a field | Text under 16px makes iPhone Safari zoom in | The page jumps on every field | 16px on touch devices |
| QF-9 | Low | Program report | Finish exactly at the goal | No case for "equal" | "0 above" the goal | "level with it" |
| QF-10 | Low | Program report, weekly chart | Open a long program on a phone | All weeks squeezed into the width | Labels unreadable | The chart scrolls inside its card; print is unchanged |
| QF-11 | Low | Date checks; `validation.ts` | Send 2026-02-30 to an API | Only the shape was checked | An impossible date got through | Refused as invalid |
| **QF-12** | Medium | Program panel, "Continue as ongoing" | Let a period end, then continue | Continuing clears the period | **The finished period's report is lost, with no warning** | **FIXED** 2026-12-19, after the architect's decision: see "QF-12 fixed" below. Found open, as it needed a decision |

**Seen, not fixed:** in the gym comparison, an exercise done twice in a workout numbers its sets twice (cosmetic). The nutrition history chart has two vertical axes ([phase2/DESIGN_REVIEW.md](phase2/DESIGN_REVIEW.md)).

## QF-12 fixed (2026-12-19)

**Root cause.** Nothing was overwritten, deleted or moved to another program. "Continue as ongoing" relabelled the finished period `ONGOING`, and the report list and the report page both left that label out. The period and its workouts were still stored, but the report couldn't be opened.

**Fix** (no migration, no data rewritten):
- A period that has reached its end is now recorded `COMPLETED`, with its dates unchanged. The program stays active, with no end date.
- Only a running period is left out of the reports. A period hidden by the old version is readable again, and its stored row isn't changed.
- The panel says the report is kept, and where.

**Files:** `src/lib/program-run.ts`, `src/lib/server/program-runs.ts`, `src/app/api/program-runs/[id]/route.ts`, `src/app/(app)/workouts/page.tsx`, `src/components/workouts/program-run-panel.tsx`.

**Affected data:** none in either permanent account.

**Still true, by design:** a report is worked out from the records when it's opened; it isn't a saved copy. Its dates and planned workouts are fixed, and later workouts don't change it. Editing food, a weigh-in or the goal weight from inside the period does. A saved copy would need a migration.

## PICK-MAP-01: no body map where exercises are added (owner, 2026-12-19)

**Found by the owner.** The body map was only on the Exercises page. **Fixed in the shared picker:** a **Body muscles** button beside the count, closed at first. Choosing a muscle offers **See N exercises**, which goes back to the filtered list.

In every place an exercise is added or chosen: adding and swapping in a workout, a new or existing plan, adding and replacing in the program builder, plan import, and a gym's machine. `exercise-explorer-e2e` goes through each, and fails if a new place opens the picker without being added to the test.

Build `B_P9OZaks1po-WOrpZNYh`. Not owner-accepted.

## PICK-MAP-02: the body map was still missing for a person (reopened, 2026-12-19)

PICK-MAP-01 put the map in the shared picker, and was reported as complete. It wasn't:

| Cause | Fix |
|---|---|
| **Swap** (workout) and **Replace** (program builder) open on a short list of their own, with no map. It took a faint button under the list, then another | **All exercises** and **Body muscles** at the top of both; Body muscles opens on the body |
| In the picker, the map's button was a small pill beside the count | A full-width **Body muscles** row with an icon |
| An app left open on a phone kept its old version, and nothing said so | On reopening it offers **Update** when its version is gone. Profile shows the version running |

The list of places is `scripts/lib/exercise-entry-points.cjs`. A unit test fails when the code has a place that isn't in it, and `exercise-entry-points-e2e` fails when a listed place isn't walked. Build `2026-12-20-942abc54c1`. Not owner-accepted.

**Open, not from this change:** `test-target-guard.test.cjs` fails for `e2e-bug-hunt.cjs` (one request outside the guarded client). Two Exercise Explorer scripts had also been left out of that check's list; they're in it now.

**2026-12-20:** the `e2e-bug-hunt.cjs` request now goes through the guarded page (`feature/simple-text`). `data-inventory.test.ts` also failed, as `new-version.tsx` wasn't in the inventory; it is now.

## PROD-1: found while preparing production (2026-12-25)

| ID | Defect | Severity | State |
|---|---|---|---|
| PROD-B1 | If the text reader's thread crashed or hung, label and plan photos stopped working until the app restarted | Medium | Fixed (`ocr-worker.ts`), with tests |
| PROD-B2 | In the production container the app couldn't write its cache folder | Low | Fixed (`compose.production.yml`) |
| PROD-B3 | On Linux, arithmetic-coded JPEGs were accepted; on Windows they were refused | Low | Fixed (`validate.ts`), with a test |

None was reported by a person. FIXED / PENDING OWNER REVIEW.

## Found by the first CI run on `main` (2026-12-27)

| ID | Defect | Severity | State |
|---|---|---|---|
| CI-B1 | Plan images: "225 lbs" is often recognized as "225 Ibs" (capital I), so the printed weight was dropped. When every reading of the image had it wrong, nothing said so | Medium | Fixed (`workout-import/parse.ts`, image text only), with tests |

Windows didn't show it: with real Arial, all three readings misread it alike, and the test didn't check the weight. CI's font made the readings disagree, and the test failed. The test is kept and now checks the weights too. FIXED / PENDING OWNER REVIEW.

## Found on the phone preview (2026-12-31)

| ID | Defect | Severity | State |
|---|---|---|---|
| WO-B1 | With Nutrition off, opening a Nutrition address through HTTPS on this PC's own servers (127.0.0.1 behind Tailscale) gave "Internal Server Error" instead of "page not found" | Low | Fixed (`middleware.ts`), with tests |

No food data was shown, and nothing in the workout-only app links there. The production image listens on 0.0.0.0 and wasn't affected: its G1 check asks as HTTPS and got 404. The workout-only suite now asks that way too. FIXED / PENDING OWNER REVIEW.
