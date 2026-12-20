// Circuit breaker counts well-formed JSON with an unexpected structure as a provider
// failure. Run against a FRESH server (default budgets, circuits closed) whose provider
// URLs point at scripts/stub-food-apis.cjs started with STUB_LOG_FILE.
//   STUB_LOG_FILE=/tmp/stub.log BASE_URL=http://localhost:3000 DATABASE_URL=<local test database> node --test scripts/provider-malformed.test.cjs
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const target = require("./lib/test-target-guard.cjs").requireSafeTarget();
const { signUpWithApi } = require("./lib/signup.cjs");
const { PrismaClient } = require("@prisma/client");
const { SIGNATURES, removeRunFoods } = require("./lib/catalogue-cleanup.cjs");
const BASE = target.baseUrl;
const ORIGIN = new URL(BASE).origin;
const LOG = process.env.STUB_LOG_FILE;
const run = Date.now();
const withCheckDigit = (body) => { let s = 0; for (let i = 0; i < body.length; i++) s += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1); return body + ((10 - (s % 10)) % 10); }; // a valid GTIN (FOOD-261-5)
// This run's two never-cached barcodes. The first is answered and cached by the app as a shared food; the second is asked
// for while the circuit is open, so it never is. Both are removed after the run (E2E-1218-3).
const CODE_OK = withCheckDigit(`77${String(run).slice(-10)}`);
const CODE_OPEN = withCheckDigit(`77${String(run + 1).slice(-10)}`);
const hits = (re) => fs.readFileSync(LOG, "utf8").split("\n").filter((l) => re.test(l)).length;

function client() {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method, body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    });
    const set = res.headers.get("set-cookie");
    if (set && set.startsWith("fit_session=")) cookie = set.split(";")[0];
    let json = null;
    try { json = await res.json(); } catch {}
    return { status: res.status, body: json };
  };
  return { signUp: async (email, password = "long password 123") => { cookie = (await signUpWithApi(BASE, email, password)).cookie; }, get: (p) => call("GET", p), post: (p, b) => call("POST", p, b), put: (p, b) => call("PUT", p, b) };
}
const U = {};
// E2E-1218-3: the shared foods this run's barcodes made, and only those, with their servings. node:test runs this hook
// whether the tests passed or failed; if the process is killed, the runner's backstop removes them.
after(async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
  try {
    const { kept } = await removeRunFoods(prisma, { where: { ...SIGNATURES["provider-malformed"], barcode: { in: [CODE_OK, CODE_OPEN] } }, isRunUser: (email) => email.endsWith(`${run}@test.dev`) && email.startsWith("mal") });
    if (kept.length) console.log(`kept shared food ${kept.join(", ")}: logged by someone outside this run`);
  } finally {
    await prisma.$disconnect();
  }
});
// E2E-1218-3: proves the cleanup above also runs when a test fails. Only with FIT_CLEANUP_PROBE=fail, never in normal runs.
if (process.env.FIT_CLEANUP_PROBE === "fail") test("cleanup probe: fails on purpose", () => assert.fail("cleanup probe (FIT_CLEANUP_PROBE=fail)"));
before(async () => {
  await target.verifyServer(); // first: hooks don't wait for each other
  assert.ok(LOG, "STUB_LOG_FILE must be set");
  for (const n of ["usda", "usda2", "detail", "offs", "offp"]) {
    U[n] = client();
    await U[n].signUp(`mal${n}${run}@test.dev`);
    assert.equal((await U[n].put("/api/profile", { name: "T", birthDate: "1990-01-01", sex: "MALE", heightCm: 180, currentWeightKg: 80, goalWeightKg: null, goal: "MAINTENANCE", activityLevel: "MODERATE", experience: "BEGINNER", workoutDaysPerWeek: 3, unitSystem: "METRIC", timezone: "UTC" })).status, 200); // the access gate needs one
  }
});
const srcErr = (r, s) => r.body.errors.find((e) => e.source === s);

