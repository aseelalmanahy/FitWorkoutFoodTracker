// What deploy/cutover.sh decides, and in which order (CUT-1, CUT-3). The real script, in a scratch folder, with stand-ins
// for docker, backup.sh and deploy.sh that only write down what they were asked. deploy.sh's stand-in always fails: a
// migration, a release or a recovery is never pretended here. Those are proven by scripts/recovery-rehearsal.cjs.
//   node --test scripts/cutover-script.test.cjs      (no database, no Docker)
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// Not the "bash" in System32, which is WSL's.
const BASH = process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : "bash";
const skip = process.platform === "win32" && !fs.existsSync(BASH) ? "Git Bash isn't installed" : false;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "deploy", f), "utf8").replace(/\r\n/g, "\n");
const OLD = "fit_old_staging", NEW = "fit_new_staging";
const VERIFIED = "fit-restore: verified 2026-12-31T00:00:00Z";

const DOCKER = `#!/usr/bin/env bash
all="$*"
case "$all" in
  *shobj_description*) cat "$FAKE/mark"; exit 0;;
  *"COMMENT ON DATABASE"*) echo "mark: $all" >> "$FAKE/calls"; exit 0;;
  *"REVOKE CONNECT"*) echo fence >> "$FAKE/calls"; exit 0;;
  *"GRANT CONNECT"*) echo open >> "$FAKE/calls"; exit 0;;
  *'DELETE FROM "Session"'*) echo sign-out >> "$FAKE/calls"; exit 0;;
  *"FROM pg_database WHERE"*) echo 1; exit 0;;
  *has_database_privilege*|*pg_stat_activity*) echo 0; exit 0;;
  *_prisma_migrations*) echo t; exit 0;;
  *'"User"'*) [ -e "$FAKE/unreadable" ] && { echo "FATAL: can't connect" >&2; exit 2; }; echo t; exit 0;;
  *"stop app"*) echo stop >> "$FAKE/calls"; exit 0;;
  *"ps -q --status running app"*) [ -e "$FAKE/running" ] && echo abc123; exit 0;;
esac
echo "unexpected: $all" >> "$FAKE/calls"; exit 9
`;
/** Runs cutover.sh once. `backup`: the exit code of backup.sh's stand-in. */
function run(args, { mark = VERIFIED, backup = 0, unreadable = false, running = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fit-cutover-"));
  try {
    const put = (f, text) => fs.writeFileSync(path.join(dir, f), text, { mode: 0o755 });
    fs.mkdirSync(path.join(dir, "bin"));
    put("bin/docker", DOCKER); put("bin/systemctl", "#!/usr/bin/env bash\nexit 1\n");
    put("cutover.sh", read("cutover.sh"));
    put("backup.sh", `#!/usr/bin/env bash\necho backup >> "$FAKE/calls"\nexit ${backup}\n`);
    put("deploy.sh", '#!/usr/bin/env bash\necho "deploy.sh $*" >> "$FAKE/calls"\nexit 1\n');
    const env = { "production.env": `APP_DATABASE_URL=postgresql://fit_app:x@db:5432/${OLD}?sslmode=require\nMIGRATION_DATABASE_URL=postgresql://fit_migrator:y@db:5432/${OLD}?sslmode=require\n`, "single-server.env": `POSTGRES_DB=${OLD}\n` };
    for (const [f, text] of Object.entries(env)) put(f, text);
    put(".deployed-tag", "r0\n"); put("mark", mark); put("calls", "");
    if (unreadable) put("unreadable", ""); if (running) put("running", "");
    const r = spawnSync(BASH, ["-c", 'export FAKE="$PWD" PATH="$PWD/bin:$PATH"; ./cutover.sh "$@"', "cutover", ...args], { cwd: dir, encoding: "utf8" });
    const now = (f) => fs.readFileSync(path.join(dir, f), "utf8");
    return { status: r.status, out: r.stdout + r.stderr, calls: now("calls").trim().split("\n").filter(Boolean), untouched: Object.entries(env).every(([f, t]) => now(f) === t), named: now("single-server.env").trim() };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("CUT-1: a database that isn't a finished, verified restore is refused before anything happens", { skip }, () => {
  for (const mark of ["", "fit-restore: incomplete 2026-12-31T00:00:00Z", "verified", "someone's note"]) {
    const r = run([NEW, "r1"], { mark });
    assert.equal(r.status, 4, r.out); assert.match(r.out, /isn't a verified restore/);
    assert.deepEqual(r.calls, []); assert.ok(r.untouched);
  }
});

test("CUT-1: a verified restore, and the database that was live before, are accepted; the old one is marked for going back", { skip }, () => {
  for (const mark of [VERIFIED, "fit-cutover: was live until 2026-12-31T00:00:00Z"]) {
    const r = run([NEW, "r1", "--no-pull"], { mark });
    assert.deepEqual(r.calls.map((c) => c.split(":")[0]), ["backup", "stop", "fence", "mark", "open", "sign-out", "deploy.sh r1 --no-pull"], r.out);
    assert.match(r.calls[3], new RegExp(`COMMENT ON DATABASE "${OLD}" IS 'fit-cutover: was live until `));
    assert.equal(r.named, `POSTGRES_DB=${NEW}`);
  }
});

test("CUT-3: when the last backup can't be made, it stops with the app still serving, and says how to go on", { skip }, () => {
  for (const [o, calls] of [[{ backup: 1 }, ["backup"]], [{ unreadable: true }, []]]) {
    const r = run([NEW, "r1"], o);
    assert.equal(r.status, 1, r.out); assert.match(r.out, /Nothing was changed/); assert.match(r.out, /--skip-last-backup/);
    assert.deepEqual(r.calls, calls); assert.ok(r.untouched);
  }
});

test("CUT-3: --skip-last-backup goes on without it, even when the live database can't be read, and says so", { skip }, () => {
  const r = run([NEW, "r1", "--no-pull", "--skip-last-backup"], { backup: 1, unreadable: true });
  assert.match(r.out, /WARNING: no last backup/);
  assert.ok(!r.calls.includes("backup")); assert.equal(r.calls.at(-1), "deploy.sh r1 --no-pull --skip-backup");
});

test("CUT-3: after a failed release, it says whether the app runs on the new database, and that it may hold new rows", { skip }, () => {
  const up = run([NEW, "r1"], { running: true }), down = run([NEW, "r1"]);
  for (const r of [up, down]) { assert.equal(r.status, 1); assert.match(r.out, new RegExp(`${NEW} may already hold new rows`)); }
  assert.match(up.out, /THE APP IS RUNNING on fit_new_staging/); assert.match(down.out, /THE APP IS NOT RUNNING/);
});

test("an unknown option is refused, not ignored", { skip }, () => {
  const r = run([NEW, "r1", "--skip-backups"]);
  assert.equal(r.status, 4, r.out); assert.deepEqual(r.calls, []); assert.ok(r.untouched);
});
