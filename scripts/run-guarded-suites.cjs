// Runs the integration and E2E suites against local test databases, with stub providers.
// See docs/PHASE_4_0_0A_TEST_TARGET_GUARD.md. Needs a production build.
//   node --env-file=.env.test scripts/run-guarded-suites.cjs [suite names...]
// DATABASE_URL must name fitdb_test, exactly: the one permanent, shared local test database (owner decision 2026-11-16).
// Every suite makes its own uniquely named users and records there, and nothing here creates, resets or drops a
// database. fitdb_test_isolated is retired for routine runs. The two cross-database suites also read fitdb_test's
// companion (fitdb_test_other), and run only when it carries its own test marker. Prints no credentials.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { databaseUrlProblem, environmentProblems, verifyServerIdentity, COMPANION_TEST_DATABASES } = require("./lib/test-target-guard.cjs");
const { urlSecrets } = require("./lib/test-db-guard.cjs");
const { ROOT, NEXT_BIN, LOOPBACK_HOST, startStub, freePort, spawnNode, waitForChild, killTree, killAll, runNode: runNodeRaw } = require("./lib/test-servers.cjs");

const DB = process.env.DATABASE_URL;
const unsafe = [databaseUrlProblem(DB), ...environmentProblems(process.env)].filter(Boolean);
// The database this runner may write to, and nothing else: fitdb_test only (owner decision 2026-11-16).
const RUNNABLE = ["fitdb_test"];
const TARGET = unsafe.length ? null : decodeURIComponent(new URL(DB).pathname.slice(1));
if (!unsafe.length && !RUNNABLE.includes(TARGET)) unsafe.push({ message: `DATABASE_URL must name ${RUNNABLE.join(" or ")}, the shared test database (use --env-file=.env.test); ${TARGET} isn't used for routine test runs.` });
if (unsafe.length) {
  console.error(`REFUSING to run (no database was touched):\n  - ${unsafe.map((p) => p.message).join("\n  - ")}`);
  process.exit(4);
}
const OTHER_NAME = COMPANION_TEST_DATABASES[TARGET];
const otherUrl = new URL(DB);
otherUrl.pathname = `/${OTHER_NAME}`;
const OTHER = otherUrl.toString();
// Only stubs and fake keys from here on, including in every child process.
for (const k of ["FDC_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "BASE_URL", "LABEL_STUB_URL", "NODE_TEST_CONTEXT", "MAIL_STUB_DIR"]) delete process.env[k];

// RC-04: one guarded run at a time on this machine. Two at once (or a run beside other browser work) starved the
// browsers of CPU: a traced failure showed Firefox delivering no click and drawing 2 frames in 34 s while the app
// answered in milliseconds. A lock left by a run that no longer exists is taken over.
const LOCK = path.join(os.tmpdir(), "fit-guarded-suites.lock");
function takeLock() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try { fs.writeFileSync(LOCK, String(process.pid), { flag: "wx" }); return; } catch (e) { if (e.code !== "EEXIST") throw e; }
    const holder = Number(fs.readFileSync(LOCK, "utf8"));
    let alive = false;
    try { process.kill(holder, 0); alive = true; } catch (e) { alive = e.code === "EPERM"; }
    if (alive && holder !== process.pid) {
      console.error(`REFUSED: another guarded run (process ${holder}) is in progress. Running two at once starves the browsers and makes results unreliable (RC-04).`);
      process.exit(4);
    }
    fs.rmSync(LOCK, { force: true }); // left by a run that has ended
  }
  throw new Error("couldn't take the run lock");
}
takeLock();
process.on("exit", () => { try { if (Number(fs.readFileSync(LOCK, "utf8")) === process.pid) fs.rmSync(LOCK, { force: true }); } catch { /* already gone */ } });
const LOGS = fs.mkdtempSync(path.join(os.tmpdir(), "fit-suites-"));
// The running app's mail directory, set by withApp for the time it runs. Whatever runs against the app gets it in its
// environment, so helpers (scripts/lib/signup.cjs) can read the emailed links. Each app has its own, under LOGS.
let currentMailDir = null;
const runNode = (args, env, timeoutMs) => runNodeRaw(args, currentMailDir ? { MAIL_STUB_DIR: currentMailDir, ...env } : env, timeoutMs);
const secrets = [...urlSecrets(DB), DB, OTHER];
const scrub = (s) => { let o = String(s); for (const x of secrets) o = o.split(x).join("<redacted>"); return o.replace(/(postgres(?:ql)?:\/\/)[^@\s]+@/g, "$1***@"); };
const script = (f) => path.join(ROOT, "scripts", f);
const nodeTest = (f, ...flags) => ["--test", ...flags, script(f)];
// A production build refuses all of this unless it's a designated test database on this machine. See production-config.ts.
const LOCAL_TEST_SERVER = { FIT_LOCAL_TEST_SERVER: "1", FIT_TEST_OPEN_REGISTRATION: "1" };
const AI_OFF = { ANTHROPIC_API_KEY: "", ANTHROPIC_BASE_URL: "", LABEL_EXTRACTION_MODEL: "", MEAL_IDENTIFICATION_MODEL: "" };
// CR-0014: GUARDED_FOOD_RESOLVER_V2=1 runs every app with the V2.6.1 barcode resolver on (isolated test databases only,
// like everything here). Without it, only food-v261 turns the flag on, so the other suites test the legacy path.
const RESOLVER_V2 = process.env.GUARDED_FOOD_RESOLVER_V2 === "1" ? { FOOD_RESOLVER_V2: "1" } : { FOOD_RESOLVER_V2: "" };

