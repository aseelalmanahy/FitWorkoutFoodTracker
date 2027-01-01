// The production stack, its backups and the loss of the whole server, rehearsed for real on this PC's Docker.
//   node scripts/recovery-rehearsal.cjs --refusal-only            no migration is applied: TLS, roles, the refusal, and
//                                                                 the script faults CUT-1 to CUT-4 as far as that goes
//   node scripts/recovery-rehearsal.cjs --authorization=BH-O1     everything. Applies all 14 migrations to databases
//                                                                 that exist only inside this run
//
// Each "server" is its own Docker machine (docker:dind) with its own disk, holding only what a real one holds: the
// deploy/ folder, its own generated passwords, and the images. The scripts run there are the real deploy.sh, backup.sh,
// restore.sh, cutover.sh and smoke.sh; the images are the real ones; the data is made through the app itself.
// The offsite store is a third machine that speaks S3 (rclone serve s3), reached with rclone as a bucket would be.
// The private backup key is held outside all of them, as the owner's PC holds it.
//
// What it can't show: a real provider's bucket (object lock, lifecycle), real DNS and certificates, a real server's
// speed and memory, or email. Caddy uses its internal CA. All data is synthetic, and everything it makes is removed.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { disposableApprovals } = require("./rehearsal-approvals.cjs");

const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);
const FULL = args.includes("--authorization=BH-O1");
if (args.length !== 1 || !(FULL || args[0] === "--refusal-only")) { console.error("REFUSED (nothing was started): use --refusal-only, or --authorization=BH-O1 (the owner's scoped authorization)."); process.exit(4); }

