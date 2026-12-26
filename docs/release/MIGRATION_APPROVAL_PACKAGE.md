# Production migration approval package

Prepared 2026-12-25 at `324a09f`. **Nothing here approves or applies a migration.** Two separate approvals are asked for: the disposable rehearsal (BH-O1), then production.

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

## Approval 1: the disposable rehearsal (BH-O1)

The rehearsal uses an empty database on a GitHub machine that's thrown away afterwards. It lacks migrations 13 and 14, so today it stops at the migrate step.

1. Create the protected environment first (PRODUCTION_RUNBOOK.md, section 1).
2. `git apply --ignore-whitespace docs/release/bh-o1-rehearsal.patch`, commit and push. It adds the two reviewed hashes to the runner's own list only.
3. Actions, Staging rehearsal, Run workflow, then approve the waiting run.

**Effect:** no lasting database and no cost on a public repository. **Undo:** revert the commit.

## Approval 2: production

Only after the rehearsal passes. Add the six names above to `approved` in `prisma/approved-migrations.json`, and their hashes to `sha256`, in a commit of their own.

- The migrate step refuses if any file differs from its approved hash.
- That commit changes the rehearsal too: its first check expects the committed list to be refused, so it must be updated in the same commit.
- `scripts/migration-safety.test.cjs` lists the pending migrations, so it must be updated as well.
