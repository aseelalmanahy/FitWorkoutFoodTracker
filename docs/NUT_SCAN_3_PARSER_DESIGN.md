# NUT-SCAN-3: deterministic table parsing for nutrition labels (design)

**Status update (2026-12-18):** approved for an isolated prototype and benchmark only (DECISION_REGISTER NS3-D9). The prototype is `src/lib/server/labels/eval/positional-parse.proto.ts`; the app doesn't use it. Results are in QA_TEST_RESULTS, "NUT-SCAN-3: position-aware parser prototype benchmark". Recommendation: **REJECT for adoption**, awaiting the architect. The text below is the design as proposed.

**Original status: PROPOSED, for architectural and owner approval. Nothing here is implemented.** Prepared 2026-12-18 under the architect's NUT-SCAN-3 verdict (items 4 to 6). It changes no production code, parser, database or dependency. The Tesseract reader stays as it is.

Evidence: the NUT-SCAN-3 benchmark (`QA_TEST_RESULTS.md`, "NUT-SCAN-3"; ground truth `src/lib/server/labels/eval/label-groundtruth.json`; raw results and scorer in `C:\Users\Aseel\FitWorkoutFoodTracker-backups\nut-scan-3-20261218\`).

## 1. The problem, measured

On the 18 readable panels (129 verified values), the PaddleOCR v4 text contained 107 of the 129 printed numbers, yet the app's parser took 34. Every one of the 73 parse and layout misses was traced to the parser rule that declined it (the field's own recorded reason):

| Cause | Values | What the parser saw | Photos |
|---|---|---|---|
| **A. Column headings split over several lines** | 38 | "Pro / Pour" on one line and "100 g" on the next; "Per portion" above "(15g)"; "pour/ per/ pro / 100g" stacked; "POUR" on a different line from "100 ml │ 330 ml". The parser reads headings from one line only, so it found no column, or only one | Coca-Cola Zero, ketchup, Snack Poppé, Coke can, Nutella UK, Nutella FR (rotated), Marmite |
| **B. A non-nutrient column in the row** | 14 | "Fat 23g 6.8g 70g" (reference intakes), "Fat 31.8g 5.3g 85" (a %RI read as 85), "Glucides 6 57.5 8.6 为物" (the unit "g" read as 6, and glare). Three numbers for two columns, so the row is refused | Crackers, Lidl chocolate, Nutella FR |
| **C. The unit in its own column or in the row name** | 9 | "Protéines g │ 6.3 │ 0.9", "Energie kJ 2252 / kcal 539", "Fat (g)". The parser needs the unit glued to each number | Nutella FR, Nutella UK, Marmite |
| **D. Values not level with their names** | 9 | Marmite prints each value half a row above its name; a rotated Nutella photo interleaves lines ("0,9" alone, then "Glucides 57.3 56,7 8,5") | Marmite, Nutella FR (rotated), Snickers |
| **E. A row name not recognized** | 3 | "Matieresgrasses" (words glued, accent lost), "ns Fat 3.0g" (text from the next column on the left) | Nutella FR, oat drink |

The one wrong value PaddleOCR produced (Marmite carbohydrate 1.2 for 30) is cause D: a text line put the sugars figure on the carbohydrate row. The wrong serving size (Snickers 150 g for 50 g) was a recognition error that no check caught.

**Why the current design can't fix A to E.** The parser receives plain text: one string per line. Which column a number belongs to, which row a value sits on, and whether "100 g" is under "Pour" are questions about **position on the page**, and a line of text has already thrown positions away. More text rules can't recover them safely; each such rule so far ("BARE_HUNDRED", "perserving 50g") fixes one layout and risks another.

## 2. Principles (unchanged from the current parser, and binding on the new one)

1. **A value is reported only if it is printed, legible and placed without doubt.** Whenever its row, its column, its basis or its unit could be more than one thing, the field is `unreadable` (value null) with a reason. Missing stays null, never 0.
2. **Nothing is computed, converted, corrected or inferred.** No kJ→kcal conversion, no per-serving value derived from per-100 g, no digit repaired, no value from the product's identity. Arithmetic is used only to **remove** values that contradict each other, never to produce one.
3. **Every existing guard stays**, after the new association step: `distrustDoubledG` (a "g" read as 9), `distrustLostDecimal`, `holdZeroEnergy`, the split calorie figure, `printed_value_mismatch` (a value must be one of the numbers in its printed text), voting across readings, and the review screen's confirmation by the person.
4. **Engine-agnostic.** The input is words with positions, which Tesseract already returns (`blocks`, used today for plans and panel finding) and any future engine can return. The OCR engine itself is not part of this design.

## 3. Design

### 3.1 Input
`OcrWord { text, box: {x0, y0, x1, y1}, confidence }` for each word of one reading, in the levelled image's pixels (the reader already deskews). The current plain-text path remains for inputs without positions (the PDF reader), unchanged.

A word below a confidence threshold (to be set from the benchmark, not guessed) can still name a row or a heading, but **a number below it is never a value**: its field is `unreadable`, "not read clearly".

### 3.2 Rows
1. Words are grouped into **row bands** by vertical overlap: a word joins a band when at least 50% of its height overlaps the band's.
2. A band's **name** is its words left of the first number. A name that wraps ("Fibres alimentaires/Fiber/" then "Fibre alimentari/Voedingsvezel (g)") is one row when the continuation band holds no number, sits directly below, and starts at the same left edge (±1 character width).
3. Names are matched after normalization: accents removed, case folded, spaces and "/" removed for matching ("Matieresgrasses" = "matières grasses"). The existing dictionaries (`NUTRIENT_LINES`, `SUB_NUTRIENT`, the repair distances) are reused; added languages (Finnish, Polish, Danish, Swedish: seen on the Lindt photo) need the owner's agreement on the word lists.
4. Text whose left edge is outside the panel's name column (the "ns" in "ns Fat 3.0g") is not part of the name. The name column is the left edge shared by most nutrient names.

### 3.3 Columns and headings
1. The **heading region** is everything between the panel's title and the first nutrient row.
2. Heading words are grouped into **column stacks** by horizontal overlap, across all heading lines: "Pro / Pour" and "100 g" stacked in the same x-range form one heading, "Pro / Pour 100 g".
3. Each stack is classified with the existing heading vocabulary: `per_100g`, `per_100ml`, `per_serving` (with its printed amount, if any: "(15g)", "16.7g"), or `ignore` (%RI, %DV, %AR, NRV, "Reference intakes", "RI*"). A stack that matches nothing is `unknown`.
4. Column **bands** run from each stack's x-range; the boundary between two bands is the midpoint between them.
5. Two `per_serving` stacks, or a value column whose stack is `unknown`, mean the structure isn't known: as today, no value is taken from those columns.
6. A narrow column between the names and the first value column, whose cells are all unit words (g, kJ, kcal, mg), is a **unit column**.

### 3.4 Values: one cell, one value, or nothing
A number (with any unit glued to it) is a **cell**. A cell is placed only when all of these hold; otherwise every field it could belong to is `unreadable`:

| Rule | Ambiguous, so null | Fixes |
|---|---|---|
| **Row**: at least 60% of the cell's height overlaps exactly one row band, and at most 20% overlaps any other | Marmite's values half a row up: null, not 1.2 for 30 | D |
| **Column**: the cell's centre lies in one band, and at most 25% of its width crosses into another | A number straddling two columns | A, B |
| **One number per field**: a row-column pair holds one cell. Exception: energy, where one kJ and one kcal figure are expected | Two numbers in one cell | |
| **An `ignore` column's cells are never values** | "70g" reference intakes, "85" misread %RI | B |
| **Stray marks**: a cell outside every band, or a non-numeric glyph ("为物"), is ignored only if it isn't a number. A number outside every band makes its row unreadable | Glare, stray characters | B |

### 3.5 Units, in this order, or nothing
1. The unit glued to the number ("30.9g", "539kcal").
2. Otherwise the unit cell in the same row band of a **unit column** ("Protéines │ g │ 6.3 │ 0.9").
3. Otherwise a unit printed **in the row's name** ("Fat (g)", "Energy (kJ/kcal)") or in the column's heading ("Energie kJ/kcal" over two sub-rows).
4. Otherwise none: the field is `unreadable`, as today. **A unit is never assumed from the nutrient** (protein is not "probably grams").
5. Two different printed units for one cell (a glued "mg" in a "(g)" row) mean `unreadable`.

**Energy sub-rows**: "Energie │ kJ │ 2252 │ 336" with "│ kcal │ 539 │ 80" on the next band (no name of its own) is the energy row's kcal line. The kcal figure is taken when printed; a kJ figure alone is reported as kJ (unconverted), as today.

### 3.6 Serving size
1. From the per-serving heading's printed amount ("Per portion (15g)", "per 4 pieces 16.7g", "/50g"), or a printed "serving size" or "portion" line, as today.
2. **New cross-check, removal only.** When a per-100 and a per-serving column both have kcal read, the serving size the two imply (100 × kcal per serving ÷ kcal per 100) must agree with the printed serving within the rounding the label's figures allow (each figure ± half its last printed digit). If not, the serving size is `unreadable`: "doesn't agree with the label's two columns". On Snickers, 241 and 481 kcal imply 50.1 g, so 150 g would have been removed. The implied figure is never shown or used as a value.
3. The same check across each macro read in both columns. A per-serving value that disagrees with its per-100 partner beyond rounding makes **both** values `unreadable`: either could be the misread.

### 3.7 What is kept from today
The plain-text parser stays for inputs without positions, the multi-reading vote still decides agreement, the person still confirms every value on the review screen, and nothing is saved before that.

## 4. Expected effect (an estimate, to be measured, not a claim)

| Cause | Values | Expected with this design |
|---|---|---|
| A. split headings | 38 | Most recoverable: the headings are printed and positioned |
| B. extra columns | 14 | Most recoverable: reference-intake and % columns are `ignore` |
| C. unit column or unit in name | 9 | Recoverable where the unit is printed in the row |
| D. values not level | 9 | Mostly **null, by design** (Marmite); not a coverage gain, a safety gain |
| E. names | 3 | Partly |

The 22 values PaddleOCR never read are recognition limits, outside this design. With the approved engine (Tesseract), recognition missed 41 values, so its coverage will stay lower than PaddleOCR's text would allow. **The design's success is measured on Tesseract's own word boxes**; PaddleOCR's boxes may be used only as a diagnostic, since that engine is rejected.

## 5. Verification plan

1. **Held-out photos, ground truth first.** Before any code is written, a second set is verified by eye in the same way: about 30 photos drawn from `.cache/label-us` (47) and `.cache/label-us2` (91), mostly US-style panels, which this benchmark never used. It isn't looked at again while the parser is built. Its first run is the acceptance run.
2. **Unit fixtures** from positioned words: one per cause A to E, plus each "null when ambiguous" rule in 3.4 and 3.5 (Marmite's offset, a straddling cell, two numbers in one cell, conflicting units, an unknown heading, two per-serving headings), and the serving cross-check (Snickers).
3. **Existing regression**: every current parser and reader test (`text-parse`, `label-ocr-matrix`, `owner-label`, `plan-*`, `label-stages`, the guarded `label-scan` and `label-local` suites) passes unchanged, or any change is listed with its reason for the architect.
4. **The benchmark, rerun** on both sets with the same scorer: correct / verified, incorrect / returned, coverage per nutrient and serving size, and causes.
5. **Independent review** of the change and its results by a reviewer who didn't write it (the `security-review-agent` for the data-integrity rules, then the architect).

**Acceptance (the architect's criteria):** zero incorrect values and zero incorrect serving sizes returned as read, on both sets; materially better coverage than today's 6/129 with Tesseract; every ambiguous case null with a reason; no change to what is saved without the person's confirmation.

## 6. Out of scope
OCR engines and models; the Claude Vision reader (a separate proposal); the review screen's design; meal photos; the database.

## 7. Decisions needed
1. Approve this design for implementation, or change it.
2. The added row-name languages (Finnish, Polish, Danish, Swedish), if wanted.
3. The held-out set: about 30 photos from the two US folders, to be verified by eye before implementation starts.
4. Where the confidence threshold for numbers comes from: the benchmark's Tesseract word confidences, set before the held-out run.
