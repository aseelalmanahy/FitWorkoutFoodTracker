// Every place a person chooses an exercise, walked from its real page: the body map is in sight, opens, marks a muscle,
// lists its exercises, and the one chosen is saved where the walk began. An iPhone-like WebKit, and a desktop.
//   BASE_URL=… DATABASE_URL=<designated test database> [SHOTS_DIR=…] node scripts/e2e-exercise-entry-points.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const { mapInPicker } = require("./lib/picker-body-map.cjs");
const { ENTRY_POINTS } = require("./lib/exercise-entry-points.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl, SHOTS = process.env.SHOTS_DIR;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now(), lib = {};
const step = (s) => console.log(`✓ ${s}`);
const LATS = { muscle: "Lats", side: "Back", pick: "Lat Pulldown" };

async function walk(browser, size, options) {
  const touch = Boolean(options.hasTouch);
  const { user, token } = await createSignedInUser(prisma, `entry${size}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Entry", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "Garage", equipment: { create: [{ userId: user.id, kind: "CABLE" }] } } });
  const squat = { exerciseId: lib["Back Squat"].id, position: 0, targetSets: 3, targetRepsMin: 5, targetRepsMax: 5 };
  const program = await prisma.workoutProgram.create({ data: { userId: user.id, name: "My program" } });
  const plan = await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Single plan", exercises: { create: [squat] } } });
  const day = await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Program day", programId: program.id, programPosition: 0, exercises: { create: [squat] } } });
  const ctx = await target.guardContext(await browser.newContext({ reducedMotion: "reduce", ...options }));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage(), errors = [], done = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const press = (l) => (touch ? l.tap() : l.click()), tap = (id) => press(page.getByTestId(id).first());
  const go = (url) => page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
  const shot = (id) => async (part) => { if (SHOTS) { await page.waitForTimeout(150); await page.screenshot({ path: path.join(SHOTS, `entry-${size}-${id}-${part}.png`) }); } };
  const addButton = () => press(page.getByRole("button", { name: /Add exercise/ }).first());
  const saved = async (what, read) => { for (let i = 0; i < 60; i++) { if (await read()) return; await page.waitForTimeout(250); } assert.fail(`${what}: not saved`); };
  const at = async (id, options = {}) => { await mapInPicker(page, `${size} ${id}`, { touch, shot: shot(id), ...LATS, ...options }); };
  const finished = (id) => done.push(id);
  /** Swap and replace open on their own list: the body map is on that sheet, at its top, and opens on the body. */
  const fromSheet = async (id, sheet, choice) => {
    const entry = page.getByTestId(sheet).getByTestId("picker-entry-map"); await entry.waitFor(); await page.getByRole("dialog").evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished))); await shot(id)("sheet");
    const seen = await entry.evaluate((e) => { const r = e.getBoundingClientRect(); return { text: e.innerText, h: r.height, y: r.top, over: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.outerHTML.slice(0, 160), top: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
    assert.match(seen.text, /Body muscles/); assert.ok(seen.h >= 43.5 && seen.top, `${id}: ${JSON.stringify(seen)}`);
    await press(entry);
    await page.waitForTimeout(150); assert.notEqual(await page.evaluate(() => document.activeElement.tagName), "INPUT", `${id}: no keyboard over the body`);
    await at(id, { started: true, ...choice });
  };
  const inSession = (sessionId, name) => () => prisma.sessionExercise.count({ where: { sessionId, exercise: { name } } });
  const inPlan = (where, name) => () => prisma.templateExercise.count({ where: { template: { userId: user.id, ...where }, exercise: { name } } });

  // Workouts, started as a person starts them.
  const start = async (button) => { await press(button); if (await Promise.race([page.getByTestId("gym-choice").first().waitFor().then(() => true, () => false), page.waitForURL(/\/workouts\/session\//).then(() => false, () => false)])) await press(page.getByTestId("gym-choice").first()); await page.waitForURL(/\/workouts\/session\//); await page.waitForLoadState("networkidle"); return page.url().split("/").pop().split("?")[0]; };
  await go("/workouts");
  let id = await start(page.getByRole("button", { name: "Start an empty workout" }));
  await addButton(); await at("empty-workout-add"); await saved("empty workout", inSession(id, "Lat Pulldown")); finished("empty-workout-add");
  await prisma.workoutSession.deleteMany({ where: { userId: user.id } });
  await go("/workouts"); id = await start(page.getByRole("button", { name: "Start", exact: true }).first());
  await addButton(); await at("plan-workout-add"); await saved("workout from a plan", inSession(id, "Lat Pulldown")); finished("plan-workout-add");
  await go(`/workouts/session/${id}`);
  await require("./lib/logger-view.cjs").openExercise(page, "Back Squat");
  await tap("swap-exercise");
  await fromSheet("workout-swap", "swap-sheet", { muscle: "Biceps", side: "Front", pick: "Barbell Curl" });
  await tap("swap-confirm"); await saved("swap", inSession(id, "Barbell Curl")); finished("workout-swap");
  await prisma.workoutSession.deleteMany({ where: { userId: user.id } });

  // Plans: new, existing, and a program's workout.
  await go("/workouts/plans/new"); await page.getByLabel("Plan name").fill("New one");
  await addButton(); await at("plan-new-add"); await press(page.getByRole("button", { name: "Save plan" })); await saved("new plan", inPlan({ name: "New one" }, "Lat Pulldown")); finished("plan-new-add");
  await go(`/workouts/plans/${plan.id}`);
  await addButton(); await at("plan-edit-add", { views: true }); await press(page.getByRole("button", { name: "Save plan" })); await saved("plan", inPlan({ id: plan.id }, "Lat Pulldown")); finished("plan-edit-add");
  await go(`/workouts/programs/${program.id}`); await press(page.getByRole("link", { name: "Edit Program day" })); await page.waitForURL(/\/plans\//); await page.waitForLoadState("networkidle");
  await addButton(); await at("program-day-add"); await press(page.getByRole("button", { name: "Save plan" })); await saved("program day", inPlan({ id: day.id }, "Lat Pulldown")); finished("program-day-add");

  // Build my program.
  await go("/workouts/programs/new"); await tap("new-program-template"); await page.getByTestId("builder-days").waitFor();
  for (const d of ["Monday", "Wednesday", "Friday"]) await press(page.getByRole("button", { name: d, exact: true }));
  await tap("builder-continue"); await page.getByTestId("builder-split").waitFor(); await press(page.getByTestId("builder-split-option").filter({ hasText: "Push / Pull / Legs" })); await tap("builder-continue");
  await page.getByTestId("builder-week").waitFor(); await tap("builder-continue"); await page.getByTestId("builder-exercises").waitFor(); await tap("builder-continue"); await page.getByTestId("builder-edit").waitFor();
  await addButton(); await at("builder-add"); finished("builder-add");
  await tap("builder-row-replace"); await fromSheet("builder-replace", "builder-replace", { muscle: "Biceps", side: "Front", pick: "Barbell Curl" }); finished("builder-replace");
  await tap("builder-continue"); await page.getByTestId("builder-review").waitFor(); await page.getByTestId("builder-program-name").fill("Built"); await tap("builder-save"); await page.getByTestId("builder-saved").waitFor();
  const first = await prisma.workoutTemplate.findFirst({ where: { userId: user.id, program: { name: "Built" }, programPosition: 0 }, include: { exercises: { orderBy: { position: "asc" }, include: { exercise: true } } } });
  assert.equal(first.exercises[0].exercise.name, "Barbell Curl", "the replacement is saved in its place"); assert.equal(first.exercises.at(-1).exercise.name, "Lat Pulldown", "the added one is saved last");

  // Import a plan: a matched name, an unknown one, and one added by hand.
  const fill = async (row) => { for (const [k, v] of [["sets", "3"], ["reps-min", "8"], ["reps-max", "10"]]) await row.getByTestId(`import-${k}`).fill(v); };
  await go("/workouts/import"); await page.waitForFunction(() => document.querySelector("[data-testid=import-file]")?.disabled === false);
  await page.getByTestId("import-file").setInputFiles({ name: "plan.txt", mimeType: "text/plain", buffer: Buffer.from("Strength Block\nMonday - Upper\nBarbell Bench Press 3x8\nZorblax Pull 3x8\n") });
  const rows = page.getByTestId("import-row"); await rows.nth(1).waitFor();
  await press(rows.nth(0).getByTestId("import-exercise")); await at("import-name", { muscle: "Biceps", side: "Front", pick: "Barbell Curl" }); assert.match(await rows.nth(0).getByTestId("import-exercise").innerText(), /Barbell Curl/); finished("import-name");
  await press(rows.nth(1).getByTestId("import-other")); await at("import-other"); assert.match(await rows.nth(1).getByTestId("import-exercise").innerText(), /Lat Pulldown/); finished("import-other");
  await tap("import-add-exercise"); await press(rows.nth(2).getByTestId("import-exercise")); await at("import-add", { muscle: "Triceps", side: "Back", pick: "Triceps Pushdown" }); await fill(rows.nth(2));
  await tap("import-save"); await page.getByTestId("import-saved").waitFor();
  for (const n of ["Barbell Curl", "Lat Pulldown", "Triceps Pushdown"]) assert.equal(await inPlan({ program: { name: "Strength Block" } }, n)(), 1, `import: ${n}`);
  finished("import-add");

  await go("/workouts/programs/new/build"); await page.waitForLoadState("networkidle");
  if (!(await page.getByTestId("import-add-exercise").count())) await page.getByRole("button", { name: /Add (a|the first) day/ }).first().click();
  await page.getByLabel("Program name").fill("By hand"); await page.getByTestId("import-day").first().locator("input").first().fill("Pull");
  if (!(await rows.count())) await tap("import-add-exercise");
  await press(rows.first().getByTestId("import-exercise")); await at("by-hand-add"); await fill(rows.first());
  await tap("import-save"); await page.getByTestId("import-saved").waitFor(); assert.equal(await inPlan({ program: { name: "By hand" } }, "Lat Pulldown")(), 1); finished("by-hand-add");

  await go("/workouts/gyms"); await page.getByTestId("machine-name").first().fill("Old pulldown"); await tap("machine-exercise"); await at("gym-machine"); await tap("machine-add");
  await saved("gym machine", () => prisma.gymEquipment.count({ where: { userId: user.id, name: "Old pulldown", exercise: { name: "Lat Pulldown" } } })); finished("gym-machine");

  assert.deepEqual([...done].sort(), ENTRY_POINTS.map((e) => e.id).sort(), "every listed place was walked"); assert.deepEqual(errors, []);
  step(`${size}: all ${done.length} places have the body map, and each choice was saved: ${done.join(", ")}`);

  // A phone resumes an app that was open: told of a newer version, only when its own is gone, and never reloaded by itself.
  await go("/profile"); const version = (await page.getByTestId("app-version").innerText()).replace("Version ", ""); assert.match(version, /^\d{4}-\d\d-\d\d-[0-9a-f]{10}$/);
  const resume = () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  const asked = () => page.waitForResponse((r) => r.request().method() === "HEAD" && r.url().includes(version));
  let reply = asked(); await resume(); assert.equal((await reply).status(), 200, "the running version is the served one"); await page.waitForTimeout(100); assert.equal(await page.getByTestId("new-version").count(), 0);
  await page.route(`**/_next/static/${version}/_buildManifest.js`, (r) => (r.request().method() === "HEAD" ? r.fulfill({ status: 404 }) : r.continue()));
  await resume(); await page.getByTestId("new-version").waitFor(); await shot("new-version")("bar");
  await Promise.all([page.waitForEvent("load"), tap("new-version-update")]); assert.equal(await page.getByTestId("new-version").count(), 0);
  step(`${size}: an app left open says when a newer version is ready; Profile says which is running`);
  await ctx.close();
}

(async () => {
  await target.verifyServer();
  for (const e of await prisma.exercise.findMany({ where: { userId: null } })) lib[e.name] = e;
  const failed = [];
  for (const [engine, size, options] of [["webkit", "iphone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: playwright.devices["iPhone 14"].userAgent }], ["chromium", "desktop", { viewport: { width: 1280, height: 900 } }]]) {
    const browser = await playwright[engine].launch(target.launchOptions(engine));
    try { await walk(browser, size, options); } catch (e) { console.error(size, e); failed.push(size); } finally { await browser.close(); }
  }
  if (failed.length) throw new Error(`Failed: ${failed.join(", ")}`);
  console.log("EXERCISE ENTRY POINTS E2E PASSED");
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await prisma.user.deleteMany({ where: { email: { contains: `x${run}@test.dev` } } });
  await prisma.$disconnect();
});
