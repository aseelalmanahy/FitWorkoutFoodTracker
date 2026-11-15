// Food Architecture V2.6.1: the schema-independent guarantees, against a running server on a disposable test
// database (the guarded runner's isolated cluster) with the stub food providers and FOOD_RESOLVER_V2=1.
//   node --env-file=.env.isolated scripts/run-guarded-suites.cjs food-v261
// Covers the directive's scenarios that need a database: 1, 2 (a refresh changes a serving / logging from an older
// revision), 4 (two users at once), 5, 6 (retries; a reused key with other values), 7 (an older tab's edit),
// 8, 9 (barcode check digit; local and provider disagree), 12 (food deleted after logging), 15 (history unchanged).
// It changes only rows it creates, and puts back the one cached serving it changes.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();
const { signUpWithApi } = require("./lib/signup.cjs");

const BASE = target.baseUrl;
const ORIGIN = new URL(BASE).origin;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const withCheckDigit = (body) => { let t = 0; for (let i = 0; i < body.length; i++) t += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1); return body + ((10 - (t % 10)) % 10); };
const DAY = 24 * 60 * 60 * 1000;

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, { method, headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: "manual" });
    let json = null;
    try { json = await res.json(); } catch {}
    return { status: res.status, body: json };
  };
  return {
    signUp: async (email) => { cookie = (await signUpWithApi(BASE, email, "long password 123")).cookie; },
    get: (p) => call("GET", p), post: (p, b, h) => call("POST", p, b, h), patch: (p, b) => call("PATCH", p, b), del: (p) => call("DELETE", p), put: (p, b) => call("PUT", p, b),
  };
}
const profile = { name: "Tester", birthDate: "1990-01-01", sex: "MALE", heightCm: 180, currentWeightKg: 80, goalWeightKg: null, goal: "MAINTENANCE", activityLevel: "MODERATE", experience: "BEGINNER", workoutDaysPerWeek: 3, unitSystem: "METRIC", timezone: "UTC", calorieTargetOverride: null };
const today = () => new Date().toISOString().slice(0, 10);
const A = client(), B = client(), C = client();
let banana;

before(async () => {
  await target.verifyServer();
  for (const [c, email] of [[A, `v261a${run}@test.dev`], [B, `v261b${run}@test.dev`], [C, `v261c${run}@test.dev`]]) {
    await c.signUp(email);
    assert.equal((await c.put("/api/profile", profile)).status, 200);
  }
  const r = await A.post("/api/foods/resolve", { source: "USDA", sourceId: "173944" });
  assert.equal(r.status, 200);
  banana = r.body.food;
  assert.match(banana.revision, /^rev_[0-9a-f]{24}$/, "every food carries its revision");
});
after(() => prisma.$disconnect());

const entry = (c, body, key) => c.post("/api/nutrition/entries", { date: today(), mealType: "LUNCH", ...body }, key ? { "Idempotency-Key": key } : {});

test("scenarios 1, 2 and 15: a refresh changes a serving; a save from the older revision is refused; history is unchanged", async () => {
  const serving = banana.servings.find((s) => s.label !== "100 g") ?? banana.servings[0];
  const before = await A.post("/api/nutrition/entries", { date: today(), mealType: "BREAKFAST", foodId: banana.id, servingId: serving.id, quantity: 1, expectedRevision: banana.revision });
  assert.equal(before.status, 200);
  const historyBefore = (await A.get("/api/nutrition/history?days=7")).body;
  const dayBefore = (await A.get(`/api/nutrition/day?date=${today()}`)).body;
  // A provider refresh, as upsertExternalFood does it: the serving keeps its id and label, its amount changes.
  await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount + 7 } });
  try {
    const stale = await entry(A, { foodId: banana.id, servingId: serving.id, quantity: 1, expectedRevision: banana.revision });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.details.reason, "food_changed");
    assert.notEqual(stale.body.details.food.revision, banana.revision);
    assert.equal(stale.body.details.food.servings.find((s) => s.id === serving.id).amount, serving.amount + 7, "the answer shows the food as it is now");
    // With the current revision, the new amount is logged, and was seen.
    const fresh = await entry(A, { foodId: banana.id, servingId: serving.id, quantity: 1, expectedRevision: stale.body.details.food.revision });
    assert.equal(fresh.status, 200);
    assert.equal(fresh.body.entry.servingAmount, serving.amount + 7);
    // Scenario 15: the earlier entry, and the history, are numerically unchanged by the refresh.
    const dayAfter = (await A.get(`/api/nutrition/day?date=${today()}`)).body;
    const was = JSON.stringify(dayBefore.meals.flatMap((m) => m.entries).find((e) => e.id === before.body.entry.id));
    const is = JSON.stringify(dayAfter.meals.flatMap((m) => m.entries).find((e) => e.id === before.body.entry.id));
    assert.equal(is, was);
    await A.del(`/api/nutrition/entries/${fresh.body.entry.id}`);
    assert.deepEqual((await A.get("/api/nutrition/history?days=7")).body, historyBefore);
  } finally {
    await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount } });
  }
  // Without a revision (an older client), the legacy behaviour is kept.
  const legacy = await entry(A, { foodId: banana.id, servingId: null, quantity: 50 });
  assert.equal(legacy.status, 200);
});

