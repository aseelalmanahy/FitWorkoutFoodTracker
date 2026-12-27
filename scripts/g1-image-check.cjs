// G1: builds the production image and checks it end to end on this PC, with disposable data only, then removes what it
// started. Needs Docker running, which is the owner's G1 approval (start Docker Desktop; base images are downloaded):
//   node scripts/g1-image-check.cjs --approval=G1
// Steps, each recorded with its result and timing in Desktop\FitWorkoutFoodTracker-backups\diagnostics\g1\<time>\:
//   1. build the runner (workout-only, so without the meal model) and migrate targets
//   2. scan every layer: no env file, local account file, Git folder, evaluation photo or dump, and none of this
//      machine's secret values (found by value, never printed)
//   3. a throwaway PostgreSQL 18 container on a private network, with TLS (the preflight requires it off-host)
//   4. the startup preflight refuses weak settings: a weak database password, an http origin, and a food setting
//   5. migrations with the migrate image; then the app, read-only, no capabilities, at Compose's memory limit, its heap pinned
//   6. /api/health; sign-in; one workout-plan photo, read on-device; Food/Nutrition not found
//   7. memory (cgroup, current and peak) after each step; an export at MAX_EXPORT_ROWS while a second is refused, one over it (413)
//   8. docker stop: a clean exit within its grace period
// Nothing touches this machine's PostgreSQL service, its databases or its env files; every container, network and
// image it makes is named fit-g1-* and removed at the end (the built images are kept only with --keep-images).
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { localSecrets, scanTree } = require("./lib/image-scan.cjs");

const ROOT = path.join(__dirname, "..");
const DESKTOP = path.resolve(ROOT, "..");
const refuse = (m) => { console.error(`REFUSED (nothing was started): ${m}`); process.exit(4); };
const args = process.argv.slice(2);
if (!args.includes("--approval=G1") || args.some((a) => !["--approval=G1", "--keep-images", "--disposable-migrations"].includes(a))) refuse("use --approval=G1 (the owner's recorded G1 approval), optionally --keep-images and --disposable-migrations.");
// --disposable-migrations: for a G1 run while migrations are still unapproved. Step 5 then requires the guarded migrate
// image to REFUSE (exit 4, nothing applied), and only after that applies the migrations to the throwaway container
// database with Prisma from the same image. It never changes prisma/approved-migrations.json, touches nothing outside
// the fit-g1-* containers, and the result says the guarded path must be run again once the migrations are approved.
const DISPOSABLE_MIGRATIONS = args.includes("--disposable-migrations");

// Windows' own tar (bsdtar). Run from Git Bash, a bare "tar" is GNU tar, which reads "C:\..." as a remote host:path
// ("Cannot connect to C: resolve failed"), so G1 failed at step 2 there.
const TAR = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
const docker = (a, opts = {}) => spawnSync("docker", a, { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 2 ** 20, ...opts });
if (docker(["version", "--format", "{{.Server.Version}}"]).status !== 0) refuse("Docker isn't running. Starting Docker Desktop is part of the G1 approval.");
const sha = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
if (spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: ROOT, encoding: "utf8" }).stdout.trim()) refuse("the working tree has uncommitted changes, so the image wouldn't match a commit.");

