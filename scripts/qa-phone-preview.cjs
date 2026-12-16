// QA phone preview (after CR-0015): this worktree's production build on the ISOLATED test database
// (fitdb_test, the shared test database), with FOOD_RESOLVER_V2=1, the real food providers and (CR-0023) the label reader already in
// this repository (LABEL_OCR=local; the meal and AI readers stay off), for physical-phone acceptance through
// `tailscale serve` (private to the owner's tailnet; never Funnel). The server listens on 127.0.0.1 only: Tailscale
// Serve ends HTTPS on the machine's *.ts.net name and forwards to it. localhost:3400 is never touched.
//
//   node scripts/qa-phone-preview.cjs --create-account
//       One disposable QA account, made through the app's own sign-up on 127.0.0.1 (sign-up is closed once a real
//       origin is set). Its email and password are written to qa-test-accounts.local.md (git-ignored), never printed.
//   node scripts/qa-phone-preview.cjs --origin=https://<machine>.<tailnet>.ts.net [--port=3410] [--open-signup]
//       The preview. APP_ORIGIN is that address, so every change (POST, PATCH, DELETE) must come from exactly it.
//
//   --open-signup (CR-0018, the owner's decision: "this is just my phone, I'm the only one using it, you can allow it")
//       Sign-up opens on this preview only (production-config.ts, isTailnetPreviewSignup). It's refused unless Tailscale
//       says nothing on this machine is shared publicly (Funnel off, anywhere in its settings), and checked again every
//       20 seconds: if Funnel comes on, or Tailscale can't be asked, the preview stops. Email can't reach the phone, so
//       each sign-up or password-reset email is written to a private temporary folder. Its link is printed only in an
//       interactive window (a terminal the owner runs this in); anywhere else (a background job, a log, an agent's
//       output), only the file's location is printed, so a live link never reaches a log, a transcript or a report.
//       Never paste a link into Claude Code or ChatGPT.
//
// Not a deployment: FIT_LOCAL_TEST_SERVER only works on a designated test database on this machine.
"use strict";
const fs = require("fs");
const path = require("path");
const net = require("net");
const { spawn } = require("child_process");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const ACCOUNT_FILE = path.join(ROOT, "qa-test-accounts.local.md");
const TAILNET_HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ts\.net$/;
const refuse = (msg) => { console.error(`REFUSED: ${msg}`); process.exit(2); };
const read = (file, key) => { const m = new RegExp(`^${key}="?([^"\\n]*)"?`, "m").exec(fs.readFileSync(path.join(ROOT, file), "utf8")); return m ? m[1].trim() : ""; };

const args = process.argv.slice(2);
const originArg = args.find((a) => a.startsWith("--origin="));
const portArg = args.find((a) => a.startsWith("--port="));
const create = args.includes("--create-account");
const openSignup = args.includes("--open-signup");
if (args.some((a) => a !== originArg && a !== portArg && a !== "--create-account" && a !== "--open-signup") || (create === !!originArg) || (openSignup && !originArg)) {
  refuse("use --create-account, or --origin=https://<machine>.<tailnet>.ts.net [--port=3410] [--open-signup].");
}
const port = portArg ? Number(portArg.slice("--port=".length)) : 3410;
if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 3400) refuse("--port must be a free port other than 3400.");

// 2026-11-16 (owner): the shared test database, fitdb_test, like every other test run.
const DB = read(".env.test", "DATABASE_URL");
let dbUrl;
try { dbUrl = new URL(DB); } catch { refuse(".env.test has no readable DATABASE_URL."); }
if (!["127.0.0.1", "localhost"].includes(dbUrl.hostname) || decodeURIComponent(dbUrl.pathname.slice(1)) !== "fitdb_test" || dbUrl.searchParams.has("host")) {
  refuse("only the shared test database (fitdb_test on this machine) may be served.");
}
let origin = null;
if (originArg) {
  try { origin = new URL(originArg.slice("--origin=".length)); } catch { refuse("--origin isn't a URL."); }
  const plain = origin.protocol === "https:" && origin.port === "" && (origin.pathname === "/" || origin.pathname === "") && !origin.search && !origin.hash && !origin.username;
  if (!plain || !TAILNET_HOST.test(origin.hostname)) refuse("--origin must be exactly https://<machine>.<tailnet>.ts.net (Tailscale Serve's HTTPS name, no port or path).");
}