test("scenario 4: two people log the same provider food at once: every entry saved, one cached food", async () => {
  const saves = await Promise.all([...Array(6)].map((_, i) => entry(i % 2 ? B : A, { foodId: banana.id, servingId: null, quantity: 10 + i }, randomUUID())));
  assert.deepEqual(saves.map((s) => s.status), Array(6).fill(200));
  assert.equal(new Set(saves.map((s) => s.body.entry.id)).size, 6);
  assert.equal(await prisma.food.count({ where: { source: "USDA", sourceId: "173944" } }), 1);
});

test("scenarios 5 and 6: a retried save is saved once; the same key with other values is a conflict, never an overwrite", async () => {
  const key = randomUUID();
  const tries = await Promise.all([1, 2, 3].map(() => entry(A, { foodId: banana.id, servingId: null, quantity: 80 }, key)));
  assert.deepEqual(tries.map((t) => t.status), [200, 200, 200]);
  assert.equal(new Set(tries.map((t) => t.body.entry.id)).size, 1);
  assert.equal(await prisma.foodEntry.count({ where: { id: tries[0].body.entry.id } }), 1);
  const changed = await entry(A, { foodId: banana.id, servingId: null, quantity: 95 }, key);
  assert.equal(changed.status, 409);
  assert.equal(changed.body.details.reason, "idempotency_conflict");
  assert.equal(Number((await prisma.foodEntry.findUnique({ where: { id: tries[0].body.entry.id } })).quantity), 80);
});

test("scenario 7: an older tab's edit is refused, and the newer edit stays", async () => {
  const e = (await entry(A, { foodId: banana.id, servingId: null, quantity: 100 })).body.entry;
  assert.ok(e.version);
  const first = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 120, expectedVersion: e.version });
  assert.equal(first.status, 200);
  assert.notEqual(first.body.entry.version, e.version);
  const stale = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 150, expectedVersion: e.version });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.details.reason, "stale_edit");
  assert.equal(stale.body.details.entry.quantity, 120, "the answer shows the newer edit");
  assert.equal(Number((await prisma.foodEntry.findUnique({ where: { id: e.id } })).quantity), 120);
  // Two edits racing from the same version: exactly one wins.
  const v = first.body.entry.version;
  const race = await Promise.all([130, 140].map((q) => A.patch(`/api/nutrition/entries/${e.id}`, { quantity: q, expectedVersion: v })));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  // An edit with no version (an older client) still works.
  assert.equal((await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 90 })).status, 200);
});

test("scenario 8: a barcode with a wrong check digit is refused before any lookup", async () => {
  const bad = await A.get("/api/foods/barcode/3017624010962"); // the stub's Nutella code mistyped: its check digit is wrong (the valid one ends in 1)
  assert.equal(bad.status, 400);
  assert.equal(bad.body.details.reason, "gtin_check_digit");
  const good = await A.get("/api/foods/barcode/5000112637922");
  assert.equal(good.status, 200);
  assert.equal(good.body.conflict, false);
  assert.equal(good.body.food.name, "Cola Zero");
  assert.equal(good.body.candidates[0].provenance.trust, "provider");
});

