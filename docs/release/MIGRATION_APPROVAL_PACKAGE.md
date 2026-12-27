# Production migration approval package

Prepared 2026-12-25; updated 2026-12-26. **Nothing here approves a migration for production.** The disposable rehearsal (BH-O1) ran on this PC on 2026-12-26, and passed; DECISION_REGISTER, PROD-2, records how it was authorized. Approval 2, production, is still open.

## All 14 migrations, in the order they run

Every file's checksum was compared, read-only, with what `fitdb_test` recorded when it was applied: 14 of 14 match. The hash below is the one the approval list uses (line endings normalised).

| # | Migration | Approval | What it does | SHA-256 |
|---|---|---|---|---|
| 1–8 | `20261103155557_init` to `20261106150000_body_metrics` | **Approved** | The original schema | in `prisma/approved-migrations.json` |
| 9 | `20261108120000_feedback` (MIG-FB) | **Not approved** | 4 enums, table `Feedback` | `23a3268b9948508ef54fb73022815355323cd4db7eaea963f6b7dbe9699f4b5b` |
| 10 | `20261109120000_multi_gym` (MIG-GYM) | **Not approved** | Tables `GymLocation`, `GymEquipment`; 5 nullable columns; 4 indexes and 5 foreign keys on existing tables | `16e04fa8c38bcf3457ea1bfdb9ce66b0e23d1dd2aebae2b2e0738d9a572bbc5d` |
| 11 | `20261110120000_workout_programs` (MIG-PROG) | **Not approved** | Table `WorkoutProgram`; 2 nullable columns | `a60c205f9d86e66f2960388795b651d9e629923ccaf6d3f48e75540e15ec25ea` |
| 12 | `20261111120000_active_program` (MIG-ACTIVE) | **Not approved** | `Profile.activeProgramId`, nullable and unique | `047ef513a357233fa3d89c3dccb0bfd10411afac55cb433bb5016a55cd89bf8b` |
| 13 | `20261115120000_program_runs` (MIG-RUNS) | **Not approved; BH-O1** | Table `ProgramRun` | `a20af4724c65d7554b6b566e9094aab1846db040ed7cfc8a80035524219ec1c0` |
| 14 | `20261217120000_session_target_sets` (MIG-TARGET) | **Not approved; BH-O1** | `SessionExercise.targetSets`, nullable | `d6538f57466bcc8f98dba0ec399eac57f0601f90b488edf38b826db535448e78` |

Order matters: 12 and 13 refer to the table made in 11. The exact SQL is in `prisma/migrations/<name>/migration.sql`, and all six files were read in full for this review.

## Review of the first eight

All eight files were read in full on 2026-12-26.

- **No `DROP` of a table or column, and no `UPDATE`, `DELETE` or `INSERT`.** The only changes to existing columns remove `NOT NULL`.
- **5 and 6 only go forward.** They allow empty nutrition targets and profile fields. Once one is empty, `NOT NULL` can't come back without inventing a value.
- **5 adds two `CHECK` rules** to `NutritionTarget`. On an empty database they can't fail.
- **3, 4 and 5 are for food.** They must still run: later code and the schema expect them. They stay empty in the workout-only release.
- **Order matters:** 2 and 6 change `Profile`, from 1. 4 changes `Food` and 5 changes `NutritionTarget`, both from 3.

## Review of the six

| Question | Finding |
|---|---|
| Data loss | None. No `DROP`, no type change, no `UPDATE` or `DELETE`, no new required column on an existing table |
| Locks and downtime | On production's first deploy the database is empty, so none. On a database with rows, the new indexes and foreign keys in 10, 11 and 12 block writes while they're built and checked: brief at this app's size, but not free |
| Current code needs them | Yes, all six. The app can't run without them |
| Older code | Keeps working: additions only. That's what lets `deploy.sh` go back to the previous app without touching the database |
| Failure partway | Prisma records which migration failed. On the empty first deploy, remove the volume and start again. Later, restore the pre-deploy backup |
| Rollback | No down migrations. Restore the backup into a new database with `restore.sh`, then point the app at it |

Migration 13 stores each program period's plan as JSON, with a status held as text that the database doesn't restrict. The app validates it. Not a blocker.

## Rehearsal result (2026-12-26)

Through the real `deploy.sh`, on empty throwaway PostgreSQL 18 databases on this PC:

- With the committed list, the step refused, named the six and changed nothing.
- With a throwaway list, all 14 applied in order. Prisma recorded each once, with the files' own checksums, and running it again changed nothing.
- No difference from `schema.prisma`: 205 columns, 62 indexes, 193 constraints and 18 enums, all validated.
- The app's role can't change the schema, and the whole workout journey passed.

Evidence: `FitWorkoutFoodTracker-backups/diagnostics/recovery/2026-12-27T01-20-02-322Z`, on the PC only. `prisma/approved-migrations.json` is unchanged.

## Approval 1 on GitHub's machines (optional, not authorized)

BH-O1 covers this PC only. This would repeat the rehearsal on GitHub.

The rehearsal uses an empty database on a GitHub machine that's thrown away afterwards. It lacks migrations 13 and 14, so today it stops at the migrate step.

1. The protected environment exists (PRODUCTION_RUNBOOK.md, section 1).
2. `git apply --ignore-whitespace docs/release/bh-o1-rehearsal.patch`, commit and push. It adds the two reviewed hashes to the runner's own list only.
3. Actions, Staging rehearsal, Run workflow, then approve the waiting run.

**Effect:** no lasting database and no cost on a public repository. **Undo:** revert the commit.

## Approval 2: production

The rehearsal has passed. Add the six names above to `approved` in `prisma/approved-migrations.json`, and their hashes to `sha256`, in a commit of their own.

- The migrate step refuses if any file differs from its approved hash.
- That commit changes the rehearsal too: its first check expects the committed list to be refused, so it must be updated in the same commit.
- `scripts/migration-safety.test.cjs` lists the pending migrations, so it must be updated as well.
