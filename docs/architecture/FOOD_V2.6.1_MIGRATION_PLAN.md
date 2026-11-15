# Food V2.6.1: migration plan (Stage 2, prepared, NOT applied)

**Status:** designed and **not applied anywhere**.
- **Draft files:** `migration-draft/food_v2_6_1.sql.draft` and `migration-draft/schema.prisma.draft`.
- **Kept out of `prisma/migrations/` and `prisma/schema.prisma`,** so no `prisma migrate` or `prisma generate` can pick them up.
- **Not syntax-checked against a database,** even a disposable one, because that would be applying it.

**Needs the owner's explicit authorization for:**
- moving it into `prisma/migrations`;
- running it on any database: the isolated test cluster first, then `fitdb_test`, then anything else.

## 1. What it adds (all additive)

| Object | Purpose | Existing data |
|---|---|---|
| `NutritionBasis` enum | PER_100G / PER_100ML / PER_SERVING | — |
| `FoodRevision` | Immutable revisions of a food (number, fingerprint, name, brand, basis, origin, fetchedAt) | `Food` is unchanged; it remains the identity and the current values |
| `NutritionProfile` | Values per basis, bound to a revision; per-serving needs no metric equivalent; the source's values kept verbatim in `sourceValues` | — |
| `RevisionServing` | Servings bound to a revision | `FoodServing` is unchanged; it remains the current revision's servings for the legacy path |
| `LogReceipt` | One per deliberate save: key hash, request fingerprint, entry, revision; unique per user and key | The existing key-derived entry ids keep working |
| `FoodEntry` + `foodRevisionId`, `editVersion`, `nutritionBasis`, `*PerServing` | Which revision was logged; an integer edit version; snapshots for per-serving-only foods | All nullable or defaulted. **No existing row, id or value changes.** The per-100 snapshot stays authoritative for existing entries |
| Partial indexes on `Food(barcode)` and `Food(userId, barcode)` | The resolver's catalog lookups | Index builds only |

**No `Food`, `FoodServing` or `FoodEntry` id changes, and no historical entry is touched.**

## 2. Sequence: expand, backfill, switch, then contract much later

1. **Expand.** Apply the additive migration. *(owner approval)*
   - The application keeps running unchanged: every new column is nullable or defaulted.
   - The legacy code never reads the new tables.
2. **Backfill.** A script, idempotent and resumable, in batches of 500. *(owner approval, separately)*
   - For each `Food`, create revision 1 from its current row: fingerprint by `revisionOf()`, a profile per basis, its servings.
   - Existing `FoodEntry` rows keep `foodRevisionId = NULL`. Which revision they were logged from isn't recorded today, and is never guessed; their own snapshot remains authoritative.
3. **Switch writes, behind `FOOD_REVISIONS_V2=1`.**
   - `upsertExternalFood` inserts a new revision when the fingerprint changes.
   - `createEntry` records `foodRevisionId` and writes a `LogReceipt` in the same transaction.
   - `updateEntry` increments `editVersion` and compares it.
   - Reads still work for rows without revisions.
4. **Switch reads.** The resolver and the add dialog read the revision's profile and servings, including per-serving-only profiles.
5. **Contract, much later, if ever.** Nothing is dropped in V2.6.1. `FoodServing` and the `Food` value columns stay as the current-revision cache.

## 3. Compatibility

- **Old clients:**
  - They send no `expectedRevision` or `expectedVersion`, and keep today's behaviour.
  - Both fields are optional in the API now. After the migration, `expectedVersion` can also carry the integer `editVersion`.
- **Old rows:**
  - An entry with no revision is read from its snapshot, exactly as now.
  - A food with no revision yet is given revision 1 by the backfill. Until then, the fingerprint is computed from the row.
- **Legacy persistence:** stays the default until the owner approves the switch flags.

## 4. Rollback

| Point | Rollback |
|---|---|
| After step 1 (expand), before any flag | The draft's ROLLBACK section: drop the new indexes, columns, tables and the enum. **No existing data is affected,** as nothing reads or writes them |
| After step 2 (backfill) | The same. The backfilled revisions are derived data, rebuilt by re-running the backfill |
| After step 3 (writes) | First turn `FOOD_REVISIONS_V2` off, so writes return to the legacy path. New revisions and receipts can then be kept (harmless) or dropped. Entries keep their snapshots, so history is unchanged either way |
| Always | A verified backup before step 1, as for every migration. `restore-check.cjs` exists for this |

## 5. Verification, once authorized

**The first step:** apply to the guarded isolated cluster only (`fitdb_test_isolated`), then run:
- `prisma migrate status`;
- the guarded suites `nutrition-api`, `e2e-nutrition`, `food-v261`, `barcode`, `label-scan` and `meal`;
- a history-equality check:
  - every user's `/api/nutrition/history` and day summaries, before and after;
  - the result must be byte-identical (directive scenario 15).

**Then:** the demo database, `fitdb_test`, only with separate approval.

## 6. Approvals required

| Step | Approval |
|---|---|
| 1 | Move the draft into `prisma/migrations` and apply it to the isolated cluster |
| 2 | The backfill script on the isolated cluster |
| 3 | Any other database, including `fitdb_test` and the demo account's |
| 4 | The flags `FOOD_REVISIONS_V2` and `FOOD_RESOLVER_V2` on, outside tests |
| 5 | Optional: the `pg_trgm` extension, for catalog name search. This is a new database capability |
