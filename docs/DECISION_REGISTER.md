# Decision and risk register

**Canonical: one place to see every decision, open question, rejection, deferral, risk, defect, debt item, blocker and external dependency.**
- Consolidated on 2026-11-09 from the sources named in each row.
- It doesn't replace them: they keep the reasoning and the full history.
- **An entry is an owner decision only where its source records the owner's own statement.** Everything else is a recommendation.

**Abbreviations used as sources:**

| Short | File |
|---|---|
| FD | [FEATURE_DECISIONS.md](FEATURE_DECISIONS.md) |
| PS | [PRODUCT_STRATEGY.md](PRODUCT_STRATEGY.md) |
| PD | [PHASE_4_0_DESIGN.md](PHASE_4_0_DESIGN.md) |
| TR | [PROJECT_COMPLETION_TRACKER.md](PROJECT_COMPLETION_TRACKER.md) |
| RA | [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md) |
| EP | [PHASE_4_EXECUTION_PLAN.md](PHASE_4_EXECUTION_PLAN.md) |
| BP | [BETA_PLAN.md](BETA_PLAN.md) |

Each is followed by a line number, as in `TR:487`.

**Two "Decision N" numbering schemes exist, and they collide.** This register always prefixes them:
- **PS-Qn** are PRODUCT_STRATEGY's twelve open product questions (PS:496–512).
- **PD-Dn** are PHASE_4_0_DESIGN's thirty design decisions (PD:665–694).

So "Decision 8" in FD:416 and EP means PD-D8 (link-first registration), not PS-Q8 (weight log versus current weight).

## 1. Approved owner decisions

| ID | Decision | Date | Source | Note |
|---|---|---|---|---|
| OD-01 | PD-D8: link-first registration with an invitation allowlist | 2026-11-06 | PD:672, FD:416 | Built in 4.0.4 |
| OD-02 | PD-D10: emailed recovery is required | 2026-11-06 | PD:674 | Built in 4.0.4; real email is still C1/C2 |
| OD-03 | PD-D11: onboarding separate from registration | 2026-11-06 | PD:675 | Built |
| OD-04 | Merges to `main` of 4.0.1b (`38c4a37`), 4.0.1c (`899e54c`), 4.0.2 (`b79331d`), 4.0.3 (`de4607f`) and 4.0.4 (`eaeff34`) | 2026-11-06 | TR:44, 57, 102, 130, 145 | `eaeff34` after an independent ChatGPT review |
| OD-05 | Migrations on `fitdb_test` only: MIG-01/02, MIG-03, MIG-04 | 2026-11-06/07 | TR:56, 152, 214 | |
| OD-06 | Phase 4.0.5 local development, with O1–O6 | 2026-11-06 | PHASE_4_0_5_PLAN.md:13–20 | |
| OD-07 | `integration/phase-4` as a written exception (4.0.5, 4.1 and 4.0.6 together) | 2026-11-07 | TR:243 | **Not** a merge to `main` (PHASE_4_MERGE_READINESS.md:19) |
| OD-08 | **UX-01** approved for implementation: food-search reliability, responsive layouts, the redesign, login and welcome, notes; no schema change. Slate & Mist chosen | 2026-11-07 | FD:389, TR:288 | Built; acceptance pending (UX-01U) |
| OD-09 | The owner's vision backlog is kept, "not approved". GPS and followers stay open future decisions, against the recommendation to reject them | 2026-11-07 | FD:391, TR:299–307 | See §2 and §4 |
| OD-10 | **Beta capabilities, phases 1–5** approved: PWA, camera barcode, plan import, package photo, in-app feedback (plus docs phases 6 and 8) | 2026-11-08 | BP:3, TR:438 | Built ahead of Phase 4.2. **Not recorded in FD or PS** (DOC-01) |
| OD-11 | **Multi-gym, machine contexts and exercise alternatives** approved | 2026-11-08 | TR:487 | Built. FD:208–210 still says POSTPONE (DOC-01) |
| OD-12 | A1 "Proceed with A1 only"; A2 and A3 run by the owner | 2026-11-08 | RA:112, 149, 185 | Complete |
| OD-13 | No further Windows changes. The unencrypted C: drive is an accepted local limitation, **not** approval for new unencrypted copies of real data. Starting Docker Desktop counted as the G1 approval | 2026-11-08 | RA:692–697 | |
| OD-14 | "B2, B1b and MIG-FB + MIG-GYM on fitdb_test approved; B2's transient copy accepted." | 2026-11-09 | RA:982 | Done (RA Part 10) |
| OD-15 | Production and staging are built in the cloud. Local A4 and `fitdb_review`'s migrations are **not** prerequisites for them | 2026-11-09 | RA:1124–1127 | |
| OD-16 | Tooling (agents, router, orchestrator) frozen unless application work needs a change | 2026-11-06 | TR:1032, EP:30 | |
| OD-17 | K-04: the provisional direction is that finished workouts can't be changed | 2026-11-07 | TR:236 | Provisional, and **not built** |

## 2. Open owner decisions

| ID | Question | Recommendation (not a decision) | Priority | Source | Blocks |
|---|---|---|---|---|---|
| PS-Q1 / PD-D1 | Minimum age | 18 (built), subject to legal review | P0 | PS:500, PD:665 | NOTICE-B |
| PS-Q2 | Countries for the beta and launch | — | P0 | PS:501 | legal review, residency |
| PS-Q3 / PD-D5 | Host, database, monthly ceiling | Hetzner, option A: CX23 for staging, CX33 for production | P0 | PS:502, RA 11.5 | staging |
| PS-Q4 / PD-D4 | Product name and domain | Working name FitWorkoutFoodTracker; FitBunny deferred | P0 for the domain | PS:503, TR:498 | domain, branding |
| PS-Q5 | Is this a business: free, paid or personal? | — | P2 | PS:504 | monetization |
| PS-Q6 | What "shared account" meant | Sharing one account rejected; multi-device works | P3 | PS:505, FD:278 | — |
| PS-Q7 | Is the trainer platform central? | Postpone (Initiative T) | P2 | PS:506 | Initiative T |
| PS-Q8 / J-06 | Weight log versus the profile's `currentWeightKg` | — | P1 | PS:507, TR:219 | — |
| PS-Q9 | AI acceptance thresholds | Agree them before Track A | P2 | PS:508 | Track A |
| PS-Q10 | Is paid AI wanted at all? | "Don't activate" is acceptable | P2 | PS:509 | Track A |
| PS-Q11 | Who owns exercise and safety content? | A qualified reviewer | P2 | PS:510 | exercise demonstrations |
| PS-Q12 | Project-wide secret deny rules | — | P3 | PS:511 | — |
| PD-D2, D3, D12–D14, D16–D18 | The remaining design decisions, among them PD-D12 (backup retention, 14 days proposed), PD-D14 (who may read production data) and PD-D16 (support contact) | see PD:665–694 | P0–P1 | TR:943 (D-03) | NOTICE-B, production |
| PD-D29 | Attempt limit | Deferred to legal advice | P1 | TR:944 (D-04) | — |
| J-04 | Is a goal required? | Built as optional | P2 | TR:217 | — |
| J-05 | Trend smoothing method and minimum evidence | Must not change silently | P2 | TR:218 | — |
| K-04 | Can a finished workout be changed? | Provisional: no (OD-17) | Low | TR:236, RA:87 | — |
| F1 | Accept the USDA "bread" ranking limit (RC-01) | Accept | P3 | TR:427 | — |
| G2 | Hosting, RPO 24 h, RTO 4 h, retention, encryption keys | as recommended in BETA_HOSTING.md | P0 | RA:604, 11.5 | staging and production |
| MIG-CLOUD | MIG-FB and MIG-GYM for the cloud databases. `approved-migrations.json` is shared, so this also allows `fitdb_review` if someone runs it | — | P0 | RA 11.5 A5 | staging |
| MIG-REVIEW | MIG-FB and MIG-GYM on `fitdb_review` | — | P2 (not a cloud prerequisite, OD-15) | RA Part 2 | review env |
| A4 | Local database role isolation | — | P3 (not a cloud prerequisite) | RA:234 | — |
| BUNNY | `BUNNY_AGENT_DESIGN.md`: untracked in the main worktree, **never read** by instruction | The owner says if it should be read | — | SESSION_HANDOFF.md:19, TR:1036 | — |
| BRAND | Final name, logo, icons. The icons are temporary | Settle the name first | P2 | FD:367–385, TR:570 | store listing, polish |
| ACCEPT | UX-01, GYM-ACCEPT, U-04 (Phase 4), E1 results, the security sign-off, NOTICE-B wording, the merge, deployment | — | P0 | RA Parts 2–4, 11.5 | invited beta |