async function withApp(name, { appEnv = {}, stubLog = false }, run) {
  const stubLogFile = path.join(LOGS, `${name}.stub.log`);
  const serverLog = path.join(LOGS, `${name}.server.log`);
  const mailDir = path.join(LOGS, `${name}.mail`);
  fs.mkdirSync(mailDir, { recursive: true });
  const stub = await startStub(stubLog ? { STUB_LOG_FILE: stubLogFile } : {});
  const port = await freePort();
  const app = spawnNode([NEXT_BIN, "start", "-H", LOOPBACK_HOST, "-p", String(port)], {
    DATABASE_URL: DB, FDC_BASE_URL: `${stub.url}/fdc/v1`, OFF_BASE_URL: `${stub.url}/off`, FDC_API_KEY: "stub", EXPOSE_DB_IDENTITY: "1", MAIL_STUB_DIR: mailDir, ...LOCAL_TEST_SERVER, ...AI_OFF, ...RESOLVER_V2, ...appEnv,
  }, { capture: true });
  const out = fs.createWriteStream(serverLog);
  app.stdout.on("data", (d) => out.write(scrub(d)));
  app.stderr.on("data", (d) => out.write(scrub(d)));
  const url = `http://localhost:${port}`;
  const outerMailDir = currentMailDir;
  try {
    await waitForChild(`${url}/login`, app);
    await verifyServerIdentity({ baseUrl: url, databaseUrl: DB });
    currentMailDir = mailDir;
    return await run({ url, stubUrl: stub.url, stubLogFile, serverLog, mailDir });
  } finally {
    currentMailDir = outerMailDir;
    fs.rmSync(mailDir, { recursive: true, force: true }); // these files hold live tokens
    await killTree(app); await killTree(stub.child); out.end();
  }
}
async function withLabelStub(run) {
  const port = await freePort();
  const child = spawnNode([script("stub-label-provider.cjs"), String(port)]);
  const url = `http://127.0.0.1:${port}`;
  await waitForChild(`${url}/__health`, child);
  try { return await run(url); } finally { await killTree(child); }
}
const MANY = { FOOD_RATE_LIMIT_MULTIPLIER: "100" };
const stubModels = (url, extra) => ({ ...MANY, ANTHROPIC_API_KEY: "stub-key-not-real", ANTHROPIC_BASE_URL: url, ...extra });
const e2e = (name, file, models) => () => withLabelStub((stub) => withApp(name, { appEnv: stubModels(stub, models) }, ({ url }) =>
  runNode([script(file)], { BASE_URL: url, LABEL_STUB_URL: stub, SHOTS_DIR: LOGS }, 590_000)));
const unconfigured = (name, file, appEnv) => () => withApp(name, { appEnv }, ({ url }) => runNode([script(file)], { BASE_URL: url, EXPECT_UNCONFIGURED: "1", SHOTS_DIR: LOGS }, 120_000));
const LABEL = { LABEL_EXTRACTION_MODEL: "stub-model" };
const MEAL = { MEAL_IDENTIFICATION_MODEL: "stub-meal-model" };
const SAFETY_ENV = { SAFETY_DB_URL: DB, SAFETY_DB_CONFIRM: TARGET, SAFETY_OTHER_DB_URL: OTHER };
// These two compare the target with its companion, so they run only where the companion exists and carries its marker.
const NEEDS_OTHER = new Set(["safety-no-marker", "db-guard-scoped"]);
/** Read only: whether the companion exists here with exactly its own test marker. */
async function companionReady() {
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: DB } } });
  try {
    const rows = await db.$queryRawUnsafe("SELECT shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname = $1", OTHER_NAME);
    return rows.length === 1 && rows[0].marker === `fitworkoutfoodtracker:test-database:v1:${OTHER_NAME}`;
  } finally { await db.$disconnect(); }
}