const portInUse = (p) => new Promise((resolve) => { const s = net.createServer().once("error", () => resolve(true)).once("listening", () => s.close(() => resolve(false))).listen(p, "127.0.0.1"); });

function serverEnv(extra) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(DATABASE_URL|APP_ORIGIN|FDC_|OFF_|ANTHROPIC|LABEL_|MEAL_|FOOD_|FIT_|EXPOSE_|MAIL_|STUB_|TRUST_PROXY|REGISTRATION_|NODE_OPTIONS$|NODE_PATH$|NODE_TLS_REJECT_UNAUTHORIZED$)/.test(k)) delete env[k];
  // CR-0023 (F1): the label reader already in this repository, on this machine (LABEL_OCR=local: text recognition on this
  // server, no network, no provider, nothing paid). Every inherited LABEL_ and ANTHROPIC setting is removed above, so no AI
  // provider can be configured here. A local test server skips the production config checks, and its preflight checks
  // only the test database's marker (production-config.ts, production-preflight.ts), so nothing else is needed.
  return { ...env, NODE_ENV: "production", DATABASE_URL: DB, FDC_API_KEY: read(".env.test", "FDC_API_KEY"), FOOD_RESOLVER_V2: "1", FIT_LOCAL_TEST_SERVER: "1", LABEL_OCR: "local", ...extra };
}
function start(env) {
  const child = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  const scrub = (s) => String(s).split(DB).join("<database>").split(env.FDC_API_KEY || "\u0000").join("<key>");
  child.stdout.on("data", (d) => process.stdout.write(scrub(d)));
  child.stderr.on("data", (d) => process.stderr.write(scrub(d)));
  return child;
}
/** Funnel shares a Serve address publicly. Sign-up opens only when Tailscale confirms nothing here is shared that way. */
function funnelOff() {
  const { execFileSync } = require("child_process");
  const candidates = ["tailscale", "C:\\Program Files\\Tailscale\\tailscale.exe"];
  for (const bin of candidates) {
    let out;
    try { out = execFileSync(bin, ["serve", "status", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000 }); } catch { continue; }
    let status;
    try { status = JSON.parse(out || "{}"); } catch { return false; }
    // Anywhere in the settings: the top level, and per-session ones (a foreground `tailscale funnel` keeps its own).
    const anyFunnel = (node) => node !== null && typeof node === "object" && Object.entries(node).some(([k, v]) => (k === "AllowFunnel" && v !== null && typeof v === "object" ? Object.values(v).some(Boolean) : k === "AllowFunnel" ? Boolean(v) : anyFunnel(v)));
    return !anyFunnel(status);
  }
  return false; // no answer from Tailscale: not confirmed
}
/** "o…@example.test": enough for the owner to tell their own link, without writing the whole address out. */
const masked = (email) => { const [user, domain] = String(email).split("@"); return domain ? `${user.slice(0, 1)}…@${domain}` : "an address"; };

/** Each new sign-up or password-reset email's link, printed for the owner (the phone has no inbox for these). */
function printLinks(dir) {
  const seen = new Set();
  setInterval(() => {
    let names = [];
    try { names = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !seen.has(f)); } catch { return; }
    for (const name of names.sort()) {
      let mail;
      try { mail = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")); } catch { continue; } // still being written
      seen.add(name);
      if (!["signup", "password-reset"].includes(mail.kind)) continue;
      const link = /https:\/\/\S+/.exec(String(mail.text ?? ""))?.[0];
      if (!link) continue;
      const what = `[${mail.kind === "signup" ? "sign-up" : "password reset"} for ${masked(mail.to)}]`;
      // Only to a person's own terminal; never into a log, a background job's output or an agent's transcript.
      if (process.stdout.isTTY) console.log(`\n${what} Open this to continue (on this PC or your phone): ${link}\n`);
      else console.log(`\n${what} The link is in this file, on this PC: ${path.join(dir, name)}\n  Open the file, and open its link in a browser on this PC (or your phone). Don't paste the link anywhere else.\n`);
    }
  }, 1000).unref();
}