test("scenario 9: the person's own food and the provider's disagree on a barcode: both offered, none chosen", async () => {
  const mine = await A.post("/api/foods", { name: `My cola ${run}`, barcode: "5000112637922", basisUnit: "ML", servingLabel: "1 can", servingAmount: 330, perServing: { kcal: 140, protein: 0, carbs: 35, fat: 0, fiber: null } }, { "Idempotency-Key": randomUUID() });
  assert.equal(mine.status, 200);
  const r = await A.get("/api/foods/barcode/5000112637922");
  assert.equal(r.status, 200);
  assert.equal(r.body.conflict, true);
  assert.equal(r.body.food, null);
  assert.deepEqual(r.body.foods.map((f) => f.source).sort(), ["CUSTOM", "OPEN_FOOD_FACTS"]);
  // Another person sees only the provider's record: one person's food is never another's candidate.
  const other = await B.get("/api/foods/barcode/5000112637922");
  assert.equal(other.body.conflict, false);
  assert.equal(other.body.food.source, "OPEN_FOOD_FACTS");
});

test("scenario 12: a food deleted after logging leaves the entry and its numbers intact", async () => {
  const food = (await A.post("/api/foods", { name: `Temp food ${run}`, basisUnit: "G", servingLabel: "1 bar", servingAmount: 40, perServing: { kcal: 180, protein: 8, carbs: 20, fat: 7, fiber: 2 } }, { "Idempotency-Key": randomUUID() })).body.food;
  const e = (await entry(A, { foodId: food.id, servingId: food.servings[0].id, quantity: 1.5, expectedRevision: food.revision })).body.entry;
  const before = (await A.get(`/api/nutrition/day?date=${today()}`)).body.meals.flatMap((m) => m.entries).find((x) => x.id === e.id);
  assert.equal((await A.del(`/api/foods/${food.id}`)).status, 200);
  const after = (await A.get(`/api/nutrition/day?date=${today()}`)).body.meals.flatMap((m) => m.entries).find((x) => x.id === e.id);
  assert.equal(after.foodId, null);
  assert.deepEqual({ ...after, foodId: null, foodSource: null }, { ...before, foodId: null, foodSource: null });
  assert.deepEqual(after.nutrients, { kcal: 270, protein: 12, carbs: 30, fat: 10.5, fiber: 3 });
});

test("product review: an edit retried after its answer was lost succeeds; a stale edit with other values doesn't", async () => {
  const e = (await entry(A, { foodId: banana.id, servingId: null, quantity: 100 })).body.entry;
  const first = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 110, expectedVersion: e.version });
  assert.equal(first.status, 200);
  // The same request again (its first answer lost): the entry already has exactly these values, so it's success.
  const retry = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 110, expectedVersion: e.version });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.entry.quantity, 110);
  const other = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 115, expectedVersion: e.version });
  assert.equal(other.status, 409);
  assert.match(other.body.error, /another tab or on another device/);
});

test("product review: an edit that keeps the same serving keeps the grams it was logged with, even after a refresh", async () => {
  const serving = banana.servings.find((s) => s.label !== "100 g") ?? banana.servings[0];
  const e = (await entry(A, { foodId: banana.id, servingId: serving.id, quantity: 1 })).body.entry;
  await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount + 9 } });
  try {
    const edited = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 2, servingId: serving.id, expectedVersion: e.version });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.entry.servingAmount, serving.amount, "the logged grams, not the refreshed ones");
    assert.equal(edited.body.entry.quantity, 2);
  } finally {
    await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount } });
  }
});

// ─── CR-0014 ────────────────────────────────────────────────────────────────────────────────────────────────────

test("CR-0014: a valid barcode no provider knows is 404 (not an outage); a provider error keeps its own status", async () => {
  const unknown = await C.get(`/api/foods/barcode/${withCheckDigit(`99${String(run).slice(-10)}`)}`);
  assert.equal(unknown.status, 404, "an unknown product is not found, never 'unavailable'");
  const broken = await C.get("/api/foods/barcode/0000000000505"); // the stub answers HTTP 500
  assert.equal(broken.status, 502);
  assert.equal(broken.body.details.source, "OPEN_FOOD_FACTS");
});

