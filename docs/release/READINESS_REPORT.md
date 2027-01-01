# Production readiness report

Updated 2026-12-26 for the workout-only release (Steps 1–4). Nothing is deployed or bought, and no lasting database was migrated. The findings and tests of 2026-12-25 are kept below.

## Verdict: 3. NOT READY FOR PRODUCTION DEPLOYMENT

The code, migrations and recovery pass everywhere they can be tried without a real server. The gates still open need the owner, purchases or outside reviewers, not more code.

## Release gates

| Gate | State |
|---|---|
| Workout-only release: food off on the server, not only hidden | **PASS** |
| Security review: no critical finding, no access across accounts | **PASS** (2026-12-25); the owner's written sign-off (SIGNOFF) is open |
| GitHub: protected environments, `main` rule, secret scanning | **PASS**, read back from GitHub |
| Unapproved migrations are refused | **PASS**: refused, naming the six, with nothing applied |
| All 14 migrations through the real scripts, on throwaway databases | **PASS** (BH-O1, this PC) |
| Total loss, restore, cutover and fencing on the real schema | **PASS**, 44 of 44, **rehearsed on this PC**, not on a real server |
| Staging rehearsal on GitHub's machines | **NOT RUN**: BH-O1 covers this PC only |
| Six production migrations approved | **OPEN, owner** ([package](MIGRATION_APPROVAL_PACKAGE.md)) |
| Server, domain, email, offsite backups, alerts | **OPEN, owner**: not bought ([options](HOSTING_AND_DATABASE.md)) |
| Cutover and backup script faults CUT-1 to CUT-4 ([register](../DECISION_REGISTER.md)) | **FIXED, not fully rehearsed**: proven without migrations; the full rehearsal with the changed scripts is still to run, before any deployment |
| Restore on the real server, from the real bucket | **NOT RUN** |
| Privacy notice and terms final (NOTICE-B, R-01, R-06) | **OPEN, legal**. Until then no production account can exist |
| Clinical review of what remains: workouts and weight (R-02) | **OPEN, qualified reviewer** |
| Low-target warning and eating-concern help (R-03, R-12) | **Deferred with nutrition, not resolved.** Needed before food is turned on |
| Muscle mapping reviewed (P2-D5) | **OPEN, qualified reviewer** |
| Deleted accounts stay deleted after a restore (S-14) | **OPEN**: a manual step in the runbook |
| Real iPhone and Android, with an email arriving (R-13) | **NOT RUN** |
| Owner acceptance | **PENDING** |

## The recovery rehearsal (2026-12-26, code at `c537ca9`)

`node scripts/recovery-rehearsal.cjs --authorization=BH-O1`: two throwaway machines and a separate offsite store, all in Docker on this PC, with the real `deploy.sh`, `backup.sh`, `restore.sh` and `cutover.sh`.

| Measured | Time |
|---|---|
| No server to serving again (RTO) | 164 s, of which the new machine took 136 s |
| Restore | 1 s |
| Cutover, with writes arriving | 16 s without service |
| Data lost (RPO) | What was written after the last backup: 6 s here, **up to 24 hours with the nightly backup** |

**Read these as "it works", not as a promise.** The database was tiny, the images were already on the PC, and there was no server to buy, no DNS and no real certificate. The target stays 4 hours.

The first run was 43 of 44. The failed check was a fault in the comparison, which sorted constraints by a number that a restore changes; the restored schema was right. The comparison now sorts by name and is as strict as before. Evidence: `FitWorkoutFoodTracker-backups/diagnostics/recovery/2026-12-27T01-20-02-322Z`, on the PC only.

## Findings

No Critical. Two High, both deliberate gates: registration is closed while the notice is a draft, and six migrations aren't approved.

| Finding | Severity | State |
|---|---|---|
| A stuck or crashed text reader blocked photo reading until a restart | Medium | Fixed; proven by ending a real reader mid-read |
| Offsite backup optional and unwatched; alerts optional | Medium | Fixed: production refuses to deploy without both |
| No time limits on database queries | Medium | Fixed |
| `tar` advisory (22 reports, High by its own score) | Low here | Used only by an installer step that's skipped, and removed from the image. `npm audit` still lists it (CR36-D2, D3) |
| The app couldn't write its cache folder in the container | Low | Fixed; found by running the image |
| Linux accepted a JPEG type the app means to refuse | Low | Fixed; found by the clean Linux run |
| Unused image-resizing address, open without sign-in | Low | Turned off |
| Food searches written to the access log | Low | Query strings removed |
| IPv6 visitors may share one sign-in limit | Low to Medium | **Open:** publish no AAAA record until checked on the server |
| Creating a plan or program twice by a double request; expired sessions never cleared; no per-person storage limit; a queued email lost on restart; provider answers without a size limit | Low | **Accepted for now**, recorded as debt |

## Tests of 2026-12-25

The results since are in [QA_TEST_RESULTS.md](../QA_TEST_RESULTS.md).

| Check | Result |
|---|---|
| Types and production build | **PASS**, on Windows and on a clean Linux clone |
| Unit tests, Windows (`c18603e`) | **PASS**: 3,496 passed, 0 failed, 27 skipped |
| Unit tests, clean Linux clone (`31a3a69`) | **PASS**: 3,493 passed, 0 failed, 30 skipped |
| Guarded suites, with browser, isolation, privacy and security checks (`c18603e`) | **PASS**: 68 of 68 |
| Migration safety and test-target guards | **PASS** |
| Both photo readers inside the final image, offline and without `tar` | **PASS** |
| Production image from a clean copy (`31a3a69`), started with HTTPS and a database | **PASS**: 14 of 14 smoke checks |
| Deployment behaviour in throwaway containers (at `324a09f`) | **PASS**: 5 of 5 unsafe settings refused, migrations refused, backup and restore of synthetic rows, alerts, clean stop |
| Staging rehearsal; G1 on GitHub | **NOT RUN**: they'd apply unapproved migrations |
| `safety-no-marker`, `db-guard-scoped` | **NOT RUN**: need a second test database that doesn't exist |
| 4 migration-snapshot suites | **NOT RUN**: on demand only, need old database copies |

**After the full run,** only three tests and a CI comment changed (`31a3a69`), so the 68 suites weren't repeated.

**Linux:** a clean copy first failed 6 unit tests. One was the JPEG fault above, now fixed. The others draw their pictures in Arial, which that machine lacks. With real Arial installed, all 3,496 pass on Linux. CI can't have Arial, so it uses a lookalike and skips three of these tests; they run on Windows. In the lookalike, some values came back empty, never wrong.

**Test database:** the two permanent accounts and every diary entry, workout, weight and plan are unchanged. The suites rewrote 17 made-up or test-supplied shared foods, recreating three of them; no diary entry uses any of the 17. This is normal for these suites, and a reason never to copy `fitdb_test` to production.

## Owner decisions, in order

1. Commission the legal, clinical and muscle-mapping reviews. **These take longest, so start them first.**
2. Approve the six migrations for production ([package](MIGRATION_APPROVAL_PACKAGE.md), approval 2).
3. Choose the hosting and buy it, with a domain and email.
4. Decide S-14: build the automatic step, or accept the manual one for a small launch.
5. After CI's first run, decide whether `main` should require it. Changes would then go through pull requests.
6. Repeat the recovery on the real server, then test on real phones.
7. Accept or reject the app.