const RUN = `fit-rr-${randomBytes(3).toString("hex")}`;
const NET = `${RUN}-net`, S3 = `${RUN}-offsite`;
const HOST = "recovery.fitworkoutfoodtracker.test", ORIGIN = `https://${HOST}`;
const DB = "fitworkoutfoodtracker_staging"; // "_staging": where create-staging-account.cjs may make its synthetic account
const REPO = "fit-recovery";
const EMAIL = "rehearsal@staging.example.com";
const pw = () => randomBytes(48).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
const secrets = new Set();
const secret = () => { const s = pw(); secrets.add(s); return s; };
const scrub = (s) => { let o = String(s ?? ""); for (const x of secrets) o = o.split(x).join("[redacted]"); return o; };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fit-rr-"));
const sha = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
const dirty = Boolean(spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: ROOT, encoding: "utf8" }).stdout.trim());
const OUT = path.join(process.env.REHEARSAL_OUT || path.join(ROOT, "..", "FitWorkoutFoodTracker-backups", "diagnostics", "recovery"), new Date().toISOString().replace(/[:.]/g, "-"));
fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(OUT, "run.log");
const note = (s) => fs.appendFileSync(LOG, `${scrub(s)}\n`);
const results = [], measures = {};
const check = (label, ok, detail = "") => {
  results.push({ label, ok: Boolean(ok), detail: scrub(detail) });
  const line = `${ok ? "PASS" : "FAIL"}  ${label}${detail !== "" ? `: ${scrub(detail)}` : ""}`;
  console.log(line); note(line);
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ sha, uncommittedChanges: dirty, mode: FULL ? "full (BH-O1)" : "refusal only", measures, results }, null, 2));
  return ok;
};
const docker = (a, opts = {}) => { const r = spawnSync("docker", a, { encoding: "utf8", windowsHide: true, maxBuffer: 256 * 2 ** 20, ...opts }); note(`$ docker ${a.join(" ").slice(0, 300)}\n${(r.stdout || "").slice(-6000)}${(r.stderr || "").slice(-3000)}[exit ${r.status}]`); return r; };
const must = (r, what) => { if (r.status !== 0) throw new Error(`${what}: exit ${r.status}: ${scrub(`${r.stdout || ""}${r.stderr || ""}`).slice(-900)}`); return (r.stdout || "").trim(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A command on a server, in deploy/, as root (dind has no other user). `env` reaches only that command. */
const on = (server, script, { env = {}, input } = {}) => docker(["exec", ...(input !== undefined ? ["-i"] : []), "-w", "/srv/fit/deploy", ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), server, "bash", "-c", script], input !== undefined ? { input } : {});
const COMPOSE = 'dc() { APP_IMAGE_TAG="${T:-r1}" docker compose -f compose.production.yml -f compose.single-server.yml -f compose.ci.yml --env-file production.env --env-file single-server.env "$@"; }; ';
const psql = (server, db, sql) => must(on(server, `${COMPOSE}dc exec -T db psql -U postgres -d ${db} -X -At -v ON_ERROR_STOP=1`, { input: sql }), "psql");
const DEPLOY_ENV = { DEPLOY_EXTRA_COMPOSE: "compose.ci.yml", SMOKE_CURL_OPTS: "--insecure" };
const put = (server, name, text, mode = "600") => must(on(server, `cat > '${name}' && chmod ${mode} '${name}'`, { input: text }), `write ${name}`);
/** The app as a person reaches it: Node on the server's own network, through Caddy, trusting only Caddy's CA. */
const node = (server, script, a, env = {}) => on(server, `${COMPOSE}dc exec -T proxy cat /data/caddy/pki/authorities/local/root.crt > /tmp/ca.crt; docker run --rm --network host --add-host ${HOST}:127.0.0.1 -v /tmp/ca.crt:/ca.crt:ro -v /srv/fit/scripts:/s:ro -e NODE_EXTRA_CA_CERTS=/ca.crt ${Object.keys(env).map((k) => `-e ${k}`).join(" ")} --entrypoint node ${REPO}-migrate:r1 /s/${script} ${a.map((x) => `'${x}'`).join(" ")}`, { env });

/** `docker save` on this PC into `docker load` on a server, as a registry pull would do. */
const ship = (server, images) => new Promise((done, fail) => {
  const save = spawn("docker", ["save", ...images], { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
  const load = spawn("docker", ["exec", "-i", server, "docker", "load"], { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] });
  save.stdout.pipe(load.stdin); load.on("error", fail); save.on("error", fail);
  load.on("exit", (c) => (c === 0 ? done() : fail(new Error(`docker load: exit ${c}`))));
});

const s3 = { key: `rr${randomBytes(6).toString("hex")}`, secret: secret() };
/** A new, empty server: its own disk, tools as cloud-init installs them, the deploy folder, and passwords of its own. */
async function newServer(name, bucket, recipient, images) {
  const t0 = Date.now();
  must(docker(["run", "-d", "--privileged", "--name", name, "--hostname", name, "--network", NET, "-v", `${name}-disk:/var/lib/docker`, "-e", "DOCKER_TLS_CERTDIR=", "docker:29-dind"]), "server");
  for (let i = 0; i < 90 && docker(["exec", name, "docker", "info"]).status !== 0; i++) await sleep(1000);
  must(docker(["exec", name, "apk", "add", "--no-cache", "bash", "age", "rclone", "curl", "openssl", "coreutils", "findutils", "grep", "sed", "gawk"]), "tools");
  must(docker(["exec", name, "mkdir", "-p", "/srv/fit/scripts", "/var/backups/fitworkoutfoodtracker", "/root/.config/rclone"]), "folders");
  must(docker(["cp", path.join(TMP, "deploy"), `${name}:/srv/fit/`]), "deploy folder");
  for (const f of ["staging-journey.cjs", "recovery-probe.cjs"]) must(docker(["cp", path.join(__dirname, f), `${name}:/srv/fit/scripts/${f}`]), f);
  must(docker(["exec", name, "sh", "-c", `chmod 755 /srv/fit/deploy/*.sh /srv/fit/deploy/postgres/*.sh; echo '127.0.0.1 ${HOST}' >> /etc/hosts`]), "modes");
  const p = { su: secret(), mig: secret(), app: secret() };
  put(name, "single-server.env", `APP_IMAGE_REPO=${REPO}\nPOSTGRES_DB=${DB}\nPOSTGRES_SUPERUSER_PASSWORD=${p.su}\nFIT_MIGRATOR_PASSWORD=${p.mig}\nFIT_APP_PASSWORD=${p.app}\nBACKUP_AGE_RECIPIENT=${recipient}\nBACKUP_RCLONE_REMOTE=offsite:${bucket}\nBACKUP_RETENTION_DAYS=14\n`);
  put(name, "production.env", `APP_IMAGE_TAG=set-by-deploy\nAPP_DOMAIN=${HOST}\nAPP_ORIGIN=${ORIGIN}\nAPP_DATABASE_URL=postgresql://fit_app:${p.app}@db:5432/${DB}?sslmode=require&connection_limit=10\nMIGRATION_DATABASE_URL=postgresql://fit_migrator:${p.mig}@db:5432/${DB}?sslmode=require\nREGISTRATION_ALLOWLIST=\n`);
  put(name, "/root/.config/rclone/rclone.conf", `[offsite]\ntype = s3\nprovider = Rclone\nendpoint = http://${S3}:8080\naccess_key_id = ${s3.key}\nsecret_access_key = ${s3.secret}\n`);
  await ship(name, images);
  return { p, seconds: Math.round((Date.now() - t0) / 1000) };
}
const healthy = async (server, service, seconds = 120) => { for (let i = 0; i < seconds; i += 2) { if (on(server, `${COMPOSE}docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q ${service})"`).stdout.trim() === "healthy") return true; await sleep(2000); } return false; };
/** What the data is, not only how much of it: per table, the row count and a hash of every row. Sign-ins are left out. */
const fingerprint = (server, db) => {
  const tables = psql(server, db, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('Session', 'AccountToken') ORDER BY 1;").split("\n");
  return psql(server, db, tables.map((t) => `SELECT '${t}', count(*), md5(coalesce(string_agg(md5(t::text), '' ORDER BY md5(t::text)), '')) FROM "${t}" t;`).join("\n"));
};
/**
 * Every table, column, index, constraint and enum, sorted by name. Two databases with the same answer have the same schema.
 * regclass needs ::text: on its own it sorts by object number, which a restore changes.
 */
const SCHEMA_SQL = `SELECT 'column', table_name, column_name, data_type, udt_name, is_nullable, coalesce(column_default, ''), coalesce(numeric_precision::text, ''), coalesce(numeric_scale::text, '') FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 2, 3;
SELECT 'index', tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 2, 3;
SELECT 'constraint', conrelid::regclass::text, conname, contype, convalidated, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 2, 3;
SELECT 'enum', t.typname, string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid GROUP BY 2 ORDER BY 2;`;
const canConnect = (server, role, password, db) => on(server, `docker run --rm --network fitworkoutfoodtracker_internal postgres:18-bookworm@${PG_DIGEST} psql "postgresql://${role}:$PW@db:5432/${db}?sslmode=require" -Atc 'select 1'`, { env: { PW: password } });
const PG_DIGEST = fs.readFileSync(path.join(ROOT, "deploy", "compose.single-server.yml"), "utf8").match(/postgres:18-bookworm@(sha256:[0-9a-f]{64})/)[1];
const CADDY = fs.readFileSync(path.join(ROOT, "deploy", "compose.production.yml"), "utf8").match(/image: (caddy:\S+)/)[1];
const MIGRATIONS = fs.readdirSync(path.join(ROOT, "prisma", "migrations")).filter((d) => /^\d{14}_/.test(d)).sort();
const servers = [];
/** CUT-2: every start of the database takes 8 s longer, as on a slow server, so nothing passes by being quick. */
const SLOW_START = `    entrypoint: ["bash", "-c", "sleep 8; exec docker-entrypoint.sh \\"$$@\\"", "--"]\n`;
/** For the steps that must fail because the bucket can't be reached: fail soon. */
const QUICK = { RCLONE_RETRIES: "1", RCLONE_LOW_LEVEL_RETRIES: "1", RCLONE_CONTIMEOUT: "5s" };
const said = (r) => `${r.stdout}${r.stderr}`;
const markOf = (server, db) => psql(server, "postgres", `SELECT coalesce(shobj_description(oid, 'pg_database'), 'none') FROM pg_database WHERE datname = '${db}';`);

/** CUT-1 to CUT-4 on a real PostgreSQL and bucket, as far as they can be shown with no migration applied. */
async function faultsWithoutMigrations(A, recipient, identity) {
  const live = () => must(on(A, "sha256sum production.env single-server.env"), "env files");
  put(A, "/root/backup.key", identity);
  psql(A, "postgres", "CREATE DATABASE fit_notes_staging;");
  psql(A, "fit_notes_staging", "CREATE TABLE note (id int PRIMARY KEY, body text); INSERT INTO note SELECT g, 'synthetic ' || g FROM generate_series(1, 500) g;");
  const before = live();
  const byHand = on(A, "./cutover.sh fit_notes_staging unapproved --no-pull", { env: DEPLOY_ENV });
  check("CUT-1: a database restore.sh didn't make is refused, and nothing changes", byHand.status === 4 && /isn't a verified restore/.test(said(byHand)) && live() === before, `exit ${byHand.status}`);
  // A real, readable backup of something that isn't this app: restore.sh loads it, then stops at its own checks.
  must(on(A, `set -o pipefail; ${COMPOSE}dc exec -T db pg_dump -U postgres -d fit_notes_staging -Fc | age -r ${recipient} -o /root/notes.age`), "a backup of other data");
  const stopped = on(A, "./restore.sh /root/notes.age /root/backup.key fit_partial_staging");
  check("CUT-1: a restore that stops partway fails, and its database stays marked incomplete", stopped.status !== 0 && !/RESTORE VERIFIED/.test(said(stopped)) && /^fit-restore: incomplete /.test(markOf(A, "fit_partial_staging")) && psql(A, "fit_partial_staging", "SELECT count(*) FROM note;") === "500", markOf(A, "fit_partial_staging"));
  const partial = on(A, "./cutover.sh fit_partial_staging unapproved --no-pull", { env: DEPLOY_ENV });
  check("CUT-1: and cutover.sh refuses it", partial.status === 4 && /mark: fit-restore: incomplete/.test(said(partial)) && live() === before, `exit ${partial.status}`);

  // The state a cutover leaves behind: a deployed release, and another database name, so a new database container.
  const names = { now: DB };
  const rename = (to) => { must(on(A, `sed -i 's#/${names.now}?#/${to}?#' production.env; sed -i 's#^POSTGRES_DB=.*#POSTGRES_DB=${to}#' single-server.env; echo r0 > .deployed-tag`), "rename"); names.now = to; };
  const container = () => on(A, `${COMPOSE}dc ps -q db`).stdout.trim();
  must(on(A, "sed 's/ --wait --wait-timeout 180 db/ db/' deploy.sh > deploy-nowait.sh && ! cmp -s deploy.sh deploy-nowait.sh && chmod 755 deploy-nowait.sh"), "deploy.sh as it was");
  psql(A, "postgres", "CREATE DATABASE fit_slow_staging TEMPLATE fit_notes_staging;");
  let c = container(); rename("fit_slow_staging");
  const old = on(A, "./deploy-nowait.sh unapproved --no-pull", { env: DEPLOY_ENV });
  check("CUT-2: the fault is real: without the wait, the backup finds the new database container still starting", container() !== c && old.status === 1 && /the backup failed/.test(said(old)), `exit ${old.status}`);
  await healthy(A, "db");
  c = container(); rename("fit_notes_staging");
  const waits = on(A, "./deploy.sh unapproved --no-pull", { env: DEPLOY_ENV });
  check("CUT-2: deploy.sh waits for it: the backup is made, and the migrate step is reached (and refuses the six)", container() !== c && waits.status === 1 && /backup: fit_notes_staging-/.test(said(waits)) && /REFUSED \(nothing was applied\)/.test(said(waits)), `exit ${waits.status}`);

  must(docker(["stop", S3]), "stop the offsite store");
  const noBucket = on(A, "./deploy.sh unapproved --no-pull", { env: { ...DEPLOY_ENV, ...QUICK } });
  check("CUT-3: with the bucket unreachable, a deploy stops at the backup, before the migrate step", noBucket.status === 1 && /the backup failed/.test(said(noBucket)) && !/migrations \(guarded/.test(said(noBucket)), `exit ${noBucket.status}`);
  const skipped = on(A, "./deploy.sh unapproved --no-pull --skip-backup", { env: { ...DEPLOY_ENV, ...QUICK } });
  check("CUT-3: --skip-backup goes on without it, says so, and the migrate step still refuses", skipped.status === 1 && /WARNING: no backup/.test(said(skipped)) && /REFUSED \(nothing was applied\)/.test(said(skipped)), `exit ${skipped.status}`);
  check("CUT-3: a mistyped option is refused", on(A, "./deploy.sh unapproved --skip-backups", { env: DEPLOY_ENV }).status === 4 && on(A, "./cutover.sh fit_slow_staging unapproved --skip-backup", { env: DEPLOY_ENV }).status === 4);
  must(docker(["start", S3]), "start the offsite store"); await sleep(3000);
  retention(A);
  check("no table of this app, and no migration history, was made by any of it", psql(A, DB, "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';") === "0" && psql(A, "fit_notes_staging", "SELECT string_agg(tablename, ',') FROM pg_tables WHERE schemaname = 'public';") === "note");
}
/** CUT-4: the retention covers the names used before a cutover, and nothing that isn't a backup. */
function retention(server) {
  const D = "/var/backups/fitworkoutfoodtracker";
  must(on(server, `cd ${D} && touch -d '15 days ago' fit_before_staging-20200101T000000Z.dump.age owners-note.txt other.dump.age && touch -d '13 days ago' fit_before_staging-20200102T000000Z.dump.age`), "old backups");
  const r = on(server, "./backup.sh");
  const left = must(on(server, `ls ${D}`), "list").split("\n");
  check("CUT-4: a backup under an earlier database name is deleted after 14 days; a newer one and other files stay", r.status === 0 && !left.includes("fit_before_staging-20200101T000000Z.dump.age") && ["fit_before_staging-20200102T000000Z.dump.age", "owners-note.txt", "other.dump.age"].every((f) => left.includes(f)), r.stdout.trim().split("\n").pop());
}

(async () => {
  // Before anything: images from this folder, by the real Dockerfile.
  must(docker(["build", "-q", "--target", "migrate", "-t", `${REPO}-migrate:unapproved`, "."], { cwd: ROOT }), "build migrate");
  const PG = `postgres:18-bookworm@${PG_DIGEST}`;
  for (const i of [PG, CADDY]) if (docker(["image", "inspect", i]).status !== 0) must(docker(["pull", "-q", i]), i);
  // A digest reference doesn't survive save and load, so the rehearsal's compose overlay names these by local tag.
  docker(["tag", PG, "fit-rr-postgres:pinned"]); docker(["tag", CADDY, "fit-rr-caddy:pinned"]);
  const images = [`${REPO}-migrate:unapproved`, "fit-rr-postgres:pinned", "fit-rr-caddy:pinned"];
  if (FULL) {
    fs.mkdirSync(path.join(TMP, "approved"));
    fs.writeFileSync(path.join(TMP, "approved", "list.json"), JSON.stringify(disposableApprovals(), null, 2));
    fs.writeFileSync(path.join(TMP, "approved", "Dockerfile"), `FROM ${REPO}-migrate:unapproved\nCOPY list.json ./prisma/approved-migrations.json\n`);
    must(docker(["build", "-q", "-t", `${REPO}-migrate:r1`, path.join(TMP, "approved")]), "build the rehearsal's migrate image");
    must(docker(["build", "-q", "--target", "runner", "-t", `${REPO}:r1`, "."], { cwd: ROOT }), "build app");
    images.push(`${REPO}-migrate:r1`, `${REPO}:r1`);
  } else {
    // deploy.sh wants both images of a tag present. This one never starts: the migrate step refuses first.
    must(docker(["build", "-q", "--target", "runner", "-t", `${REPO}:unapproved`, "."], { cwd: ROOT }), "build app");
    images.push(`${REPO}:unapproved`);
  }
  fs.cpSync(path.join(ROOT, "deploy"), path.join(TMP, "deploy"), { recursive: true, filter: (f) => !/\.env$/.test(f) && !/local-security/.test(f) });
  for (const f of fs.readdirSync(path.join(TMP, "deploy"), { recursive: true, encoding: "utf8" })) { const p = path.join(TMP, "deploy", f); if (fs.statSync(p).isFile()) fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n")); }
  // The only changes from a real server: Caddy's own CA, and the two pinned images by local tag.
  fs.writeFileSync(path.join(TMP, "deploy", "Caddyfile"), fs.readFileSync(path.join(TMP, "deploy", "Caddyfile"), "utf8").replace(/^\{\$APP_DOMAIN\} \{$/m, "{$APP_DOMAIN} {\n\ttls internal"));
  fs.writeFileSync(path.join(TMP, "deploy", "compose.ci.yml"), "services:\n  db:\n    image: fit-rr-postgres:pinned\n" + SLOW_START + "  proxy:\n    image: fit-rr-caddy:pinned\n");
  // backup.sh, restore.sh and cutover.sh address the running containers with the two real files only, so those must
  // resolve to the same images: the digest references are replaced in this copy.
  for (const [f, from, to] of [["compose.single-server.yml", PG, "fit-rr-postgres:pinned"], ["compose.production.yml", CADDY, "fit-rr-caddy:pinned"]]) { const p = path.join(TMP, "deploy", f); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(from, to)); }

  must(docker(["network", "create", NET]), "network");
  must(docker(["run", "-d", "--name", S3, "--network", NET, "-v", `${S3}-disk:/data`, "rclone/rclone", "serve", "s3", "/data", "--addr", ":8080", "--auth-key", `${s3.key},${s3.secret}`]), "offsite store");
  must(docker(["exec", S3, "mkdir", "-p", "/data/backups-a", "/data/backups-b"]), "buckets");
  // The owner's PC: the key pair is made here, and only the public half goes to a server.
  const key = must(docker(["run", "--rm", "docker:29-dind", "sh", "-c", "apk add -q --no-cache age >/dev/null 2>&1; age-keygen 2>/dev/null"]), "key pair").split("\n");
  const identity = `${key.join("\n")}\n`, recipient = key.find((l) => l.startsWith("# public key:")).split(": ")[1].trim();
  secrets.add(key.find((l) => l.startsWith("AGE-SECRET-KEY")));

  // ── Server A ──────────────────────────────────────────────────────────────────────────────────────────────────
  const A = `${RUN}-a`; servers.push(A);
  const a = await newServer(A, "backups-a", recipient, images);
  must(on(A, `${COMPOSE}dc up -d db`), "database");
  check("A: PostgreSQL starts from an empty volume", await healthy(A, "db"));
  check("A: TLS is on, and the roles exist", psql(A, DB, "SHOW ssl; SELECT string_agg(rolname, ',' ORDER BY rolname) FROM pg_roles WHERE rolname LIKE 'fit\\_%';") === "on\nfit_app,fit_migrator");
  const refused = on(A, `${COMPOSE}T=unapproved dc --profile migrate run --rm migrate`);
  check("A: with the committed registry, the guarded migrate step refuses (exit 4) and names the six", refused.status === 4 && /REFUSED \(nothing was applied\)/.test(refused.stderr + refused.stdout) && MIGRATIONS.slice(8).every((m) => (refused.stderr + refused.stdout).includes(m)), `exit ${refused.status}`);
  check("A: and the database is unchanged: no table, no type, no migration history", psql(A, DB, "SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public');") === "0");
  if (!FULL) return faultsWithoutMigrations(A, recipient, identity);

  const first = on(A, "./deploy.sh r1 --no-pull", { env: DEPLOY_ENV });
  if (!check("A: deploy.sh: empty database, 14 migrations by the guarded step, seed, app, HTTPS, smoke", first.status === 0 && /DEPLOYED r1/.test(first.stdout))) throw new Error(`first deploy: ${scrub(first.stdout + first.stderr).slice(-1500)}`);
  const recorded = psql(A, DB, `SELECT migration_name || ' ' || checksum || ' ' || applied_steps_count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY started_at;`).split("\n");
  // Prisma's checksum is of the file's bytes as they were in the image.
  const hashes = JSON.parse(must(on(A, `docker run --rm --entrypoint node ${REPO}-migrate:r1 -e 'const f=require("fs"),c=require("crypto");console.log(JSON.stringify(Object.fromEntries(f.readdirSync("prisma/migrations").filter((d)=>/^\\d{14}_/.test(d)).map((d)=>[d,c.createHash("sha256").update(f.readFileSync("prisma/migrations/"+d+"/migration.sql")).digest("hex")]))))'`), "file hashes"));
  check("A: Prisma recorded all 14, in order, once each, with the files' own checksums", recorded.length === 14 && recorded.every((r, i) => r === `${MIGRATIONS[i]} ${hashes[MIGRATIONS[i]]} 1`), `${recorded.length} recorded`);
  const drift = on(A, `${COMPOSE}dc --profile migrate run --rm --entrypoint sh migrate -c 'node node_modules/prisma/build/index.js migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code'`);
  check("A: no difference between the migrated database and schema.prisma", drift.status === 0, `exit ${drift.status}`);
  const schemaA = psql(A, DB, SCHEMA_SQL);
  fs.writeFileSync(path.join(OUT, "schema.txt"), schemaA);
  const count = (k) => schemaA.split("\n").filter((l) => l.startsWith(`${k}|`)).length;
  const sqlAll = MIGRATIONS.map((m) => fs.readFileSync(path.join(ROOT, "prisma", "migrations", m, "migration.sql"), "utf8")).join("\n");
  const names = (re) => [...new Set([...sqlAll.matchAll(re)].map((m) => m[1]))];
  const missing = [...names(/CREATE TABLE "(\w+)"/g).map((t) => `column|${t}|`), ...names(/CREATE (?:UNIQUE )?INDEX "(\w+)"/g).map((i) => `|${i}|`), ...names(/ADD CONSTRAINT "(\w+)"/g).map((c) => `|${c}|`), ...names(/CREATE TYPE "(\w+)"/g).map((e) => `enum|${e}|`)].filter((x) => !schemaA.includes(x));
  check("A: every table, index, key and enum the 14 files create is there", missing.length === 0, `${count("column")} columns, ${count("index")} indexes, ${count("constraint")} constraints, ${count("enum")} enums${missing.length ? `; missing ${missing.join(" ")}` : ""}`);
  check("A: every constraint is validated", !/^constraint\|[^|]*\|[^|]*\|[^|]*\|f\|/m.test(schemaA));
  check("A: fit_app has rows only: no schema change, no migration history", psql(A, DB, `SELECT has_schema_privilege('fit_app', 'public', 'CREATE'), has_table_privilege('fit_app', '_prisma_migrations', 'SELECT,INSERT,UPDATE,DELETE'), has_table_privilege('fit_app', '"User"', 'INSERT');`) === "f|f|t");
  check("A: the migrate step again changes nothing", on(A, `${COMPOSE}dc --profile migrate run --rm migrate`).status === 0 && psql(A, DB, SCHEMA_SQL) === schemaA);

  const userPw = secret();
  must(on(A, `${COMPOSE}dc --profile migrate run --rm -e STAGING_ACCOUNT_PASSWORD --entrypoint node migrate scripts/create-staging-account.cjs --email=${EMAIL}`, { env: { STAGING_ACCOUNT_PASSWORD: userPw } }), "synthetic account");
  const journey = node(A, "staging-journey.cjs", [ORIGIN], { STAGING_EMAIL: EMAIL, STAGING_PASSWORD: userPw });
  check("A: the workout-only user journey, over HTTPS", journey.status === 0 && /JOURNEY PASSED/.test(journey.stdout), `${(journey.stdout.match(/^PASS/gm) || []).length} steps${journey.status ? `; ${journey.stdout.split("\n").filter((l) => /FAIL|STOPPED/.test(l)).join("; ")}` : ""}`);
  const probe = (server, what, extra = [], env = {}) => { const r = node(server, "recovery-probe.cjs", [ORIGIN, what, ...extra], { PROBE_EMAIL: EMAIL, PROBE_PASSWORD: userPw, PROBE_COOKIE: "", ...env }); return r.stdout.trim(); };
  const signedIn = JSON.parse(probe(A, "login")); secrets.add(signedIn.cookie.split("=").pop());
  check("A: a sign-in that will be in the backup works", probe(A, "session", [], { PROBE_COOKIE: signedIn.cookie }) === "200");

  // ── Backup, then more use, then the server is gone ────────────────────────────────────────────────────────────
  const tB = Date.now();
  const backup = on(A, "./backup.sh");
  measures.backupSeconds = Math.round((Date.now() - tB) / 1000);
  check("A: backup.sh: dumped, listed, encrypted, copied offsite and compared", backup.status === 0 && /copied and checked/.test(backup.stdout), backup.stdout.split("\n")[0]);
  const before = fingerprint(A, DB);
  fs.writeFileSync(path.join(OUT, "fingerprint-at-backup.txt"), before);
  const takenAt = Date.now();
  await sleep(5000);
  check("A: a workout after the backup (it will be lost, and that is measured)", probe(A, "workout", ["After the backup"]) === "200 200");
  const lostAt = Date.now();
  measures.dataLossWindowSeconds = Math.round((lostAt - takenAt) / 1000);
  must(docker(["rm", "-f", A]), "destroy A"); must(docker(["volume", "rm", `${A}-disk`]), "destroy A's disk");
  check("A is destroyed: the container and its disk (app, database, local backups, env files) no longer exist", docker(["inspect", A]).status !== 0 && docker(["volume", "inspect", `${A}-disk`]).status !== 0);

  // ── Server B: from the offsite copy and the owner's key only ──────────────────────────────────────────────────
  const B = `${RUN}-b`; servers.push(B);
  const tR = Date.now();
  const b = await newServer(B, "backups-b", recipient, images);
  measures.newServerSeconds = b.seconds;
  check("B: new passwords, none of A's", Object.values(b.p).every((x) => !Object.values(a.p).includes(x)));
  const file = must(on(B, "rclone lsf offsite:backups-a --include '*.dump.age' | sort | tail -1"), "newest offsite backup");
  must(on(B, `mkdir -p /root/fetch && rclone copy "offsite:backups-a/${file}" /root/fetch`), "fetch");
  const enc = `/root/fetch/${file}`;
  check("B: the offsite file is encrypted, and isn't readable as a dump", on(B, `head -c 21 "${enc}" | grep -q age-encryption.org && ! grep -aq PGDMP "${enc}"`).status === 0, file);
  must(on(B, `${COMPOSE}dc up -d db`), "database B"); await healthy(B, "db");
  // The key as the owner's written copy: the text alone, back into a new file.
  put(B, "/root/backup.key", identity);
  const wrong = on(B, `age-keygen -o /root/wrong.key 2>/dev/null; ./restore.sh "${enc}" /root/wrong.key wrong_key_staging`);
  check("B: another key can't open it, and nothing is created", wrong.status !== 0 && psql(B, "postgres", "SELECT count(*) FROM pg_database WHERE datname = 'wrong_key_staging';") === "0");
  const broken = on(B, `cp "${enc}" /root/broken.age && printf 'X' | dd of=/root/broken.age bs=1 seek=$(( $(stat -c %s /root/broken.age) / 2 )) conv=notrunc 2>/dev/null; ./restore.sh /root/broken.age /root/backup.key broken_staging`);
  check("B: a file changed by one byte is refused, and nothing is created", broken.status !== 0 && psql(B, "postgres", "SELECT count(*) FROM pg_database WHERE datname = 'broken_staging';") === "0");
  const R1 = "fit_restored_1_staging";
  const tRestore = Date.now();
  const restored = on(B, `./restore.sh "${enc}" /root/backup.key ${R1}`);
  measures.restoreSeconds = Math.round((Date.now() - tRestore) / 1000);
  if (!check("B: restore.sh into a new database", restored.status === 0 && /RESTORE VERIFIED/.test(restored.stdout), restored.stdout.split("\n").find((l) => l.startsWith("restored into")) || scrub(restored.stderr).slice(-300))) throw new Error("restore failed");
  const schemaB = psql(B, R1, SCHEMA_SQL);
  fs.writeFileSync(path.join(OUT, "schema-restored.txt"), schemaB);
  check("B: the schema is identical to A's", schemaB === schemaA);
  const after = fingerprint(B, R1);
  check("B: every row of every table is identical to A's at the backup", after === before, `${before.split("\n").length} tables`);
  check("B: no session or emailed link came back", psql(B, R1, `SELECT (SELECT count(*) FROM "Session") + (SELECT count(*) FROM "AccountToken");`) === "0");
  check("B: a restore over the live name is refused", on(B, `./restore.sh "${enc}" /root/backup.key ${DB}`).status === 4);
  const cut = on(B, `./cutover.sh ${R1} r1 --no-pull`, { env: DEPLOY_ENV });
  measures.recoverySeconds = Math.round((Date.now() - tR) / 1000);
  if (!check("B: cutover.sh: the app serves the restored database, healthy, over HTTPS", cut.status === 0 && /CUTOVER DONE/.test(cut.stdout), `${measures.recoverySeconds} s from no server to serving`)) throw new Error(`cutover: ${scrub(cut.stdout + cut.stderr).slice(-1500)}`);
  check("B: the sign-in from before the loss is refused", probe(B, "session", [], { PROBE_COOKIE: signedIn.cookie }) === "401");
  const again = JSON.parse(probe(B, "login")); secrets.add(again.cookie.split("=").pop());
  check("B: the same person signs in with their password", again.status === 200);
  const kept = JSON.parse(probe(B, "names", [], { PROBE_COOKIE: again.cookie }));
  check("B: the workout before the backup is there; the one after it is lost, as expected", kept.some((n) => n.startsWith("Staging workout")) && !kept.includes("After the backup"), kept.join(", "));
  const j2 = node(B, "staging-journey.cjs", [ORIGIN], { STAGING_EMAIL: EMAIL, STAGING_PASSWORD: userPw });
  check("B: the whole user journey works on the restored data", j2.status === 0 && /JOURNEY PASSED/.test(j2.stdout), j2.stdout.split("\n").filter((l) => /FAIL|STOPPED/.test(l)).join("; "));
  check("B: A's passwords don't work here", canConnect(B, "fit_app", a.p.app, R1).status !== 0 && canConnect(B, "fit_migrator", a.p.mig, R1).status !== 0 && canConnect(B, "fit_app", b.p.app, R1).stdout.trim() === "1");
  check("B: fit_app still has rows only", psql(B, R1, `SELECT has_schema_privilege('fit_app', 'public', 'CREATE'), has_table_privilege('fit_app', '_prisma_migrations', 'SELECT,INSERT,UPDATE,DELETE'), has_table_privilege('fit_app', '"User"', 'INSERT');`) === "f|f|t");
  const bk = on(B, "./backup.sh");
  const fileB = must(on(B, "rclone lsf offsite:backups-b --include '*.dump.age' | sort | tail -1"), "B's backup");
  check("B: its own backup reaches the new destination, and A's is untouched", bk.status === 0 && fileB.startsWith(R1) && must(on(B, "rclone lsf offsite:backups-a"), "A's").split("\n").includes(file), fileB);

  // ── Bad data on a live server: restore beside it, and switch, while people are writing ────────────────────────
  const R2 = "fit_restored_2_staging";
  const r2 = on(B, `rclone copy "offsite:backups-b/${fileB}" /root/fetch && ./restore.sh "/root/fetch/${fileB}" /root/backup.key ${R2}`);
  check("B: the new destination's backup restores too", r2.status === 0 && /RESTORE VERIFIED/.test(r2.stdout));
  const writer = JSON.parse(probe(B, "login")); secrets.add(writer.cookie.split("=").pop());
  const hammer = spawn("docker", ["exec", "-w", "/srv/fit/deploy", "-e", `PROBE_COOKIE=${writer.cookie}`, B, "bash", "-c", `docker run --rm --network host --add-host ${HOST}:127.0.0.1 -v /tmp/ca.crt:/ca.crt:ro -v /srv/fit/scripts:/s:ro -e NODE_EXTRA_CA_CERTS=/ca.crt -e PROBE_COOKIE --entrypoint node ${REPO}-migrate:r1 /s/recovery-probe.cjs ${ORIGIN} hammer 90`], { windowsHide: true });
  let hammered = ""; hammer.stdout.on("data", (d) => { hammered += d; });
  const ended = new Promise((r) => hammer.on("exit", r));
  await sleep(6000);
  const tC = Date.now();
  const cut2 = on(B, `./cutover.sh ${R2} r1 --no-pull`, { env: DEPLOY_ENV });
  measures.cutoverSeconds = Math.round((Date.now() - tC) / 1000);
  const frozen = fingerprint(B, R1);
  await ended;
  const seen = JSON.parse(hammered.trim().split("\n").pop() || "{}");
  check("B: a cutover while someone is writing succeeds", cut2.status === 0 && /CUTOVER DONE/.test(cut2.stdout), `${measures.cutoverSeconds} s; the writer's answers: ${JSON.stringify(seen)}`);
  check("B: writes were accepted before it, and none with the old sign-in after it", (seen[200] || 0) > 0 && (seen[401] || 0) > 0);
  check("B: no split brain: the old database didn't change after it was fenced", fingerprint(B, R1) === frozen);
  check("B: and refuses both roles, though their passwords are right", canConnect(B, "fit_app", b.p.app, R1).status !== 0 && canConnect(B, "fit_migrator", b.p.mig, R1).status !== 0 && canConnect(B, "fit_app", b.p.app, R2).status === 0);
  check("B: the app is connected only to the new database", psql(B, "postgres", "SELECT string_agg(DISTINCT datname, ',') FROM pg_stat_activity WHERE usename = 'fit_app';") === R2);
  const back = on(B, `./cutover.sh ${R1} r1 --no-pull`, { env: DEPLOY_ENV });
  check("B: going back works, and fences the other one", back.status === 0 && canConnect(B, "fit_app", b.p.app, R2).status !== 0 && canConnect(B, "fit_app", b.p.app, R1).status === 0);

  // ── CUT-1 to CUT-3 on the real schema, with the app serving ───────────────────────────────────────────────────
  const serving = () => JSON.parse(probe(B, "login")).status === 200 && psql(B, "postgres", "SELECT string_agg(DISTINCT datname, ',') FROM pg_stat_activity WHERE usename = 'fit_app';") === R1;
  // The same backup without its last 20 bytes, so inside its last table's data: the tables are made first, and the keys
  // and unique rules last. Not a share of the file: in a small backup most of it is the list of what to make.
  must(on(B, `set -e; umask 077; age -d -i /root/backup.key -o /root/whole "/root/fetch/${fileB}"; head -c -20 /root/whole > /root/short; age -r ${recipient} -o /root/short.age /root/short; shred -u /root/whole /root/short`), "a backup cut short");
  const R3 = "fit_restored_3_staging";
  const short = on(B, `./restore.sh /root/short.age /root/backup.key ${R3}`);
  const shape = psql(B, R3, `SELECT to_regclass('"Session"') IS NOT NULL AND to_regclass('_prisma_migrations') IS NOT NULL, (SELECT count(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'f');`);
  check("CUT-1: a restore cut short leaves every table and no foreign key, which the old check accepted", short.status !== 0 && shape === "t|0", `${shape}; ${markOf(B, R3)}`);
  const toShort = on(B, `./cutover.sh ${R3} r1 --no-pull`, { env: DEPLOY_ENV });
  check("CUT-1: cutover.sh refuses it, and the app keeps serving", toShort.status === 4 && /mark: fit-restore: incomplete/.test(said(toShort)) && serving(), `exit ${toShort.status}`);
  must(docker(["stop", S3]), "stop the offsite store");
  const noBucket = on(B, `./cutover.sh ${R2} r1 --no-pull`, { env: { ...DEPLOY_ENV, ...QUICK } });
  check("CUT-3: with the bucket unreachable it stops before touching anything, and the app keeps serving", noBucket.status === 1 && /Nothing was changed/.test(said(noBucket)) && serving(), `exit ${noBucket.status}`);
  psql(B, "postgres", `ALTER DATABASE ${R1} WITH ALLOW_CONNECTIONS false;`);
  const unreadable = on(B, `./cutover.sh ${R2} r1 --no-pull`, { env: { ...DEPLOY_ENV, ...QUICK } });
  check("CUT-3: a live database that can't be opened isn't skipped silently", unreadable.status === 1 && /can't be read/.test(said(unreadable)), `exit ${unreadable.status}`);
  const without = on(B, `./cutover.sh ${R2} r1 --no-pull --skip-last-backup`, { env: { ...DEPLOY_ENV, ...QUICK } });
  check("CUT-3: --skip-last-backup finishes the cutover with both of those broken", without.status === 0 && /WARNING: no last backup/.test(said(without)) && /CUTOVER DONE/.test(said(without)) && JSON.parse(probe(B, "login")).status === 200, `exit ${without.status}`);
  psql(B, "postgres", `ALTER DATABASE ${R1} WITH ALLOW_CONNECTIONS true;`);
  must(docker(["start", S3]), "start the offsite store"); await sleep(3000);
  const failed = on(B, `./cutover.sh ${R1} no-such-release --no-pull`, { env: DEPLOY_ENV });
  check("CUT-3: a release that fails after the switch says the app is down, and that the new database may hold new rows", failed.status === 1 && /THE APP IS NOT RUNNING/.test(said(failed)) && /may already hold new rows/.test(said(failed)), `exit ${failed.status}`);
  check("CUT-3: and deploy.sh finishes it, as the message says", on(B, "./deploy.sh r1 --no-pull", { env: DEPLOY_ENV }).status === 0 && serving());
  retention(B);

  const badTag = on(B, `./cutover.sh ${DB} r1 --no-pull`, { env: DEPLOY_ENV });
  check("B: a cutover to a database without the app's tables is refused, and the live one keeps serving", badTag.status === 4 && canConnect(B, "fit_app", b.p.app, R1).status === 0 && JSON.parse(probe(B, "login")).status === 200);

  // ── A server that was replaced but is still running ───────────────────────────────────────────────────────────
  const fenced = on(B, "./cutover.sh --fence");
  const offsiteBefore = must(on(B, "rclone lsf offsite:backups-b"), "list");
  check("a replaced server, fenced: it serves nothing, and its database refuses the app", fenced.status === 0 && canConnect(B, "fit_app", b.p.app, R1).status !== 0 && on(B, `curl -sk --max-time 5 ${ORIGIN}/api/health`).status !== 0);
  check("and it can't deploy, cut over, or send a stale backup offsite", on(B, "./deploy.sh r1 --no-pull", { env: DEPLOY_ENV }).status === 4 && on(B, `./cutover.sh ${R2} r1 --no-pull`).status === 4 && on(B, "./backup.sh").status === 4 && must(on(B, "rclone lsf offsite:backups-b"), "list") === offsiteBefore);
  const logs = on(B, `${COMPOSE}dc logs --no-color`).stdout;
  check("no password, sign-in or address in any container's log", ![...secrets, EMAIL].some((s) => s && logs.includes(s)));
})().catch((e) => check("the run", false, e.message)).finally(() => {
  for (const s of servers) { docker(["rm", "-f", s]); docker(["volume", "rm", `${s}-disk`]); }
  docker(["rm", "-f", S3]); docker(["volume", "rm", `${S3}-disk`]); docker(["network", "rm", NET]);
  // The images of this run, above all the one that carries the throwaway approval list.
  for (const i of FULL ? [`${REPO}-migrate:r1`, `${REPO}:r1`] : [`${REPO}:unapproved`]) docker(["rmi", i]);
  fs.rmSync(TMP, { recursive: true, force: true });
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${failed ? "REHEARSAL FAILED" : "REHEARSAL PASSED"} (${FULL ? "full, BH-O1" : "refusal only"}): ${results.length - failed} of ${results.length}. ${JSON.stringify(measures)}\nEvidence: ${OUT}`);
  process.exitCode = failed ? 1 : 0;
});