## 3. Rejected proposals (recommendations to reject; not revived)

| ID | Proposal | Source | Status |
|---|---|---|---|
| RJ-01 | Personalized health or training advice | FD:126 | Rejected |
| RJ-02 | Trainer marketplace and payments ("for now") | FD:189 | Rejected for now |
| RJ-03 | AI equipment identification | FD:235 | Rejected |
| RJ-04 | Daily motivational quotes | FD:349–351 | Rejected; the owner may overrule (FD:365) |
| RJ-05 | Sharing one account between people | FD:278–282 | Rejected; multi-device works |
| RJ-06 | Calories invented by AI from a photo | CLAUDE.md principles; PHASE_3_DESIGN.md | Rejected by principle; the code never does it |
| RJ-07 | GPS routes; followers and photo sharing | TR:305–306 | Recommended REJECT, but **the owner kept them open** (OD-09). So: open, not rejected |

## 4. Deferred features (POSTPONE)

| ID | Feature | Priority | Reopens when | Source |
|---|---|---|---|---|
| DF-01 | Initiative T, the personal-trainer platform (T0–T5) | P3 | trainers commit to a pilot, or clients keep exporting for trainers | FD:147–151, PS:331–382 |
| DF-02 | Public trainer discovery; trainer photo | — | after T | FD:187–188 |
| DF-03 | Activity calorie estimates | P3 | user demand | FD:75–94 |
| DF-04 | Offline logging | P2 | after beta; idempotent sets exist | FD:504–520 |
| DF-05 | Track A, paid AI activation | P2 | PS-Q9, PS-Q10, a spending limit, the notice | FD:544–546, PS:303–313 |
| DF-06 | AI fitness assistant | P3 | — | FD:557–566 |
| DF-07 | Progress photos | P3 | storage, encryption, deletion including backups | FD:568–576 |
| DF-08 | Adaptive calorie targets | P2 | weight-log data; a suggestion the person accepts | FD:590–599 |
| DF-09 | History comparison additions | — | — | FD:635–637 |
| DF-10 | Exercise demonstrations (outbound links only) | P3 | a qualified reviewer (PS-Q11) | FD:750–767 |
| DF-11 | Native or store apps (no native rewrite) | P3 | after real-phone testing | FD:259–276 |
| DF-12 | Front-of-pack scan | — | **Partly superseded**: package-photo identification was built (OD-10) | FD:297–299 |
| DF-13 | Private equipment photos | P3 | — | FD:236 |
| DF-14 | General exercise education | P3 | — | FD:125 |
| DF-15 | Streamed export (EXP-02), to lift the 50,000-row limit | before the beta grows | an account nears the limit | RA:757 |

## 5. Release blockers

| ID | Blocker | Priority | Status | Source | Resolved when |
|---|---|---|---|---|---|
| BL-STG | Staging purchases and approvals (domain, CX23, DNS, MIG-CLOUD, backup key) | P0 | Open, owner | RA 11.5 A | staging deployed and smoke passes there |
| R-01 | Legal review | P0 | Open, blocked | TR:951 | dated advice answers Annex H7 |
| NOTICE-B / H-02 | Final privacy notice; registration stays closed until then | P0 | Open | RA:369, TR:209 | `noticeIsFinal()` true, with a dated review |
| H-03, H-04 | Retention deletion; re-acceptance after a change | P0, P1 | Open | TR:210–212 | legal answers |
| R-02 | Clinical review | P0 | Open | TR:952 | a written review, or a signed gap |
| R-03 | Low-target safeguard (800 kcal accepted without a warning) | P0 | Open | TR:953 | a reviewed threshold and source; none invented |
| R-06 | Retention rule | P0 | Open | TR:956 | the rule in the notice, and applied |
| R-12 | Eating-concern help resource | P0 | Open | TR:962 | reviewed and reachable |
| R-13 / E1 | Real iPhone and Android | P0 | Open | TR:963, RA 7.6 | a pass or fail per flow, on both phones |
| C1/C2, G-03, R-10 | Real email | P0 | Open, external | TR:153, RA:397 | a domain, Resend, G.1–G.6 in a real inbox |
| S-14 | A restore could bring deleted accounts back | P0 | Design only | TR:983 | the deletion ledger built, and a real restore test |
| R-08 | Production starts empty: untested on a real server | P0 | Rehearsed in CI only | TR:958, RA 11.3 | counts recorded on production |
| R-09 | Closed registration on a deployed server | P0 | Built; seen in CI only | TR:959 | observed on staging |
| G3–G7 | Staging, HTTPS on the domain, backups, monitoring, invited rollout | P0 | Prepared and rehearsed, not run | RA Part 2, 11.5 | each gate's checks on the real servers |
| SIGNOFF | Security sign-off | P0 | Open, owner | RA Part 4 | a dated written sign-off |
| MERGE | Merge to `main` | P0 | Open, owner | PHASE_4_MERGE_READINESS.md:19 | the owner's approval |

## 6. Security risks and limitations (accepted or open)

| ID | Risk | Severity | Status | Source | Next action |
|---|---|---|---|---|---|
| S-02, S-17, S-23 | Rate limits and throttles are in memory, per process, and reset on restart | Medium | Accepted for one instance | TR:971–998 | one instance only; revisit before scaling |
| S-04 | Age is declared, not verified | Medium | Accepted | TR | legal review |
| S-22 | No purge job for expired sessions | Low | Open | TR | add with retention (R-06) |
| S-26, S-28 | The draft-notice gate could be opened by misconfiguring a test server | Low | Open (limit) | TR | never expose a test server |
| S-27 | One check enforced in the browser only | Low | Open | TR | per the tracker row |
| SR-LOW-1 | Database TLS isn't authenticated (snakeoil certificate, `sslmode=require`) | Low | Accepted (internal network only) | RA 11.2 | a per-server certificate and `verify-full` |
| SR-LOW-2 | The deploy user is root-equivalent (docker group) | Low | Accepted | RA 11.2 | key-only SSH, from the owner's IP |
| SR-LOW-3 | Role passwords in the database container's environment | Low | Accepted | RA 11.2 | — |
| SR-LOW-4 | A restored copy lets `fit_app` write the migration history until the migrate step runs | Low | Accepted, documented | RA 11.2 | run the migrate step after a restore |
| OPS-1 | Anyone who can run the migrate image with another command can call Prisma | Info | Open | RA:88 | G3 access controls |
| OPS-2 | The remembered next-gym ID is cleared only on sign-out | Info | Open | RA:89 | — |
| I-1, I-2 | Look-alike names and invisible tag characters in names (per person only) | Info | Open | RA:83–84 | fixes listed in RA |
| SEC-ACL | The local backup folder: access fixed; the drive is unencrypted | Medium | Fixed; encryption accepted locally (OD-13) | RA:96 | none locally |
| AI-OFF | Paid AI exists in the code, but the production preflight refuses it | — | By design | `production-config.ts` | Track A |

## 7. Known defects