async function waitReady(base) {
  for (let i = 0; i < 160; i++) { try { if ((await fetch(`${base}/login`)).status === 200) return; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }
  throw new Error("the server didn't start");
}

(async () => {
  if (await portInUse(port)) refuse(`port ${port} is in use. Stop what's using it, or add --port=<number>.`);
  const build = fs.readFileSync(path.join(ROOT, ".next/BUILD_ID"), "utf8").trim();

  if (create) {
    if (fs.existsSync(ACCOUNT_FILE)) refuse(`${path.basename(ACCOUNT_FILE)} already exists; that account is still usable.`);
    const mail = fs.mkdtempSync(path.join(require("os").tmpdir(), "qa-phone-mail-"));
    const base = `http://127.0.0.1:${port}`;
    const child = start(serverEnv({ FIT_TEST_OPEN_REGISTRATION: "1", MAIL_STUB_DIR: mail }));
    try {
      await waitReady(base);
      process.env.MAIL_STUB_DIR = mail;
      const { signUpWithApi } = require("./lib/signup.cjs");
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
      const email = `qa-phone-${stamp}@example.test`;
      // Lowercase words and digits 2–9 (PHONE-2): typed by hand on a phone, so nothing to confuse (l/I/1, O/0) and no case
      // switching. Still unguessable enough for a disposable account on a private tailnet behind the login throttle.
      const WORDS = ["maple", "river", "stone", "cedar", "amber", "pepper", "harbor", "violet", "garden", "silver", "meadow", "copper", "orchid", "canyon", "walnut", "tundra", "falcon", "cobalt"];
      const word = () => WORDS[crypto.randomInt(WORDS.length)];
      const password = `${word()}-${word()}-${word()}-${crypto.randomInt(2, 10)}${crypto.randomInt(2, 10)}${crypto.randomInt(2, 10)}`;
      const { cookie } = await signUpWithApi(base, email, password);
      const profile = await fetch(`${base}/api/profile`, { method: "PUT", headers: { "Content-Type": "application/json", Origin: base, Cookie: cookie },
        body: JSON.stringify({ name: "QA Phone", birthDate: "1990-01-01", sex: "MALE", heightCm: 175, currentWeightKg: 75, goalWeightKg: null, goal: "MAINTENANCE", activityLevel: "MODERATE", experience: "BEGINNER", workoutDaysPerWeek: 3, unitSystem: "METRIC", timezone: "America/Toronto", calorieTargetOverride: null }) });
      if (profile.status !== 200) throw new Error(`profile: HTTP ${profile.status}`);
      fs.writeFileSync(ACCOUNT_FILE, `# Disposable QA account for physical-phone testing (git-ignored; never commit)\n\n- Database: fitdb_test (shared test database)\n- Email: ${email}\n- Password: ${password}\n- Made: ${new Date().toISOString()} through the app's sign-up, onboarding completed\n- Remove it when done: Account → Delete my account (on the preview)\n`);
      console.log(`Disposable QA account made: ${email}. Its password is in ${path.basename(ACCOUNT_FILE)} (git-ignored), not printed here.`);
    } finally { child.kill(); }
    return;
  }

  let signup = {};
  if (openSignup) {
    if (!funnelOff()) refuse("--open-signup needs Tailscale to confirm Funnel is off (nothing on this machine shared publicly). Check `tailscale serve status`, or start without --open-signup.");
    const mail = fs.mkdtempSync(path.join(require("os").tmpdir(), "qa-phone-signup-mail-"));
    signup = { FIT_TEST_OPEN_REGISTRATION: "1", FIT_TAILNET_PREVIEW_SIGNUP: "1", MAIL_STUB_DIR: mail };
    printLinks(mail);
  }
  console.log(`QA phone preview: build ${build}; database fitdb_test; FOOD_RESOLVER_V2=1; providers real; label reader on (LABEL_OCR=local: read on this PC, no provider); listening on 127.0.0.1:${port} only; APP_ORIGIN ${origin.origin}; sign-up ${openSignup ? `OPEN (this tailnet only; ${process.stdout.isTTY ? "links are printed here" : "each link stays in its mail file on this PC, never printed"})` : "closed"}`);
  console.log(`Expose it privately with:  tailscale serve --bg --https=443 http://127.0.0.1:${port}   (Serve, never Funnel)`);
  const child = start(serverEnv({ APP_ORIGIN: origin.origin, ...signup }));
  if (openSignup) {
    // Turning Funnel on later would make sign-up public: checked again, and the preview stops if it's on or can't be asked.
    setInterval(() => {
      if (funnelOff()) return;
      console.error("STOPPED: Tailscale reports Funnel on (or couldn't be asked), so sign-up could be public. Turn Funnel off, then start again.");
      child.kill();
    }, 20_000).unref();
  }
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill());
  child.on("exit", (code) => { console.log(`preview stopped (${code})`); process.exit(code ?? 0); });
})().catch((e) => { console.error(e.message); process.exit(1); });
