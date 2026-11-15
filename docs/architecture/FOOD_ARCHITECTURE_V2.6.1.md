# Food Architecture V2.6.1

**Status:** the selected target design (owner directive, 2026-11-10). It is approved for implementation, **not for deployment**.

**What's here:**
- the design, mapped onto the existing Next.js, TypeScript, Prisma and PostgreSQL application;
- no microservices and no second database.

**Related documents:**
- what is built: `FOOD_V2.6.1_IMPLEMENTATION.md`;
- the database stage: `FOOD_V2.6.1_MIGRATION_PLAN.md`;
- the recognition engines: `RECOGNITION_ENGINE_EVALUATION_PLAN.md`.

## Flow

```
INPUT: manual search · barcode · label image · PDF · meal photograph
  ↓  INPUT VALIDATION           upload validation (images, PDFs); GTIN check digits (barcodes); query rules
  ↓  EXTRACTION / CANDIDATES    label reader, PDF text, meal model: untrusted suggestions only
  ↓  UNIFIED FOOD RESOLVER      src/lib/server/foods/resolver.ts → FoodCandidate[] (src/lib/food/candidate.ts)
  ↓  LOCAL INDEXED CATALOG ↔ USDA FoodData Central ↔ Open Food Facts   (local first; providers through the existing clients)
  ↓  NORMALIZATION + PROVENANCE + VALIDATION   per-source normalizers, sanitizePer100, trust (origin), freshness
  ↓  IMMUTABLE FOOD REVISION    fingerprint now (revision.ts); FoodRevision table after the migration
  ↓  VERSIONED NUTRITION PROFILES AND SERVINGS   nutrition-basis.ts now; NutritionProfile / RevisionServing after the migration
  ↓  USER REVIEW OF FOOD AND QUANTITY           the person picks the food, serving and quantity; nothing is chosen for them
  ↓  TRANSACTIONAL DIARY WRITE                  createEntry, bound to the revision seen (409 food_changed)
  ↓  FOOD ENTRY SNAPSHOT + DURABLE LOG RECEIPT  snapshot exists today; idempotent id now; LogReceipt after the migration
  ↓  DIARY / HISTORY / PROGRESS                 read only from snapshots, so history never changes
```

## Components and their rules

### 1. Input validation

- **Images and PDFs:** they keep the existing upload validation, which checks the content type, size and dimensions, and removes metadata.
- **Barcodes:** a retail code must pass its GS1 check digit (`src/lib/food/gtin.ts`).
  - A code that fails is never sent to a provider.
  - A person's own code for a custom food keeps the existing rule (6 to 14 digits, no check digit). It is only ever matched to that person's foods.

### 2. Extraction and candidate generation

- **The label reader, PDF text and the meal model produce suggestions, never food records:**
  - `candidateFromLabel` keeps only values two readings agreed on, each with its unit;
  - it never uses OCR text as a name;
  - `candidatesFromMealItem` gives names only, with no nutrition.
- **They're never loggable as they stand.** The person names, checks and saves a label as their own food, or searches for a meal suggestion and picks a record.
- **The readers are interchangeable** behind their interfaces (`LabelExtractor`, `MealIdentifier`). V2.6.1 doesn't change their accuracy.

### 3. The unified food resolver

- **One contract:** `FoodCandidate`, with identity, profile, servings, provenance, freshness, revision, missing fields and `loggable`.
- **One server module:**
  - `resolveBarcode` (behind `FOOD_RESOLVER_V2`);
  - `resolveSearch`;
  - `resolveLabel`;
  - `resolveMeal`.
- **Three properties are kept separate, because one doesn't imply another:**
  - **provider authenticity:** trust = the record came from the endpoint configured now;
  - **data freshness:** age against the cache's 30 days;
  - **nutritional completeness:** missing fields.

### 4. The local catalog

- **The local catalog is the existing `Food` table:**
  - the person's own foods;
  - cached USDA and Open Food Facts records.
- **The order of lookup:**
  - the local catalog first; a trusted, fresh record needs no provider call;
  - a stale record is refreshed;
  - during an outage, a trusted stale copy is offered only marked stale;
  - a record of untrusted origin, such as one written by a test stub or another endpoint, is never substituted.
- **The existing rate limits, circuit breaker and error mapping are reused unchanged.**

### 5. Immutable food revisions

- **A revision is identified by a fingerprint of the meaningful data:**
  - name, brand and basis;
  - nutrients, to 3 decimals;
  - servings, by label and amount.
- **Today:**
  - the cached row is still updated in place;
  - the fingerprint is part of every food the server returns;
  - a save bound to an older fingerprint is refused (409 `food_changed`), with the current food in the answer.
- **After the migration:**
  - a refresh that changes the fingerprint inserts a `FoodRevision`, with its profiles and servings;
  - earlier revisions are never updated;
  - each `FoodEntry` records the revision it was logged from.

### 6. Nutrition profiles

- **Bases:** per 100 g, per 100 ml and per serving (`src/lib/food/nutrition-basis.ts`).
- **What is kept:** the source's values and units.
- **When per serving converts to per 100:** only through the serving's own metric amount, in the same unit. Grams never become millilitres; that would need a density nobody gave.
- **Missing values** stay null, never 0.
- **Arithmetic and rounding:** the arithmetic is the app's existing `scaleNutrients`. Rounding is fixed: 3 decimals stored per 100, and 2 for entry totals.

### 7. Barcode resolution

- **Validation:** the check digit is validated server-side.
- **The UPC-A and EAN-13 forms of one product** are treated as the same code.
- **The local catalog is checked before the provider.**
- **Several different foods for one code are all returned, with `conflict: true`:**
  - the person's own food and the provider's;
  - or two provider rows that disagree.
- **None is chosen for the person.** The scanner shows a choice.

### 8. Durable logging

- **The existing idempotency is extended, not duplicated:**
  - the key-derived entry id makes a retry save once;
  - a reused key with other values is a 409 `idempotency_conflict`.
- **New today:**
  - **revision binding:** `expectedRevision` on create;
  - **optimistic edit versions:** `expectedVersion` on update, applied atomically with `updateMany … where updatedAt = read`, so a stale tab gets 409 `stale_edit`.
- **After the migration:**
  - a `LogReceipt` row, holding the key hash, a request fingerprint and the entry, written in the same transaction as the entry;
  - an explicit `editVersion` integer in place of `updatedAt`.
- **History:** historical snapshots are never rewritten. A change of meal or date keeps the stored nutrients exactly.

### 9. Image integration

- **Labels:** the label scan already shows "Couldn't read" for what wasn't read, and requires the person's confirmation before saving.
- **Meal photos:** they already offer names as choices, never pre-filled, and only a picked or typed name is searched.
- **Both** are adapted to the candidate contract by `resolveLabel` and `resolveMeal`, so a future reader plugs in behind the same interfaces.

## What V2.6.1 does not do

- **Not delivered by V2.6.1:**
  - better OCR or dish recognition: BUG-01 and MEAL-AI-03 remain unresolved;
  - a deployment;
  - an applied migration.
- **Needs separate approval:** a new extension (pg_trgm), a new dependency, or a model download.