| ID | Defect | Severity | Status | Source | Next action |
|---|---|---|---|---|---|
| R1 | Saving and deleting the same plan at once can deadlock (ends as a 503, nothing changed) | Low | Open | RA:82 | lock the plan row before `deleteMany` |
| I-3 | A theoretical lock cycle (would end as a 503) | Info | Accepted | RA:85 | — |
| FM-1 | Food-photo de-duplication can hide a person's own identical food | Low | Open | RA:86 | optional follow-up |
| K-04 | A finished workout can be edited from a page left open | Low | Open; owner decision | RA:87 | decide (OD-17), then build |
| K-04 / CR36-6 | (2026-12-17) Decided by the Principal Architect, QA-1217 decision B: a finished workout can't be changed through the ordinary edit endpoints | Low | **Fixed**, uncommitted (QA-1217) | BUG_TRACKER QA-1217 final scope | owner acceptance |
| SNAP-D1 | History and period reports show the **current** goal weight, not the one at the time | Low | Backlog (QA-1217 decision D) | BUG_TRACKER QA-1217 final scope | design a snapshot; no migration yet |
| SNAP-D2 | Moving a plan to another program moves its past workouts in Progress → Training programs | Low | Backlog (QA-1217 decision D) | same | design |
| SNAP-D3 | Changing the profile's time zone moves past workouts and meals to other days in reports | Low | Backlog (QA-1217 decision D) | same | design |
| SNAP-D4 | Renaming a gym or machine renames it in past workouts | Low | Backlog (QA-1217 decision D) | same | design |
| K-06, K-07, K-08 | Theoretical deadlocks; pool size | P3, P3, P2 | Open | TR:238, 258–259 | set the pool size at deployment (`connection_limit=10` is in the template) |
| J-07 | A null byte in an ID gives a 500 | P3 | Open | TR:218 | — |
| RC-01 | USDA "bread" ranking | P3 | Open (F1) | TR:360 | owner accepts (F1) |
| RC-03 | On-server label reading fills few values (5 of 174 read, 0 wrong) | P2 | Open | TR:336, 361 | D0–D2 evaluation |
| RC-05 | The meal model names one dish | P3 | Open | TR:362 | — |
| WK-RSC-1 | WebKit logs Next.js RSC fallbacks in `demo-account-e2e` (retired 2026-12-20); seen again three times in WebKit in the TEXT-1 phone check, after leaving Workouts for Account | Low | **Closed (TX-D7): not an application defect.** A forced page load cancels Next.js prefetches in flight; WebKit logs them. 18 runs, no navigation failure; QA_TEST_RESULTS, stabilization | RA:1112–1115 | targeted investigation before beta (TX-D6) |
| A11Y-DP1 | The nutrition date picker's closed dialog names a title that's only made when it opens (`aria-labelledby` to a missing id). Found 2026-12-20; not from TEXT-1 | Low | Fixed on `stabilize/rc-3703f8f` (uncommitted); `ux-e2e` check added | QA_TEST_RESULTS, TEXT-1 | render the title while closed, or set the label only when open; needed before accessibility acceptance (TX-D6) |
| T-25, T-27 | One-off `e2e-smoke` failures, cause unknown | P1 | Open; T-27 accepted for integration only | TR:911, 914 | resolve or accept before the beta |
| RC-08 | Proxy connection failures in tests | P2 | Test-only, monitored | TR:365, RA:504 | keep monitoring |
| WT-01 | During a workout, the Add exercise search cleared itself (the picker reset on every re-render) | Medium | **Fixed** in `cb346ff`; e2e in 3 engines | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-02 | Large USDA records timed out (USDA ~8 s on a cold record; the limit was 8 s) | Medium | **Fixed** in `cb346ff`: a bounded 15 s limit for one record (searches keep 8 s), and only the nutrients used are requested; verified live | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-03 | The Progress list showed "0 sessions" for machine-only exercises | Low | **Fixed** in `cb346ff` | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-04 | A swapped-in exercise inherited the replaced exercise's target weight | Low | **Fixed** in `cb346ff` | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-05 | A raw USDA portion code shown as a serving name | Low | **Fixed** in `cb346ff` for records fetched from then on; old cached records in local databases keep theirs | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-06 | A late camera failure replaced a typed-barcode message | Low | **Fixed** in `cb346ff` | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-07 | A React hydration error (#418) once on the workout page | Low | **Not reproduced; monitored**. The clock hypothesis was tested and ruled out | [RA Part 12](RELEASE_ACCEPTANCE.md) | re-check if it recurs |
| WT-08 | Repeated controls or rows | Cosmetic | **Fixed** in `cb346ff` (Log out, Close, Recent PRs); a possibly duplicate package candidate is left | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| WT-09 | Unlabelled create-exercise selects; the muscle defaulted to Chest | Low | **Fixed** in `cb346ff` | [RA Part 12](RELEASE_ACCEPTANCE.md) | — |
| IMG-01 | A real plan image (399 px wide, three-day table) gave "No exercises with sets and repetitions were found": read at its own size (text ~7 px), and the parser couldn't split a table row's day, name and sets | **High** (found by the owner) | **Fixed** in `2411496` and `7fec302`: small images enlarged in one lossless pass; OCR rows split at column gaps; a row missing its reps re-read at 1600 px and filled only where both readings agree; a review step to add an unread line or split a day. Through the app: 3 days, 18 of 18 rows, all 3 x 8-12; 12 matched for certain, 6 offered with the right exercise first. Unit, real-recognizer, and browser tests in 3 engines; G1 and the rehearsal (108/108) passed | commits `2411496`, `7fec302` | owner to retest at the review URL |
| UI-01 | Imported days were saved as unrelated plans ("Program – Day"), mixed with individual plans, and scheduled whenever the file named a weekday | **High** (found by the owner) | **Fixed** in `bd86e47`: programs (MIG-PROG, additive), one program per import, scheduling only when ticked with the proposed days shown, a reorganized Workouts page, manual grouping for older plans. Not yet on `fitdb_test`: MIG-PROG needs the owner's approval there | [BUG_TRACKER.md](BUG_TRACKER.md) | owner review |
| IM-02 | A text import saved exercises not in the file | **High** (found by the owner) | **Fixed** in `bd86e47`: reproduced as the manual choice step (parsing and matching were right); added Skip, per-exercise status and a choices summary before Save; timed sets no longer read as reps. The demo account's three plans from that import are left as they are, for the owner | [BUG_TRACKER.md](BUG_TRACKER.md) | owner review |

**Closed defects, kept here for history:**
- EXP-01: a large export crashed the app (High). Fixed and verified on Linux.
- DEP-01: no built-in exercises on a fresh database (High).
- DEP-02: the CUDA download broke builds.
- DEP-03: a working rollback was reported as failed.
- SR-1..SR-4: the security review's four mediums.
- M-WK-1: a race in the meal suite (a test defect).
- QA-05: resolved by `d6f94f3`; B1b passed.
- A3-PS7, RC-06 (the image is now built), RC-07, RC-09, RC-10, RC-11, F-11 (`npm audit` 0).
- The seven review findings (RA Part 1).

All are in RA Parts 1, 8–11.

## 8. Technical debt

| ID | Debt | Priority | Source | Next action |
|---|---|---|---|---|
| TD-CI | **No CI workflow runs the unit tests, the type check or the guarded browser suites.** They run only on the owner's PC | P1 | `.github/workflows/` (g1, release-image, staging-rehearsal only) | add a test workflow with stubbed providers |
| TD-ESLINT | `npm run lint` is only `tsc --noEmit`; there's no ESLint | P3 | `package.json` | decide whether ESLint is wanted |
| TD-06 | README, ARCHITECTURE.md and PHASE_3_DESIGN.md were stale | P3 | TR | **Notes added 2026-11-09**, pointing to the canonical documents |
| TD-07 | PHASE_4_0_0A said "Not merged" | P3 | TR | **Corrected 2026-11-09** |
| TD-CALOR | `Profile.calorieTargetOverride` is unused | P3 | `schema.prisma` | drop it, with a separately approved migration |
| TD-EXPORT | The export is buffered, not streamed (EXP-02) | P2 | RA:757 | DF-15 |
| TD-RPE | `SetEntry.rpe` is stored but has no input | P3 | FEATURE_INVENTORY | product decision (effort ratings, roadmap) |
| B-07, C-08, J-08 | `fitdb` (development) lacks MIG-01..04 | P1 | TR:45, 58, 260 | apply with a backup, or keep development on `fitdb_test` |
| TD-01..TD-16, TOOL-01..04 | Further items as listed in the tracker | mostly P3 | TR:1004–1032 | per row |

## 9. External dependencies