test("USDA detail: 3 malformed responses open the USDA circuit; the next request is not sent", async () => {
  const before = hits(/fdc\/v1\/food\//);
  for (let i = 0; i < 3; i++) {
    const r = await U.detail.post("/api/foods/resolve", { source: "USDA", sourceId: "990000" });
    assert.equal(r.status, 502);
    assert.equal(r.body.details.kind, "invalid_response");
  }
  const r = await U.detail.post("/api/foods/resolve", { source: "USDA", sourceId: String(7000000 + (run % 1000000)) });
  assert.equal(r.status, 503);
  assert.equal(r.body.details.kind, "unavailable");
  assert.equal(hits(/fdc\/v1\/food\//) - before, 3);
});

test("USDA search: after the circuit closes, a success resets; 3 malformed searches open it again", { timeout: 60_000 }, async () => {
  await new Promise((r) => setTimeout(r, 31_000)); // the 30 s open window from the previous test expires
  const before = hits(/fdc\/v1\/foods\/search/);
  const ok = await U.usda.get(`/api/foods/search?q=banana&sources=USDA`);
  assert.equal(srcErr(ok, "USDA"), undefined, "valid response after the window → success resets the count");
  for (let i = 0; i < 3; i++) {
    const r = await U.usda.get("/api/foods/search?q=malformed&sources=USDA");
    assert.equal(srcErr(r, "USDA").kind, "invalid_response", `malformed ${i + 1} reached the provider`);
  }
  const r = await U.usda2.get(`/api/foods/search?q=apple${run}&sources=USDA`); // different user
  assert.equal(srcErr(r, "USDA").kind, "unavailable", "circuit is shared: protects the provider for everyone");
  assert.equal(hits(/fdc\/v1\/foods\/search/) - before, 4);
});

test("OFF search: 3 malformed responses open the circuit; the 4th is not sent", async () => {
  const before = hits(/\/off\/search\?/);
  for (let i = 0; i < 3; i++) {
    const r = await U.offs.get(`/api/foods/search?q=malformed&sources=OPEN_FOOD_FACTS`);
    assert.equal(srcErr(r, "OPEN_FOOD_FACTS").kind, "invalid_response");
  }
  const r = await U.offs.get(`/api/foods/search?q=nutella&sources=OPEN_FOOD_FACTS`);
  assert.equal(srcErr(r, "OPEN_FOOD_FACTS").kind, "unavailable");
  assert.equal(hits(/\/off\/search\?/) - before, 3);
});

test("OFF product: a success resets the count; then 3 consecutive malformed open the circuit", async () => {
  const before = hits(/api\/v2\/product/);
  for (let i = 0; i < 2; i++) assert.equal((await U.offp.get("/api/foods/barcode/0000000000604")).status, 502);
  // Valid response from the provider → resets. A unique, never-cached code so it really reaches the provider.
  assert.equal((await U.offp.get(`/api/foods/barcode/${CODE_OK}`)).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await U.offp.get("/api/foods/barcode/0000000000604")).status, 502);
  assert.equal(hits(/api\/v2\/product/) - before, 5, "still closed after 2+success+2");
  assert.equal((await U.offp.get("/api/foods/barcode/0000000000604")).status, 502); // 3rd consecutive
  // An uncached code (cached foods are still served while the circuit is open, by design).
  const r = await U.offp.get(`/api/foods/barcode/${CODE_OPEN}`);
  assert.equal(r.status, 503);
  assert.equal(r.body.details.kind, "unavailable");
  assert.equal(hits(/api\/v2\/product/) - before, 6, "request after the circuit opened was not sent");
});

// E2E-1218-3: proves the runner's backstop when the process is killed. With FIT_CLEANUP_PROBE=hang only (never in normal
// runs), a last test waits for ever after the barcode test, with this run's food still cached, so it can be killed there.
if (process.env.FIT_CLEANUP_PROBE === "hang") test("cleanup probe: waits to be killed", () => new Promise(() => { setInterval(() => {}, 1000); }));
