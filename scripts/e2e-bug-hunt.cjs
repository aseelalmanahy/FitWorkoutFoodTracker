// BH-1219: the screens changed by the bug hunt of 2026-12-19, in a real browser on the production build, at a phone's
// and a desktop's size: history paging and filters, the week card with two plans in a day, an exercise done twice in a
// workout, a swap of a swap, warm-up-only workouts, the plan editor's numbers, a plan's written weights and rests, and
// the amounts of food entries. Also: "Use plan as written" asking first, the machine chooser, a machine's link from
// History, swiping a workout, the program builder's weight, and the gym forgotten on log out and account deletion.
//   BASE_URL=… DATABASE_URL=<designated test database> node scripts/e2e-bug-hunt.cjs
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const { preferFullWorkout, openExercise, exerciseCard: card } = require("./lib/logger-view.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const SUFFIX = `x${run}@test.dev`;
const DAY = 86_400_000;
const step = (s) => console.log(`✓ ${s}`);
const lib = {};
const set = (setNumber, weightKg, reps, isWarmup = false) => ({ setNumber, weightKg, reps, isWarmup });

async function signedIn(browser, label, viewport, { password } = {}) {
  const { user, token } = await createSignedInUser(prisma, `bughunt${label}${SUFFIX}`, { password });
  await prisma.profile.create({ data: { userId: user.id, name: "Hunter", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  const ctx = await target.guardContext(await browser.newContext({ viewport, hasTouch: viewport.width < 500 }));
  await preferFullWorkout(ctx);
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const dialogs = { accept: true, seen: [] };
  page.on("dialog", (d) => { dialogs.seen.push(d.message()); return dialogs.accept ? d.accept() : d.dismiss(); });
  return { user, page, ctx, errors, dialogs };
}
/** A finished workout, as many days ago, with the exercises and sets given. */
const finished = (userId, daysAgo, exercises, over = {}) => {
  const startedAt = new Date(Date.now() - daysAgo * DAY);
  return prisma.workoutSession.create({ data: { userId, name: "Past workout", status: "COMPLETED", startedAt, endedAt: new Date(startedAt.getTime() + 60_000), ...over,
    exercises: { create: exercises.map(([name, sets, more = {}], position) => ({ exerciseId: lib[name].id, position, ...more, sets: { create: sets } })) } } });
};
const plan = (userId, name, exercises) => prisma.workoutTemplate.create({ data: { userId, name, exercises: { create: exercises.map((e, position) => ({ exerciseId: lib[e].id, position, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 })) } } });
async function noSideScroll(page, where) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where} scrolls sideways`);
}

async function history(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `history${size}`, viewport);
  const gym = await prisma.gymLocation.create({ data: { userId: user.id, name: "City Gym" } });
  for (let i = 0; i < 30; i++) await finished(user.id, i + 1, [["Back Squat", [set(1, 60 + i, 5)]]], i === 0 ? { gymLocationId: gym.id } : {});
  for (const [q, rows] of [["", 25], ["?page=2", 5], ["?page=1.5", 25], ["?page=99", 5], ["?page=-3", 25], ["?page=abc", 25]]) {
    assert.equal((await page.goto(`${BASE}/workouts/history${q}`)).status(), 200, q);
    assert.equal(await page.getByTestId("swipe-row").count(), rows, `history${q}`);
  }
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10), before = new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10);
  await page.goto(`${BASE}/workouts/history?date=${yesterday}`);
  await page.getByTestId("history-gym-filter").getByRole("link", { name: "City Gym" }).click();
  await page.waitForURL(/gym=/);
  assert.equal(new URL(page.url()).searchParams.get("date"), yesterday, "choosing a gym keeps the day");
  assert.equal(await page.getByTestId("swipe-row").count(), 1);
  await page.goto(`${BASE}/workouts/history?date=${before}`);
  await page.getByText(/^No workouts on /).waitFor();
  assert.equal(await page.getByText("No workouts yet").count(), 0);
  await noSideScroll(page, "History");
  assert.deepEqual(errors, []);
  step(`${size}: history pages are whole and in range, a gym filter keeps the day, and an empty day says so`);
}

async function weekCard(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `week${size}`, viewport);
  const a = await plan(user.id, "Morning plan", ["Back Squat"]), b = await plan(user.id, "Evening plan", ["Barbell Bench Press"]);
  const weekday = (new Date().getUTCDay() + 6) % 7; // 0 = Monday
  for (const [position, t] of [a, b].entries()) await prisma.scheduleSlot.create({ data: { userId: user.id, weekday, templateId: t.id, position } });
  await prisma.workoutSession.create({ data: { userId: user.id, templateId: a.id, name: a.name, status: "COMPLETED", startedAt: new Date(), endedAt: new Date(), exercises: { create: { exerciseId: lib["Back Squat"].id, position: 0, sets: { create: [set(1, 60, 5)] } } } } });
  await page.goto(`${BASE}/workouts`);
  const week = page.getByTestId("week");
  assert.equal(await week.getByText("Done", { exact: true }).count(), 0, "one of two is done, so the day isn't");
  assert.equal(await week.getByTestId("week-slot-done").count(), 1);
  await noSideScroll(page, "Workouts");
  await week.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByTestId("gym-prompt").getByRole("button", { name: "Not at a gym" }).click();
  await page.waitForURL(/\/workouts\/session\//);
  const now = await prisma.workoutSession.findFirst({ where: { userId: user.id, status: "IN_PROGRESS" } });
  assert.equal(now.templateId, b.id, "Start begins the one that's left");
  await prisma.workoutSession.update({ where: { id: now.id }, data: { status: "COMPLETED", endedAt: new Date() } });
  await page.goto(`${BASE}/workouts`);
  assert.equal(await page.getByTestId("week").getByText("Done", { exact: true }).count(), 1);
  assert.deepEqual(errors, []);
  step(`${size}: with two plans today, finishing one leaves the other to start`);
}

async function logger(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `logger${size}`, viewport);
  // Heavy squats, then lighter ones: last week, and now.
  await finished(user.id, 7, [["Back Squat", [set(1, 100, 5)]], ["Back Squat", [set(1, 70, 12)]]]);
  const t = await plan(user.id, "Squats twice", ["Back Squat", "Back Squat", "Barbell Bench Press"]);
  await page.goto(`${BASE}/workouts`);
  const { id } = await page.evaluate(async (templateId) => (await (await fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateId }) })).json()).session, t.id);
  await page.goto(`${BASE}/workouts/session/${id}`);
  const squats = page.getByTestId("logger-exercise");
  await page.getByTestId("exercise-row").nth(0).waitFor();
  const open = async (i) => { const row = page.getByTestId("exercise-row").nth(i); if ((await row.getAttribute("aria-expanded")) !== "true") await row.click(); return squats.nth(i).getByTestId("exercise-card"); };
  assert.match(await (await open(0)).innerText(), /100/);
  const second = await open(1);
  assert.match(await second.innerText(), /70/, "the second time is compared with the second time");
  assert.doesNotMatch(await second.innerText(), /\b100\b/);

  // A swap of a swap: the button names the exercise it goes back to.
  const swap = async (from) => {
    await openExercise(page, from);
    await card(page, from).getByTestId("swap-exercise").click();
    await page.getByTestId("swap-sheet").waitFor();
    const option = page.getByTestId("swap-option").filter({ hasNotText: "Barbell Bench Press" }).first();
    const to = await option.locator("span").first().innerText();
    await option.click();
    await page.getByTestId("swap-confirm").click();
    await card(page, to).waitFor();
    return to;
  };
  const first = await swap("Barbell Bench Press");
  const next = await swap(first);
  await openExercise(page, next);
  assert.equal((await card(page, next).getByTestId("swap-back").innerText()).trim(), `Switch back to ${first}`);
  await noSideScroll(page, "Logger");

  // A logged set is saved, and there after a reload.
  await (await open(0)).getByLabel("Weight", { exact: true }).fill("105");
  await (await open(0)).getByLabel("Reps", { exact: true }).fill("5");
  await (await open(0)).getByRole("button", { name: "Log set" }).click();
  for (let i = 0; i < 100 && (await prisma.setEntry.count({ where: { sessionExercise: { sessionId: id } } })) < 1; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(await prisma.setEntry.count({ where: { sessionExercise: { sessionId: id }, weightKg: 105, reps: 5 } }), 1);
  await page.reload();
  const shown = await (await open(0)).locator("input").evaluateAll((els) => els.map((e) => e.value));
  assert.ok(shown.includes("105") && shown.includes("5"), `the logged set after a reload: ${shown}`);
  await page.getByRole("button", { name: "Finish" }).click();
  await page.waitForURL(/\/workouts\/history\/[^/?]+\?done=1/);
  assert.deepEqual(errors, []);
  step(`${size}: an exercise done twice, a swap of a swap, and a logged set that's there after a reload`);
}

async function twiceInHistory(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `twice${size}`, viewport);
  await finished(user.id, 9, [["Back Squat", [set(1, 100, 5)]], ["Back Squat", [set(1, 70, 12)]]]);
  await finished(user.id, 5, [["Back Squat", [set(1, 40, 10, true)]]]);
  const now = await finished(user.id, 1, [["Back Squat", [set(1, 105, 5)]], ["Back Squat", [set(1, 70, 12)]]]);
  await page.goto(`${BASE}/workouts/history/${now.id}`);
  assert.equal(await page.getByText("Weight increased.", { exact: false }).count(), 1, "compared once, as one performance");
  assert.equal(await page.getByText("Weight decreased.", { exact: false }).count(), 0);
  await page.goto(`${BASE}/progress/${lib["Back Squat"].id}`);
  await page.getByText("Warm-up sets only").waitFor();
  assert.equal(await page.getByText("NaN").count(), 0);
  await noSideScroll(page, "Progress");
  assert.deepEqual(errors, []);
  step(`${size}: the same exercise twice is one performance, and a warm-up-only workout is no comparison`);
}

async function planEditor(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `plan${size}`, viewport);
  const t = await plan(user.id, "Edit me", ["Back Squat"]);
  await page.goto(`${BASE}/workouts/plans/${t.id}`);
  const stored = () => prisma.templateExercise.findFirst({ where: { templateId: t.id } });
  for (const [label, text, message] of [["Reps min", "8-10", "Check sets/reps for Back Squat."], ["Sets", "3x", "Check sets/reps for Back Squat."], ["Rest (sec)", "1:30", "Enter the rest for Back Squat in whole seconds, such as 90."]]) {
    const was = await page.getByLabel(label, { exact: true }).inputValue();
    await page.getByLabel(label, { exact: true }).fill(text);
    await page.getByRole("button", { name: "Save plan" }).click();
    await page.getByText(message).waitFor();
    await page.getByLabel(label, { exact: true }).fill(was);
  }
  assert.equal((await stored()).restSeconds, null, "nothing was saved");
  await page.getByLabel("Rest (sec)", { exact: true }).fill("90");
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.waitForURL(/\/workouts$/);
  assert.equal((await stored()).restSeconds, 90);
  await page.goto(`${BASE}/workouts/plans/${t.id}`);
  assert.equal(await page.getByLabel("Rest (sec)", { exact: true }).inputValue(), "90");
  await noSideScroll(page, "Plan editor");
  assert.deepEqual(errors, []);
  step(`${size}: the plan editor refuses "8-10", "3x" and "1:30", and keeps a rest after a reload`);
}

