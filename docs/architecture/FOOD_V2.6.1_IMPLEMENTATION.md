# Food V2.6.1: implementation (Stages 1 and 3, schema-independent)

**2026-11-10, Claude Code.** On `feature/owner-fixes` (worktree `-ux2`), **uncommitted**. Nothing merged, deployed or migrated. Design: `FOOD_ARCHITECTURE_V2.6.1.md`. Database stage: `FOOD_V2.6.1_MIGRATION_PLAN.md`.

## Components

| # | Component | Files (new ✚ / changed ✎) | Tests | Existing behaviour preserved | Remaining gaps | Schema dependency | Approval needed |
|---|---|---|---|---|---|---|---|
| 1 | **GTIN validation**: GS1 check digit; UPC-A / EAN-13 equivalence; custom codes kept separate | ✚ `src/lib/food/gtin.ts`, ✚ `gtin.test.ts` | 9 unit (with UPC-E); scenario 8 in `food-v261` (API) | Custom foods keep "6 to 14 digits, no check digit", matched only to their owner. The legacy barcode route is unchanged when the flag is off | The stub provider's test barcodes have invalid check digits, so they must be moved to valid GTINs before the flag is turned on for the barcode e2e suites | None | Turning `FOOD_RESOLVER_V2` on outside tests |
| 2 | **Nutrition profiles**: per 100 g / per 100 ml / per serving; conversion only through a serving's own metric amount; missing stays null; refuses impossible profiles | ✚ `src/lib/food/nutrition-basis.ts`, ✚ `nutrition-basis.test.ts` | 6 unit (scenarios 3 and 15) | Uses the existing `scaleNutrients`, so it equals `entryNutrients` exactly (tested) | Per-serving-only foods can't be **stored or logged** yet: `Food` and `FoodEntry` have per-100 columns only | `NutritionProfile`, `FoodEntry.*PerServing` | The migration |
| 3 | **Candidate contract**: identity, profile, servings, provenance (trust), freshness, revision, missing fields, loggable; adapters for stored foods, label readings and meal suggestions | ✚ `src/lib/food/candidate.ts` | Through the resolver tests (scenarios 13 and 14) | Readings and photo suggestions stay untrusted and never loggable. No OCR text is used as a name | The search API doesn't return candidates yet (an adapter exists: `resolveSearch`) | None | — |
| 4 | **Revision fingerprint**: name, brand, basis, nutrients (3 dp), servings (by label); deterministic | ✚ `src/lib/server/foods/revision.ts`, ✚ `revision.test.ts`; ✎ `service.ts` (`FoodDto.revision`) | 4 unit; scenarios 1 and 2 (API) | `FoodDto` only gains a field | The cached row is still updated in place; previous revisions aren't kept | `FoodRevision`, `RevisionServing` | The migration |
| 5 | **Unified resolver**: local catalog first (trusted and fresh, no provider call); stale only marked and only in an outage; untrusted never substituted; conflicts returned, none chosen | ✚ `src/lib/server/foods/resolver.ts`, ✚ `resolver.test.ts` | 12 unit with injected providers (scenarios 8, 9, 10, 11, 13, 14; rounding isn't a conflict); scenarios 8 and 9 (API) | It reuses `resolveExternalFood`, `searchFoods` and the existing clients (rate limits, circuit breaker, errors unchanged) | Search and the readers are adapted, not yet routed through it. Name search of cached provider records isn't indexed (pg_trgm needs approval) | Partial barcode indexes (draft) | `FOOD_RESOLVER_V2` on; optionally pg_trgm |
| 6 | **Barcode route and scanner, behind `FOOD_RESOLVER_V2`** | ✎ `src/app/api/foods/barcode/[code]/route.ts`; ✎ `src/components/nutrition/barcode-scan.tsx` (a "choose" step) | `food-v261` (API) | The flag is off by default, so the old route is unchanged | The "choose" step hasn't been tested in a browser yet | None | Turning the flag on |
| 7 | **Revision-bound saves**: `expectedRevision` on create, giving 409 `food_changed` with the current food | ✎ `src/lib/validation.ts`, ✎ `src/lib/server/nutrition/entries.ts`, ✎ `src/components/nutrition/food-search.tsx` | Scenarios 1 and 2 (API) | Optional: a client that sends none keeps today's behaviour. Idempotent retries are answered before the check | After a 409, the dialog shows the message, but doesn't yet swap in the new values: the person reopens the food | Later, `FoodEntry.foodRevisionId` | — |
| 8 | **Optimistic edit versions**: `expectedVersion` (the entry's `updatedAt`) on update, atomic (`updateMany … where updatedAt`), giving 409 `stale_edit` with the current entry | ✎ `validation.ts`, ✎ `entries.ts` (`EntryDto.version`), ✎ `src/components/nutrition/meal-list.tsx` | Scenario 7 (API), including two racing edits: exactly one wins | Optional. An edit of only the meal or date still keeps the stored nutrients | `updatedAt` stands in for an explicit `editVersion` | `FoodEntry.editVersion` | The migration |
| 9 | **Durable logging**: the existing idempotency, extended, not duplicated | (unchanged: `idempotency.ts`, `entries.ts`) | Scenarios 4, 5 and 6 (API) | The key-derived id; 409 `idempotency_conflict` | No persistent receipt yet | `LogReceipt` | The migration |
| 10 | **Image integration** through the contract | `candidateFromLabel`, `candidatesFromMealItem`, `resolveLabel`, `resolveMeal` | Scenarios 13 and 14 (unit) | The label review ("Couldn't read") and meal no-steering are unchanged | The routes still return their own shapes, plus nothing new | None | A stronger reader: see the evaluation plan |

## Mandatory scenarios

| # | Scenario | Where tested | Result |
|---|---|---|---|
| 1 | A provider refresh changes a serving amount | `food-v261`: the serving's amount is changed as a refresh does it | **PASS** |
| 2 | Logging from an older revision | `food-v261`: 409 `food_changed`, then saved with the new revision | **PASS** |
| 3 | Per-serving-only nutrition | `nutrition-basis.test.ts` | **PASS** |
| 4 | Two users log the same provider food at once | `food-v261`: 6 concurrent saves, one cached food | **PASS** |
| 5 | The same save retried | `food-v261`: 3 concurrent tries give one entry | **PASS** |
| 6 | The same key with different values | `food-v261`: 409, the original unchanged | **PASS** |
| 7 | An older tab's conflicting edit | `food-v261`: 409 `stale_edit`; two racing edits, one wins | **PASS** |
| 8 | An invalid check digit | `gtin.test.ts`, `resolver.test.ts`, `food-v261` (400 `gtin_check_digit`) | **PASS** |
| 9 | Local and provider candidates disagree | `resolver.test.ts`, `food-v261`: conflict, none chosen, and another person isn't affected | **PASS** |
| 10 | A provider unavailable | `resolver.test.ts`: a trusted stale copy offered marked stale, not chosen | **PASS** |
| 11 | A stale or untrusted cache | `resolver.test.ts`: untrusted never substituted; stale refreshed when possible | **PASS** |
| 12 | A food deleted after logging | `food-v261`: the entry and its numbers intact | **PASS** |
| 13 | OCR incomplete or incorrect | `resolver.test.ts`: only agreed values; no name; misread text absent | **PASS** |
| 14 | The meal model suggests the wrong dish | `resolver.test.ts`: names only, no nutrition, never loggable | **PASS** |
| 15 | History unchanged | `food-v261` (day summary and history identical across a refresh); `nutrition-basis.test.ts` (arithmetic identical) | **PASS** |

## Test runs

On the final build `4skO6dVvK2PFhkQhWSJJq`, all code included:

| Run | Result |
|---|---|
| Type check | Clean |
| Unit suite | **2,563 passed, 4 skipped, 0 failed** (93 files) |
| New unit tests | gtin 9, nutrition-basis 6, food-change 3, revision 4, resolver 12 |
| Guarded suites (isolated database, stub providers) | **19 / 19 pass:** food-v261 9/9 (new), nutrition-api 80/80, e2e-nutrition, barcode, provider-protection 7/7, provider-malformed 4/4, provider-config, usda-missing-nutrients 4/4, hardening, meal, meal-unconfigured, label-scan, label-local, label-pdf, workout-import-api 20/20, workout-import, workout-sets 25/25, ux-e2e, e2e-smoke |
| Real browser (`127.0.0.1:3410`, `fitdb_test_isolated`, throwaway accounts deleted) | **V261-CHANGED-IN-PLACE PASS:** refused, current values in place, "…was 245 g, now 250 g", nothing saved, then saved once at 250 g.<br>**V261-STALE-EDIT PASS:** the "another tab or on another device" message; the newer edit kept.<br>(The first CHANGED attempt failed on my test script's label assumption, not the app) |

**Earlier failures in this round, and their causes:**
- `meal` failed once: its "only the usual fields" check didn't yet allow the new `expectedRevision`. The check was updated to allow exactly that field, and to verify it's a revision.

## Changes made after the product review (2026-11-10)

- **UPC-E codes** validate through their UPC-A expansion (`expandUpcE`).
- **Barcode conflicts:** rounding differences within max(1, 5%) aren't a conflict, and the person's own food is listed first.
- **The changed-food refusal reloads in place** and says what changed (`src/lib/food/food-change.ts`); a fresh Add is required.
- **Edits:**
  - an edit retried after its answer was lost succeeds when the entry already has those values;
  - the wording is "in another tab or on another device";
  - an edit that keeps the same serving keeps the grams it was logged with, so a refresh's amount never slips in.

**Not applied yet:**
- a binding to the chosen serving only;
- stale marking on the non-barcode paths;
- the same in-place reload for `serving_removed`;
- test fixtures with valid GTINs (needed before the flag is turned on).

## Not verified, and why

- **Schema-dependent behaviour:**
  - `FoodRevision`, per-serving profiles and `LogReceipt` aren't implemented or claimed. They need the migration.
- **`FOOD_RESOLVER_V2` in a real browser:**
  - The "choose" step and its 400 and 409 messages are API-tested only.
  - The barcode e2e suite uses stub codes with invalid check digits, so it was run with the flag **off**, which tests the legacy path.

## CR-0014 update (2026-11-10): the open items above, done

- **Valid GTIN fixtures:** done (FOOD-261-5). The barcode suites now pass with the flag **on** and **off**.
- **The "choose" step:** browser-tested with real Open Food Facts data, on desktop and phone (BC-CUSTOM-CONFLICT, M-CHOOSE, OUT-STALE).
- **Stale marking:** `FoodDto.stale` and `fetchedAt` on every food answer (search results opened, barcode, recent), with a dated warning in the UI.
- **`serving_removed`:** reloads in place, in the amount sheet and the edit dialog.
- **Binding to the chosen serving in edits:** an edit that changes the serving carries `expectedRevision` (409 `food_changed` if the food changed).
- **Resolver error mapping (CR14-1):** the provider's own error is answered as the legacy route answers it.
- **Search is not routed through the resolver** (decision CR14-D2): the existing path was verified against the providers.
- Results: `docs/qa-evidence/CR-0014/FOOD_ACCEPTANCE_MATRIX.md` (build `TfKP6iAW-9Abt0j6-3ryd`). Still no migration; still off by default.

## CR-0015 update (2026-11-10): database-first lookup

- One lookup for provider records (`lookupExternalFood` in `service.ts`), used by the barcode routes (flag on and off), opening a search result, and a barcode typed in the search box: PostgreSQL first (trusted, fresh, by any GTIN form), then a 15-minute negative cache, then one shared provider request, stored.
- Search: the person's own foods; the in-memory search cache (unchanged); the providers; saved records only when a provider can't be searched (`localFallback`).
- Measured: `docs/qa-evidence/CR-0015/CACHE_PERFORMANCE_REPORT.md` (build `C80ENWt04t-f6gmC_mFSa`). Still no migration; the flag still off outside isolated QA.