test("CR-0014: a person's own code without a check digit finds their food, and is never matched for anyone else", async () => {
  const body = `20${String(run).slice(-10)}`;
  const good = withCheckDigit(body);
  const code = body + ((Number(good.at(-1)) + 1) % 10); // 13 digits, wrong check digit: a store's own label, say
  const mine = await C.post("/api/foods", { name: `Deli salad ${run}`, barcode: code, basisUnit: "G", servingLabel: "1 tub", servingAmount: 200, perServing: { kcal: 300, protein: 10, carbs: 20, fat: 18, fiber: null } }, { "Idempotency-Key": randomUUID() });
  assert.equal(mine.status, 200);
  const r = await C.get(`/api/foods/barcode/${code}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.food.id, mine.body.food.id);
  assert.equal(r.body.candidates[0].provenance.trust, "owner");
  const other = await B.get(`/api/foods/barcode/${code}`);
  assert.equal(other.status, 400, "for anyone else it's a mistyped retail code, never looked up");
  assert.equal(other.body.details.reason, "gtin_check_digit");
  const short = await C.post("/api/foods", { name: `Bakery roll ${run}`, barcode: "246810", basisUnit: "G", servingLabel: "1 roll", servingAmount: 60, perServing: { kcal: 160, protein: 5, carbs: 30, fat: 2, fiber: null } }, { "Idempotency-Key": randomUUID() });
  assert.equal((await C.get("/api/foods/barcode/246810")).body.food.id, short.body.food.id);
  assert.equal((await B.get("/api/foods/barcode/246810")).status, 404);
});

test("CR-0014: UPC-A and EAN-13 forms of one code, and a UPC-E code, find the same food", async () => {
  // Person B here: each code is also asked of the provider, and each person has 6 product lookups a minute.
  // A code the stand-in provider doesn't have (CR-0015 gave it a product for 042100005264, which this test used before:
  // then two different records match, and both are rightly offered), so only the person's own food can match.
  const food = (await B.post("/api/foods", { name: `UPC snack ${run}`, barcode: "076200005435", basisUnit: "G", servingLabel: "1 bag", servingAmount: 28, perServing: { kcal: 150, protein: 2, carbs: 15, fat: 9, fiber: 1 } }, { "Idempotency-Key": randomUUID() })).body.food;
  for (const code of ["076200005435", "0076200005435", "07654325"]) { // 07654325: a UPC-E that is not also a valid EAN-8
    const r = await B.get(`/api/foods/barcode/${code}`);
    assert.equal(r.status, 200, code);
    assert.equal(r.body.food?.id ?? r.body.foods[0].id, food.id, code);
    assert.equal(r.body.foods.length, 1, `${code}: one food, not duplicates`);
  }
});

test("CR-0014: an edit that changes the serving saves the amount the person saw, or is refused if the food changed since", async () => {
  const serving = banana.servings.find((x) => x.label !== "100 g") ?? banana.servings[0];
  const e = (await entry(A, { foodId: banana.id, servingId: null, quantity: 100 })).body.entry;
  const shown = (await A.get(`/api/foods/${banana.id}`)).body.food;
  const ok = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 1, servingId: serving.id, expectedRevision: shown.revision, expectedVersion: e.version });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.entry.servingAmount, serving.amount);
  await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount + 5 } });
  try {
    const stale = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 2, servingId: serving.id, expectedRevision: shown.revision, expectedVersion: ok.body.entry.version });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.details.reason, "food_changed");
    assert.equal(stale.body.details.food.servings.find((x) => x.id === serving.id).amount, serving.amount + 5);
    const unchanged = await prisma.foodEntry.findUnique({ where: { id: e.id } });
    assert.equal(Number(unchanged.quantity), 1, "nothing saved");
    // Chosen again from the list as it is now: saved at exactly the amount shown, and its nutrients worked out from it.
    const again = await A.patch(`/api/nutrition/entries/${e.id}`, { quantity: 2, servingId: serving.id, expectedRevision: stale.body.details.food.revision, expectedVersion: ok.body.entry.version });
    assert.equal(again.status, 200);
    assert.equal(again.body.entry.servingAmount, serving.amount + 5, "the serving the person chose, at the amount they saw");
    assert.equal(again.body.entry.amount, (serving.amount + 5) * 2);
    // Worked out here independently: per-100 value x grams / 100, to 2 decimals (the app's documented rounding).
    const grams = (serving.amount + 5) * 2;
    for (const k of ["kcal", "protein", "carbs", "fat"]) assert.equal(again.body.entry.nutrients[k], Math.round(banana.per100[k] * grams) / 100, k);
  } finally {
    await prisma.foodServing.update({ where: { id: serving.id }, data: { amount: serving.amount } });
  }
});

test("CR-0014: a provider record past the cache age is marked stale; one kept through an outage is offered marked, not chosen", async () => {
  const now = (await A.get(`/api/foods/${banana.id}`)).body.food;
  assert.equal(now.stale, false);
  assert.ok(now.fetchedAt);
  const kept = await prisma.food.findUnique({ where: { id: banana.id } });
  await prisma.food.update({ where: { id: banana.id }, data: { fetchedAt: new Date(Date.now() - 40 * DAY) } });
  try {
    assert.equal((await A.get(`/api/foods/${banana.id}`)).body.food.stale, true);
  } finally {
    await prisma.food.update({ where: { id: banana.id }, data: { fetchedAt: kept.fetchedAt } });
  }
  // An Open Food Facts record cached 45 days ago, whose provider now fails (the stub answers 500 for this code).
  const cola = await prisma.food.findFirst({ where: { source: "OPEN_FOOD_FACTS", sourceId: "5000112637922" } });
  const code = "0000000000505";
  const old = await prisma.food.findUnique({ where: { source_sourceId: { source: "OPEN_FOOD_FACTS", sourceId: code } } });
  const row = old ?? await prisma.food.create({ data: { source: "OPEN_FOOD_FACTS", sourceId: code, barcode: code, name: `Cached cereal ${run}`, basisUnit: "G", kcalPer100: 380, proteinPer100: 8, carbsPer100: 80, fatPer100: 3, origin: cola.origin, fetchedAt: new Date(Date.now() - 45 * DAY), servings: { create: [{ label: "1 bowl (40 g)", amount: 40, isDefault: true, position: 0 }] } } });
  try {
    const r = await C.get(`/api/foods/barcode/${code}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.food, null, "a stale record is never chosen for the person");
    assert.equal(r.body.foods.length, 1);
    assert.equal(r.body.foods[0].stale, true);
    assert.equal(r.body.candidates[0].freshness.stale, true);
  } finally {
    if (!old) { await prisma.foodServing.deleteMany({ where: { foodId: row.id } }); await prisma.food.delete({ where: { id: row.id } }); }
  }
});