/** Fails if the marker's catalog row was rewritten, not only if its text changed. */
async function markerRow() {
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: DB } } });
  try {
    const rows = await db.$queryRawUnsafe("SELECT description, xmin::text AS version FROM pg_shdescription WHERE objoid = (SELECT oid FROM pg_database WHERE datname = current_database())");
    return JSON.stringify(rows);
  } finally { await db.$disconnect(); }
}
async function withoutMarkerWrite(run) {
  const before = await markerRow();
  if (!before.includes(`"fitworkoutfoodtracker:test-database:v1:${TARGET}"`)) throw new Error(`${TARGET} isn't marked, and this runner won't mark it`);
  const result = await run();
  if ((await markerRow()) !== before) throw new Error("the marker's row changed");
  return result;
}

// Only when asked for by name: these bracket applying a migration, which needs the owner's approval.
const ON_DEMAND = new Set(["migration-snapshot", "migration-verify", "profile-migration-snapshot", "profile-migration-verify"]);
const SUITES = {
  guard: () => runNode(nodeTest("test-target-guard.test.cjs"), { DATABASE_URL: "" }, 300_000),
  "mig-04-refusals": () => runNode(nodeTest("mig-04.test.cjs"), { DATABASE_URL: "" }, 120_000),
  "account-facts": () => runNode(nodeTest("account-facts.test.cjs"), { DATABASE_URL: "" }, 120_000),
  "demo-account": () => runNode(nodeTest("demo-account.test.cjs"), { DATABASE_URL: "" }, 120_000),
  "guard-browser": () => runNode(nodeTest("test-target-guard.browser.test.cjs"), { DATABASE_URL: "" }, 300_000),
  // RC-02: no database or app; stand-in processes only.
  "server-lifecycle": () => runNode(nodeTest("server-lifecycle.test.cjs"), { DATABASE_URL: "" }, 120_000),
  // E2E-1218-3: what the shared-catalogue cleanup may remove; no database.
  "catalogue-cleanup": () => runNode(nodeTest("catalogue-cleanup.test.cjs"), { DATABASE_URL: "" }, 60_000),
  units: () => runNode(nodeTest("live-check.units.test.cjs"), {}, 120_000),
  "live-identity": () => withoutMarkerWrite(() => runNode(nodeTest("live-check.identity.test.cjs"), {}, 300_000)),
  "nutrition-api": () => withApp("nutrition-api", { appEnv: MANY }, ({ url, stubUrl, serverLog }) => runNode(nodeTest("nutrition-api.test.cjs"), { BASE_URL: url, FDC_BASE_URL: `${stubUrl}/fdc/v1`, SERVER_LOG_FILE: serverLog }, 300_000)),
  // Food Architecture V2.6.1 (schema-independent guarantees), with the unified resolver switched on.
  "food-v261": () => withApp("food-v261", { appEnv: { ...MANY, FOOD_RESOLVER_V2: "1" } }, ({ url }) => runNode(nodeTest("food-v261-api.test.cjs"), { BASE_URL: url }, 300_000)),
  "release-workflow": () => withApp("release-workflow", { appEnv: MANY }, ({ url }) => runNode(nodeTest("release-workflow.test.cjs"), { BASE_URL: url }, 300_000)),
  "provider-protection": () => withApp("provider-protection", { stubLog: true }, ({ url, stubLogFile }) => runNode(nodeTest("provider-protection.test.cjs"), { BASE_URL: url, STUB_LOG_FILE: stubLogFile }, 300_000)),
  "provider-malformed": () => withApp("provider-malformed", { stubLog: true }, ({ url, stubLogFile }) => runNode(nodeTest("provider-malformed.test.cjs"), { BASE_URL: url, STUB_LOG_FILE: stubLogFile }, 300_000)),
  "provider-config": () => withApp("provider-config", { appEnv: { FDC_API_KEY: "" } }, ({ url, serverLog }) => runNode(nodeTest("provider-config.test.cjs"), { BASE_URL: url, SERVER_LOG_FILE: serverLog }, 180_000)),
  "e2e-smoke": () => withApp("e2e-smoke", { appEnv: MANY }, ({ url }) => runNode([script("e2e-smoke.cjs")], { BASE_URL: url, SHOTS_DIR: LOGS }, 300_000)),
  "e2e-nutrition": () => withApp("e2e-nutrition", { appEnv: MANY }, ({ url }) => runNode([script("e2e-nutrition.cjs")], { BASE_URL: url, SHOTS_DIR: LOGS }, 300_000)),
  eligibility: () => withApp("eligibility", { appEnv: MANY }, ({ url }) => runNode([script("e2e-eligibility.cjs")], { BASE_URL: url, SHOTS_DIR: LOGS }, 590_000)),
  "nutrition-targets": () => withApp("nutrition-targets", { appEnv: MANY }, ({ url }) => runNode(nodeTest("nutrition-targets.test.cjs"), { BASE_URL: url }, 300_000)),
  "nutrition-targets-e2e": () => withApp("nutrition-targets-e2e", { appEnv: MANY }, ({ url }) => runNode([script("e2e-nutrition-targets.cjs")], { BASE_URL: url }, 590_000)),
  "migration-snapshot": () => withApp("migration-snapshot", {}, ({ url }) => runNode([script("nutrition-target-migration-check.cjs"), "snapshot"], { BASE_URL: url }, 60_000)),
  "migration-verify": () => withApp("migration-verify", {}, ({ url }) => runNode([script("nutrition-target-migration-check.cjs"), "verify"], { BASE_URL: url }, 60_000)),
  "profile-minimization": () => withApp("profile-minimization", { appEnv: MANY }, ({ url }) => runNode(nodeTest("profile-minimization.test.cjs"), { BASE_URL: url }, 300_000)),
  "profile-nulls": () => withApp("profile-nulls", { appEnv: MANY }, ({ url }) => runNode(nodeTest("profile-nulls.test.cjs"), { BASE_URL: url }, 300_000)),
  "profile-minimization-e2e": () => withApp("profile-minimization-e2e", { appEnv: MANY }, ({ url }) => runNode([script("e2e-profile-minimization.cjs")], { BASE_URL: url }, 590_000)),
  "profile-migration-snapshot": () => withApp("profile-migration-snapshot", {}, ({ url }) => runNode([script("profile-migration-check.cjs"), "snapshot"], { BASE_URL: url }, 60_000)),
  "profile-migration-verify": () => withApp("profile-migration-verify", {}, ({ url }) => runNode([script("profile-migration-check.cjs"), "verify"], { BASE_URL: url }, 60_000)),
  "account-data": () => withApp("account-data", {}, ({ url }) => runNode(nodeTest("account-data.test.cjs"), { BASE_URL: url }, 590_000)),
  // Phase 5: one administrator per run, a fresh ID the app is started with and the suite then creates.
  "feedback-api": () => { const id = `c${require("node:crypto").randomBytes(12).toString("hex")}`; return withApp("feedback-api", { appEnv: { ADMIN_USER_IDS: id } }, ({ url }) => runNode(nodeTest("feedback-api.test.cjs"), { BASE_URL: url, FEEDBACK_ADMIN_ID: id }, 300_000)); },
  // TRUST_PROXY_HOPS lets each request in the suite name its own client in X-Forwarded-For, so the 10-per-15-minutes limits on sign-up and
  // on redeeming a link apply per case and not to the whole suite. Nothing is loosened: every case stays under the limit.
  "account-tokens": () => withApp("account-tokens", { appEnv: { TRUST_PROXY_HOPS: "1" } }, ({ url, serverLog }) => runNode(nodeTest("account-tokens.test.cjs"), { BASE_URL: url, SERVER_LOG_FILE: serverLog }, 590_000)),
  "privacy-consent": () => withApp("privacy-consent", { appEnv: { TRUST_PROXY_HOPS: "1" } }, ({ url }) => runNode(nodeTest("privacy-consent.test.cjs"), { BASE_URL: url }, 590_000)),
  "privacy-e2e": () => withApp("privacy-e2e", {}, ({ url }) => runNode([script("e2e-privacy.cjs")], { BASE_URL: url }, 590_000)),
  "privacy-cleanup": () => withApp("privacy-cleanup", {}, ({ url }) => runNode(nodeTest("e2e-privacy-cleanup.test.cjs"), { BASE_URL: url }, 590_000)),
  "weight-progress": () => withApp("weight-progress", {}, ({ url }) => runNode(nodeTest("weight-progress.test.cjs"), { BASE_URL: url }, 300_000)),
  "weight-e2e": () => withApp("weight-e2e", {}, ({ url }) => runNode([script("e2e-weight.cjs")], { BASE_URL: url }, 590_000)),
  pwa: () => withApp("pwa", {}, ({ url }) => runNode([script("e2e-pwa.cjs")], { BASE_URL: url }, 300_000)),
  barcode: () => withApp("barcode", {}, ({ url }) => runNode([script("e2e-barcode.cjs")], { BASE_URL: url }, 300_000)),
  "workout-import-api": () => withApp("workout-import-api", {}, ({ url }) => runNode(nodeTest("workout-import-api.test.cjs"), { BASE_URL: url }, 300_000)),
  // CR-0030: the guided program builder's save, through the API.
  "program-builder-e2e": () => withApp("program-builder-e2e", {}, ({ url }) => runNode([script("e2e-program-builder.cjs")], { BASE_URL: url }, 300_000)),
  "program-builder-api": () => withApp("program-builder-api", {}, ({ url }) => runNode(nodeTest("program-builder-api.test.cjs"), { BASE_URL: url }, 300_000)),
  "workout-import": () => withApp("workout-import", {}, ({ url }) => runNode([script("e2e-workout-import.cjs")], { BASE_URL: url }, 590_000)),
  responsive: () => withApp("responsive", { appEnv: MANY }, ({ url }) => runNode([script("e2e-responsive.cjs")], { BASE_URL: url }, 590_000)),
  // The views TEXT-1 changed, at phone size in Chromium and WebKit; waits for link prefetches before each forced load (WK-RSC-1).
  "phone-views-e2e": () => withApp("phone-views-e2e", {}, ({ url }) => runNode([script("e2e-phone-views.cjs")], { BASE_URL: url }, 590_000)),
  // Multi-gym: gyms, equipment, machines, swaps and machine-specific history, through the API.
  "gyms-api": () => withApp("gyms-api", {}, ({ url }) => runNode(nodeTest("gyms-api.test.cjs"), { BASE_URL: url }, 300_000)),
  // Every page in three engines, under the real CSP: no violation, with a positive control. An administrator, so the review page is included.
  "csp-e2e": () => { const id = `c${require("node:crypto").randomBytes(12).toString("hex")}`; return withApp("csp-e2e", { appEnv: { ADMIN_USER_IDS: id } }, ({ url }) => runNode([script("e2e-csp.cjs")], { BASE_URL: url, CSP_ADMIN_ID: id }, 590_000)); },
  "gyms-e2e": () => withApp("gyms-e2e", {}, ({ url }) => runNode([script("e2e-gyms.cjs")], { BASE_URL: url }, 590_000)),
  // Phase 3, step 1: the exercise picker's muscle, equipment and gym filters, by keyboard, touch and accessibility tree.
  "exercise-explorer-e2e": () => withApp("exercise-explorer-e2e", {}, ({ url }) => runNode([script("e2e-exercise-explorer.cjs")], { BASE_URL: url, SHOTS_DIR: process.env.SHOTS_DIR || LOGS }, 590_000)),
  // Phase 3, step 2: the Exercises page and its body map.
  "exercises-page-e2e": () => withApp("exercises-page-e2e", {}, ({ url }) => runNode([script("e2e-exercises-page.cjs")], { BASE_URL: url, SHOTS_DIR: process.env.SHOTS_DIR || LOGS }, 590_000)),
  // Every place an exercise is added or chosen: the body map is there, works, and the choice is saved.
  "exercise-entry-points-e2e": () => withApp("exercise-entry-points-e2e", {}, ({ url }) => runNode([script("e2e-exercise-entry-points.cjs")], { BASE_URL: url, SHOTS_DIR: process.env.SHOTS_DIR || LOGS }, 590_000)),
  "ux-e2e": () => withApp("ux-e2e", {}, ({ url }) => runNode([script("e2e-ux.cjs")], { BASE_URL: url }, 590_000)),
  // QA17-9: a workout keeps the number of sets it was started with, whatever happens to its plan.
  "session-targets": () => withApp("session-targets", {}, ({ url }) => runNode(nodeTest("session-targets.test.cjs"), { BASE_URL: url }, 300_000)),
  // BH-1219: plan saves and deletions, workout starts, program changes and account deletion take turns.
  "plan-concurrency": () => withApp("plan-concurrency", {}, ({ url }) => runNode(nodeTest("plan-concurrency.test.cjs"), { BASE_URL: url }, 300_000)),
  // BH-1219: the screens the bug hunt changed, at a phone's and a desktop's size.
  "bug-hunt-e2e": () => withApp("bug-hunt-e2e", {}, ({ url }) => runNode([script("e2e-bug-hunt.cjs")], { BASE_URL: url }, 590_000)),
  // The production release's scope, on a real build: no Food/Nutrition, and everything else as it was.
  "workout-only": () => withApp("workout-only", { appEnv: { RELEASE_SCOPE: "workout-only" } }, ({ url }) => runNode(nodeTest("workout-only.test.cjs"), { BASE_URL: url }, 590_000)),
  "workout-sets": () => withApp("workout-sets", {}, ({ url }) => runNode(nodeTest("workout-sets.test.cjs"), { BASE_URL: url }, 300_000)),
  // CR-0036: one workout in progress per person, under real concurrent requests; and workouts that were left open.
  "workout-lifecycle": () => withApp("workout-lifecycle", {}, ({ url }) => runNode(nodeTest("workout-lifecycle.test.cjs"), { BASE_URL: url }, 300_000)),
  "workout-lifecycle-e2e": () => withApp("workout-lifecycle-e2e", {}, ({ url }) => runNode([script("e2e-workout-lifecycle.cjs")], { BASE_URL: url, SHOTS_DIR: LOGS }, 590_000)),
  "readiness-performance": () => withApp("readiness-performance", {}, ({ url }) => runNode(nodeTest("readiness-performance.test.cjs"), { BASE_URL: url }, 300_000)),
  "readiness-e2e": () => withApp("readiness-e2e", {}, ({ url }) => runNode([script("e2e-readiness.cjs")], { BASE_URL: url, SHOTS_DIR: LOGS }, 590_000)),
  "account-data-e2e": () => withApp("account-data-e2e", {}, ({ url }) => runNode([script("e2e-account-data.cjs")], { BASE_URL: url }, 590_000)),
  "production-startup": () => runNode(nodeTest("production-startup.test.cjs"), { DATABASE_URL: "" }, 590_000),
  "production-security": () => {
    const allowed = `invited${Date.now()}@test.dev`;
    return withApp("production-security", { appEnv: { FIT_TEST_OPEN_REGISTRATION: "", REGISTRATION_ALLOWLIST: allowed } }, ({ url, serverLog }) => runNode(nodeTest("production-security.test.cjs"), { BASE_URL: url, ALLOWED_EMAIL: allowed, SERVER_LOG_FILE: serverLog }, 300_000));
  },
  "production-https": () => withApp("production-https", { appEnv: { APP_ORIGIN: "https://app.example.invalid", TRUST_PROXY_HOPS: "1" } }, ({ url }) => runNode(nodeTest("production-security.test.cjs"), { BASE_URL: url, HTTPS_ORIGIN: "https://app.example.invalid" }, 120_000)),
  "production-security-e2e": () => withApp("production-security-e2e", { appEnv: { FIT_TEST_OPEN_REGISTRATION: "" } }, ({ url }) => runNode([script("e2e-production-security.cjs")], { BASE_URL: url }, 590_000)),
  "label-scan": e2e("label-scan", "e2e-label-scan.cjs", LABEL),
  "label-pdf": e2e("label-pdf", "e2e-label-pdf.cjs", LABEL),
  meal: e2e("meal", "e2e-meal.cjs", MEAL),
  hardening: e2e("hardening", "e2e-hardening.cjs", { ...LABEL, ...MEAL }),
  "meal-unconfigured": unconfigured("meal-unconfigured", "e2e-meal.cjs", { LABEL_EXTRACTION_MODEL: "not-the-meal-model" }),
  "label-pdf-unconfigured": unconfigured("label-pdf-unconfigured", "e2e-label-pdf.cjs", {}),
  "label-unconfigured": unconfigured("label-unconfigured", "e2e-label-scan.cjs", {}),
  // RC-07: on-device label and meal reading, and what the pages say about where images are read.
  "label-local": () => withApp("label-local", { appEnv: { LABEL_OCR: "local", MEAL_RECOGNITION: "local" } }, ({ url }) => runNode([script("e2e-label-scan.cjs")], { BASE_URL: url, EXPECT_LOCAL: "1", SHOTS_DIR: LOGS }, 300_000)),
  "usda-missing-nutrients": () => runNode(nodeTest("usda-missing-nutrients.test.cjs"), { SAFETY_DB_URL: DB, SAFETY_DB_CONFIRM: TARGET }, 420_000),
  "safety-no-marker": () => withoutMarkerWrite(() => runNode(nodeTest("live-provider-check.safety.test.cjs", "--test-skip-pattern=MISSING marker|INVALID marker"), SAFETY_ENV, 900_000)),
  "db-guard-scoped": () => withoutMarkerWrite(() => runNode(nodeTest("test-db-guard.test.cjs"), { SAFETY_DB_URL: DB, GUARD_SNAPSHOT_SCOPE: "designated", GUARD_SNAPSHOT_DATABASES: `${TARGET},${OTHER_NAME}` }, 600_000)),
};