| ID | Dependency | Used for | State |
|---|---|---|---|
| EXT-USDA | USDA FoodData Central (`FDC_API_KEY`, a free key) | generic food search | key not obtained for staging or production |
| EXT-OFF | Open Food Facts (`OFF_CONTACT`) | packaged foods, barcodes | contact address not set |
| EXT-RESEND | Resend (free tier) | sign-up and reset email | no account |
| EXT-HETZNER | Hetzner Cloud and Object Storage | staging and production | no account |
| EXT-DOMAIN | A registrar (~$12/year) | HTTPS, email | not bought |
| EXT-GHCR | GitHub container registry | release images | workflow ready, never run |
| EXT-LE | Let's Encrypt (through Caddy) | certificates | needs the domain |
| EXT-ANTHROPIC | Anthropic | optional label and meal reading (Track A) | refused in production |
| EXT-TAILSCALE | Tailscale | private phone access to local builds | **not installed** on the PC (2026-11-09) |
| EXT-HF / GITHUB-RELEASES | Hugging Face (meal model at build time); GitHub releases (onnxruntime, the CUDA download now skipped) | image build | the model is pinned and SHA-checked |

## 10. Documentation conflicts found (and how they were resolved)

| ID | Conflict | Resolution |
|---|---|---|
| DOC-01 | FD and PS say "nothing is approved", and FD lists multi-gym as POSTPONE, while the owner approved UX-01 (2026-11-07), the beta capabilities and multi-gym (2026-11-08) | This register records them (OD-08, OD-10, OD-11). A note at the top of FD and PS points here. The verdict text is kept as history |
| DOC-02 | Two "Decision N" schemes collide | Prefixes PS-Qn and PD-Dn (above) |
| DOC-03 | PS's roadmap (4.3 after the 4.2 beta) versus BP building PWA, barcode, plan import, package photos and swaps before the beta | ROADMAP.md records them as delivered ahead of plan; 4.3's remaining scope is re-listed |
| DOC-04 | Stale status lines: PHASE_4_0_0A "Not merged"; PHASE_3_DESIGN 3.6 "awaiting review"; PHASE_3_PRODUCTION_READINESS (`npm audit`, no deletion route); ARCHITECTURE.md (BMR/TDEE targets, phases planned, Postgres 16, no email); README (Phases 1–2 only); TR header; SESSION_HANDOFF (2026-11-07 snapshot) | A dated note at the top of each, pointing to the canonical document. The original text is kept |
| DOC-05 | RA header: "candidate at `8c520a0`" and "No migration has been applied to `fitdb_test`", against Part 10 | Header corrected to the current candidate; the migration line notes MIG-FB and MIG-GYM are applied to `fitdb_test` |
| DOC-06 | Memory figures in older documents (1.5 GB, two exports at once, 250,000 rows) | Current: a 2 GB container, the heap at 768 MB, 50,000 rows, one export at a time (RA Part 9). Older figures are kept as history |
| DOC-07 | QA-05, RC-08, T-14 statuses differ between TR and RA | RA Parts 10–11 are latest: QA-05 resolved, B1b passed, RC-08 test-only and monitored |
| DOC-08 | Branding: "Forge" mentioned in PS and FD | The app and emails say FitWorkoutFoodTracker (TR:498, verified in code); the final name is still PS-Q4 |

## Food Architecture V2.6.1 (owner directive, 2026-11-10)

| ID | Decision | Basis |
|---|---|---|
| ARCH-V261-1 | Food Architecture V2.6.1 is the selected target design. Approved for implementation, not for deployment | Owner directive "ARCHITECTURE DIRECTIVE — FOOD V2.6.1" (recorded verbatim in CHATGPT_REVIEW_HISTORY.md, review 8) |
| ARCH-V261-2 | Stage 1 (schema-independent code) is implemented. The unified resolver's barcode path is behind `FOOD_RESOLVER_V2`, off by default. Revision and edit-version bindings are optional API fields, so old clients keep today's behaviour | `docs/architecture/FOOD_V2.6.1_IMPLEMENTATION.md` |
| ARCH-V261-3 | The Stage 2 migration is designed and **not applied**. It's kept out of `prisma/` | `docs/architecture/FOOD_V2.6.1_MIGRATION_PLAN.md`; the owner's authorization is required |
| ARCH-V261-4 | Recognition engines (PaddleOCR, the paid reader): only an evaluation plan; nothing downloaded or sent | `docs/architecture/RECOGNITION_ENGINE_EVALUATION_PLAN.md` |

## CR-0014: barcode and manual search (owner directive, 2026-11-10)

| ID | Decision | Basis |
|---|---|---|
| CR14-D1 | This release has two food lookups: **barcode** and **manual search**. Label OCR, meal photos and PDF import are deferred, their code kept and hidden unless configured (they already were) | Owner directive CR-0014 (recorded verbatim in CHATGPT_REVIEW_HISTORY.md, review 9) |
| CR14-D2 | Manual search is **not** routed through the resolver. The existing path (search, open the record, save bound to its revision) was verified against USDA and Open Food Facts and is correct | CR-0014 Task 2; `FOOD_ACCEPTANCE_MATRIX.md` |
| CR14-D3 | `FOOD_RESOLVER_V2` stays **off by default**. It's on only on the isolated QA servers (3410/3411) and in the guarded runner with `GUARDED_FOOD_RESOLVER_V2=1`. Not on 3400, not in production. Turning it on anywhere else is the owner's decision | CR-0014 Task 1 |
| CR14-D4 | An edit that changes the serving is bound to the food's revision; older clients keep the logged-grams rule | CR14-3 |
| CR14-D5 | The timestamp edit protection is kept as it is; `editVersion` stays in the postponed migration | Review in BUG_TRACKER, CR-0014 |
| CR14-D6 | Still postponed: the FoodRevision, RevisionServing and LogReceipt migrations, per-serving persistence, pg_trgm, new OCR engines, AI models and commercial databases. No migration was run | CR-0014 Task 4 |
| CR14-D7 | The food screen leads with **Scan barcode**, then **Search food** | CR-0014 Task 6 |

## CR-0015: database-first food lookup (owner directive, 2026-11-10)