const RUN = `fit-g1-${randomBytes(3).toString("hex")}`;
const IMAGE = `fitworkoutfoodtracker:g1-${sha}`, MIGRATE = `fitworkoutfoodtracker:g1-${sha}-migrate`;
const NET = `${RUN}-net`, DB = `${RUN}-db`, APP = `${RUN}-app`;
const DB_PW = randomBytes(24).toString("base64url"), USER_PW = randomBytes(18).toString("base64url");
const DB_NAME = "fit_g1_rehearsal";
const ORIGIN = "https://g1.example.invalid";
const PORT = 3990;
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const OUT = path.join(DESKTOP, "FitWorkoutFoodTracker-backups", "diagnostics", "g1", stamp);
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const secrets = new Set([DB_PW, USER_PW]);
const scrub = (s) => { let o = String(s); for (const x of secrets) o = o.split(x).join("[redacted]"); return o; };
const record = (step, ok, detail = {}) => { results.push({ step, ok, ...detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail.note ? `: ${detail.note}` : ""}`); fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ sha, image: IMAGE, results }, null, 2)); };
const must = (r, what) => { if (r.status !== 0) throw new Error(`${what} failed: ${scrub((r.stderr || r.stdout || "").slice(-800))}`); return r.stdout; };
const timed = (fn) => { const t0 = Date.now(); const v = fn(); return [v, Math.round((Date.now() - t0) / 1000)]; };
const memory = () => {
  const r = docker(["exec", APP, "sh", "-c", "cat /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.peak 2>/dev/null || cat /sys/fs/cgroup/memory/memory.usage_in_bytes /sys/fs/cgroup/memory/memory.max_usage_in_bytes"]);
  const [cur, peak] = r.stdout.trim().split(/\s+/).map(Number);
  // memory.peak counts reclaimable file cache (the image's files the app reads), which Linux lets grow to the limit
  // and reclaims under pressure. What can get the process killed is anonymous memory, and the kernel's own OOM count.
  const s = docker(["exec", APP, "sh", "-c", "grep -E '^(anon|file) ' /sys/fs/cgroup/memory.stat; grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events"]).stdout;
  const v = (k) => Number((s.match(new RegExp(`^${k} (\\d+)`, "m")) || [])[1] ?? NaN);
  return { currentMB: Math.round(cur / 2 ** 20), peakMB: Math.round(peak / 2 ** 20), anonMB: Math.round(v("anon") / 2 ** 20), fileMB: Math.round(v("file") / 2 ** 20), oomEvents: v("oom"), oomKills: v("oom_kill") };
};
/** Samples anonymous memory every 250 ms while `work` runs, without blocking it, and returns the highest seen. */
async function sampleAnonWhile(work) {
  const { execFile } = require("node:child_process");
  let max = 0, done = false;
  const loop = (async () => {
    while (!done) {
      const out = await new Promise((res) => execFile("docker", ["exec", APP, "grep", "^anon ", "/sys/fs/cgroup/memory.stat"], { windowsHide: true }, (_, so) => res(so || "")));
      const n = Number((out.match(/^anon (\d+)/m) || [])[1] ?? 0);
      if (n > max) max = n;
      await new Promise((r) => setTimeout(r, 250));
    }
  })();
  try { return { result: await work(), maxAnonMB: Math.round(max / 2 ** 20) }; } finally { done = true; await loop; }
}
const appEnv = (over = {}) => Object.entries({ NODE_ENV: "production", APP_ORIGIN: ORIGIN, DATABASE_URL: `postgresql://postgres:${DB_PW}@${DB}:5432/${DB_NAME}?sslmode=require`, TRUST_PROXY_HOPS: "1", RELEASE_SCOPE: "workout-only", ...over }).flatMap(([k, v]) => ["-e", `${k}=${v}`]);
// The app's memory limit comes from Compose (the app service's mem_limit, the first one in the file), so G1 always
// checks what would be deployed.
const APP_MEMORY_MB = Number(fs.readFileSync(path.join(ROOT, "deploy", "compose.production.yml"), "utf8").match(/^\s+mem_limit:\s*(\d+)m\s*$/m)[1]);
const HARDENED = ["--read-only", "--tmpfs", "/tmp", "--tmpfs", "/app/.next/cache", "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", "--memory", `${APP_MEMORY_MB}m`, "--cpus", "1.5", "--pids-limit", "256"];
const psql = (sql) => must(docker(["exec", "-e", `PGPASSWORD=${DB_PW}`, DB, "psql", "-U", "postgres", "-d", DB_NAME, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql]), "psql");
const BASE = `http://127.0.0.1:${PORT}`;
const headers = (cookie) => ({ Origin: ORIGIN, "X-Forwarded-For": "203.0.113.10", "X-Forwarded-Proto": "https", ...(cookie ? { Cookie: cookie } : {}) });

async function waitHealthy(name, seconds) {
  for (let i = 0; i < seconds; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return true; } catch { /* not yet */ }
    if (docker(["inspect", "-f", "{{.State.Running}}", name]).stdout.trim() !== "true") return false;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

(async () => {
  try {
    // 1. Build.
    const [, buildS] = timed(() => must(docker(["build", "--target", "runner", "-t", IMAGE, "."], { cwd: ROOT }), "build (runner)"));
    must(docker(["build", "--target", "migrate", "-t", MIGRATE, "."], { cwd: ROOT }), "build (migrate)");
    const size = Math.round(Number(docker(["image", "inspect", "-f", "{{.Size}}", IMAGE]).stdout.trim()) / 2 ** 20);
    record("1. production image builds", true, { note: `${IMAGE}, ${size} MB, ${buildS} s` });

    // 2. Layers.
    const scanDir = fs.mkdtempSync(path.join(os.tmpdir(), "fit-g1-layers-"));
    try {
      const tar = path.join(scanDir, "image.tar");
      must(docker(["save", "-o", tar, IMAGE]), "docker save");
      const outer = path.join(scanDir, "outer");
      fs.mkdirSync(outer);
      must(spawnSync(TAR, ["-xf", tar, "-C", outer], { encoding: "utf8" }), "unpack the image");
      fs.rmSync(tar);
      const files = [];
      const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else files.push(f); } };
      walk(outer);
      const envFiles = ["FitWorkoutFoodTracker", "FitWorkoutFoodTracker-review", "FitWorkoutFoodTracker-release", "FitWorkoutFoodTracker-ux"].flatMap((f) => [".env", ".env.test", ".env.review", ".env.isolated", "demo-account.local.md", "review-account.local.md", "review-tester-1.local.md", "review-tester-2.local.md"].map((n) => path.join(DESKTOP, f, n)));
      const values = localSecrets(envFiles);
      const findings = [];
      let layers = 0;
      for (const f of files) {
        const head = Buffer.alloc(262);
        const fd = fs.openSync(f, "r"); fs.readSync(fd, head, 0, 262, 0); fs.closeSync(fd);
        const isTar = head.subarray(257, 262).toString("latin1") === "ustar" || (head[0] === 0x1f && head[1] === 0x8b);
        if (!isTar) continue;
        layers++;
        const dir = path.join(scanDir, `layer-${layers}`);
        fs.mkdirSync(dir);
        spawnSync(TAR, ["-xf", f, "-C", dir], { encoding: "utf8" }); // whiteouts and device files may warn; files are what's scanned
        findings.push(...scanTree(dir, values).map((x) => ({ layer: layers, ...x })));
        fs.rmSync(dir, { recursive: true, force: true });
      }
      fs.writeFileSync(path.join(OUT, "layer-findings.json"), JSON.stringify(findings, null, 2));
      record("2. no credentials or local files in any layer", findings.length === 0 && layers > 0, { note: `${layers} layers, ${values.length} local secret values searched for, ${findings.length} findings` });
    } finally { fs.rmSync(scanDir, { recursive: true, force: true }); }

    // 3. A throwaway database, with TLS.
    // A private network: the database is never published, and only the app gets a port, on 127.0.0.1.
    must(docker(["network", "create", NET]), "network");
    must(docker(["run", "-d", "--name", DB, "--network", NET, "-e", `POSTGRES_PASSWORD=${DB_PW}`, "-e", `POSTGRES_DB=${DB_NAME}`, "postgres:18-bookworm",
      "-c", "ssl=on", "-c", "ssl_cert_file=/etc/ssl/certs/ssl-cert-snakeoil.pem", "-c", "ssl_key_file=/etc/ssl/private/ssl-cert-snakeoil.key"]), "database container");
    for (let i = 0; i < 60 && docker(["exec", DB, "pg_isready", "-U", "postgres", "-d", DB_NAME]).status !== 0; i++) await new Promise((r) => setTimeout(r, 1000));
    record("3. throwaway database with TLS", psql("SHOW ssl") === "on\n" || psql("SHOW ssl").trim() === "on");

    // 4. The preflight refuses weak settings.
    for (const [label, over] of [["a weak database password", { DATABASE_URL: `postgresql://postgres:password@${DB}:5432/${DB_NAME}?sslmode=require` }], ["an http origin", { APP_ORIGIN: "http://g1.example.invalid" }], ["a food setting", { FDC_API_KEY: "a-real-looking-key" }]]) {
      const name = `${RUN}-refuse`;
      docker(["run", "-d", "--name", name, "--network", NET, ...HARDENED, ...appEnv(over), IMAGE]);
      let state = "";
      for (let i = 0; i < 60; i++) { state = docker(["inspect", "-f", "{{.State.Status}} {{.State.ExitCode}}", name]).stdout.trim(); if (state.startsWith("exited")) break; await new Promise((r) => setTimeout(r, 1000)); }
      const logs = scrub(docker(["logs", name]).stderr + docker(["logs", name]).stdout).slice(-600);
      docker(["rm", "-f", name]);
      record(`4. startup refuses ${label}`, state.startsWith("exited") && !state.endsWith(" 0"), { note: state, logs });
    }

    // 5. Migrations, then the app as Compose runs it.
    const migEnv = ["--network", NET, "-e", "NODE_ENV=production", "-e", `DATABASE_URL=postgresql://postgres:${DB_PW}@${DB}:5432/${DB_NAME}?sslmode=require`];
    if (DISPOSABLE_MIGRATIONS) {
      const guarded = docker(["run", "--rm", ...migEnv, MIGRATE]);
      const applied = psql("SELECT to_regclass('public._prisma_migrations') IS NOT NULL").trim();
      record("5a. the guarded migrate image refuses unapproved migrations, applying nothing", guarded.status === 4 && applied === "f", { note: `exit ${guarded.status}; history table present: ${applied}`, logs: scrub(guarded.stderr).slice(-400) });
      const [, migS] = timed(() => must(docker(["run", "--rm", ...migEnv, MIGRATE, "node", "node_modules/prisma/build/index.js", "migrate", "deploy"]), "migrations (disposable)"));
      record("5a2. migrations applied to the throwaway database only, without the guard (G1 rehearsal)", true, { note: `${migS} s` });
    } else {
      const [, migS] = timed(() => must(docker(["run", "--rm", ...migEnv, MIGRATE]), "migrations"));
      record("5a. migrations applied with the migrate image", true, { note: `${migS} s` });
    }
    must(docker(["run", "-d", "--name", APP, "--network", NET, "-p", `127.0.0.1:${PORT}:3000`, ...HARDENED, ...appEnv(), IMAGE]), "app container");
    const healthy = await waitHealthy(APP, 90);
    record(`5b. app starts, read-only, no capabilities, ${APP_MEMORY_MB} MB`, healthy, { memory: healthy ? memory() : null });
    if (!healthy) throw new Error(`the app didn't become healthy: ${scrub(docker(["logs", "--tail", "40", APP]).stdout + docker(["logs", "--tail", "40", APP]).stderr).slice(-800)}`);
    // 5c. The heap is pinned as the image says: the running server's own environment has it, and Node applies it.
    const pid1Env = docker(["exec", APP, "sh", "-c", "tr '\\0' '\\n' < /proc/1/environ | grep '^NODE_OPTIONS='"]).stdout.trim();
    const heapMB = Math.round(Number(docker(["exec", APP, "node", "-e", "console.log(require('v8').getHeapStatistics().heap_size_limit)"]).stdout.trim()) / 2 ** 20);
    record("5c. Node's heap is pinned at 768 MB in the running server", pid1Env === "NODE_OPTIONS=--max-old-space-size=768" && heapMB >= 768 && heapMB <= 900, { note: `${pid1Env || "NODE_OPTIONS not set"}; heap limit ${heapMB} MB` });

    // 6. Health, sign-in, label, meal.
    const h = await fetch(`${BASE}/api/health`);
    record("6a. /api/health", h.ok, { note: String(h.status) });
    const { hash } = require("@node-rs/argon2");
    const pwHash = await hash(USER_PW, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    psql(`INSERT INTO "User" (id, email, "passwordHash", "updatedAt") VALUES ('g1user', 'g1@example.invalid', '${pwHash}', now())`);
    // The access gate answers 409 "Complete your profile first" to an account with no profile, so the synthetic user
    // gets the minimum a real one has: a name and an adult date of birth.
    psql(`INSERT INTO "Profile" ("userId", name, "birthDate", "updatedAt") VALUES ('g1user', 'G1 rehearsal', date '1990-01-01', now())`);
    let cookie = "";
    const login = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ email: "g1@example.invalid", password: USER_PW }), redirect: "manual" });
    for (const c of login.headers.getSetCookie()) if (c.startsWith("fit_session=")) cookie = c.split(";")[0];
    record("6b. sign-in", login.status === 200 && Boolean(cookie), { note: String(login.status) });
    const sharp = require("sharp");
    const lines = ["Day 1 Push", "Bench Press 3 x 8", "Overhead Press 3 x 10", "Lateral Raise 3 x 12"];
    const plan = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${60 + lines.length * 70}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((l, i) => `<text x="30" y="${70 + i * 70}" font-family="Arial" font-size="40">${l}</text>`).join("")}</svg>`)).png().toBuffer();
    const t6 = Date.now();
    const read = await fetch(`${BASE}/api/workouts/import/ocr`, { method: "POST", headers: { ...headers(cookie), "Content-Type": "image/png" }, body: plan });
    const readBody = await read.json().catch(() => ({}));
    record("6c. a workout plan's photo, read on-device", read.status === 200 && /Bench Press/.test(readBody.text ?? ""), { note: `${read.status}, ${Date.now() - t6} ms`, memory: memory() });
    const gone = await Promise.all(["/nutrition", "/nutrition/add", "/api/foods/recent", "/api/foods/search?q=banana", "/api/nutrition/day"].map((p) => fetch(`${BASE}${p}`, { headers: headers(cookie), redirect: "manual" }).then((r) => r.status)));
    record("6d. Food/Nutrition isn't in this release: pages and APIs are not found", gone.every((c) => c === 404), { note: gone.join(" ") });

    // 7. The worst case the export allows: an account at the row limit exporting while a second is refused
    //    after the text reader is loaded, within the container's memory and without crashing the process (S-13). Then
    //    an account just over the limit is refused with 413, rather than loaded.
    const maxRows = Number(fs.readFileSync(path.join(ROOT, "src", "lib", "server", "account", "export.ts"), "utf8").match(/MAX_EXPORT_ROWS = ([\d_]+)/)[1].replace(/_/g, ""));
    const seed = (userId, n) => psql(`INSERT INTO "FoodEntry" (id, "userId", date, "mealType", "foodName", "basisUnit", "kcalPer100", "proteinPer100", "servingLabel", "servingAmount", quantity, kcal, protein, "updatedAt")
      SELECT '${userId}-' || g, '${userId}', date '2020-01-01' + (g % 2400), (ARRAY['BREAKFAST','LUNCH','DINNER','SNACK']::"MealType"[])[1 + g % 4], 'Rehearsal food ' || g, 'G', 250, 10, '100 g', 100, 1, 250, 10, now()
      FROM generate_series(1, ${n}) g`);
    const signIn = async (userId, email) => {
      psql(`INSERT INTO "User" (id, email, "passwordHash", "updatedAt") VALUES ('${userId}', '${email}', '${pwHash}', now())`);
      psql(`INSERT INTO "Profile" ("userId", name, "birthDate", "updatedAt") VALUES ('${userId}', 'G1 rehearsal', date '1990-01-01', now())`);
      const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ email, password: USER_PW }), redirect: "manual" });
      return r.headers.getSetCookie().find((c) => c.startsWith("fit_session="))?.split(";")[0] ?? "";
    };
    const exportAs = async (c) => { const r = await fetch(`${BASE}/api/account/export`, { method: "POST", headers: { ...headers(c), "Content-Type": "application/json" }, body: JSON.stringify({ password: USER_PW }) }); return { status: r.status, bytes: r.ok ? (await r.arrayBuffer()).byteLength : 0 }; };
    const cookie2 = await signIn("g1user2", "g1-second@example.invalid");
    seed("g1user", maxRows); seed("g1user2", maxRows);
    const t0 = Date.now();
    const { result: [both, second], maxAnonMB } = await sampleAnonWhile(async () => {
      const b = await Promise.all([exportAs(cookie), exportAs(cookie2)]);
      return [b, b.find((x) => x.status === 429) ? await exportAs(b[0].status === 429 ? cookie : cookie2) : { status: 0, bytes: 0 }];
    });
    const statuses = both.map((b) => b.status).sort().join(",");
    const m = memory();
    const alive = docker(["inspect", "-f", "{{.State.Running}} {{.State.OOMKilled}} {{.RestartCount}}", APP]).stdout.trim();
    // Pass: the right answers, the process alive with no restart, no OOM kill in the cgroup, and anonymous memory (what
    // the kernel can't reclaim) at least 256 MB below the container's limit at its highest.
    const ANON_CEILING_MB = APP_MEMORY_MB - 256;
    record(`7. an export at the ${maxRows.toLocaleString("en")}-row limit while a second is refused (429), then the second; anonymous memory under ${ANON_CEILING_MB} MB, no OOM kill, process alive`,
      statuses === "200,429" && second.status === 200 && maxAnonMB > 0 && maxAnonMB < ANON_CEILING_MB && m.oomKills === 0 && alive === "true false 0",
      { note: `at once: ${statuses}; then ${second.status}, ${Math.round(second.bytes / 2 ** 20)} MiB; ${Math.round((Date.now() - t0) / 1000)} s; highest anonymous ${maxAnonMB} MB; OOM kills ${m.oomKills}; running/oom/restarts ${alive}`, memory: { ...m, maxAnonMB } });
    const cookie3 = await signIn("g1user3", "g1-third@example.invalid");
    seed("g1user3", maxRows + 1);
    const over = await exportAs(cookie3);
    record("7b. an account over the limit is refused with 413, not loaded", over.status === 413 && (await fetch(`${BASE}/api/health`)).ok, { note: String(over.status) });
    // 7c. After the refusals (429, 413), the slot is free and an ordinary account exports whole: nothing stays held by a
    //     failed export, and the server still answers normally.
    const cookie4 = await signIn("g1user4", "g1-fourth@example.invalid");
    seed("g1user4", 25);
    const small = await fetch(`${BASE}/api/account/export`, { method: "POST", headers: { ...headers(cookie4), "Content-Type": "application/json" }, body: JSON.stringify({ password: USER_PW }) });
    const doc = small.ok ? await small.json().catch(() => null) : null;
    const after = memory();
    const aliveAfter = docker(["inspect", "-f", "{{.State.Running}} {{.State.OOMKilled}} {{.RestartCount}}", APP]).stdout.trim();
    record("7c. after the refusals, an ordinary account exports whole and the server is healthy", small.status === 200 && doc?.format === "fitworkoutfoodtracker-export" && doc?.foodEntries?.length === 25 && doc?.account?.email === "g1-fourth@example.invalid" && (await fetch(`${BASE}/api/health`)).ok && aliveAfter === "true false 0",
      { note: `${small.status}; ${doc?.foodEntries?.length ?? "no"} of 25 entries; running/oom/restarts ${aliveAfter}`, memory: after });

    // 8. Shutdown.
    const [, stopS] = timed(() => docker(["stop", "-t", "30", APP]));
    const exit = docker(["inspect", "-f", "{{.State.ExitCode}}", APP]).stdout.trim();
    record("8. stops cleanly within its grace period", stopS < 30 && ["0", "143"].includes(exit), { note: `exit ${exit} after ${stopS} s` });
  } catch (e) {
    const state = docker(["inspect", "-f", "{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}}", APP]).stdout.trim();
    const appLogs = docker(["logs", "--tail", "40", APP]);
    record("run", false, { note: `${scrub(e.message).slice(0, 600)}; app: ${state || "not started"}`, logs: scrub(appLogs.stderr + appLogs.stdout).slice(-1500) });
  } finally {
    for (const c of [APP, DB, `${RUN}-refuse`]) docker(["rm", "-f", "-v", c]);
    docker(["network", "rm", NET]);
    if (!args.includes("--keep-images")) docker(["image", "rm", IMAGE, MIGRATE]);
    const failed = results.filter((r) => !r.ok).length;
    const qualifier = DISPOSABLE_MIGRATIONS ? " (disposable migrations: run again without --disposable-migrations once MIG-FB and MIG-GYM are approved)" : "";
    console.log(`${failed ? "G1 CHECK FAILED" : "G1 CHECK PASSED"}${qualifier}: ${results.length - failed} of ${results.length} steps. Evidence: ${OUT}`);
    process.exitCode = failed ? 1 : 0;
  }
})();