function report(name, r, ms) {
  const out = scrub(r.out || "");
  fs.writeFileSync(path.join(LOGS, `${name}.out.log`), out);
  const clean = out.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
  const n = (label) => clean.match(new RegExp(`^ℹ ${label} (\\d+)`, "m"))?.[1] ?? "-";
  const last = clean.trim().split(/\r?\n/).filter((l) => /PASSED|^ℹ fail/.test(l)).pop() ?? "";
  console.log(`${r.code === 0 ? "PASS" : "FAIL"}  ${name.padEnd(24)} exit ${r.code}  tests ${n("tests")}  pass ${n("pass")}  fail ${n("fail")}  skipped ${n("skipped")}  ${Math.round(ms / 1000)}s  ${/PASSED/.test(last) ? last.trim() : ""}`);
  return r.code === 0;
}

// Owner decision 2026-11-16: fitdb_test holds two permanent accounts, the owner's and his wife's (me@fit.test and
// wife@fit.test), loaded with data for their own testing. After each suite, the accounts it made are removed, with
// everything they own, so the database goes back to those two. Only accounts made during the suite, with a test address,
// are removed; the two permanent accounts, the phone preview's qa-phone-… accounts and any other address are never
// touched. Shared fixtures (built-in exercises, provider foods) have no owner and stay.
const KEEP_EMAILS = new Set(["me@fit.test", "wife@fit.test", "fitworkoutfoodtracker-demo@test.dev"]);
const TEST_ADDRESS = /@(test\.dev|example\.test|example\.invalid|other\.dev|mail\.invalid)$/i;
const NEVER_REMOVED = /^qa-phone-/i;
async function accountIds() {
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: DB } } });
  try { return new Set((await db.user.findMany({ select: { id: true } })).map((u) => u.id)); } finally { await db.$disconnect(); }
}
async function removeSuiteAccounts(before, since) {
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: DB } } });
  try {
    const fresh = (await db.user.findMany({ where: { createdAt: { gte: new Date(since - 60_000) } }, select: { id: true, email: true } })).filter((u) => !before.has(u.id));
    const ids = fresh.filter((u) => TEST_ADDRESS.test(u.email) && !KEEP_EMAILS.has(u.email.toLowerCase()) && !NEVER_REMOVED.test(u.email)).map((u) => u.id);
    if (ids.length) {
      await db.$transaction(async (tx) => {
        // Workouts and plans first: their rows point at people's own exercises with RESTRICT.
        await tx.workoutSession.deleteMany({ where: { userId: { in: ids } } });
        await tx.workoutTemplate.deleteMany({ where: { userId: { in: ids } } });
        await tx.user.deleteMany({ where: { id: { in: ids } } });
      }, { maxWait: 30_000, timeout: 300_000 });
    }
    // Sign-up links the suite sent to test addresses that never became accounts.
    const links = await db.$executeRawUnsafe(`DELETE FROM "AccountToken" WHERE "userId" IS NULL AND "createdAt" >= $1 AND email ~* $2 AND email !~* $3`, new Date(since - 60_000), TEST_ADDRESS.source, NEVER_REMOVED.source);
    return { removed: ids.length, links, kept: fresh.length - ids.length };
  } finally { await db.$disconnect(); }
}