async function foodAmounts(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `food${size}`, viewport);
  const today = new Date(new Date().toISOString().slice(0, 10));
  await prisma.foodEntry.create({ data: { userId: user.id, date: today, mealType: "BREAKFAST", foodName: "Oats with milk", basisUnit: "G", kcalPer100: 100, servingLabel: "1 cup (240 g)", servingAmount: 240, quantity: 0.25, kcal: 60 } });
  await page.goto(`${BASE}/nutrition`);
  await page.getByText(/0\.25 × 1 cup/).first().waitFor();
  assert.equal(await page.getByText("0.3 × 1 cup").count(), 0);
  await noSideScroll(page, "Food");
  assert.deepEqual(errors, []);
  step(`${size}: a quarter of a serving is shown as 0.25`);
}

const until = async (what, check) => { for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never: ${what}`); };
const gymWithMachine = async (userId, name = "City Gym") => {
  const gym = await prisma.gymLocation.create({ data: { userId, name } });
  const machine = await prisma.gymEquipment.create({ data: { userId, gymId: gym.id, kind: lib["Back Squat"].equipment, name: "Rack 3", exerciseId: lib["Back Squat"].id } });
  return { gym, machine };
};
const start = async (page, body) => {
  await page.goto(`${BASE}/workouts`);
  const r = await page.evaluate(async (b) => { const res = await fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); return { status: res.status, body: await res.json() }; }, body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};

async function planAsWritten(browser, size, viewport) {
  const { user, page, errors, dialogs } = await signedIn(browser, `written${size}`, viewport);
  const { gym, machine } = await gymWithMachine(user.id);
  const t = await plan(user.id, "Squat day", ["Back Squat"]);
  const entry = await prisma.templateExercise.findFirst({ where: { templateId: t.id } });
  await finished(user.id, 7, [["Back Squat", [set(1, 100, 5)], { templateExerciseId: entry.id, gymEquipmentId: machine.id }]], { templateId: t.id, gymLocationId: gym.id });
  const rows = (id) => prisma.sessionExercise.findMany({ where: { sessionId: id }, orderBy: { position: "asc" } });
  const open = async () => {
    const { session, setupFrom } = await start(page, { templateId: t.id, gymLocationId: gym.id });
    assert.ok(setupFrom, "set up like last time");
    await page.goto(`${BASE}/workouts/session/${session.id}?setup=${setupFrom.id}`);
    await page.getByTestId("use-plan-as-written").waitFor();
    assert.equal((await rows(session.id))[0].gymEquipmentId, machine.id);
    return session.id;
  };
  // Nothing of the person's own: it doesn't ask.
  let id = await open();
  await page.getByTestId("use-plan-as-written").click();
  await until("the plan's own setup", async () => (await rows(id))[0].gymEquipmentId === null);
  await page.waitForURL((u) => !u.search);
  assert.deepEqual(dialogs.seen, [], "nothing to lose, nothing asked");
  await prisma.workoutSession.delete({ where: { id } });
  // An exercise was added: it asks, and Cancel keeps everything.
  id = await open();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("dialog", { name: "Choose exercise" }).getByRole("textbox").first().fill("Lat Pulldown");
  await page.getByTestId("picker-result").first().click();
  await until("the added exercise is saved", async () => (await rows(id)).length === 2);
  await page.getByTestId("exercise-row").nth(1).waitFor();
  dialogs.accept = false;
  await page.getByTestId("use-plan-as-written").click();
  await until("the question", () => dialogs.seen.length === 1);
  assert.match(dialogs.seen[0], /Exercises and exercise notes you added to this workout will be removed/);
  await page.waitForTimeout(500);
  assert.deepEqual((await rows(id)).map((r) => r.gymEquipmentId), [machine.id, null], "Cancel changes nothing");
  await noSideScroll(page, "Logger with a restored setup");
  dialogs.accept = true;
  await page.getByTestId("use-plan-as-written").click();
  await until("the plan as written", async () => { const r = await rows(id); return r.length === 1 && r[0].gymEquipmentId === null; });
  await page.waitForURL((u) => !u.search);
  assert.equal(dialogs.seen.length, 2);
  assert.deepEqual(errors, []);
  step(`${size}: "Use plan as written" asks before removing an added exercise, Cancel keeps it, and it doesn't ask when nothing would go`);
}

