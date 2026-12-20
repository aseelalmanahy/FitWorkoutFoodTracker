// Applies ONE existing, owner-authorized migration to the shared test database fitdb_test, and nothing else. Test-only:
// it never touches prisma/approved-migrations.json (the list for databases that keep data, and production) or the
// production migration step (migrate-approved.cjs). The same four steps as MIG-04 (scripts/mig-04.cjs), for any migration
// named in AUTHORIZED below with the owner's written authorization:
//   node --env-file=.env.test scripts/test-db-migrate.cjs preflight --migration=<name>
//   node --env-file=.env.test scripts/test-db-migrate.cjs backup    --migration=<name>
//   node --env-file=.env.test scripts/test-db-migrate.cjs apply     --migration=<name> --owner-authorized=<name>
//   node --env-file=.env.test scripts/test-db-migrate.cjs verify    --migration=<name>
// preflight, backup and verify change nothing on the database. Apply runs only when the one pending migration is the one
// named, unchanged since preflight, with a verified backup taken within the hour. Prints no address or credential.
"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseEnv } = require("node:util");
const { databaseUrlProblem, environmentProblems, readDatabaseIdentity } = require("./lib/test-target-guard.cjs");
const { TEST_DB_MARKER_PREFIX } = require("./lib/test-db-guard.cjs");

/** Each entry is a written authorization from the owner, for fitdb_test only. */
const AUTHORIZED = Object.freeze({
  "20261115120000_program_runs": "owner, 2026-11-16: CR-0030 migration decision, test database only",
  "20261217120000_session_target_sets": "owner, 2026-12-17: QA17-9 approved for implementation and migration on fitdb_test only",
});
const TARGET = "fitdb_test";
const PG_BIN = "C:/Program Files/PostgreSQL/18/bin";
const BACKUPS = path.join(os.homedir(), "FitWorkoutFoodTracker-backups");
const ROOT = path.join(__dirname, "..");
const MIGRATIONS = path.join(ROOT, "prisma", "migrations");
const PRISMA = path.join(ROOT, "node_modules", "prisma", "build", "index.js");
const MAX_AGE_TO_APPLY_MS = 3_600_000;

const refuse = (m) => { console.error(`REFUSED (nothing was changed): ${m}`); process.exit(4); };
const ok = (m) => console.log(`ok   ${m}`);

const [step, ...flags] = process.argv.slice(2);
const flag = (k) => flags.find((f) => f.startsWith(`--${k}=`))?.slice(k.length + 3);
const MIG = flag("migration");
if (!["preflight", "backup", "apply", "verify"].includes(step)) refuse("use preflight, backup, apply or verify, with --migration=<name>.");
if (!MIG || !Object.hasOwn(AUTHORIZED, MIG)) refuse(`--migration must name a migration the owner authorized for ${TARGET}: ${Object.keys(AUTHORIZED).join(", ")}.`);
if (step === "apply" && flag("owner-authorized") !== MIG) refuse(`applying needs --owner-authorized=${MIG}, used only after the owner has authorized it in writing.`);
if (flags.some((f) => !f.startsWith("--migration=") && !(step === "apply" && f.startsWith("--owner-authorized=")))) refuse("unexpected option.");

// node --env-file lets a variable already in the shell win silently, so the value in use has to be the file's.
const envFiles = process.execArgv.filter((a) => a.startsWith("--env-file"));
if (envFiles.length !== 1 || path.basename(envFiles[0].slice("--env-file=".length)) !== ".env.test") refuse("run this with exactly --env-file=.env.test.");
const fromFile = parseEnv(fs.readFileSync(envFiles[0].slice("--env-file=".length), "utf8")).DATABASE_URL;
if (!fromFile || process.env.DATABASE_URL !== fromFile) refuse("a DATABASE_URL in this shell is overriding .env.test (PowerShell: Remove-Item Env:DATABASE_URL).");
const DB = process.env.DATABASE_URL;
const problems = [databaseUrlProblem(DB), ...environmentProblems(process.env)].filter(Boolean);
if (problems.length) refuse(problems.map((p) => p.message).join(" | "));
const url = new URL(DB);
if (decodeURIComponent(url.pathname.slice(1)) !== TARGET) refuse(`DATABASE_URL must name ${TARGET} exactly.`);
if ((url.searchParams.get("schema") ?? "public") !== "public") refuse("the schema must be public.");
if (process.env.NODE_ENV === "production") refuse("NODE_ENV is production.");
const secrets = [url.password, url.username, DB].filter((s) => s && s.length > 2);
const scrub = (t) => { let o = String(t); for (const s of secrets) o = o.split(s).join("<redacted>"); return o.replace(/postgres(ql)?:\/\/\S+/g, "<url>"); };