test("CR-0018 (reconciliation): a corrected version and the record it corrects, by barcode: both offered and labelled, none chosen; private", async () => {
  const CODE = "8800000000145"; // the stand-in's labne, whose calories contradict its fat
  const correction = (kcal) => ({ name: `Labne (my label, ${kcal}) ${run}`, barcode: CODE, basisUnit: "G", servingLabel: "2 tbsp", servingAmount: 30, perServing: { kcal, protein: 2, carbs: 2, fat: 5, fiber: null }, correctionOf: { source: "OPEN_FOOD_FACTS", sourceId: CODE } });
  // A version is made from a record the person has opened, as the app does; the server checks the record exists.
  assert.equal((await C.post("/api/foods/resolve", { source: "OPEN_FOOD_FACTS", sourceId: CODE })).status, 200);
  const first = await C.post("/api/foods", correction(60), { "Idempotency-Key": randomUUID() });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const r = await C.get(`/api/foods/barcode/${CODE}`);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.food, r.body.conflict], [null, true], "the correction and the record disagree: nothing chosen");
  assert.deepEqual(r.body.foods.map((f) => [f.source, f.dataType ?? null]), [["CUSTOM", `Correction:OPEN_FOOD_FACTS:${CODE}`], ["OPEN_FOOD_FACTS", "Packaged"]]);
  // Two versions of the person's own, and the record: all three offered.
  const second = await C.post("/api/foods", correction(65), { "Idempotency-Key": randomUUID() });
  assert.equal(second.status, 200);
  const both = await C.get(`/api/foods/barcode/${CODE}`);
  assert.deepEqual([both.body.food, both.body.foods.length], [null, 3]);
  // Another person never sees them.
  const other = await B.get(`/api/foods/barcode/${CODE}`);
  assert.deepEqual([other.body.conflict, other.body.food.source], [false, "OPEN_FOOD_FACTS"]);
  for (const f of [first, second]) assert.equal((await C.del(`/api/foods/${f.body.food.id}`)).status, 200);
});
