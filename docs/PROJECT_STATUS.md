# Project status

**Canonical: the current state.** Last verified on 2026-11-09, by a documentation audit, against the code and git. Overview: [PROJECT_MASTER.md](PROJECT_MASTER.md). Every record: [DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md).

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
