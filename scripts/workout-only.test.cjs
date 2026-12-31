// The workout-only release on a real build and database (RELEASE_SCOPE=workout-only, as production always is): no
// Food/Nutrition in pages, APIs or links, in three browsers; and what a person already has stays theirs.
//   BASE_URL=http://localhost:3000 DATABASE_URL=<local test database> node --test scripts/workout-only.test.cjs
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const playwright = require("playwright");
const sharp = require("sharp");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const ORIGIN = new URL(BASE).origin;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const PASSWORD = "correct horse battery staple";
const day = (n) => new Date(new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + "T00:00:00Z");

let me;
before(async () => {
  await target.verifyServer();
  const { user, token } = await createSignedInUser(prisma, `workoutonly${run}@test.dev`, { password: PASSWORD });
  await prisma.profile.create({ data: { userId: user.id, name: "Workout Only", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  // Food someone logged before, or in a fuller version: it stays in the database, and is theirs to take or delete.
  await prisma.foodEntry.create({ data: { userId: user.id, date: day(1), mealType: "LUNCH", foodName: `Kept lunch ${run}`, basisUnit: "G", kcalPer100: 100, servingLabel: "100 g", servingAmount: 100, quantity: 1, kcal: 100 } });
  await prisma.nutritionTarget.create({ data: { userId: user.id, effectiveFrom: day(3), kcal: 2000, source: "MANUAL" } });
  const program = await prisma.workoutProgram.create({ data: { userId: user.id, name: `Program ${run}` } });
  const runRow = await prisma.programRun.create({ data: { userId: user.id, programId: program.id, programName: program.name, startDate: day(14), endDate: day(1), originalEndDate: day(1), plan: [], status: "COMPLETED", finishedAt: new Date() } });
  me = { id: user.id, token, report: `/workouts/programs/reports/${runRow.id}` };
});
after(() => prisma.$disconnect());

const call = async (method, p, body, headers = {}) => {
  const res = await fetch(BASE + p, { method, redirect: "manual", headers: { Origin: ORIGIN, Cookie: `fit_session=${me.token}`, ...(body !== undefined && !Buffer.isBuffer(body) ? { "Content-Type": "application/json" } : {}), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, body: json, text };
};
const PAGES = ["/nutrition", "/nutrition/add", "/nutrition/history", "/nutrition/meal", "/nutrition/scan", "/nutrition/targets"];

test("every Food/Nutrition page and API is not found, however it's asked for", async () => {
  for (const p of [...PAGES, "/Nutrition", "/%6eutrition", "/nutrition/", "/nutrition?date=2026-01-01"]) {
    const r = await call("GET", p);
    assert.ok([404, 308].includes(r.status), `${p}: ${r.status}`); // 308: Next.js drops a trailing slash first
    assert.doesNotMatch(r.text, /Kept lunch|kcal/, p);
    // As an HTTPS proxy in front (Tailscale Serve, Caddy) passes it on: this was a 500 on the phone preview.
    const viaHttps = await call("GET", p, undefined, { "X-Forwarded-Proto": "https" });
    assert.ok([404, 308].includes(viaHttps.status), `${p} behind HTTPS: ${viaHttps.status}`);
    if (viaHttps.status === 404) assert.match(viaHttps.text, /This page could not be found/, `${p} behind HTTPS`);
    const rsc = await call("GET", p, undefined, { RSC: "1", "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(["", { children: ["(app)", { children: ["nutrition", { children: ["__PAGE__", {}] }] }] }, null, null, true])) });
    assert.doesNotMatch(rsc.text, /Kept lunch|kcal/, `${p} as the client router asks`);
    const skip = await call("GET", p, undefined, { "x-middleware-subrequest": "src/middleware:src/middleware:src/middleware:src/middleware:src/middleware" });
    assert.doesNotMatch(skip.text, /Kept lunch|kcal/, `${p} with a forged middleware header`);
  }
  const before = await prisma.foodEntry.count({ where: { userId: me.id } });
  for (const [m, p, b] of [["GET", "/api/foods/search?q=banana"], ["GET", "/api/foods/barcode/0012345678905"], ["GET", "/api/foods/recent"], ["POST", "/api/foods", {}], ["POST", "/api/foods/resolve", { source: "USDA", sourceId: "173944" }], ["POST", "/api/foods/photo-text", Buffer.from("x")], ["GET", "/api/nutrition/day"], ["GET", "/api/nutrition/history"], ["POST", "/api/nutrition/entries", {}], ["DELETE", "/api/nutrition/entries/x"], ["PUT", "/api/nutrition/targets", { kcal: 2000 }], ["POST", "/api/nutrition/targets/stop", {}], ["POST", "/api/nutrition/label-scans", Buffer.from("x")], ["POST", "/api/nutrition/meal-identifications", Buffer.from("x")], ["GET", "/API/foods/recent"], ["GET", "/api/%66oods/recent"], ["GET", "//api/foods/recent"]]) {
    const r = await call(m, p, b);
    assert.ok([404, 308].includes(r.status), `${m} ${p}: ${r.status}`);
  }
  assert.equal(await prisma.foodEntry.count({ where: { userId: me.id } }), before);
});

test("the export still holds the food already stored; workouts, weight and a plan's photo still work", async () => {
  const e = await call("POST", "/api/account/export", { password: PASSWORD });
  assert.equal(e.status, 200);
  assert.equal(e.body.foodEntries[0].foodName, `Kept lunch ${run}`);
  assert.equal(e.body.nutritionTargets.length, 1);
  assert.equal((await call("PUT", "/api/weight", { date: day(0).toISOString().slice(0, 10), weightKg: 80 })).status, 200);
  const s = await call("POST", "/api/sessions", { name: "Workout-only session" });
  assert.equal(s.status, 200);
  const bench = (await call("GET", "/api/exercises")).body.exercises.find((e) => e.name === "Barbell Bench Press");
  const se = await call("POST", `/api/sessions/${s.body.session.id}/exercises`, { exerciseId: bench.id });
  assert.equal((await call("POST", `/api/sessions/${s.body.session.id}/exercises/${se.body.sessionExercise.id}/sets`, { reps: 5, weightKg: 60 })).status, 200);
  assert.equal((await call("PATCH", `/api/sessions/${s.body.session.id}`, { finish: true })).status, 200);
  const png = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="260"><rect width="100%" height="100%" fill="#fff"/><g font-family="Arial" font-size="40"><text x="30" y="70">Day 1 Push</text><text x="30" y="140">Bench Press 3 x 8</text><text x="30" y="210">Overhead Press 3 x 10</text></g></svg>`)).png().toBuffer();
  const o = await call("POST", "/api/workouts/import/ocr", png, { "Content-Type": "image/png" });
  assert.equal(o.status, 200, o.text);
  assert.match(o.body.text, /Bench Press/);
});

for (const name of ["chromium", "webkit", "firefox"]) {
  test(`${name}: no way into Food/Nutrition from any page, on a phone and a desktop`, async () => {
    const browser = await playwright[name].launch(target.launchOptions(name));
    try {
      for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
        const ctx = await target.guardContext(await browser.newContext({ viewport, timezoneId: "UTC" }));
        const page = await ctx.newPage();
        await page.goto(`${BASE}/login`);
        assert.equal(await page.getByText(/nutrition|food and progress/i).count(), 0, "the welcome screen");
        await ctx.addCookies([{ name: "fit_session", value: me.token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
        for (const p of ["/dashboard", "/workouts", "/workouts/exercises", "/workouts/gyms", "/workouts/schedule", "/progress", "/progress/weight", "/profile", "/account", "/feedback", me.report]) {
          const res = await page.goto(BASE + p);
          assert.equal(res.status(), 200, p);
          await page.locator("main, h1").first().waitFor();
          assert.equal(await page.locator('a[href*="/nutrition"]').count(), 0, `${p} links to it`);
        }
        const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
        assert.deepEqual((await nav.getByRole("listitem").allInnerTexts()).map((t) => t.trim()), ["Today", "Workouts", "Progress", "Profile", "Feedback"]);
        assert.equal(await page.getByTestId("report-body").count(), 1);
        assert.equal(await page.getByTestId("food-line").count() + await page.getByTestId("kcal-line").count(), 0, "the program report leaves food out");
        const gone = await page.goto(`${BASE}/nutrition`);
        assert.equal(gone.status(), 404);
        await page.getByText("This page could not be found.").waitFor();
        await ctx.close();
      }
    } finally { await browser.close(); }
  });
}

test("deleting the account deletes the stored food too", async () => {
  assert.equal((await call("POST", "/api/account/delete", { password: PASSWORD, confirmation: "DELETE" })).status, 200);
  assert.equal(await prisma.foodEntry.count({ where: { userId: me.id } }) + await prisma.nutritionTarget.count({ where: { userId: me.id } }) + await prisma.user.count({ where: { id: me.id } }), 0);
});
