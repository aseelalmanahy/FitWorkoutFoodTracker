# MIG-TARGET approval package: `20261217120000_session_target_sets`

Prepared 2026-12-20, read only, at the Principal Architect's request (BH-O1). **Nothing here approves, applies or registers the migration.** That needs the owner's explicit permission.

## The migration

| | |
|---|---|
| File | `prisma/migrations/20261217120000_session_target_sets/migration.sql` (stored with LF endings) |
| SQL | `ALTER TABLE "SessionExercise" ADD COLUMN "targetSets" INTEGER;` (plus comments) |
| SHA-256 of the file | `d6538f57466bcc8f98dba0ec399eac57f0601f90b488edf38b826db535448e78`, the same in `8a37f4f` and `a3c4f1a`, and the checksum `fitdb_test` recorded when it was applied |
| First committed | `0743669` (in local `main`, not in remote `main`) |
| Fixes | QA17-9: editing a plan changed finished workouts. The workout now keeps its own target sets |

## Schema impact and compatibility

- One nullable column, no default, no index, no constraint. On PostgreSQL 11 and later this changes the catalogue only: no row is rewritten and the lock is brief.
- **Older code:** unaffected; Prisma names its columns, so the new one is ignored.
- **New code without the migration:** fails, as Prisma selects `targetSets`. So the migration must be applied before, or with, the code that uses it.
- **Null:** means not recorded and is never guessed. The app shows "Target not recorded" and leaves such an exercise out of "X of Y completed".
- **Backfill:** none in the migration. On `fitdb_test`, a separate step filled 8 rows from their own plan link (BUG_TRACKER, QA17-9). None is proposed for staging, where the data is synthetic.

## Evidence on `fitdb_test` (read-only query, 2026-12-20)

- Applied 2026-12-17 20:49:57 UTC, 1 step, not rolled back; 14 migrations applied in all, matching the 14 folders.
- The column is `integer`, nullable, with no default. 313 rows, 13 with a value.
- **Backup before applying:** `C:\Users\Aseel\FitWorkoutFoodTracker-backups\fitdb_test-pre-20261217120000_session_target_sets-20261217T204944329Z.dump`. 104,093 bytes, SHA-256 `b02d4abc7dac8655a7c96956202a4c05a354297112971c08af334d8ec2793269`. A PostgreSQL 18.6 custom-format dump, created 2026-12-17 15:49:44 local time, holding 22 tables' data, among them `SessionExercise` and `_prisma_migrations`. Its contents were listed (`pg_restore --list`), not restored.
- **Restore evidence:** this dump hasn't been restored. The restore path itself was shown on a disposable cluster (RELEASE_ACCEPTANCE, B2) with an earlier `fitdb_test` backup.

## Rollback

1. **Preferred:** restore the pre-migration backup, with the code from before `0743669`.
2. **Narrow (only with the owner's approval):** `ALTER TABLE "SessionExercise" DROP COLUMN "targetSets";`, delete its `_prisma_migrations` row, and go back to code that doesn't read the column. The recorded targets are lost.

## Proposed staging order (disposable rehearsal only)

1. Owner approval for the rehearsal, recorded in BH-O1, for **both** pending migrations it lacks: `20261115120000_program_runs` and this one.
2. Add both, with their reviewed hashes, to the rehearsal's runner-only list in `staging-rehearsal.yml`, beside the four already there. Never in the committed `prisma/approved-migrations.json` for this purpose.
3. The rehearsal proves the guarded migrate step still refuses the committed list (exit 4), then migrates its empty database, deploys, runs smoke and journey, backs up and restores.
4. Production (`approved-migrations.json`) stays a separate owner decision. Six migrations are still pending there (MIG-FB, MIG-GYM, MIG-PROG, MIG-ACTIVE, MIG-RUNS, MIG-TARGET).

## Safety controls that apply

- `scripts/migrate-approved.cjs`: refuses databases that keep data while any folder is unapproved or its hash differs.
- `scripts/migration-safety.test.cjs` (lists it as pending), `scripts/test-target-guard.test.cjs`, `scripts/test-db-guard.test.cjs`, and the `guard` suite.
- `scripts/table-fingerprint.cjs`: a whole-table fingerprint before and after.
- `scripts/restore-check.cjs`: a restore check.
- The rehearsal's own refusal step (exit 4 on the committed list), and the Git check that stops migrations while `prisma/` has uncommitted changes.
