// CR-0036 in real browsers, on the production build, at phone size: a workout left open for weeks is shown as that, can be
// finished with the end the person gives (or none), discarded or resumed, and a normal one finishes as before. Two
// phones pressing Start together end up in the same workout. The phone's clock is in another time zone than the profile.
//   BASE_URL=… DATABASE_URL=<designated test database> node scripts/e2e-workout-lifecycle.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser, addSession } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const SHOTS = process.env.SHOTS_DIR;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
const HOUR = 3_600_000;

async function phone(browser, token) {
  const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Tokyo" }));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage();
  page.errors = [];
  page.dialogs = [];
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("dialog", (d) => { page.dialogs.push(d.message()); d.accept(); });
  return page;
}
const noOverflow = async (page, label) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${label}: nothing wider than the phone`);

async function flow(browser, engine) {
  const { user, token } = await createSignedInUser(prisma, `lifee2e${engine}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Lifter", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "America/New_York", unitSystem: "IMPERIAL" } });
  const bench = await prisma.exercise.findFirstOrThrow({ where: { userId: null, name: "Barbell Bench Press" } });
  // Sunday Nov 1, 7:00 PM in New York, the day its clocks went back.
  const startedAt = new Date("2026-11-02T00:00:00Z");
  const open = (sets) => prisma.workoutSession.create({ data: { userId: user.id, name: "Lower Body", startedAt, exercises: { create: { exerciseId: bench.id, position: 0, sets: { create: sets.map((at, i) => ({ setNumber: i + 1, reps: 10, weightKg: 60, createdAt: at })) } } } } });
  const page = await phone(browser, token);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `cr36-${engine}-${name}.png`) }); };
  const row = (id) => prisma.workoutSession.findUnique({ where: { id }, include: { exercises: { include: { sets: true } } } });

  // Shown for what it is.
  const first = await open([new Date(startedAt.getTime() + 20 * 60_000), new Date(startedAt.getTime() + 72 * 60_000)]);
  for (const p of ["/dashboard", "/workouts"]) {
    await page.goto(BASE + p);
    assert.match(await page.getByTestId("in-progress-since").innerText(), /Started Sun, Nov 1, not finished/, p);
    await noOverflow(page, p);
  }
  await page.goto(`${BASE}/workouts/session/${first.id}`);
  await page.getByTestId("left-open").waitFor();
  assert.match(await page.getByTestId("left-open").innerText(), /Started Sunday, November 1, still open/);
  assert.equal((await page.getByTestId("left-open").innerText()).match(/this one first/g).length, 1, "the notice says it once");
  assert.match(await page.getByTestId("elapsed").innerText(), /Started Sun, Nov 1, not finished/);
  await noOverflow(page, "the open workout");
  await shot("left-open");
  step(`${engine}: an old workout is shown as left open since its own day, with no elapsed hours`);

  // Finish asks; nothing is chosen for the person, and closing changes nothing.
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const sheet = page.getByTestId("when-ended");
  await sheet.waitFor();
  assert.equal(await sheet.locator("input[type=radio]:checked").count(), 0);
  await page.getByTestId("ended-save").click();
  assert.match(await sheet.innerText(), /Choose one of these first/);
  assert.match(await sheet.innerText(), /Sun, Nov 1, 8:12 PM · 1h 12m/);
  await noOverflow(page, "the question");
  await shot("when-ended");
  await page.getByRole("button", { name: "Close" }).click();
  assert.equal((await row(first.id)).status, "IN_PROGRESS");
  step(`${engine}: Finish asks when it ended, chooses nothing itself, and closing it changes nothing`);

  // A typed time is on the profile's clocks, not the phone's.
  await page.getByTestId("left-open-finish").click();
  await page.getByTestId("ended-time").check();
  await page.getByTestId("ended-at").fill("2026-11-01T18:00");
  await page.getByTestId("ended-save").click();
  assert.match(await sheet.innerText(), /after the workout started/);
  await page.getByTestId("ended-at").fill("2026-11-01T20:30");
  assert.match(await sheet.innerText(), /1h 30m long/);
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\/workouts\/history\/[^/?]+\?done=1/, { timeout: 15_000 });
  let saved = await row(first.id);
  assert.deepEqual([saved.status, saved.startedAt.toISOString(), saved.endedAt.toISOString(), saved.exercises[0].sets.length], ["COMPLETED", startedAt.toISOString(), "2026-11-02T01:30:00.000Z", 2]);
  const report = await page.locator("main").innerText();
  assert.match(report, /Sunday, November 1, 2026/);
  assert.match(report, /1h 30m/);
  await shot("report");
  step(`${engine}: a typed end is saved in the person's own time zone; the start and the sets are unchanged`);

  // The last set, in one tap.
  const second = await open([new Date(startedAt.getTime() + 45 * 60_000)]);
  await page.goto(`${BASE}/workouts/session/${second.id}`);
  await page.getByTestId("left-open-finish").click();
  await page.getByTestId("ended-lastSet").check();
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  saved = await row(second.id);
  assert.equal(saved.endedAt - saved.startedAt, 45 * 60_000);

  // Not known: no duration, anywhere.
  const third = await open([new Date(startedAt.getTime() + 45 * 60_000)]);
  await page.goto(`${BASE}/workouts/session/${third.id}`);
  await page.getByTestId("left-open-finish").click();
  await page.getByTestId("ended-unknown").check();
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  assert.equal((await row(third.id)).endedAt, null);
  assert.match(await page.locator("main").innerText(), /Not recorded/);
  step(`${engine}: the last set's time in one tap, and "I don't know" saves no duration`);

  // Decision C: a deleted set's time is never offered or saved, whether it was deleted here or on another phone.
  const at = (min) => new Date(startedAt.getTime() + min * 60_000);
  const fourth = await open([at(10), at(40), at(72)]);
  await page.goto(`${BASE}/workouts/session/${fourth.id}`);
  await page.getByTestId("left-open-finish").click();
  await page.getByTestId("ended-lastSet").check();
  assert.match(await sheet.innerText(), /8:12 PM/);
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /^Delete set/ }).last().click();
  await page.waitForFunction(() => document.querySelectorAll('button[aria-label^="Delete set"]').length === 2);
  await page.getByTestId("left-open-finish").click();
  await sheet.waitFor();
  assert.match(await sheet.innerText(), /7:40 PM · 40m/);
  assert.doesNotMatch(await sheet.innerText(), /8:12 PM/);
  assert.equal(await sheet.locator("input[type=radio]:checked").count(), 0, "the old choice isn't kept for the new time");
  await page.getByTestId("ended-lastSet").check();
  await prisma.setEntry.deleteMany({ where: { createdAt: at(40), sessionExercise: { sessionId: fourth.id } } }); // the other phone
  await page.getByTestId("ended-save").click();
  await sheet.getByText(/last set has changed/).waitFor();
  assert.match(await sheet.innerText(), /7:10 PM · 10m/);
  assert.equal((await row(fourth.id)).status, "IN_PROGRESS");
  await page.getByTestId("ended-lastSet").check();
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  assert.equal((await row(fourth.id)).endedAt.getTime(), at(10).getTime());
  step(`${engine}: a deleted set's time is never offered or saved as the end, deleted here or on another phone`);

  // Decision C: a request that stalls, one whose answer is lost, and no connection at all.
  const api = (id) => new RegExp(`/api/sessions/${id}$`);
  const choose = async (id) => { await page.goto(`${BASE}/workouts/session/${id}`); await page.getByTestId("left-open-finish").click(); await page.getByTestId("ended-lastSet").check(); await page.getByTestId("ended-save").click(); };
  const unlocked = () => page.waitForFunction(() => { const b = document.querySelector('[data-testid="ended-save"]'); return b && !b.disabled; }, null, { timeout: 40_000 });
  const stalled = await open([at(30)]);
  let sent = 0;
  await page.route(api(stalled.id), (r) => (r.request().method() === "PATCH" && sent++ === 0 ? undefined : r.continue())); // never answered
  const began = Date.now();
  await choose(stalled.id);
  assert.equal(await page.getByTestId("ended-save").isDisabled(), true, "locked while it's saving");
  await unlocked();
  assert.ok(Date.now() - began < 35_000, "bounded");
  assert.match(await sheet.innerText(), /isn't finished yet/);
  assert.equal((await row(stalled.id)).status, "IN_PROGRESS");
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  assert.deepEqual([sent, (await row(stalled.id)).endedAt.getTime()], [2, at(30).getTime()]);

  const lost = await open([at(30)]);
  await page.route(api(lost.id), async (r) => { if (r.request().method() === "PATCH") await r.fetch(); else return r.continue(); return r.abort(); });
  await choose(lost.id);
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  assert.equal((await row(lost.id)).endedAt.getTime(), at(30).getTime(), "it was saved, so its report opens");

  const offline = await open([at(30)]);
  let off = false, patches = 0;
  await page.route(api(offline.id), async (r) => {
    if (r.request().method() === "PATCH") { patches++; if (!off) { off = true; await r.fetch(); } return r.abort(); }
    return off ? r.abort() : r.continue();
  });
  await choose(offline.id);
  await sheet.getByText(/can't tell whether the workout was finished/).waitFor({ timeout: 40_000 });
  assert.equal(await page.getByTestId("ended-save").isDisabled(), false);
  const endedOnce = (await row(offline.id)).endedAt.getTime();
  await page.unroute(api(offline.id));
  await page.route(api(offline.id), (r) => { if (r.request().method() === "PATCH") patches++; return r.continue(); });
  await page.getByTestId("ended-save").click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  assert.deepEqual([patches, (await row(offline.id)).endedAt.getTime()], [1, endedOnce], "the retry asked first, and sent nothing again");
  step(`${engine}: a stalled, lost or offline Finish frees the screen, says what's known, and finishes once`);

  // Nothing logged: it can be discarded, from the notice, after a confirmation.
  const empty = await open([]);
  await page.goto(`${BASE}/workouts/session/${empty.id}`);
  assert.equal(await page.getByTestId("left-open-finish").count(), 0);
  await page.getByTestId("left-open-discard").click();
  await page.waitForURL(/\/workouts$/, { timeout: 15_000 });
  assert.ok(page.dialogs.some((d) => /Discard this workout/.test(d)));
  assert.equal(await row(empty.id), null);
  step(`${engine}: an empty one is discarded, after asking`);

  // From the retired demo-account-e2e: a workout started today, with a set logged on screen, is discarded whole.
  const today = await prisma.workoutSession.create({ data: { userId: user.id, name: "Lower Body", exercises: { create: { exerciseId: bench.id, position: 0 } } } });
  await page.goto(`${BASE}/workouts/session/${today.id}`);
  await page.getByLabel("Weight", { exact: true }).first().fill("225");
  await page.getByLabel("Reps", { exact: true }).first().fill("6");
  await page.getByRole("button", { name: "Log set" }).first().click();
  await page.getByRole("button", { name: /^Delete set / }).first().waitFor({ timeout: 8000 });
  assert.equal(await prisma.setEntry.count({ where: { sessionExercise: { sessionId: today.id } } }), 1, "the set is saved");
  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.waitForURL(/\/workouts$/, { timeout: 15_000 });
  assert.equal(await row(today.id), null);
  assert.equal(await prisma.setEntry.count({ where: { sessionExercise: { sessionId: today.id } } }), 0, "and its set goes with it");
  step(`${engine}: a workout with a logged set is discarded, and leaves nothing`);

  // Two phones, one workout. The second is told, and opens the first's.
  const other = await phone(browser, await addSession(prisma, user.id));
  await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Push", exercises: { create: { exerciseId: bench.id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 } } } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "City" } }); // one gym: Start asks nothing
  for (const p of [page, other]) { await p.goto(`${BASE}/workouts`); await p.getByTestId("start-workout").first().waitFor(); await p.waitForLoadState("networkidle"); }
  await Promise.all([page, other].map((p) => p.getByTestId("start-workout").first().click()));
  await Promise.all([page, other].map((p) => p.waitForURL(/\/workouts\/session\//, { timeout: 15_000 })));
  assert.equal(new URL(page.url()).pathname, new URL(other.url()).pathname, "both phones are in the same workout");
  assert.equal(await prisma.workoutSession.count({ where: { userId: user.id, status: "IN_PROGRESS" } }), 1);
  step(`${engine}: two phones pressing Start together are in the same workout`);

  // A normal workout: no notice, no question. The other phone's late Finish opens the same report.
  for (const p of [page, other]) assert.equal(await p.getByTestId("left-open").count(), 0);
  await page.getByLabel("Weight", { exact: true }).first().fill("135");
  await page.getByLabel("Reps", { exact: true }).first().fill("8");
  await page.getByRole("button", { name: "Log set" }).first().click();
  await page.getByTestId("rest-timer").waitFor();
  await other.reload();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.waitForURL(/\?done=1/, { timeout: 15_000 });
  const id = new URL(page.url()).pathname.split("/").pop();
  const end = (await row(id)).endedAt.getTime();
  await other.getByRole("button", { name: "Finish", exact: true }).click();
  await other.waitForURL(/\/workouts\/history\/[^/?]+\?done=1/, { timeout: 15_000 });
  assert.equal((await row(id)).endedAt.getTime(), end, "finished once");
  await page.goto(`${BASE}/dashboard`);
  await page.getByTestId("today-completed").waitFor();
  assert.doesNotMatch(await page.locator("main").innerText(), /\b\d{3}h/);
  step(`${engine}: a normal workout finishes without a question, and a second Finish opens the same report`);

  // The browser itself logs a refused request, and WebKit a link prefetch cut short when this moves to another page.
  const unexpected = [...page.errors, ...other.errors].filter((e) => !/status of 409|^Failed to load resource: (net::ERR_FAILED|Blocked by Web Inspector)$|^Failed to fetch RSC payload .* Falling back to browser navigation/.test(e))
    .filter((e) => !(engine === "webkit" && /[?&]_rsc=\S* due to access control checks/.test(e)));
  assert.deepEqual(unexpected, [], "no errors in the console");
  await page.context().close();
  await other.context().close();
}

(async () => {
  await target.verifyServer();
  try {
    for (const engine of ["chromium", "webkit"]) {
      const browser = await playwright[engine].launch(target.launchOptions(engine));
      try { await flow(browser, engine); } finally { await browser.close(); }
    }
  } finally {
    const ids = (await prisma.user.findMany({ where: { email: { endsWith: `x${run}@test.dev` } }, select: { id: true } })).map((u) => u.id);
    await prisma.workoutSession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.workoutTemplate.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  }
  console.log("WORKOUT LIFECYCLE E2E PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