async function machineChooser(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `machine${size}`, viewport);
  const { gym, machine } = await gymWithMachine(user.id);
  const t = await plan(user.id, "Squat day", ["Back Squat"]);
  const { session } = await start(page, { templateId: t.id, gymLocationId: gym.id });
  await page.goto(`${BASE}/workouts/session/${session.id}`);
  await page.getByTestId("exercise-row").first().waitFor();
  await openExercise(page, "Back Squat");
  const c = card(page, "Back Squat"), choose = c.getByTestId("exercise-machine-select");
  await choose.selectOption(machine.id);
  await until("the machine is saved", async () => (await prisma.sessionExercise.findFirst({ where: { sessionId: session.id } })).gymEquipmentId === machine.id);
  await c.getByText("On Rack 3: compared with this machine only").waitFor();
  await c.getByTitle("Toggle warm-up").click();
  await c.getByLabel("Weight", { exact: true }).fill("40");
  await c.getByLabel("Reps", { exact: true }).fill("8");
  await c.getByRole("button", { name: "Log set" }).click();
  await until("the warm-up is saved", async () => (await prisma.setEntry.count({ where: { isWarmup: true, sessionExercise: { sessionId: session.id } } })) === 1);
  await c.getByRole("button", { name: "Delete set W" }).waitFor();
  assert.equal(await choose.count(), 0, "with a set logged, even a warm-up, the machine can't be changed, so it isn't offered");
  assert.equal(await c.getByTestId("exercise-machine").count(), 1, "the machine is still named");
  await c.getByRole("button", { name: "Delete set W" }).click();
  await choose.waitFor();
  assert.equal(await choose.inputValue(), machine.id);
  await noSideScroll(page, "Logger with a machine");
  assert.deepEqual(errors, []);
  step(`${size}: the machine chooser saves a machine, goes once a warm-up is logged, and is back when that's deleted`);
}