// E2E-1218-3: suites that make shared-catalogue foods of their own (no owner, so account cleanup can't reach them).
// Each suite removes its own in an after() hook. Here, after the suite, whatever happened to it (passed, failed, timed
// out or killed): the gate fails the suite if the shared catalogue grew, which means its own cleanup left something;
// then the backstop removes only rows matching that suite's signature, made since it started. Nothing older is touched.
const CATALOGUE = require("./lib/catalogue-cleanup.cjs");
async function withDb(fn) {
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: DB } } });
  try { return await fn(db); } finally { await db.$disconnect(); }
}
const testAccountEmail = (email) => TEST_ADDRESS.test(email) && !KEEP_EMAILS.has(email.toLowerCase()) && !NEVER_REMOVED.test(email);
async function catalogueCheck(name, before, since) {
  return withDb(async (db) => {
    const left = await CATALOGUE.sharedCatalogueCounts(db);
    const grew = left.foods > before.foods || left.servings > before.servings;
    const where = { ...CATALOGUE.SIGNATURES[name], createdAt: { gte: new Date(since - 60_000) } };
    const { removed, kept } = await CATALOGUE.removeRunFoods(db, { where, isRunUser: testAccountEmail });
    const after = await CATALOGUE.sharedCatalogueCounts(db);
    return { before, left, after, grew, removed, kept };
  });
}