| ID | Decision | Basis |
|---|---|---|
| CR15-D1 | Barcodes: the person's own foods, then trusted fresh PostgreSQL records by any GTIN form, then a short-lived negative cache, then Open Food Facts. Several matching records are all offered; none is chosen | Owner directive CR-0015 (recorded verbatim in CHATGPT_REVIEW_HISTORY.md, review 10) |
| CR15-D2 | Text search: the person's own foods, the fresh search cache, then the providers. Saved records are **not** mixed into a provider's answer (a few saved matches aren't the catalog); they're offered, labelled, only when the provider can't be searched | CR-0015 ("do not assume a few local matches represent the entire catalog") |
| CR15-D3 | Caches stay in memory (search, 6 h / 1 h; negative, 15 min) and in PostgreSQL (records, 30 days). No Redis, no new table, no migration; a restart empties the memory caches | CR-0015 limits |
| CR15-D4 | One provider request per record or search at a time per process; a joiner never inherits another person's own rate limit | CR15-1, CR15-5 |
| CR15-D5 | `pg_trgm` stays postponed: the only unindexed query (the outage search) took 0.1 ms here and runs only during outages | `CACHE_PERFORMANCE_REPORT.md` |

## CR-0018: real iPhone feedback (owner directive, 2026-11-10)

| ID | Decision | Basis |
|---|---|---|
| CR18-D1 | A provider record that differs from the package is never corrected in place, and logged entries never change. The person makes their own version from it. Changing the serving size clears every value they haven't typed. The barcode resolver then offers both, choosing neither | CR-0018 P0/P1; product review MODIFY |
| CR18-D2 | Fluid ounces (US, 29.574 ml) only for foods measured in ml; ounces only for foods measured in g; never g↔ml | CR-0018 P2; product review |
| CR18-D3 | Timed exercises: repetitions are never filled in for a time. The "1 hold per set" button was removed. Duration support needs a migration and its own review | Product review MODIFY |
| CR18-D4 | Plan import reads side-by-side columns only when two or more columns each hold their own exercises; any other layout reads as before | CR-0018 P4 |
| CR18-D5 | **Supersedes the "never expose a test server" note on S-26/S-28 for one case only:** the owner's private phone preview may open sign-up (`qa-phone-preview.cjs --open-signup`). It requires: <br>• `fitdb_test_isolated` on loopback<br>• the three flags<br>• an HTTPS `*.ts.net` origin<br>• Funnel confirmed off at start and every 20 s<br><br>Links are printed only to an interactive terminal, otherwise as a file path. S-28's misconfiguration risk itself stays open | Owner's decision ("This is just my phone it is local I'm the only one using it, you can allow it"); independent security review: acceptable with changes, applied |
| CR18-D6 | Calorie calculator: POSTPONED (Decision 9 stays A) | Product review POSTPONE |
| CR18-D7 | A provider record is never changed by the app. A person's own version is a private CUSTOM food, linked to its record in `dataType` ("Correction:SOURCE:id"). The server writes the link only after finding a trusted record, and never drops it (where it came from). Debt: proper columns at the next Food migration | Reconciliation directive; product review MODIFY; independent test bug 4 |
| CR18-D8 | The consistency check is protein and fat against calories (carbs excluded), run only with all three present, worded "about N". Severe contradictions are flagged everywhere and need a tick to save; they're never refused | Product review MODIFY |
| CR18-D9 | Barcode choice: one rule (`decideAmong`, `ownFirst`) for both resolvers. Nothing is chosen when versions disagree | Product review MERGE; directive item 6 |
| CR18-D10 | Reporting goes through beta feedback, prefixed "Food data:". It holds no diary data and says it changes nothing | Product review MODIFY |

## CR-0020 (2026-11-10)

| ID | Decision | Basis |
|---|---|---|
| CR20-D1 | A person's own food is matched by every GTIN form of a valid retail code (as typed, UPC-A, EAN-13, GTIN-14), on the legacy route, the V2 resolver and in search. A code with no valid check digit (a store's own) matches only as typed | Directive F-04 ("found by name and barcode"); the V2 resolver's existing rule |
| CR20-D2 | Editing your own food, a changed serving size clears the values you haven't typed, says so, and restores them if the size is put back | Directive F-06; the same rule the product review set for corrected versions (CR-0018) |
| CR20-D3 | Deleting your own food is in its edit sheet, behind a confirmation; logged entries keep their snapshot. No new product review: it completes the reviewed custom-food scope (directive F-05; the API already existed). Seeded demo foods can't be deleted through the API | Directive F-05; BUG-02 |
| CR20-D4 | No further tuning of the on-device label reader in this round. It reproduces CR-0012's final results exactly, and the reader itself is the limiting stage. Next step, the owner's decision: an approved, measured PaddleOCR trial (a direct dependency and a model download) | CR-0012 §5; directive I-01 ("state the exact blocker and propose the smallest viable solution") |
| CR20-D5 | The protected demo account isn't extended in CR-0020: the directive forbids modifying it, and the new behaviour works on any account (steps G.1–G.3 in the manual guide) | Directive Phase 10; CLAUDE.md demo rule, recorded as a conflict |
| CR20-D6 | Exercise search and plan import share one matcher (`src/lib/exercise-search.ts`): normalization, a different spacing counts as the same name, abbreviations help search and rank suggestions only, and a reviewed alias table in code (`exercise-aliases.ts`). An `exact` alias (same equipment, same one- or two-side form, unique) chooses in import, which shows the plan's text; a `suggest` alias ("RDL", "Leg Raise", "Shoulder Press") only puts its exercises first. A test fails when an addition makes an exact alias ambiguous | Product review MODIFY; owner approved the reviewed scope |
| CR20-D7 | A program built by hand saves through the import path with `source: "hand"`, stored with origin "manual" (as grouped programs already are), so it isn't shown as "Imported". No database change | Owner's choice: "Label hand-built programs 'manual'" |
| CR20-D8 | The import editor gets "Add a day" (up to 14) and Move up / Move down; New program is a start screen; the grouping page moved to `/workouts/programs/new/group`, unchanged | Owner's choice: "An 'Add a day' button"; product review MODIFY |
| CR20-D9 | Implemented in the main session: the project's model-router guard lets specialist agents write only inside the main project folder, not the `-ux2` worktree | Owner's choice: "You, in this session" |

## CR-0036 (owner directive, 2026-12-16)

| ID | Decision | Basis |
|---|---|---|
| CR36-D1 | CR-0036 is **conditionally approved for private owner testing**. It isn't release acceptance, and nothing is committed, merged, pushed or deployed without the owner's approval | Owner |
| CR36-D2 | **`tar` 7.5.24 stays for now**, with its high-severity advisories open (S-TAR, below). No forced or unreviewed dependency upgrade | Owner |
| CR36-D3 | A separate `tar` 8 compatibility and security review is **required before a public release** | Owner |
| CR36-D4 | **Next data-integrity fix:** a finished workout can still be changed through the API (CR36-6 in [BUG_TRACKER.md](BUG_TRACKER.md)) | Owner |
| CR36-D5 | Shared foods aren't deleted without verifying who owns them. The two permanent accounts and their data stay unchanged | Owner |
| CR36-D6 | No further infrastructure work for now | Owner |
| CR36-D7 | `vite` updated from 8.3.5 to 8.3.7 only, for a critical advisory (CR36-7). CR36-6 stays the next priority, and isn't part of this patch | Owner, 2026-12-16 |

**S-TAR: the open `tar` vulnerability** (High; accepted for private testing only)
- **What:** `npm audit` lists 22 advisories for `tar` up to 8.0.1. The full fix is a new major version.
- **Where it comes from:** `@huggingface/transformers` → `onnxruntime-node` 1.21.0 → `tar` ^7.0.1. It's installed with the production packages, so `npm audit --omit=dev` lists it too.
- **Why the running app doesn't use it** (checked 2026-12-16): the only file in `node_modules`, outside `tar` itself, that loads it is `onnxruntime-node/script/install.js`, an install script that unpacks an optional GPU download. No file in `src`, `scripts` or `prisma` loads it, and none of the production build's file traces names it. The Dockerfile skips that download (`npm_config_onnxruntime_node_install_cuda=skip`), so no archive reaches it.
- **What would change this:** running that install script without the skip, or any new code that unpacks archives with `tar`.
- **The review must check:** whether `onnxruntime-node` works with `tar` 8 (it asks for 7) or a newer version of it does, the Linux image build, and label and meal photo reading.
## Nutrition audit integration (Principal Architect decision, 2026-12-18)

Build `iF4qKGTX97POGLMn0Xlky`, worktree `claude/cool-hermann-c74964` (QA-1217 + CR-0036 + Nutrition audit). Recorded from the architect's decision as relayed by the owner. Nothing below authorizes a commit, merge, push or deployment.

| ID | Decision | Basis |
|---|---|---|
| NA-D1 | **Approved with conditions for private owner testing.** Not owner acceptance; acceptance waits for the owner's testing on real devices | Architect |
| NA-D2 | **O7 accepted as Low, resolved:** not a cross-account defect. Synthetic demo foods stay out of normal listings; their records and diary entries stay, entries keep opening them by id; one account's foods are never shown to another | Architect |
| NA-D3 | **O2 accepted provisionally** as not a data-integrity defect. **Required later:** a focused concurrency regression (both orders, simultaneous requests, exactly one target row, accurate responses). Not needed for private testing | Architect |
| NA-D4 | **O3 is a Low date/state correctness defect, open,** not working as intended: after a change to an earlier time zone, Stop takes effect a day late. Fixed in a separate reviewed change that defines the time-zone semantics and keeps historical targets | Architect |
| NA-D5 | **Test-path fix accepted with conditions:** forks pool (now pinned in `vitest.config.ts`, and the setup refuses to run in a worker thread); fixtures from the current worktree; installed package assets found apart from source; production OCR untouched; passes from the root and another folder; assumption documented | Architect |
| NA-D6 | **mig-04-refusals' 6 refusals accepted temporarily** (uncommitted `prisma/`). The guarded result stays **60/61**, not 61/61. The guard isn't disabled, the clean state isn't faked, the migration and its checksum stay. **Before merge approval:** rerun mig-04-refusals from a clean worktree after owner-approved commits; it must pass. The two companion-database suites stay NOT RUN (one test database) | Architect |
| NA-D7 | **Restart the 3410 phone preview on this build** (preflight first; 3400 unchanged; no database change; private testing only) | Architect |
| NA-D8 | **Recommended, not authorized:** branch `feature/qa1217-cr0036-nutrition-integration` from `main` (`c2ac637`, checked first); commit 1 = application, migration, dependencies and tests; commit 2 = documentation and evidence; original worktrees unchanged; inspect staged files for secrets and local files; rerun the migration guard and regression on the commits; then a pull request and a separate owner approval to merge | Architect |
| NA-D9 | **Priorities.** P1: typed reps lost on a reload; imported weights dropped or rounded; account-deletion deadlock. P2: O1; Add food keeping yesterday's date after midnight; plan-save 409 and other confirmed save failures. P3: O3, O4, O5. Later: SNAP-D1 to D4, historical target snapshots. Before public release: `tar` (S-TAR), physical iPhone, hosting, email, privacy/legal and security readiness. No new features or redesigns | Architect |
## NUT-SCAN-3: label reading engine (Principal Architect verdicts, 2026-12-18)