async function machineLink(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `link${size}`, viewport);
  const { gym, machine } = await gymWithMachine(user.id);
  await finished(user.id, 9, [["Back Squat", [set(1, 60, 5)]]]);
  const s = await finished(user.id, 2, [["Back Squat", [set(1, 120, 5)], { gymEquipmentId: machine.id }], ["Barbell Bench Press", [set(1, 50, 8)]]], { gymLocationId: gym.id });
  await page.goto(`${BASE}/workouts/history/${s.id}`);
  await page.getByRole("link", { name: "Back Squat", exact: true }).click();
  await page.waitForURL(/\/progress\//);
  assert.equal(new URL(page.url()).searchParams.get("machine"), machine.id);
  await page.getByText("1 session logged on Rack 3").waitFor();
  assert.match(await page.locator("main").innerText(), /120/);
  await noSideScroll(page, "A machine's progress");
  await page.goto(`${BASE}/workouts/history/${s.id}`);
  await page.getByRole("link", { name: "Barbell Bench Press", exact: true }).click();
  await page.waitForURL(/\/progress\//);
  assert.equal(new URL(page.url()).search, "", "no machine, so the shared history");
  assert.deepEqual(errors, []);
  step(`${size}: an exercise done on a machine opens that machine's history, and another opens the shared one`);
}

async function swipe(browser, size, viewport) {
  const { user, page, ctx, errors, dialogs } = await signedIn(browser, `swipe${size}`, viewport);
  for (const d of [1, 2]) await finished(user.id, d, [["Back Squat", [set(1, 60, 5)]]], { name: `Workout ${d}` });
  const row = page.getByTestId("swipe-row").first();
  const list = async () => { await page.goto(`${BASE}/workouts/history`); await page.waitForLoadState("networkidle"); };
  const cdp = await ctx.newCDPSession(page), touch = viewport.width < 500;
  // A synthesized touch gesture on the phone size, a held mouse on the desktop size. Chromium's own gesture is needed: after
  // touch events sent one by one it makes no click of the next tap, anywhere on the page. It travels some 15 px further than asked.
  const drag = async (dx) => {
    const b = await row.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (!touch) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 8 }); await page.mouse.up(); return; }
    await cdp.send("Input.synthesizeScrollGesture", { x, y, xDistance: dx, yDistance: 0, gestureSourceType: "touch", speed: 300, preventFling: true });
  };
  const shift = () => row.getByTestId("swipe-link").evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  const tap = async () => { const b = await row.boundingBox(); const [x, y] = [b.x + 60, b.y + b.height / 2]; if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
  // A short swipe settles back closed. The very next tap opens the workout: it was swallowed before.
  await list();
  await drag(-15);
  await until("the row settles closed", async () => (await shift()) === 0);
  assert.match(page.url(), /history$/, "a swipe opens nothing");
  await tap();
  await page.waitForURL(/\/workouts\/history\/[^/]+$/, { timeout: 5000 });
  // A full swipe shows Delete; a tap closes it; Cancel keeps the workout, OK deletes only that one.
  await list();
  await drag(-120);
  await until("Delete is shown", async () => (await shift()) === -88);
  await tap();
  await until("a tap closes it", async () => (await shift()) === 0);
  assert.match(page.url(), /history$/);
  await drag(-120);
  await until("Delete is shown again", async () => (await shift()) === -88);
  dialogs.accept = false;
  await row.getByTestId("swipe-delete").click();
  await until("it asks", () => dialogs.seen.length === 1);
  assert.equal(await prisma.workoutSession.count({ where: { userId: user.id } }), 2);
  dialogs.accept = true;
  if ((await shift()) !== -88) { await drag(-120); await until("open", async () => (await shift()) === -88); }
  await row.getByTestId("swipe-delete").click();
  await until("deleted", async () => (await prisma.workoutSession.count({ where: { userId: user.id } })) === 1);
  assert.equal((await prisma.workoutSession.findFirst({ where: { userId: user.id } })).name, "Workout 2");
  await noSideScroll(page, "History after a swipe");
  assert.deepEqual(errors, []);
  step(`${size}: after a short ${touch ? "touch swipe" : "mouse drag"} the next tap opens the workout; a full one shows Delete, which asks first`);
}

