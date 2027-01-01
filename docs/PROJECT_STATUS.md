# Project status

**Canonical: the current state.** Last verified on 2026-11-09, by a documentation audit, against the code and git. Overview: [PROJECT_MASTER.md](PROJECT_MASTER.md). Every record: [DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md).

## Newest: production readiness, Steps 1–4 (2026-12-26)

**Verdict: NOT READY FOR PRODUCTION DEPLOYMENT.** The engineering gates that can run without a real server are done; what's left needs the owner, outside reviewers or purchases. Gates: [release/READINESS_REPORT.md](release/READINESS_REPORT.md). This section wins over everything below.

- **The first release is workout-only.** Food and Nutrition are off in every real deployment: pages and APIs answer 404, no provider is called, and no setting turns them on. The code, tables, records and tests stay, and development is unchanged.
- **GitHub:** both environments need the owner's approval and accept only `main`; `main` refuses force pushes and deletion; secret scanning and push protection are on.
- **Migrations:** all 14 ran through the real scripts on throwaway databases on this PC only (BH-O1; how it was authorized is in DECISION_REGISTER, PROD-2).
- **Recovery rehearsed** on the real schema, 44 of 44: total loss, restore on a new machine, cutover, fencing. It was on this PC, not on a real server.
- **Pushed 2026-12-27:** `f9be2cd` is on GitHub `main`. Its first CI run ([52068880440](https://github.com/aseelalmanahy/FitWorkoutFoodTracker/actions/runs/52068880440)) **failed** on one unit test, which showed a real defect in reading plan images (CI-B1 in [BUG_TRACKER.md](BUG_TRACKER.md)). The fix, `0e0913c`, passed CI ([52072657072](https://github.com/aseelalmanahy/FitWorkoutFoodTracker/actions/runs/52072657072)).
- **2026-12-31:** the owner expects Nutrition off in the copies they look at too, so localhost:3400 and the phone preview are started with `RELEASE_SCOPE=workout-only`. The error page this showed is fixed (WO-B1 in [BUG_TRACKER.md](BUG_TRACKER.md)).
- **2026-12-31, later:** the app is renamed ConsciousFitness (NAME-1), and CUT-1 to CUT-4 are fixed. Full regression at `ae66c05`: 3,562 unit tests, every suite but one, G1 18 of 18. Two faults in the tests themselves were fixed in `012a939`; the guard suite and the recovery rehearsal (52 of 52) then passed there. The app's code is the same in both.
- **Integration:** the owner authorized merging and pushing `main`, code only (PROD-D10). Hosting, a domain and production migrations are a separate, later phase.
- The six migrations are still **not approved for production**. Nothing is deployed. Owner acceptance: PENDING.

## Production readiness (2026-12-25), superseded by the section above

**Verdict: NOT READY FOR PRODUCTION DEPLOYMENT.** [release/READINESS_REPORT.md](release/READINESS_REPORT.md) has the gates, findings, tests and owner decisions. This section wins over everything below.

- **Code:** all approved work is on local `main`, including Phases 2 to 4 and TEXT-1, which older sections call uncommitted. `origin/main` is still `c2ac637`: **nothing has been pushed**, because GitHub has no protected environments yet.
- **Fixed:** photo reading recovers from a crash; database, container, backup, alert and access-log limits; one JPEG rule on every platform. No feature, schema, migration or approval change.
- **The 3410 preview** still serves `2026-12-20-942abc54c1`, without these fixes.
- **Not run:** a rehearsal with today's 14 migrations (BH-O1 isn't authorized).
- Nothing is deployed. Owner acceptance: PENDING.

## Phase 4, Stage 1: in the private preview for owner testing (2026-12-19)

The design is approved with modifications, for **Stage 1 only**: shared parts, the Exercises page and the exercise picker. **Engineering approved for private owner testing.** Port 3410 serves build `2026-12-20-942abc54c1` from `out/p4s1e`, uncommitted: don't move that folder. For going back: `B_P9OZaks1po-WOrpZNYh` in `out/p4s1d`, `1Pfq6H3m4gssXd8_VH8TD` in `out/p4s1c`, then `nB4npceafChitSfmhYr6Q` in `out/p3e5`. Tester sheet: [phase4/OWNER_TEST_STAGE1.md](phase4/OWNER_TEST_STAGE1.md). Comparison, trade-offs and tests: [phase4/STAGE1_REPORT.md](phase4/STAGE1_REPORT.md). Stage 2 isn't approved. Not owner-accepted.

**Stage 1 reopened and corrected (2026-12-19), in the preview as `2026-12-20-942abc54c1`:** the earlier claim that the body map was everywhere was wrong in practice. All 13 places are now walked in a browser; see [STAGE1_REPORT](phase4/STAGE1_REPORT.md). Owner acceptance: PENDING.

**Earlier correction:** the owner reported as a bug that the body map was missing where exercises are added. It's now in the exercise picker, so in every place that uses it.

## Phase 3, Exercise Explorer steps 1 and 2 (2026-12-19)

Worktree `claude/exciting-einstein-9e90f8`, uncommitted. No schema, migration or seed change. Not owner-accepted.

- **Steps 1 and 2 are conditionally approved:** the picker's filters, the Exercises page and the body map. Build `nB4npceafChitSfmhYr6Q` in `out/p3e5` was the preview until Phase 4, Stage 1 replaced it, and is kept for going back. Details: [phase2/BODY_MAP.md](phase2/BODY_MAP.md).
- **For going back:** step 1's build `k5RFBa0gvKFUMi2HmBfoh` in `out/p3s1`, and Phase 2's `5834w5_u6YsajWgGuOLOt` in `out/p2r1`.
- **Still needed:** a qualified review of the muscle mapping before any release (P2-D5), and a real iPhone with VoiceOver.

## Phase 2 (2026-12-19)

Worktree `claude/exciting-einstein-9e90f8`, uncommitted. **Principal Architect: ENGINEERING VERIFIED**, QF-1 to QF-12 accepted. Not owner-accepted.

- **In the app's code, in this worktree only:** fixes QF-1 to QF-12 ([BUG_TRACKER.md](BUG_TRACKER.md)), with no migration.
- **Its build,** `5834w5_u6YsajWgGuOLOt`, was in the private preview until step 1 replaced it. The one before, `z_Qy1oudbbeSR0we1jVDZ`, is untouched in `.next`.
- **Proposals, not features:** three design directions, an exercise catalogue with a shortlist of 15, a Muscle Explorer prototype with its plan, and a measurement model ([phase2/README.md](phase2/README.md)). No app page, database or migration was changed for them.
- **Open decisions:** P2-D5, P2-D9 and P2-D10 in [DECISION_REGISTER.md](DECISION_REGISTER.md).

## Earlier the same day: bug hunt BH-1219 (2026-12-19)

Worktree `claude/exciting-einstein-9e90f8`, uncommitted: the integrated build of `claude/cool-hermann-c74964` plus the fixes BH-1 to BH-16 in [BUG_TRACKER.md](BUG_TRACKER.md). No migration was added. Results: [QA_TEST_RESULTS.md](QA_TEST_RESULTS.md). **Verdict: ENGINEERING VERIFIED** (Principal Architect, 2026-12-19), on build `z_Qy1oudbbeSR0we1jVDZ`, which the private phone preview (port 3410) served until Phase 2 replaced it the same day. BH-O1 and BH-O4 are not authorized, BH-O2 is prepared but not pushed, and BH-O3 is deferred to product review: [DECISION_REGISTER.md](DECISION_REGISTER.md). Not committed, not deployed, not owner-accepted.

## Latest: CR-0036 (2026-12-16)

This is newer than the rest of this page, which was last audited on 2026-11-09, and wins where they differ.

- **Code:** one folder, `FitWorkoutFoodTracker`, on `main` at `c2ac637` (pushed), which has everything merged. The other folders are gone.
- **CR-0036:** conditionally approved by the owner for **private testing**, not final release acceptance. The fixes ([BUG_TRACKER.md](BUG_TRACKER.md)) are in the working tree, not committed.
- **CR36-6** (a finished workout could be changed through the API): fixed in the working tree ([BUG_TRACKER.md](BUG_TRACKER.md)).
- **Databases:** `fitdb_test` is the only one in use, with two permanent accounts, `me@fit.test` and `wife@fit.test`. `fitdb` is kept, unused. The demo account is retired.
- **Local app:** `npm run local`, http://localhost:3400. Phone: `scripts/qa-phone-preview.cjs` through Tailscale.
- **Open dependency advisory:** `tar` (high, kept for now, reviewed before any public release: CR36-D2 and D3 in [DECISION_REGISTER.md](DECISION_REGISTER.md)).
- Nothing is deployed, and nothing has final owner acceptance.

## Where the code is

| | Commit | Notes |
|---|---|---|
| `main` | `5434f90` (2026-11-06) | Ends at Phase 4.0.4. One pull request ever: #1 (Phase 1), merged. No issues are open. |
| **Release candidate** `feature/multi-gym-exercise-alternatives` | Application code at **`939800f`**: the walkthrough defect fixes ([RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) Part 12), IMG-01 (the plan-image import), then UI-01 and IM-02 (workout programs, the import review), UI-02 (Progress views), UI-03 to UI-08 (the active program, weekly schedule, management, nutrition dates), then the owner acceptance fixes UI-03, UI-05 and UI-09 (`25ef753`, `a842cc9`), and round 3: UI-06B, UI-05B, UI-05C, UI-10, GYM-01, UI-11, UI-12 (`939800f`, no migration): see [BUG_TRACKER.md](BUG_TRACKER.md). `bd86e47` adds migration MIG-PROG, `73ea754` adds MIG-ACTIVE | 150+ commits ahead of `main`. It contains every phase branch from 3.x to the cloud stack (verified with `git merge-base --is-ancestor`). The exceptions are `feature/ten-user-qa-fixtures` (3 unique commits: 10 QA accounts and a browser test) and `phase-2.5-review` (a review diff only) |
| Not merged to `main` | Phase 4.0.5, 4.1, 4.0.6, UX-01, release completion, beta capabilities, multi-gym, the deployment stack | Merging is a separate owner approval ([RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) Part 11.5 B6) |
| Deployed | **Nothing** | No server, domain, email account or cloud database exists |
| Owner accepted | **Nothing** | Many owner approvals are recorded ([DECISION_REGISTER.md](DECISION_REGISTER.md) §1); no owner acceptance of any delivered work is recorded |

## Release verdict

**READY FOR STAGING DEPLOYMENT, NOT READY for an invited beta** (the verdict at the top of [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md); Parts 11 and 12 have the evidence).

**What supports it:**
- The staging rehearsal: 108 of 108 checks passed in CI on a disposable Linux machine, from an empty database through HTTPS, the user journey, backup and restore, and an automatic rollback ([run 42648848569](https://github.com/aseelalmanahy/FitWorkoutFoodTracker/actions/runs/42648848569), `cb346ff`).
- At `cb346ff`: G1 17 of 17 on Linux; 56 of 56 guarded suites in three browsers; 2,325 unit tests; type check clean; `npm audit` 0.
- A hands-on walkthrough of the running app on 2026-11-09 (`d7d278d`, a throwaway database, live USDA and Open Food Facts, no paid AI): 11 of 11 user journeys passed; 49 of 67 features verified in the running UI, none failed; 9 new defects, two of them Medium (WT-01, WT-02). [APP_FEATURE_TEST_REPORT.md](APP_FEATURE_TEST_REPORT.md). All but WT-07 (not reproduced, monitored) are fixed at `cb346ff`.

## Blockers

**Staging** (all the owner's purchases or approvals; [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) 11.5 A):
1. A domain (a free temporary address can't reliably get a certificate).
2. A Hetzner account and a CX23 server in Nuremberg (nbg1). Hetzner's pages showed every plan as "currently unavailable" on 2026-11-09; if CX23 can't be created, CPX22 (€19.99/month) is the x86 fallback (RELEASE_ACCEPTANCE 12.3).
3. DNS records.
4. Approval of MIG-FB, MIG-GYM, MIG-PROG (workout programs) and MIG-ACTIVE (the active program), all additive, for the cloud databases.
5. A backup key pair: the owner keeps the private key and gives the public key.

**Invited beta** (11.5 B and Part 4):
- production (CX33, Object Storage);
- real email (Resend, plus a verified domain);
- the final privacy notice after legal review (NOTICE-B, R-01). Real registration stays closed until then, by design;
- real iPhone and Android testing (E1, R-13);
- owner acceptance of UX-01, GYM-ACCEPT and Phase 4 (U-04);
- the security sign-off;
- the merge to `main`;
- the clinical and legal items R-02, R-03, R-06 and R-12 ([DECISION_REGISTER.md](DECISION_REGISTER.md) §5).

## Environments (ENV-01, owner directive 2026-11-09)

Two permanent environments only. Temporary databases are for automated tests, never a third environment.

| Environment | Database | State |
|---|---|---|
| **LOWER**: development, testing, demonstrations | `fitdb_test`, on the owner's PC | **12 migrations** (MIG-PROG and MIG-ACTIVE applied 2026-11-09, each with the owner's approval, a fresh backup and every existing row unchanged against a fingerprint; latest backup `fitdb_test-pre-mig-active-apply-20261109T205108Z.dump`). Synthetic accounts plus the one demo account, `fitworkoutfoodtracker-demo@test.dev` |
| **PRODUCTION**: real users only | A separate cloud PostgreSQL, with its own credentials, backups and security | **Doesn't exist yet** (blockers above) |

- **One local application: http://localhost:3400**, started with `npm run local` from `FitWorkoutFoodTracker-programs` ([MANUAL_UI_TESTING_GUIDE.md](MANUAL_UI_TESTING_GUIDE.md)). It refuses a stale build, a migration mismatch or a missing demo account, and never migrates or seeds. Live USDA and Open Food Facts; paid AI off. Bound to 127.0.0.1 only (A1).
- **Retired, not deleted:** the servers on 3000–3003, 3401 and 3402 were stopped on 2026-11-09. Their folders stay, and so do these databases, which are no longer environments: `fitdb` (development, 4 migrations), `fitdb_review` (**real**: the owner's 3 review accounts, 8 migrations; MIG-FB, MIG-GYM, MIG-PROG and MIG-ACTIVE not applied). The throwaway test cluster (port 55434) holds the automated-test databases.
- **Network:** the firewall rules are closed (A2), and PostgreSQL listens on loopback only (A3).
- **Not set up:** private phone access. **Tailscale isn't installed** on the PC (checked 2026-11-09).

## Immediate next steps (in order)

1. **Owner:** buy the domain and the staging server, and approve the migrations for the cloud ([RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) 11.5 A1–A6).
2. **Claude, after step 1:** record the approval, re-run the staging rehearsal, publish the images, and give the exact server commands (A7–A8).
3. **Owner:** test on real phones against staging, then run the UX-01 and GYM-ACCEPT checklists (A9; [MANUAL_UI_TESTING_GUIDE.md](MANUAL_UI_TESTING_GUIDE.md)).
4. **Owner:** start the legal review of the draft notice (NOTICE-B), with the open decisions it needs ([DECISION_REGISTER.md](DECISION_REGISTER.md) §2).
5. **Claude, recommended:** add the unit tests and the type check to CI. Today **no workflow runs them**; they run only on the owner's PC ([DECISION_REGISTER.md](DECISION_REGISTER.md) TD-CI).

## Update 2026-11-10: Food Architecture V2.6.1

- **Selected target design:** Food Architecture V2.6.1 (owner directive). Approved for implementation, not for deployment.
- **Stage 1 and the schema-independent part of Stage 3 are built,** uncommitted on `feature/owner-fixes`, and pending independent code review: the unified resolver, candidates, nutrition profiles, GTIN validation, revision-bound saves and edit versions. Details: `docs/architecture/FOOD_V2.6.1_IMPLEMENTATION.md`.
- **Stage 2 (the migration) is designed only:** `docs/architecture/FOOD_V2.6.1_MIGRATION_PLAN.md`. The product review recommends postponing it until after the beta. Owner decision.
- **Recognition (BUG-01, MEAL-AI-03) is unchanged and unresolved.** Plan: `docs/architecture/RECOGNITION_ENGINE_EVALUATION_PLAN.md`. Any engine trial needs approval.
- **Release:** NOT READY.

## Update 2026-11-10: CR-0014, barcode and manual search

- **Scope:** barcode and manual search only, end to end to the diary. Label OCR, meal photos and PDF import deferred (code kept, hidden unless configured).
- **Fixed:** FOOD-261-5, CR14-1 to CR14-8, CR14-10 and CR14-11 (BUG_TRACKER); CR14-9 is hardening. Uncommitted on `feature/owner-fixes`, pending independent review.
- **Acceptance** (real Open Food Facts and USDA, flag on, isolated database, build `TfKP6iAW-9Abt0j6-3ryd`): 75 passed, 0 failed. Physical-phone camera: **BLOCKED** (no phone reachable).
- **Guarded suites** on the same build: 19 / 19 pass with the flag on for every app; 19 / 19 pass with it off.
- **Verdict reported:** BLOCKED. Not owner-accepted. `FOOD_RESOLVER_V2` remains off outside the isolated QA environment.

## Update 2026-11-10: CR-0015, database-first food lookup

- **Done:** CR15-1 to CR15-7 (BUG_TRACKER). Uncommitted, pending independent review.
- **Provider requests** over the same 33 measured scenarios: **32 → 17** with the flag on, **34 → 17** with it off. Lookups answered without a provider request: 40.0% → 70.0% (flag on), 36.0% → 70.0% (flag off).
- **Regression** on build `C80ENWt04t-f6gmC_mFSa`: 13 / 13 pass (food-v261 after its fixture fix) with the flag on; 13 / 13 pass (food-v261 after its fixture fix) with it off; unit 2,585 passed, 4 skipped, 0 failed; real browser 10 of 10 passed: stub-backed (environment, UI1–UI3, clean-up) and real providers (environment, RP1–RP3, clean-up).
- **Result reported:** PASS (CR-0015's database-first acceptance criteria). The release remains NOT READY: physical-phone camera BLOCKED (from CR-0014), owner acceptance pending.. The release is still **NOT READY**: physical-phone camera BLOCKED (CR-0014), owner acceptance pending.

## Update 2026-11-10: physical-iPhone preview prepared

- `scripts/qa-phone-preview.cjs`: the latest build on `fitdb_test_isolated`, port 3410, loopback only, for `tailscale serve` (never Funnel). A disposable, onboarded QA account was made (credentials in the git-ignored `qa-test-accounts.local.md`).
- HTTPS preflight through a local stand-in: 9/9, after fixing PHONE-1 (a signed-out redirect to `localhost`).
- **BLOCKED on the owner:** Tailscale isn't installed on this PC. Then the same checks run through the real name, then the owner's iPhone test (guide section "Physical iPhone").

## Update 2026-11-10: CR-0018, real iPhone feedback

- **Ice cream (P0):** the record (85 g = 90 kcal) differs from the package (87 g = 100 kcal). The app's arithmetic was right. A person can now make their own version from a record; 3 × 87 g logs exactly 300 kcal. No entry or record was changed.
- **Units and diary (P2):** US fluid ounces for ml foods; clearer diary rows.
- **Swipe (P3):** swipe-left Edit and Delete, with Delete confirmed.
- **Import (P4/P5):** three-column plans read by column; OCR fragments moved to closed technical details; manual entry.
- **Camera (P6):** the barcode camera is full screen.
- **Calorie calculator (P7):** postponed by product review; document only.
- **Preview sign-up:** the owner's private phone preview can open sign-up (owner's decision), hardened after an independent security review.
- **Verification:** final build `qvTfFhARpKinuCnKm24uO`; 17 / 17 guarded suites pass (flag off and on); 2,633 unit tests pass.
- **Result: BLOCKED** on owner acceptance (iPhone, the original plan, the pint's barcode). Uncommitted.

## Update 2026-11-10: CR-0018 reconciliation

- **Labne root cause: the provider.** The Open Food Facts record contradicts itself and flags itself; our normalization and UI were faithful.
- **New:**
  - "Nutrition incorrect?" on food details: a private corrected version, or a report;
  - only trustworthy values prefilled;
  - consistency warnings;
  - editing your own foods without changing your diary's history;
  - versions found by name and barcode, labelled, with nothing chosen silently.
- **Independently tested:** 4 bugs found and fixed.
- **Final build** `GhNqXkaflWbyfYOOA3zdu`: 20 / 20 guarded suites and 2,663 unit tests pass.
- **Label OCR is not fixed** (2 / 7).
- **BLOCKED** on owner acceptance. Uncommitted.

## Update 2026-11-11: CR-0020, consolidated architecture and feature review

- **One review** of Food V2.6.1, F-01–F-08, I-01–I-03, M-01–M-03, the calorie calculator and security, with a status and evidence for every requirement: `docs/qa-evidence/CR-0020/CONSOLIDATED_ARCHITECTURE_AND_FEATURE_REVIEW.md`.
- **No architectural compliance failure.** The temporary compatibility (correction link in `dataType`, `updatedAt` as the edit version, the idempotency key as the receipt) is documented and owed to the Food migration.
- **Fixed:**
  - **CR20-D1:** your own corrected version found by any form of its barcode (12 or 13 digits), with the flag off too.
  - **CR20-D2:** editing a food, a new serving size clears the old size's values.
  - **CR20-D3:** delete your own food in the app, confirmed; the diary keeps its entries.
- **Corrected:** label reading on the owner's photo is 6 of 7, 0 wrong, not "2 of 7". The photo sets are unchanged from CR-0012, and the reader is still the limit (owner's decision).
- **Verification:**
  - final build `w-55t2ybo1Z2NFPPKqXGM`;
  - 2,667 unit tests pass;
  - guarded suites: flag off 13 / 13, flag on 6 / 6;
  - protected data unchanged.
- **Result: BLOCKED** on owner acceptance (iPhone, the pint, the original plan), the label-reader decision and the pre-beta safeguards. Uncommitted.

## Update 2026-11-11: CR-0020 addendum (exercise search and manual fallback)

- **Product-reviewed, then approved by the owner as scoped:**
  - the exercise list is complete past 200;
  - one shared search for the picker and imports, understanding gym shorthand through reviewed aliases ("RDL", "DB Bench", "Lat Pull Down", "Seated Hamstring Curl");
  - an equipment filter;
  - the searchable picker in the import review;
  - **New program → Build the days here,** with no file, plus Add a day and reordering; a failed file offers "Enter the plan by hand".
- **A workout can be built and saved completely without any file.** Browser-tested in three engines; schedule untouched.
- **Library expansion:** a classification of 108 candidates (81 to add) awaits the owner's approval. Nothing has been added or seeded.
- **Hardening suite** no longer fails across midnight (test fix).
- **Build** `LlAoLl0NY3zF-FJy1_ny2` on the phone preview. Uncommitted. BLOCKED on owner acceptance.

## Update 2026-12-16: everything on `main`, one folder

- **`main` is the one maintained branch** (owner directive). It holds all application code, including CR-0030 (build my program) and the typed food search changes of 2026-11-16, which were uncommitted until now, and the last `fix/programs` commit.
- **Not merged:** `feature/ten-user-qa-fixtures` (the owner removed those 10 accounts on 2026-11-16) and `phase-2.5-review` (a review diff, no application code).
- **One working folder:** `FitWorkoutFoodTracker`. Earlier mentions of the `-programs`, `-review` and `-ux2` folders are history.
- **QA evidence stays on the owner's PC,** not in git: the repository is public. Links to `docs/qa-evidence/` don't resolve on GitHub.
- Merging isn't acceptance: nothing here is marked OWNER ACCEPTED, and nothing is deployed.

## Update 2026-12-17: whole-app bug hunt and fixes (QA-1217)

- 32 findings ([BUG_TRACKER.md](BUG_TRACKER.md), QA-1217). **31 fixed, 1 open:** QA17-9 needs a migration and the owner's approval.
- The fixes are **uncommitted** on `claude/strange-blackburn-636b7c`, from `c2ac637`. They overlap with the uncommitted CR-0036 work in the main folder, so the two have to be combined by hand.
- Not OWNER ACCEPTED, not deployed.

## Update 2026-12-17: QA-1217 final scope (decisions A to E)

- **QA17-9 fixed** with an approved migration on `fitdb_test` only (`20261217120000_session_target_sets`, one nullable column; backed up, verified, both permanent accounts unchanged). Not applied to `fitdb` or anywhere else.
- **Decisions A, B, E and the repeat-target rule** are in this worktree; **decision C** is in the combined QA-1217 + CR-0036 copy, saved as a patch in `FitWorkoutFoodTracker-backups`, as its code exists only in the uncommitted CR-0036 work. **D** is four backlog items.
- **Rollout:** the running previews (3400, 3410) run older code, which records no target sets until they're rebuilt. The main folder's `demo-server.cjs` refuses to restart against `fitdb_test` until the main folder has this migration.
- Uncommitted, not merged, not deployed, not OWNER ACCEPTED.
## Update 2026-12-18: Nutrition audit integrated with the final QA-1217 + CR-0036 build

- **Where:** worktree `claude/cool-hermann-c74964`, uncommitted, from `c2ac637`: the final combined patch (sha256 `88ce8410…a35a`, reproduced byte for byte) plus the 15 NUT-AUD fixes, merged by hand. Build ID `iF4qKGTX97POGLMn0Xlky`. The three source folders (main, `strange-blackburn`, `quizzical-ishizaka`) were only read.
- **Migration:** `20261217120000_session_target_sets` unchanged (same file, applied and finished on fitdb_test; the 14 folders match the applied list). Nothing migrated, reset or created.
- **Open findings:** O6 and O7 fixed; O7 was not a cross-user exposure. O1 to O5 recorded, all Low ([BUG_TRACKER.md](BUG_TRACKER.md), "Nutrition audit integration"). Test-path defect fixed in tests only.
- **Results:** type check clean; unit 3,353 passed, 0 failed, 26 skipped; guarded 61 run, 60 pass, 1 expected refusal (mig-04-refusals, 97 of 103: "prisma/ has uncommitted changes"). me@fit.test and wife@fit.test identical row for row before and after; 2 users; databases fitdb, fitdb_test, postgres.
- **Previews:** 3400 and 3410 still run older code; neither was restarted. Not committed, merged, pushed or deployed. Not OWNER ACCEPTED.
## Update 2026-12-18: phone preview on the integrated build

Per the architect's decision (DECISION_REGISTER NA-D7), the 3410 preview now serves the integrated QA-1217 + CR-0036 + Nutrition build, **`iF4qKGTX97POGLMn0Xlky`**, from worktree `claude/cool-hermann-c74964`, at https://<your-pc>.<your-tailnet>.ts.net (Tailscale Serve, tailnet only, no Funnel setting). Preflight: fitdb_test, 14 of 14 migrations applied, exactly the two permanent accounts, both with password hashes; nothing migrated, seeded or created. Two workouts were in progress (one per account) and still are. Both accounts are identical, row for row in 21 tables, before the restart and after it. localhost:3400 unchanged. Sign-up closed. Owner testing: MANUAL_UI_TESTING_GUIDE N.1 to N.10. **Private testing only, not OWNER ACCEPTED, nothing committed.**

## Update 2026-12-18: NUT-SCAN-3 label reading (benchmarks only)

- **PaddleOCR v4:** benchmarked and **not accepted** (DECISION_REGISTER NS3-D2). Tesseract stays the app's reader.
- **Position-aware parser:** prototyped in isolation and benchmarked on the 21-photo set and a 29-photo held-out set (NS3-D9; QA_TEST_RESULTS). On Tesseract it lowers coverage (held-out 23/162 against 29/162, 0 incorrect for both). **Recommendation: REJECT for adoption, awaiting the architect.**
- **Claude Vision benchmark:** a proposal only. No paid calls; no photos sent anywhere.
- **Status:** NUT-SCAN-3 stays OPEN. The app is not changed by any of this. `text-parse.ts` and `local-ocr.ts` are unchanged from c2ac637. Unit 3,388 passed, 0 failed, 17 skipped; type check clean.
- **Preview:** 3410 serves build `SMu6vYNRsCj8BSKWyA-Wd` (the conditionally accepted NUT-SCAN-1/2 camera fixes, NS3-D1), not `iF4qKGTX97POGLMn0Xlky` as above.
- Nothing is committed, merged, pushed or deployed, and nothing is OWNER ACCEPTED.

## Update 2026-12-18: page-by-page review, 11 small fixes

Every page reviewed at phone width; 11 defects fixed (BUG_TRACKER PR-1218-1 to 11, QA_TEST_RESULTS "Page-by-page review"). Tests pass, fitdb_test unchanged. The phone preview (port 3410, tailnet only) now serves build `IC_x7atlXJ6VG9czPDEVy`, replacing `SMu6vYNRsCj8BSKWyA-Wd`. Not committed; not owner accepted.
**PR-1218 (2026-12-18):** architect APPROVED WITH CONDITIONS for private owner testing; the final verification passed (QA_TEST_RESULTS, "PR-1218 final verification"). Owner acceptance pending.
**PR-1218 closed (2026-12-18):** ENGINEERING VERIFIED, not owner accepted (DECISION_REGISTER PR18-D1 to D4, O1). Preview build `IC_x7atlXJ6VG9czPDEVy` retained on the private Tailscale URL. UI audits and feature work are frozen. **Next milestone: owner testing with me@fit.test and wife@fit.test.**

## Update 2026-12-18: E2E-1218 inspection and test-data cleanup fix

**E2E-1218: CONDITIONAL PASS for continued owner testing** (DECISION_REGISTER E2E18-D1 to D4).
- E2E-1218-3 is fixed: `account-data` and `provider-malformed` now remove their own shared foods, the runner backstops killed runs, and a gate fails any run that grows the shared catalogue. Proven on success, a failing test and a forced kill (QA_TEST_RESULTS "E2E-1218-3 cleanup").
- The 108 historical synthetic rows are inventoried with a dry run in `docs/E2E_1218_3_CATALOGUE_DRY_RUN.md`; **not deleted**, pending the owner's approval.

Open gates:
- mig-04-refusals must be rerun after an owner-approved commit, in a clean worktree.
- safety-no-marker and db-guard-scoped stay NOT RUN (one test database).

The preview stays on `IC_x7atlXJ6VG9czPDEVy`. Nothing is committed.

## Update 2026-12-20: all work in one branch, and less text in the app

- **Integrated** (owner: "merge all the code and do the work from main in a new branch"): the uncommitted work of every working folder, taken from the newest one (`exciting-einstein`), which contains the others'. Branch `integration/all-work-20261220`. Screenshots and QA evidence stay on the owner's PC, as the repository is public.
- **TEXT-1** (owner: "simplify it, just a title, not much of text"): on `feature/simple-text`. Explanations, subtitles and repeated instructions are removed or cut to a few words on every screen. Almost only words: a few small display changes came with them, and no feature, API or data change. A check of `6cbd5ed` found a doubled sentence, a broken screen-reader link and some lost privacy, deletion and method wording. All are fixed on the same branch (TX-D4), with the architect's three lines restored and `demo-account-e2e` retired (TX-D5). **ENGINEERING APPROVED** at `a3c4f1a` (TX-D6); owner acceptance pending. Integrating it into `main` (a fast-forward), staging and pushing each wait for the owner's approval; the migration's approval package is ready (BH-O1). `main` is at `3703f8f` on the owner's PC (fast-forwarded, not pushed); its full regression wasn't clean (one unit timeout, A11Y-DP1, WK-RSC-1). The fixes are on `stabilize/rc-3703f8f`, uncommitted (TX-D7).
- Results: [QA_TEST_RESULTS.md](QA_TEST_RESULTS.md), "TEXT-1". Not OWNER ACCEPTED, not deployed.
- **`main` is fast-forwarded to `8a37f4f` on the owner's PC, not pushed.** The main folder's earlier uncommitted work is kept on `backup/main-folder-20261220`. `feature/simple-text` isn't merged. The running apps on 3400 and 3410 still serve older builds. The merged code adds a migration, `20261217120000_session_target_sets`; nothing was migrated in this work.
