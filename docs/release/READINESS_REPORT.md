# Production readiness report

2026-12-25. Release candidate: code at `31a3a69` (application code last changed in `c18603e`). Nothing was pushed, deployed, migrated or bought.

## Verdict: 3. NOT READY FOR PRODUCTION DEPLOYMENT

The code passes its tests. The launch gates below don't, and most need the owner, a lawyer or a clinician, not more code.

## Release gates

| Gate | State |
|---|---|
| All approved code on one branch, tested | **PASS** |
| Security review: no critical finding, no access across accounts | **PASS**; the owner's written sign-off (SIGNOFF) is open |
| Production image builds, starts, and refuses unsafe settings | **PASS**, locally in Docker |
| Unapproved migrations are refused | **PASS**: refused, with nothing applied |
| Six production migrations approved | **OPEN, owner** ([package](MIGRATION_APPROVAL_PACKAGE.md)) |
| Full rehearsal with today's 14 migrations | **NOT RUN**: BH-O1 isn't authorized. The last full one, 108 of 108, was on 2026-11-09 with fewer migrations |
| GitHub's protected environments | **OPEN, owner**: none exist, so nothing was pushed |
| Server, domain, email, offsite backups, alerts | **OPEN, owner**: not bought ([options](HOSTING_AND_DATABASE.md)) |
| Restore on the real server | **NOT RUN** |
| Privacy notice and terms final (NOTICE-B, R-01, R-06) | **OPEN, legal**. Until then no production account can exist |
| Clinical review, low-target warning, eating-concern help (R-02, R-03, R-12) | **OPEN, qualified reviewer** |
| Muscle mapping reviewed (P2-D5) | **OPEN, qualified reviewer** |
| Deleted accounts stay deleted after a restore (S-14) | **OPEN**: a manual step in the runbook; the automatic one isn't built |
| Real iPhone and Android, with an email arriving (R-13) | **NOT RUN** |
| Owner acceptance | **PENDING** |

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

## Tests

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

1. Create the two protected GitHub environments and the `main` rule ([runbook](PRODUCTION_RUNBOOK.md), section 1).
2. Approve the push of `main`.
3. Authorize BH-O1: the six migrations on a throwaway rehearsal database only.
4. Approve the six migrations for production, once the rehearsal passes.
5. Choose the hosting and buy it, with a domain and email.
6. Commission the legal, clinical and muscle-mapping reviews. **These take longest, so start them first.**
7. Decide S-14: build the automatic step, or accept the manual one for a small launch.
8. Test on real phones, then accept or reject the app.