async function builderWeight(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `builder${size}`, viewport);
  await page.goto(`${BASE}/workouts/programs/new`);
  await page.getByTestId("new-program-template").click();
  await page.getByTestId("builder-days").waitFor();
  for (const day of ["Monday", "Wednesday", "Friday"]) await page.getByRole("button", { name: day, exact: true }).click();
  await page.getByTestId("builder-continue").click();
  await page.getByTestId("builder-split-option").filter({ hasText: "Full Body" }).click();
  await page.getByTestId("builder-continue").click();
  await page.getByTestId("builder-week").waitFor();
  await page.getByTestId("builder-continue").click();
  await page.getByTestId("builder-exercises").waitFor();
  await page.getByTestId("builder-continue").click();
  await page.getByTestId("builder-edit").waitFor();
  const weight = page.getByTestId("sheet-weight"), error = page.getByTestId("sheet-weight-error");
  const sheet = async (i) => { await page.getByTestId("builder-row-open").nth(i).click(); await page.getByTestId("builder-edit-sheet").waitFor(); await page.getByRole("group", { name: "Unit" }).getByRole("button", { name: "kg" }).click(); };
  await sheet(0);
  for (const bad of ["abc", "-5", "1001", "5000"]) { await weight.fill(bad); await error.waitFor({ timeout: 5000 }); }
  assert.match(await error.innerText(), /up to 1000 kg/);
  await noSideScroll(page, "The builder's sheet");
  await weight.fill("");
  assert.equal(await error.count(), 0, "empty is allowed");
  await weight.fill("5000");
  await page.getByTestId("sheet-done").click();
  await sheet(1);
  await weight.fill("72,5");
  assert.equal(await error.count(), 0);
  await page.getByTestId("sheet-done").click();
  await page.getByTestId("builder-continue").click();
  await page.getByTestId("builder-review").waitFor();
  await page.getByTestId("builder-save").click();
  await page.getByTestId("builder-saved").waitFor();
  const program = await prisma.workoutProgram.findFirst({ where: { userId: user.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" } } } } } });
  assert.deepEqual(program.templates[0].exercises.slice(0, 2).map((e) => e.targetWeightKg && Number(e.targetWeightKg)), [null, 72.5], "a refused weight isn't cut to 1000");
  assert.deepEqual(errors, []);
  step(`${size}: the builder says so for "abc", "-5", "1001" and "5000" kg, saves none of them, and keeps 72,5`);
}

async function gymForgotten(browser, size, viewport) {
  const PASSWORD = "correct horse battery staple";
  const remembered = (page) => page.evaluate(() => localStorage.getItem("fit.nextGym"));
  // No page offers the picker that wrote this any more (CR-0035 asks at the start instead), so it's put there as a phone
  // that used an earlier version would still have it.
  const choose = async (page, gym) => {
    await page.goto(`${BASE}/workouts`);
    await page.evaluate((id) => localStorage.setItem("fit.nextGym", id), gym.id);
  };
  const a = await signedIn(browser, `logout${size}`, viewport);
  const { gym } = await gymWithMachine(a.user.id);
  await choose(a.page, gym);
  await a.page.goto(`${BASE}/profile`);
  await a.page.getByRole("button", { name: "Log out" }).click();
  await a.page.waitForURL(/\/login/);
  assert.equal(await remembered(a.page), null, "forgotten on log out");
  assert.equal(await prisma.session.count({ where: { userId: a.user.id } }), 0);
  assert.deepEqual(a.errors, []);

  const d = await signedIn(browser, `delete${size}`, viewport, { password: PASSWORD });
  const mine = await gymWithMachine(d.user.id);
  await choose(d.page, mine.gym);
  await d.page.goto(`${BASE}/account`);
  await d.page.getByRole("button", { name: "Delete my account" }).click();
  await d.page.getByRole("dialog").getByLabel("Password").fill(PASSWORD);
  await d.page.getByRole("button", { name: "Permanently delete my account" }).click();
  await d.page.getByText("Type DELETE to confirm.").waitFor();
  assert.equal(await remembered(d.page), mine.gym.id, "kept while the account is");
  await d.page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await d.page.getByRole("button", { name: "Permanently delete my account" }).click();
  await d.page.waitForURL(/\/account-deleted/);
  assert.equal(await remembered(d.page), null, "forgotten on deletion");
  assert.equal(await prisma.user.count({ where: { id: d.user.id } }), 0);
  assert.deepEqual(d.errors, []);
  step(`${size}: a gym an earlier version left on the device is forgotten on log out and on account deletion, and kept while deletion isn't confirmed`);
}

// QF-1…QF-12 (second inspection, 2026-12-19) ────────────────────────────────────────────────────────────────────────
const isoDay = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const dateOf = (n) => new Date(`${isoDay(n)}T00:00:00Z`);
async function programWithPeriod(userId, name, from, to, { active = true } = {}) {
  const program = await prisma.workoutProgram.create({ data: { userId, name, origin: "manual" } });
  const t = await prisma.workoutTemplate.create({ data: { userId, name: `${name} day`, programId: program.id, programPosition: 0, exercises: { create: { exerciseId: lib["Back Squat"].id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 } } } });
  if (from === undefined) return { program, t };
  const weekday = (new Date().getUTCDay() + 6) % 7;
  const period = await prisma.programRun.create({ data: { userId, programId: program.id, programName: name, startDate: dateOf(from), endDate: dateOf(to), originalEndDate: dateOf(to), plan: [{ templateId: t.id, name: t.name, weekdays: [weekday] }] } });
  if (active) await prisma.profile.update({ where: { userId }, data: { activeProgramId: program.id } });
  return { program, t, period };
}

/** QF-1 and QF-4: activating another program says which period it ends, and one past its end date is completed. */
async function periodEnds(browser, size, viewport) {
  for (const [to, status, says] of [[-1, "COMPLETED", /ended on .*recorded as completed/], [0, "COMPLETED", /ends your current period of/], [10, "SWITCHED", /ends your current period of .*can.t be resumed/]]) {
    const { user, page, errors } = await signedIn(browser, `periodends${to + 1}${size}`, viewport);
    const b = await programWithPeriod(user.id, "Program B");
    await page.goto(`${BASE}/workouts/programs/${b.program.id}/activate`);
    assert.equal(await page.getByTestId("activate-ends-other").count(), 0, "nothing is running, so nothing is said to end");
    const a = await programWithPeriod(user.id, "Program A", -20, to);
    await page.reload();
    const text = await page.getByTestId("activate-ends-other").innerText();
    assert.match(text, says); assert.match(text, /Program A/);
    await page.getByTestId("activate-confirm").click();
    await page.waitForURL(/\/workouts$/);
    assert.equal((await prisma.programRun.findUnique({ where: { id: a.period.id } })).status, status, `a period ending in ${to} days`);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
  step(`${size}: activating another program names the period it ends, and one at or past its end date is completed`);
}

/** QF-6 and QF-7: the typed end date follows an extension, and the last day isn't "0 days early". */
async function periodPanel(browser, size, viewport) {
  const { user, page, errors, dialogs } = await signedIn(browser, `panel${size}`, viewport);
  const { period } = await programWithPeriod(user.id, "Program A", -7, 0);
  await page.goto(`${BASE}/workouts`);
  dialogs.accept = false;
  assert.equal(await page.getByTestId("run-finish-early").innerText(), "Finish");
  await page.getByTestId("run-finish-early").click();
  assert.match(dialogs.seen.at(-1), /Today is its last day/);
  assert.doesNotMatch(dialogs.seen.at(-1), /early/);
  await page.getByTestId("run-extend-open").click();
  await page.getByTestId("run-extend-4").click();
  await page.getByTestId("run-left").getByText("28 days left").waitFor();
  assert.equal(await page.getByTestId("run-finish-early").innerText(), "Finish early");
  await page.getByTestId("run-extend-open").click();
  assert.equal(await page.getByTestId("run-extend-date").inputValue(), isoDay(42), "two weeks after the new end");
  await page.getByTestId("run-extend-save").click();
  await page.getByTestId("run-left").getByText("42 days left").waitFor();
  assert.equal((await prisma.programRun.findUnique({ where: { id: period.id } })).endDate.toISOString().slice(0, 10), isoDay(42));
  // QF-11: a date that doesn't exist is refused, not an error of the server's.
  for (const end of ["2027-13-40", "2027-02-30"]) assert.equal(await page.evaluate(async ([id, d]) => (await fetch(`/api/program-runs/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "extend", end: d }) })).status, [period.id, end]), 400, end);
  assert.deepEqual(errors.filter((e) => !/status of 400/.test(e)), []);
  step(`${size}: a period's last day, its end date after extending, and dates that don't exist`);
}

/** QF-2: Today and Workouts ask for the new day when they're looked at again after midnight. */
async function newDay(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `newday${size}`, viewport);
  const { program } = await programWithPeriod(user.id, "Before midnight", -7, 30);
  await page.clock.install();
  for (const path of ["/dashboard", "/workouts"]) {
    const name = `Changed ${path.slice(1)}`;
    await page.goto(BASE + path);
    const sees = () => page.getByText(path === "/dashboard" ? `${name.replace(" ", "")}` : name).first();
    await prisma.workoutProgram.update({ where: { id: program.id }, data: { name } });
    await prisma.profile.update({ where: { userId: user.id }, data: { name: name.replace(" ", "") } });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForTimeout(800);
    assert.equal(await sees().count(), 0, `${path}: on the same day nothing is asked for again`);
    await page.clock.setSystemTime(Date.now() + DAY);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await sees().waitFor({ timeout: 10_000 });
    await page.clock.setSystemTime(Date.now());
  }
  assert.deepEqual(errors, []);
  step(`${size}: Today and Workouts left open past midnight load the new day`);
}

/** QF-3, QF-9 and QF-10: totals that miss a food's value are marked; a goal that's met; a long period's weeks. */
async function reportTruth(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `report${size}`, viewport);
  const food = (day, kcal) => prisma.foodEntry.create({ data: { userId: user.id, date: dateOf(day), mealType: "LUNCH", foodName: kcal === null ? "Unlabelled soup" : "Bread", basisUnit: "G", kcalPer100: kcal, proteinPer100: 5, carbsPer100: 5, fatPer100: 5, servingLabel: "100 g", servingAmount: 100, quantity: 1, kcal, protein: 5, carbs: 5, fat: 5 } });
  await food(0, 400); await food(0, null);
  await page.goto(`${BASE}/nutrition`);
  assert.match(await page.getByTestId("meal-total-LUNCH").innerText(), /^400\* kcal · P 10 ·/);
  assert.match(await page.getByTestId("daily-totals").innerText(), /400\*/);
  assert.doesNotMatch(await page.getByTestId("daily-totals").innerText(), /10\*/, "a value every food reports isn't marked");

  await prisma.profile.update({ where: { userId: user.id }, data: { goalWeightKg: 80 } });
  await prisma.bodyMetric.create({ data: { userId: user.id, date: dateOf(0), value: 80.01 } });
  const mk = async (days, name) => { const { period } = await programWithPeriod(user.id, name, -days + 1, 0, { active: false }); await prisma.programRun.update({ where: { id: period.id }, data: { status: "COMPLETED", finishedAt: new Date() } }); return period.id; };
  const year = await mk(364, "A year");
  await page.goto(`${BASE}/workouts/programs/reports/${year}`);
  assert.match(await page.getByTestId("kcal-line").innerText(), /^400\* kcal/);
  await page.getByText("the real average may be higher").waitFor();
  assert.match(await page.getByTestId("goal-line").innerText(), /level with it$/);
  for (const id of [year, await mk(84, "Twelve weeks")]) {
    await page.goto(`${BASE}/workouts/programs/reports/${id}`);
    await noSideScroll(page, "The report");
    const off = await page.getByTestId("weekly").evaluate((el) => {
      const bars = [...el.querySelectorAll('[role="img"] > div')], labels = [...el.querySelectorAll('[data-testid="weekly-label"]')];
      const mid = (x) => { const r = x.getBoundingClientRect(); return r.left + r.width / 2; };
      const inside = labels.every((l) => l.scrollWidth <= l.clientWidth + 1);
      return { n: labels.length, inside, worst: Math.max(...labels.map((l, i) => Math.abs(mid(l) - mid(bars[i])))) };
    });
    assert.ok(off.inside && off.worst < 1, `labels under their bars: ${JSON.stringify(off)}`);
  }
  await prisma.foodEntry.deleteMany({ where: { userId: user.id, kcal: { not: null } } });
  await page.goto(`${BASE}/workouts/programs/reports/${year}`);
  assert.equal(await page.getByTestId("kcal-line").innerText(), "Not reported by the foods logged");
  assert.deepEqual(errors, []);
  step(`${size}: partial totals are marked, a met goal is level, and a long period's weeks line up`);
}

/** QF-8: a field under 16px makes iPhone Safari enlarge the page. Checked by size here; the zoom itself needs an iPhone. */
async function phoneFields(browser, size, viewport) {
  if (viewport.width > 500) return;
  const { user, page } = await signedIn(browser, `fields${size}`, viewport);
  const t = await plan(user.id, "Leg day", ["Back Squat"]);
  const s = await prisma.workoutSession.create({ data: { userId: user.id, templateId: t.id, name: "Leg day", exercises: { create: { exerciseId: lib["Back Squat"].id, position: 0, targetSets: 3, sets: { create: [set(1, 102.5, 12)] } } } } });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [`/workouts/session/${s.id}`, `/workouts/plans/${t.id}`, "/nutrition/add", "/nutrition/targets", "/progress/weight", "/profile"]) {
      const answer = await page.goto(BASE + path);
      if (answer.status() === 404) throw new Error(`no page ${path}`);
      await page.waitForLoadState("networkidle").catch(() => {});
      const bad = await page.evaluate(() => [...document.querySelectorAll("input,select,textarea")].filter((e) => e.offsetWidth && !["checkbox", "radio", "file", "range"].includes(e.type)).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16 || (e.tagName === "INPUT" && e.value && e.scrollWidth > e.clientWidth + 1)).map((e) => `${e.getAttribute("aria-label") ?? e.name}: ${getComputedStyle(e).fontSize}, ${e.scrollWidth}/${e.clientWidth}`));
      assert.deepEqual(bad, [], `${path} at ${width}px`);
      await noSideScroll(page, `${path} at ${width}px`);
    }
  }
  step(`${size}: every field is at least 16px, with its value whole, down to 320px`);
}

/** QF-5: another machine's history shows a measure it has. */
async function chartMeasure(browser, size, viewport) {
  const { user, page, errors } = await signedIn(browser, `measure${size}`, viewport);
  const gym = await prisma.gymLocation.create({ data: { userId: user.id, name: "City Gym" } });
  const machine = await prisma.gymEquipment.create({ data: { userId: user.id, gymId: gym.id, name: "Assisted station", kind: "MACHINE" } });
  for (const d of [1, 2]) await finished(user.id, d, [["Back Squat", [set(1, 40, 8)], { gymEquipmentId: machine.id }]]);
  for (const d of [3, 4]) await finished(user.id, d, [["Back Squat", [set(1, 0, 15)]]]);
  await page.goto(`${BASE}/progress/${lib["Back Squat"].id}?machine=${machine.id}`);
  const pressed = page.getByRole("group", { name: "Chart measure" }).locator('[aria-pressed="true"]');
  assert.equal(await pressed.innerText(), "Top weight");
  await page.getByRole("link", { name: /no specific machine/i }).click();
  await page.waitForURL((u) => u.searchParams.get("machine") !== machine.id);
  await page.getByRole("button", { name: "Top weight" }).waitFor({ state: "detached" });
  assert.equal(await pressed.innerText(), "Total reps");
  assert.deepEqual(errors, []);
  step(`${size}: changing machine shows a measure that history has`);
}

// One bug each, by what a person sees or what's saved, with nothing only the fixed build has: so each fails on an old
// build because of the bug itself, not because of a missing label.
// `refused`: the one status the check asks for on purpose, which the browser logs as an error.
const bug = (id, what, check, refused = null) => async (browser, size, viewport) => {
  const { user, page, errors, dialogs } = await signedIn(browser, `${id.toLowerCase().replace(/\W/g, "")}${size}`, viewport);
  page.setDefaultTimeout(10_000);
  await check({ user, page, dialogs, size });
  assert.deepEqual(errors.filter((e) => !(refused && e.includes(`status of ${refused} `))), []);
  await page.context().close();
  step(`${size}: ${id}: ${what}`);
};
const soup = (userId, kcal) => prisma.foodEntry.create({ data: { userId, date: dateOf(0), mealType: "LUNCH", foodName: kcal === null ? "Unlabelled soup" : "Bread", basisUnit: "G", kcalPer100: kcal, proteinPer100: 5, carbsPer100: 5, fatPer100: 5, servingLabel: "100 g", servingAmount: 100, quantity: 1, kcal, protein: 5, carbs: 5, fat: 5 } });
const report = async (user, page, days) => {
  const { period } = await programWithPeriod(user.id, "Reported", -days + 1, 0, { active: false });
  await prisma.programRun.update({ where: { id: period.id }, data: { status: "COMPLETED", finishedAt: new Date() } });
  await page.goto(`${BASE}/workouts/programs/reports/${period.id}`);
  await page.getByTestId("report-header").waitFor();
};
const rowOf = (page, label) => page.getByText(label, { exact: true }).locator("xpath=..").innerText();
const BEHAVIOUR = {
  qf1: bug("QF-1", "the activation page names the program it ends", async ({ user, page }) => {
    const b = await programWithPeriod(user.id, "Program B");
    await programWithPeriod(user.id, "Program A", -20, 10);
    await page.goto(`${BASE}/workouts/programs/${b.program.id}/activate`);
    await page.getByTestId("activate-confirm").waitFor();
    assert.match(await page.locator("main").innerText(), /Program A/, "the person is told Program A's period ends");
  }),
  qf3day: bug("QF-3 day", "meal and day totals missing a food's calories are marked", async ({ user, page }) => {
    await soup(user.id, 400); await soup(user.id, null);
    await page.goto(`${BASE}/nutrition`);
    const total = await page.getByText(/^400\*? kcal · P/).first().innerText(), day = await page.getByText("Protein g", { exact: true }).locator("xpath=../..").innerText();
    assert.match(total, /^400\* kcal/, "the meal"); assert.match(day, /^400\*/, "the day");
  }),
  qf3report: bug("QF-3 report", "an average missing a food's calories is marked", async ({ user, page }) => {
    await soup(user.id, 400); await soup(user.id, null);
    await report(user, page, 28);
    assert.match(await rowOf(page, "Average calories"), /400\* kcal/);
  }),
  qf4: bug("QF-4", "a period past its end date is completed, not stopped, when another program is activated", async ({ user, page }) => {
    const b = await programWithPeriod(user.id, "Program B"), a = await programWithPeriod(user.id, "Program A", -20, -1);
    await page.goto(`${BASE}/workouts/programs/${b.program.id}/activate`);
    await page.getByTestId("activate-confirm").click();
    await page.waitForURL(/\/workouts$/);
    assert.equal((await prisma.programRun.findUnique({ where: { id: a.period.id } })).status, "COMPLETED");
  }),
  qf6: bug("QF-6", "the typed end date follows an extension", async ({ user, page }) => {
    await programWithPeriod(user.id, "Program A", -7, 3);
    await page.goto(`${BASE}/workouts`);
    await page.getByTestId("run-extend-open").click();
    await page.getByTestId("run-extend-4").click();
    await page.getByTestId("run-left").getByText("31 days left").waitFor();
    await page.getByTestId("run-extend-open").click();
    assert.equal(await page.getByTestId("run-extend-date").inputValue(), isoDay(45), "two weeks after the new end");
  }),
  qf7: bug("QF-7", "finishing on the last day isn't called early", async ({ user, page, dialogs }) => {
    await programWithPeriod(user.id, "Program A", -7, 0);
    await page.goto(`${BASE}/workouts`);
    dialogs.accept = false;
    await page.getByTestId("run-finish-early").click();
    assert.doesNotMatch(dialogs.seen.at(-1), /early/);
  }),
  qf9: bug("QF-9", "a met goal isn't \"0.0 above\"", async ({ user, page }) => {
    await prisma.profile.update({ where: { userId: user.id }, data: { goalWeightKg: 80 } });
    await prisma.bodyMetric.create({ data: { userId: user.id, date: dateOf(0), value: 80.01 } });
    await report(user, page, 28);
    assert.doesNotMatch(await rowOf(page, "Goal weight"), /\b0\.0 /);
  }),
  qf10: bug("QF-10", "a year's weeks have room, with each label under its bar", async ({ user, page }) => {
    await report(user, page, 364);
    const worst = await page.getByTestId("weekly").evaluate((el) => {
      const mid = (x) => { const r = x.getBoundingClientRect(); return r.left + r.width / 2; };
      const bars = [...el.querySelectorAll('[role="img"] > div')], labels = [...el.querySelectorAll('[data-testid="weekly-label"]')];
      return { n: bars.length, off: Math.max(...labels.map((l, i) => Math.abs(mid(l) - mid(bars[i])))), narrow: Math.min(...bars.map((b) => b.getBoundingClientRect().width)), cut: labels.filter((l) => l.scrollWidth > l.clientWidth + 1).length };
    });
    assert.ok(worst.n === 52 && worst.off < 1 && worst.cut === 0 && worst.narrow >= 12, JSON.stringify(worst));
  }),
  qf11: bug("QF-11", "a date that doesn't exist is refused", async ({ user, page }) => {
    const { period } = await programWithPeriod(user.id, "Program A", -7, 10);
    await page.goto(`${BASE}/workouts`);
    const answer = await page.evaluate(async (id) => { const res = await fetch(`/api/program-runs/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "extend", end: "2027-02-30" }) }); return { status: res.status }; }, period.id);
    assert.equal(answer.status, 400);
    assert.equal((await prisma.programRun.findUnique({ where: { id: period.id } })).endDate.toISOString().slice(0, 10), isoDay(10), "unchanged");
  }, 400),
  qf12: bug("QF-12", "continuing as ongoing keeps the period's report and the active program", async ({ user, page }) => {
    const { program, t, period } = await programWithPeriod(user.id, "Winter block", -28, -1);
    const day = new Date(dateOf(-7).getTime() + DAY / 2);
    await prisma.workoutSession.create({ data: { userId: user.id, templateId: t.id, name: t.name, status: "COMPLETED", startedAt: day, endedAt: day, exercises: { create: { exerciseId: lib["Back Squat"].id, position: 0, targetSets: 3, sets: { create: [set(1, 100, 8)] } } } } });
    await page.goto(`${BASE}/workouts`);
    await page.getByTestId("run-ongoing").click();
    await page.getByTestId("run-ended").waitFor({ state: "detached" });
    assert.equal((await prisma.profile.findUnique({ where: { userId: user.id } })).activeProgramId, program.id);
    await page.reload();
    await page.getByTestId("program-report-link").filter({ hasText: "Winter block" }).click();
    await page.waitForURL(new RegExp(period.id));
    assert.match(await page.getByTestId("report-status").innerText(), /^Completed$/);
    assert.match(await page.getByTestId("ov-workouts").innerText(), /^1\s*\/\s*4/);
    await noSideScroll(page, "The report");
  }),
};

const ALL = { ...BEHAVIOUR, periodEnds, periodPanel, newDay, reportTruth, phoneFields, chartMeasure, history, weekCard, logger, twiceInHistory, planEditor, foodAmounts, planAsWritten, machineChooser, machineLink, swipe, builderWeight, gymForgotten };
// BUG_HUNT_FLOWS=a,b runs only those; BUG_HUNT_KEEP_GOING=1 reports every failing flow, to see which detect an old build.
const FLOWS = process.env.BUG_HUNT_FLOWS ? process.env.BUG_HUNT_FLOWS.split(",").map((n) => { assert.ok(ALL[n], `no flow ${n}`); return ALL[n]; }) : Object.values(ALL);
const KEEP_GOING = process.env.BUG_HUNT_KEEP_GOING === "1";
let failed = 0;

(async () => {
  await target.verifyServer();
  for (const e of await prisma.exercise.findMany({ where: { userId: null } })) lib[e.name] = e;
  const browser = await chromium.launch(target.launchOptions("chromium"));
  try {
    for (const [size, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) {
      for (const flow of FLOWS) {
        if (!KEEP_GOING) { await flow(browser, size, viewport); continue; }
        try { await flow(browser, size, viewport); } catch (e) { failed++; console.log(`✗ ${size} ${Object.keys(ALL).find((n) => ALL[n] === flow)}: ${e.message.split("\n").slice(0, 3).join(" ").slice(0, 300)}`); }
      }
    }
  } finally {
    await browser.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: SUFFIX, startsWith: "bughunt" } } });
    await prisma.$disconnect();
  }
  if (failed) throw new Error(`${failed} flow(s) failed`);
  console.log("BUG HUNT E2E PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