const STATE = path.join(os.tmpdir(), `fit-test-db-migrate-${MIG}.json`);
const sqlFile = path.join(MIGRATIONS, MIG, "migration.sql");
const bytes = (f) => fs.readFileSync(f);
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const shaLf = (b) => sha(Buffer.from(b.toString("utf8").replace(/\r\n/g, "\n")));
const onDisk = () => fs.readdirSync(MIGRATIONS, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

const { PrismaClient } = require("@prisma/client");
const client = () => new PrismaClient({ datasources: { db: { url: DB } }, errorFormat: "minimal" });

async function facts() {
  const id = await readDatabaseIdentity(DB, TARGET);
  if (id.marker !== `${TEST_DB_MARKER_PREFIX}${TARGET}`) throw new Error(`${TARGET} doesn't carry its own test-database marker.`);
  const db = client();
  try {
    const rows = await db.$queryRawUnsafe(`SELECT migration_name AS name, checksum, finished_at IS NOT NULL AS done, rolled_back_at IS NOT NULL AS rolled FROM "_prisma_migrations" ORDER BY started_at`);
    const tables = (await db.$queryRawUnsafe("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1")).map((r) => r.t);
    const counts = {};
    for (const t of tables) counts[t] = (await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${t.replace(/"/g, '""')}"`))[0].n;
    return { fingerprint: id.fingerprint, rows, tables, counts };
  } finally { await db.$disconnect(); }
}

/** The history: every applied migration matches its file; nothing failed or rolled back; exactly MIG is pending. */
function checkHistory(rows, { pending }) {
  const bad = rows.filter((r) => !r.done || r.rolled);
  if (bad.length) throw new Error(`unfinished or rolled-back migrations: ${bad.map((r) => r.name).join(", ")}.`);
  const disk = onDisk();
  const extra = rows.filter((r) => !disk.includes(r.name));
  if (extra.length) throw new Error(`applied but not on disk: ${extra.map((r) => r.name).join(", ")}.`);
  for (const r of rows) {
    const b = bytes(path.join(MIGRATIONS, r.name, "migration.sql"));
    if (r.checksum !== sha(b) && r.checksum !== shaLf(b)) throw new Error(`${r.name} differs from what was applied (checksum).`);
  }
  const waiting = disk.filter((d) => !rows.some((r) => r.name === d));
  const want = pending ? [MIG] : [];
  if (JSON.stringify(waiting) !== JSON.stringify(want)) throw new Error(`pending migrations are [${waiting.join(", ")}], expected [${want.join(", ")}].`);
  return { applied: rows.length, total: disk.length };
}

/** Drift: what migrate diff says is between the database and the schema, as SQL statements. */
function diffToSchema() {
  const r = spawnSync(process.execPath, [PRISMA, "migrate", "diff", "--from-url", DB, "--to-schema-datamodel", path.join(ROOT, "prisma", "schema.prisma"), "--script"], { cwd: ROOT, encoding: "utf8", windowsHide: true, env: { ...process.env, DATABASE_URL: DB } });
  if (r.status !== 0) throw new Error(`migrate diff failed: ${scrub(r.stderr).split("\n").slice(-3).join(" / ")}`);
  return norm(r.stdout);
}
const norm = (s) => s.replace(/\r/g, "").split("\n").filter((l) => l.trim() && !l.startsWith("--")).map((l) => l.replace(/\s+/g, " ").trim()).join("\n");

const pgEnv = () => ({ ...process.env, PGPASSWORD: decodeURIComponent(url.password), PGHOST: url.hostname, PGPORT: url.port || "5432", PGUSER: decodeURIComponent(url.username), PGDATABASE: TARGET });
function pg(tool, args) {
  const r = spawnSync(path.join(PG_BIN, `${tool}.exe`), args, { encoding: "utf8", windowsHide: true, env: pgEnv(), maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${tool} failed (exit ${r.status}): ${scrub(r.stderr).trim().split("\n").slice(-3).join(" / ")}`);
  return r.stdout;
}
/** Readable, and holds data for every table counted: the archive's table of contents, read back by pg_restore. */
function checkBackup(file, tables) {
  const toc = pg("pg_restore", ["--list", file]);
  const data = new Set([...toc.matchAll(/TABLE DATA public (\S+)/g)].map((m) => m[1].replace(/^"|"$/g, "")));
  const missing = tables.filter((t) => !data.has(t));
  if (missing.length) throw new Error(`the backup has no data entry for: ${missing.join(", ")}.`);
  return data.size;
}

(async () => {
  const mig = bytes(sqlFile);
  const now = Date.now();
  if (step === "preflight") {
    const f = await facts();
    ok(`connected to ${TARGET}, with its own test-database marker`);
    const h = checkHistory(f.rows, { pending: true });
    ok(`${h.applied} of ${h.total} migrations applied, each matching its file; pending: ${MIG} only`);
    if (diffToSchema() !== norm(mig.toString("utf8"))) throw new Error("schema drift: the database plus this migration isn't the current schema.");
    ok("no drift: the database plus this migration is exactly the current schema");
    fs.writeFileSync(STATE, JSON.stringify({ at: now, mig: MIG, sha256: sha(mig), fingerprint: f.fingerprint, counts: f.counts }));
    ok(`migration file sha256 ${sha(mig)}; ${f.tables.length} tables, ${Object.values(f.counts).reduce((a, b) => a + b, 0)} rows recorded`);
  } else if (step === "backup") {
    const s = JSON.parse(fs.readFileSync(STATE, "utf8"));
    fs.mkdirSync(BACKUPS, { recursive: true });
    const file = path.join(BACKUPS, `${TARGET}-pre-${MIG}-${new Date(now).toISOString().replace(/[-:.]/g, "")}.dump`);
    pg("pg_dump", ["--format=custom", "--no-owner", `--file=${file}`]);
    const n = checkBackup(file, Object.keys(s.counts));
    s.backup = { file, sha256: sha(bytes(file)), at: now, bytes: fs.statSync(file).size };
    fs.writeFileSync(STATE, JSON.stringify(s));
    ok(`backup written and read back: ${n} tables with data, ${s.backup.bytes} bytes, sha256 ${s.backup.sha256.slice(0, 16)}…, in ${BACKUPS}`);
  } else if (step === "apply") {
    const s = JSON.parse(fs.readFileSync(STATE, "utf8"));
    if (s.mig !== MIG || !s.backup || now - s.backup.at > MAX_AGE_TO_APPLY_MS) throw new Error("no verified backup from the last hour for this migration: run preflight and backup again.");
    if (sha(mig) !== s.sha256) throw new Error("the migration file changed since preflight.");
    if (sha(bytes(s.backup.file)) !== s.backup.sha256) throw new Error("the backup file changed since it was verified.");
    const f = await facts();
    if (f.fingerprint !== s.fingerprint) throw new Error("not the same database server and database as at preflight.");
    checkHistory(f.rows, { pending: true });
    if (JSON.stringify(f.counts) !== JSON.stringify(s.counts)) throw new Error("rows changed since the backup: run preflight and backup again.");
    ok(`same database, unchanged since the backup; authorized: ${AUTHORIZED[MIG]}`);
    const r = spawnSync(process.execPath, [PRISMA, "migrate", "deploy"], { cwd: ROOT, encoding: "utf8", windowsHide: true, env: { ...process.env, DATABASE_URL: DB } });
    console.log(scrub(`${r.stdout}${r.stderr}`).split("\n").filter((l) => /migration|applied|Applying|error/i.test(l)).join("\n"));
    if (r.status !== 0) throw new Error(`migrate deploy exit ${r.status}. No reset or restore was attempted; the backup is ${path.basename(s.backup.file)}.`);
    ok(`applied ${MIG}`);
  } else {
    const s = JSON.parse(fs.readFileSync(STATE, "utf8"));
    const f = await facts();
    const h = checkHistory(f.rows, { pending: false });
    const row = f.rows.find((r) => r.name === MIG);
    if (!row || (row.checksum !== sha(mig) && row.checksum !== shaLf(mig))) throw new Error(`${MIG} isn't recorded with this file's checksum.`);
    ok(`${h.applied} of ${h.total} migrations applied; ${MIG} recorded with checksum ${row.checksum.slice(0, 16)}…`);
    if (diffToSchema() !== "") throw new Error("the database doesn't match the current schema.");
    ok("the database matches the current schema exactly");
    // The history gains exactly this migration's row; every other table keeps its rows.
    const changed = Object.keys(s.counts).filter((t) => f.counts[t] !== s.counts[t] + (t === "_prisma_migrations" ? 1 : 0));
    if (changed.length) throw new Error(`row counts changed in: ${changed.join(", ")}.`);
    const added = f.tables.filter((t) => !(t in s.counts));
    ok(`every earlier table has the same rows; new tables: ${added.join(", ") || "none"}`);
  }
})().catch((e) => { console.error(`STOPPED: ${scrub(e.message)}`); process.exit(1); });