(async () => {
  const asked = process.argv.slice(2);
  const unknown = asked.filter((n) => !SUITES[n]);
  if (unknown.length) throw new Error(`unknown suite: ${unknown.join(", ")}. Known: ${Object.keys(SUITES).join(", ")}`);
  // Each target has its own companion. Where it isn't prepared yet, the suites needing it are refused if asked for, and
  // otherwise listed as not run; they're never pointed at another database instead.
  const withOther = await companionReady();
  const needsOther = withOther ? [] : asked.filter((n) => NEEDS_OTHER.has(n));
  if (needsOther.length) throw new Error(`${needsOther.join(", ")} compare ${TARGET} with ${OTHER_NAME}, which doesn't exist here with its marker, so they don't run.`);
  let ok = true;
  const defaults = Object.keys(SUITES).filter((n) => !ON_DEMAND.has(n) && (withOther || !NEEDS_OTHER.has(n)));
  if (!asked.length && !withOther) console.log(`On ${TARGET}: not run here, as they need ${OTHER_NAME}, which isn't prepared: ${[...NEEDS_OTHER].join(", ")}.`);
  for (const name of asked.length ? asked : defaults) {
    const t0 = Date.now();
    // RC-08: each suite's guard proxy traces its connections to this run's log folder (no headers or bodies).
    process.env.FIT_GUARD_PROXY_TRACE = path.join(LOGS, `${name}.proxy.jsonl`);
    const before = await accountIds();
    const catalogueBefore = CATALOGUE.SIGNATURES[name] ? await withDb(CATALOGUE.sharedCatalogueCounts) : null;
    try { ok = report(name, await SUITES[name](), Date.now() - t0) && ok; } catch (e) {
      ok = false;
      console.log(`FAIL  ${name.padEnd(24)} ${scrub(e.message).slice(0, 240)}`);
    } finally {
      try {
        const c = await removeSuiteAccounts(before, t0);
        if (c.kept) console.log(`      ${name}: ${c.kept} new account(s) without a test address were kept`);
        fs.appendFileSync(path.join(LOGS, "cleanup.log"), `${name}: removed ${c.removed} test account(s) and ${c.links} sign-up link(s); kept ${c.kept}
`);
      } catch (e) { ok = false; console.log(`FAIL  ${name.padEnd(24)} cleanup: ${scrub(e.message).slice(0, 200)}`); }
      if (catalogueBefore) {
        try {
          const c = await catalogueCheck(name, catalogueBefore, t0);
          const kept = c.kept.length ? `, kept ${c.kept.length} logged by others` : "";
          const line = `shared catalogue ${c.before.foods} foods/${c.before.servings} servings before, ${c.left.foods}/${c.left.servings} after the suite, ${c.after.foods}/${c.after.servings} after the backstop (backstop removed ${c.removed.length}${kept})`;
          fs.appendFileSync(path.join(LOGS, "cleanup.log"), `${name}: ${line}\n`);
          if (c.grew) {
            ok = false;
            console.log(`FAIL  ${name.padEnd(24)} catalogue: its own cleanup left shared foods behind; ${line}`);
          } else console.log(`      ${name}: ${line}`);
        } catch (e) { ok = false; console.log(`FAIL  ${name.padEnd(24)} catalogue: ${scrub(e.message).slice(0, 200)}`); }
      }
    }
  }
  console.log(`FOOD_RESOLVER_V2: ${RESOLVER_V2.FOOD_RESOLVER_V2 === "1" ? "on for every app" : "off except where a suite sets it"}`);
  console.log(`Logs: ${LOGS}`);
  await killAll();
  process.exit(ok ? 0 : 1);
})().catch(async (e) => { console.error(scrub(e.message)); await killAll(); process.exit(1); });