| ID | Decision | Basis |
|---|---|---|
| NS3-D1 | NUT-SCAN-1 (camera at 1920x1080) and NUT-SCAN-2 (stable read ignores empty frames) **conditionally accepted**, pending physical iPhone testing | Architect |
| NS3-D2 | **PaddleOCR v4: evaluated, NOT accepted.** 34/129 verified values correct (Tesseract 6/129), but 1 incorrect nutrient value (Marmite carbohydrate 1.2 for 30) and 1 incorrect serving size (Snickers 150 g for 50 g) returned as read. No production integration | Architect; QA_TEST_RESULTS "NUT-SCAN-3" |
| NS3-D3 | **Tesseract stays unchanged** | Architect |
| NS3-D4 | The benchmark report, verified ground truth (`label-groundtruth.json`), benchmark code and raw results are kept (also in `FitWorkoutFoodTracker-backups\nut-scan-3-20261218\`) | Architect |
| NS3-D5 | **Approved for design only:** deterministic table parsing with unit columns and correct association of nutrients, units and bases; null whenever row or column association is ambiguous. Design: [NUT_SCAN_3_PARSER_DESIGN.md](NUT_SCAN_3_PARSER_DESIGN.md), **PROPOSED, not approved** | Architect |
| NS3-D6 | **Approved for proposal only:** a Claude Vision benchmark. Proposal: [NUT_SCAN_3_VISION_BENCHMARK_PROPOSAL.md](NUT_SCAN_3_VISION_BENCHMARK_PROPOSAL.md), **PROPOSED, not approved** | Architect |
| NS3-D7 | **Not authorized:** PaddleOCR integration; paid Anthropic calls; sending benchmark or user photos to an external AI service; more model downloads; production parser changes; database changes; commit, merge, push or deployment | Architect |
| NS3-D8 | **Acceptance of any replacement reader:** zero incorrectly accepted nutrient values and serving sizes on the benchmark, materially improved coverage, independent regression testing. Missing or uncertain values stay null; nutrition is never inferred from a food's identity or appearance | Architect |
| NS3-D9 | **Approved: an isolated prototype and benchmark of the position-aware parser** (no app integration; PaddleOCR not integrated; the Vision benchmark stays a proposal). Done: prototype, 23 rule fixtures, a 29-photo held-out set, independent review (all findings fixed), final uncached runs. **Recommendation to the architect: REJECT for adoption, not yet decided.** On Tesseract it lowers coverage (held-out 23/162 against 29/162; 0 incorrect for both); its gains appear only on PaddleOCR text (held-out 63/162 against 56/162, 1 strict-incorrect against 5). NUT-SCAN-3 stays OPEN | Architect (2026-12-18); evidence QA_TEST_RESULTS "NUT-SCAN-3: position-aware parser prototype benchmark" |

## PR-1218: page-by-page UI fixes (Principal Architect decisions, 2026-12-18)

| ID | Decision | Basis |
|---|---|---|
| PR18-D1 | **PR-1218 closed as ENGINEERING VERIFIED.** All 11 fixes (BUG_TRACKER PR-1218-1 to 11) are engineering approved. **Not OWNER ACCEPTED**: that needs the owner's own testing | Architect (2026-12-18); evidence QA_TEST_RESULTS "PR-1218 final verification" |
| PR18-D2 | Keep preview build `IC_x7atlXJ6VG9czPDEVy` on the existing private Tailscale URL (port 3410, tailnet only, Funnel off) | Architect (2026-12-18) |
| PR18-D3 | **Freeze:** no further UI audits and no feature development. Next milestone: owner testing with both permanent accounts (me@fit.test, wife@fit.test) | Architect (2026-12-18) |
| PR18-D4 | No commit, merge, push, deployment, migration or account-data change without the owner's explicit approval | Architect (2026-12-18) |
| PR18-O1 | **Observation, recorded only (no investigation):** during the picker check, Enter did not open the file chooser when pressed right after a Space test on the same input in one automated run. On a freshly loaded page Enter opens it, as on a plain unstyled input. Attributed to the test's order, not the app | Architect (2026-12-18) |
| PR18-D5 | **Freeze PR18-D3 lifted by the owner for one more full inspection:** the existing automated E2E and integration suites (guarded runner, temporary users in fitdb_test only, cleaned up), a view-only browser pass on flows they don't cover, and bug fixes only. Permanent accounts untouched; no commit, merge, push, deploy or migration | Owner (2026-12-18) |

## E2E-1218: full E2E inspection (Principal Architect decision, 2026-12-18)

| ID | Decision | Basis |
|---|---|---|
| E2E18-D1 | **CONDITIONAL PASS for continued owner testing.** Accepted: the E2E-1218-1 test correction, the migration guard's refusal while prisma/ changes are uncommitted (E2E-1218-2), the dark-mode inspection, both permanent accounts preserved, and no application change needed | Architect (2026-12-18) |
| E2E18-D2 | **E2E-1218-3 required:** fix the account-data and provider-malformed cleanup so each run removes only its own rows, on success, failure and interruption where feasible; add a regression proving the shared catalogue doesn't grow; inventory the existing synthetic rows and produce a dry-run cleanup report | Architect (2026-12-18) |
| E2E18-D3 | **Historical synthetic rows are not deleted yet.** Their removal needs separate owner approval. No reset, migration or recreation of fitdb_test; no new databases or permanent accounts | Architect (2026-12-18) |
| E2E18-G1 | Release gate: the E2E-1218-3 cleanup regression passes | Architect (2026-12-18) |
| E2E18-G2 | Release gate: mig-04-refusals is rerun after an owner-approved commit, in a clean worktree | Architect (2026-12-18) |
| E2E18-G3 | safety-no-marker and db-guard-scoped stay NOT RUN under the one-test-database restriction | Architect (2026-12-18) |
| E2E18-D4 | Keep preview `IC_x7atlXJ6VG9czPDEVy`. No commit, merge, push or deployment is authorized | Architect (2026-12-18) |

## BH-1219: bug hunt, open owner decisions (2026-12-19)

| ID | Question | Status |
|---|---|---|
| BH-O1 | Record approval of `20261115120000_program_runs` and `20261217120000_session_target_sets` for the disposable staging rehearsal | **NOT AUTHORIZED** (Principal Architect, 2026-12-19). Neither is in `prisma/approved-migrations.json`, nor in the rehearsal's own list A read-only approval package is in [MIG_TARGET_APPROVAL_PACKAGE.md](MIG_TARGET_APPROVAL_PACKAGE.md) (2026-12-20) |
| BH-O2 | Point the CI push triggers at `main` instead of the retired branch (starts public CI runs) | **PREPARED, NOT PUSHED** (2026-12-19): `staging-rehearsal.yml` and `g1-linux.yml` name `main`. `release-image.yml` runs by hand only and still also accepts the retired branch |
| BH-O3 | One meaning of "a PR" in Today, reports and the workout page | **DEFERRED** pending product review (Principal Architect, 2026-12-19). The proposal is below; behaviour unchanged |
| BH-O4 | Commit the integrated build with the BH-1219 fixes | **NOT AUTHORIZED** (2026-12-19): no commit, merge, push or deployment |

BH-1219 verdict (Principal Architect, 2026-12-19): BH-1 to BH-16 are **ENGINEERING VERIFIED**. Owner acceptance is pending. The testing policy set the same day is in [DEVELOPMENT_WORKFLOW.md](DEVELOPMENT_WORKFLOW.md).

### BH-O3: proposed meaning of a Personal Record (proposal only, nothing implemented)

**Today's behaviour.** Every screen finds records by the same rules (`computeRecords`). Only the counting differs:

| Place | What it counts | One exercise beats its heaviest weight, estimated 1RM and volume in one workout |
|---|---|---|
| Workout page, "PRs" and "You set N personal records" | Each record | 3 |
| Program report, "New PRs" | Each exercise in each workout that set any record | 1 |
| Today's goal card for a strength goal, "N new records" in the last 30 days | Each exercise in each workout that set any record | 1 |

**Proposed definition.** One personal record is one kind of best (heaviest weight, estimated 1RM, most reps at a weight, or volume) that one exercise strictly beats in one finished workout.

- The rules stay as they are: working sets only; the first time is a starting point, not a record; a tie isn't a record; a specific machine is compared only with itself.
- At most one record of each kind per exercise (and machine) per workout.
- Beating the same kind again in a later workout is another record.
- Every total counts records, so the example is 3 everywhere. Where the number of exercises is also useful, it's named separately, as in "3 records in 1 exercise".

**Effect if approved.** The report's and the goal card's totals go up for the same training. Nothing stored changes, and no migration is needed. **Alternative:** count exercises everywhere; the workout page would then say 1 while listing 3 records under it.

## Phase 2: decisions (2026-12-19)

From the review package in [phase2/](phase2/README.md). **Principal Architect's verdict: CONDITIONALLY APPROVED.** The research, the concepts and the Muscle Explorer prototype are accepted for further review. Production integration and exercise imports are **not** authorized.

| ID | Decided |
|---|---|
| P2-D1 | Yes, after checks. Done: the private preview serves `5834w5_u6YsajWgGuOLOt` |
| P2-D2 | Keep the report and the program's history, with no migration. Done (QF-12) |
| P2-D3 | Keep the current design for the beta. **Option C is the future phone direction, with Option B's charts**, in the same brand colours. No broad redesign now |
| P2-D4 | Text first, then the drawing: the five steps in [BODY_MAP.md](phase2/BODY_MAP.md). Results are never limited to 10–15. **Building isn't approved** |
| P2-D6 | 10–15 to be prepared: [EXERCISE_SHORTLIST.md](phase2/EXERCISE_SHORTLIST.md). **Adding them isn't approved** |
| P2-D7 | A measurement model to be proposed: [MEASUREMENT_MODEL.md](phase2/MEASUREMENT_MODEL.md). The 10 exercises stay apart. **No schema fields yet** |

**Still open:**

| ID | Question | Recommendation |
|---|---|---|
| P2-D5 | Who, qualified, reviews the muscle mapping and the 15 entries? (with PS-Q11) | Needed before anything below is released |
| P2-D8 | Build step 1 of the Muscle Explorer (search and text filters)? | Yes, once P2-D5 is settled |
| P2-D9 | Approve the 15 exercises? Seeding is a separate approval | Yes, after the qualified review |
| P2-D10 | Approve the measurement types, and the four questions in that proposal? | Yes, starting with time. The migration is a separate approval |
| P2-D11 | Do the small design fixes (step 1 of [DESIGN_REVIEW.md](phase2/DESIGN_REVIEW.md)) before the beta? | Yes: bigger buttons and one chart split in two, with the look unchanged |

### The questions as first asked

| ID | Question | Recommendation then |
|---|---|---|
| P2-D1 | Put fixes QF-1 to QF-11 in the private phone preview? | Yes |
| P2-D2 | QF-12: what should "Continue as ongoing" do with a finished period? | Keep its report: record it COMPLETED, keep the program running |
| P2-D3 | Design: keep the current one, A, B, C, or C with B's charts? | Keep the current one for the beta, with the small fixes of step 1; then C with B's charts |
| P2-D4 | Muscle filters as text first, or the drawing at once? | Text first |
| P2-D5 | Who, qualified, reviews the muscle mapping and any instructions? (with PS-Q11) | Nothing is shown as instructions until someone does |
| P2-D6 | Which of the 55 exercises to add? Seeding is a separate approval | 10 to 15 of the 22 in P1 |
| P2-D7 | Exercises measured in time, distance or with bands (9), and the scaption raise (1) | Keep waiting; CR-0020 postponed them |

## Phase 3: decisions (2026-12-19)

From the Principal Architect, after Phase 2 was marked **ENGINEERING VERIFIED**. These come after, and win over, the P2-D rows above.

| ID | Decided |
|---|---|
| P2-D8 | **Approved:** Exercise Explorer step 1, in the local integration worktree only. Built; stop there for review |
| P2-D9 | The 15 exercises stay in review. Not imported until a qualified reviewer has checked descriptions, muscles, equipment and safety |
| P2-D10 | Measurement types stay a proposal. No migration |
| P2-D11 | Small usability fixes are allowed. No broad redesign |
| — | Saved copies of past reports: backlog |
| — | The private preview keeps the Phase 2 build until its replacement is explicitly approved |

**Open:**

| ID | Question | Recommendation |
|---|---|---|
| P2-D5 | Who, qualified, reviews the muscle mapping and the 15 entries? | Needed before step 1 is released, as it already shows the mapping |
| P3-D1 | Accept step 1, and put it in the private preview? | Yes, for the owner to try on the phone |
| P3-D2 | Approve the body map (step 3 in [BODY_MAP.md](phase2/BODY_MAP.md))? | Yes, after P3-D1 |
| P3-D3 | A page for browsing exercises without adding one? The app has none | Decide after trying the map in the picker. It's a new page, so it needs a product review |

### Phase 3: second decision (2026-12-19)

From the Principal Architect. It answers P3-D1 to P3-D3 above.

| ID | Decided |
|---|---|
| P3-D1 | Step 1 **CONDITIONALLY APPROVED.** Private preview updated to build `k5RFBa0gvKFUMi2HmBfoh`, with the previous build kept |
| P3-D2 | The body map: **approved for development.** Built; stop for review |
| P3-D3 | A read-only Exercises page: **approved.** Built; stop for review |
| P2-D9 | Unchanged: no new exercises. Coverage gaps are recorded as they are |

**Open:**

| ID | Question | Recommendation |
|---|---|---|
| P3-D4 | Accept step 2, and put build `8zCTdCW8gTmZK6hIFkawh` in the private preview? | Yes |
| P2-D5 | Who, qualified, reviews the muscle mapping? | Still needed before any release |

### Phase 3: third decision (2026-12-19)

| ID | Decided |
|---|---|
| P3-D4 | Step 2 **CONDITIONALLY APPROVED** for private owner testing. Map closed at first on phones; a small aid for thin muscles; preview replaced with build `nB4npceafChitSfmhYr6Q` after targeted checks, with the previous build kept |
| P2-D5 | Still open: a qualified review is required before release |

Owner acceptance: pending.

## Phase 4: a simpler UI (2026-12-19)

The owner asked for the design; **building isn't approved**. Until P4-D1 is decided, P2-D3 and P2-D11 (no broad redesign) stand. Details: [DESIGN_PROPOSAL.md](phase4/DESIGN_PROPOSAL.md).

| ID | Open question | Recommendation |
|---|---|---|
| P4-D1 | Accept the direction, replacing P2-D3 for these stages? | Yes |
| P4-D2 | Start with stage 1 only? | Yes, then ask both testers |
| P4-D3 | Move Feedback into Profile on phones? | Yes, with the page remembered |
| P4-D4 | Shorter single-serving lines; a food's macros when it's opened? | Yes |
| P4-D5 | Keep equipment in view in the workout picker only? | Yes |

### Phase 4 decisions by the Principal Architect (2026-12-19)

**Design approved with modifications; Stage 1 only.** These replace the open questions above.

| ID | Decision |
|---|---|
| P4-D1 | Accepted, replacing P2-D3 for Stage 1 |
| P4-D2 | Stage 1 only. Stage 2 needs owner feedback and a separate approval |
| P4-D3 | Deferred: Feedback stays where it is during the beta |
| P4-D4 | Deferred to the Nutrition stage |
| P4-D5 | Accepted: equipment stays in view in the picker |
| P4-D6 | Approved: Stage 1 is in the private preview for owner testing. Stage 2 still isn't approved |

| ID | Decision |
|---|---|
| P4-D7 | **Owner, 2026-12-19:** the body map must be in every place an exercise is added; leaving one out is a bug |

| ID | Decision |
|---|---|
| P4-D8 | **Architect, 2026-12-19:** Stage 1 reopened. Coverage is shown by walking every place in a browser, not by shared imports |

### TEXT-1: less text (owner, 2026-12-20)

| ID | Decision |
|---|---|
| TX-D1 | **Owner:** "There is a lot of writing in the app, simplify it, just a title, not much of text", through the whole app |
| TX-D2 | **Applied as:** words only, with no layout change, so Phase 4's later stages stay unapproved. Its "never gets hidden" list, and the privacy, processing and legal wording, are meant to be kept. The first version (`6cbd5ed`) had dropped some of it; see TX-D4 |
| TX-D3 | **Owner:** merge all the uncommitted work, then do this on a new branch from `main` |
| TX-D4 | **Architect, 2026-12-20:** conditionally approved, if no important wording is lost. The check found two defects and some lost privacy, consequence and method wording. **Owner:** fix them on `feature/simple-text`, with no merge or push. Restored in short form; final architectural review is still open |
| TX-D5 | **Architect, 2026-12-20, on `5e9d9a4`:** conditionally approved; no merge or push. Restore three lines in its words; retire `demo-account-e2e` after moving what only it checked; no full regression for text corrections. Done on `feature/simple-text`, except that “Nothing is saved until you press Save.” is left off the guided builder and the New program page: there, “Create and add” saves a new exercise at once, so it wouldn't be true |
| TX-D6 | **Architect, 2026-12-20, on `a3c4f1a`: TEXT-1 ENGINEERING APPROVED.** Accepted: the shorter wording, the duplicate-sentence and screen-reader fixes, the three restored lines, leaving “Nothing is saved” off where it isn't true, the display-code clean-up and retiring `demo-account-e2e`. No more explanatory text unless needed for accuracy, accessibility or safety. A11Y-DP1 and WK-RSC-1 stay open and don't block TEXT-1. Owner acceptance PENDING; integration, staging and push need the owner's approval |
| TX-D7 | **Architect, 2026-12-20, on `3703f8f`: stabilization ENGINEERING APPROVED.** Approved: the body-figure test fix, the A11Y-DP1 fix and its `ux-e2e` check. WK-RSC-1 closed as a non-application defect, with a bounded wait in the browser harness. CI: an ordinary `ci.yml`, and the rehearsal and G1 by hand only (prepared separately). Commits, merges, CI changes and pushes each need the owner's approval; BH-O1 stays open |

## PROD-1: production readiness (owner directive, 2026-12-25)

| ID | Decision or question | State |
|---|---|---|
| PROD-D1 | Prepare production; no deployment, migration, purchase or acceptance | **Approved by the owner's directive** |
| PROD-D2 | Protected environments `staging-rehearsal` and `production-release`, and a rule for `main` | Open, owner. The push waits for it |
| PROD-D3 | Hosting: one Hetzner CX33 (about €16 a month) recommended | Open, owner |
| PROD-D4 | S-14: build the automatic step, or accept the manual one for a small launch | Open, owner |
| BH-O1 | The rehearsal's two missing migrations | Still **NOT AUTHORIZED**. A patch is ready in `release/bh-o1-rehearsal.patch`, not applied |

**Debt recorded:** no protection against a doubled create request for plans, programs and session exercises; expired sessions aren't cleared; no per-person storage limit; a queued email is lost on restart; provider answers have no size limit; sign-in limits live in memory, so one app container only; IPv6 addresses behind the proxy are unverified.

## PROD-2: Steps 1–4 (owner directive, 2026-12-26)

These replace the open states of PROD-D2 and BH-O1 above.

**How PROD-D7, PROD-D8, PROD-D9 and BH-O1 were answered:** in a question dialog in the Claude Code session. The Principal Architect then called that authorization NOT VERIFIED and work stopped. The owner's later written message (PROD-D10) allows the integration, G1 on its disposable database and the push. It expects the GitHub protections to stay, and doesn't say who chose the dialog answers.

| ID | Decision | State |
|---|---|---|
| PROD-D5 | The first production release is workout-only: Food and Nutrition are frozen and off, not deleted | **Owner's directive.** Built |
| PROD-D6 | Weight tracking stays in the workout-only release | Proposed by the product review; owner to confirm |
| PROD-D7 | GitHub: the two protected environments, the `main` rule, secret scanning and push protection | Answered yes in the dialog. Applied and read back; PROD-D10 expects them in place |
| BH-O1 | Run all 14 migrations, six of them unapproved, on throwaway databases **on this PC only** | Authorized in the dialog, and run before the stop. G1's disposable database is covered by PROD-D10. Not for GitHub's machines, `fitdb`, `fitdb_test` or production; the approval list is unchanged |
| PROD-D8 | Fast-forward `main` and push it, once the full regression passes on the final commit | Answered yes in the dialog. **Replaced by PROD-D10** |
| PROD-D9 | Delete the remote branch `feature/multi-gym-exercise-alternatives` after that push | Answered yes in the dialog, not done. **Replaced by PROD-D10: the branch is kept** |
| PROD-D10 | **Owner, 2026-12-26, in writing:** "This is explicit authorization to finish the code integration and GitHub push. It is NOT authorization to deploy production." | **Approved.** Not included: deployment, production migrations, purchases, public registration, OWNER ACCEPTED, or deleting the old branch |

**Deferred with nutrition, not resolved:** the low-target warning (R-03), eating-concern help (R-12) and the food part of the clinical review (R-02). They block turning food on. Food data already held or shared keeps every duty it had.

**Limits recorded:** administrators can bypass the environments' approval, and the owner is the only reviewer. Requiring the CI `check` job on `main` isn't set: it waits for CI's first run.

### Found by an independent review (2026-12-26): fix before any deployment

None affects the app or the push. They're in `deploy/`, which has never run on a real server.

**State of the fixes (2026-12-31, at the owner's request "Fix CUT-1 to CUT-4"):** proven without any migration: `cutover-script.test.cjs` 6 of 6 (the old script fails all six), and the rehearsal's no-migration mode 14 of 14 on a real PostgreSQL and bucket. **Not yet proven:** a complete cutover with the changed scripts on the real schema. The full rehearsal has checks for it, and applies the migrations to throwaway databases, so it needs the owner's yes. The script now removes its own images.

| ID | Defect | Severity | Fix |
|---|---|---|---|
| CUT-1 | `cutover.sh` accepts a database whose restore stopped partway. It could go live without some keys or unique rules | High | **Fixed 2026-12-31:** `restore.sh` marks a database as verified at the end, and `cutover.sh` requires the mark, or that the database was live before |
| CUT-2 | Changing the database name recreates the PostgreSQL container, and `deploy.sh` backs up without waiting for it. On a slow server the cutover can stop with the app down. No data is lost, and running it again finishes it | Medium | **Fixed 2026-12-31:** `deploy.sh` waits for the database to be healthy |
| CUT-3 | A damaged live database, or an unreachable bucket, stops the cutover meant to fix it. After a failed release the message also doesn't say that the new database may already hold new rows | Medium | **Fixed 2026-12-31:** `--skip-last-backup`, and messages that say what is running and what may be left behind |
| CUT-4 | After a cutover, local backups under the old name are never deleted, past the 14 days | Medium | **Fixed 2026-12-31:** the retention covers every database name |

The rehearsal also left its migrate image, with the throwaway approval list, in this PC's Docker. It was removed by hand; the script should do it.

## NAME-1: the app is called ConsciousFitness (owner, 2026-12-31)

| ID | Decision or question | State |
|---|---|---|
| NAME-D1 | The app's name is ConsciousFitness, "Conscious" under a home-screen icon | **Owner's decision.** Everything people see is changed: screens, titles, emails, the installed app, the export's file name |
| NAME-D2 | Rename the GitHub repository, the project folder, image names, server paths and the production database | Open, owner. Best done before the first deployment. The markers on the local databases and the export's format id stay |
| NAME-D3 | The domain | Open, owner. consciousfitness.com has belonged to someone else since 2010. consciousfitness.app was unregistered on 2026-12-31 |
| NAME-D4 | A trademark check | Open. US registration 4912578, CONSCIOUS FITNESS (fitness services), is shown by the USPTO as cancelled on 2022-09-23 (read 2026-12-31). Unregistered use, and other countries, weren't checked |
