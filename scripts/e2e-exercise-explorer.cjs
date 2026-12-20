// Exercise Explorer, step 1: the exercise picker's filters in real browsers, on the production build. Muscle, emphasis,
// equipment and gym, alone and together; keyboard only; touch; names and states as a screen reader gets them; sizes.
//   BASE_URL=… DATABASE_URL=<designated test database> [SHOTS_DIR=…] node scripts/e2e-exercise-explorer.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const { mapInPicker } = require("./lib/picker-body-map.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl, SHOTS = process.env.SHOTS_DIR;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
const lib = {};

async function signedIn(browser, label, options) {
  const { user, token } = await createSignedInUser(prisma, `explorer${label}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Explorer", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  await prisma.exercise.create({ data: { userId: user.id, name: "My Chest Squeeze", primaryMuscle: "CHEST", equipment: "DUMBBELL" } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "Garage", equipment: { create: [{ userId: user.id, kind: "DUMBBELL" }] } } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "Big Gym", equipment: { create: [{ userId: user.id, kind: "MACHINE" }, { userId: user.id, kind: "CABLE" }] } } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "New Gym" } });
  const plan = await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Push day", exercises: { create: [{ exerciseId: lib["Back Squat"].id, position: 0, targetSets: 3, targetRepsMin: 5, targetRepsMax: 5 }] } } });
  const ctx = await target.guardContext(await browser.newContext(options));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return { user, plan, page, ctx, errors };
}
const results = (page, section) => (section ? page.getByTestId(`picker-section-${section}`) : page.getByTestId("picker-results")).getByTestId("picker-result").evaluateAll((els) => els.map((e) => e.querySelector("span span").textContent));
const count = (page) => page.getByTestId("picker-count").innerText();

async function flow(engine, browser, size, options) {
  const { user, plan, page, ctx, errors } = await signedIn(browser, `${engine}${size}`, options);
  const label = `${engine} ${size}`, touch = Boolean(options.hasTouch), press = (l) => (touch ? l.tap() : l.click());
  const shot = async (name) => { if (SHOTS && engine === "chromium") await page.screenshot({ path: path.join(SHOTS, `explorer-${size}-${name}.png`) }); };
  await page.goto(`${BASE}/workouts/plans/${plan.id}`, { waitUntil: "networkidle" });
  const opener = page.getByRole("button", { name: /Add exercise/ }).first();
  // WebKit doesn't focus a button that's clicked or tapped, so there it's opened by keyboard, to check where focus returns.
  if (engine === "webkit") { await opener.focus(); await page.keyboard.press("Enter"); } else await press(opener);
  const dialog = page.getByRole("dialog", { name: "Choose exercise" });
  await page.getByTestId("picker-gym").waitFor();
  await page.getByTestId("picker-result").first().waitFor();
  const total = (await prisma.exercise.count({ where: { OR: [{ userId: null }, { userId: user.id }] } }));
  assert.equal(await count(page), `${total} exercises`);
  assert.equal((await results(page)).length, total, "every exercise is listed, with no limit");
  await shot("1-all");

  // Muscle, then a part of it.
  const groups = dialog.getByRole("group", { name: "Filter by muscle group" }), chip = (n, g = groups) => g.locator("label").filter({ hasText: new RegExp(`^${n}$`) });
  await press(chip("Chest"));
  const parts = dialog.getByRole("group", { name: "Filter by part of Chest" });
  assert.ok((await results(page, "primary")).includes("My Chest Squeeze"), "the person's own exercise is under its group");
  await press(chip("Upper chest", parts));
  const upper = await results(page, "primary");
  assert.ok(upper.includes("Dumbbell Incline Press") && !upper.includes("Barbell Bench Press"), upper.join());
  assert.deepEqual(await results(page, "unknown"), ["My Chest Squeeze"], "and isn't claimed for a part of it");
  assert.match(await count(page), new RegExp(`: ${upper.length} mainly, \\d+ also, 1 yours$`));
  await shot("2-upper-chest");

  // Main and other muscles apart, each exercise once.
  await press(chip("Shoulders"));
  await press(chip("Rear delts", dialog.getByRole("group", { name: "Filter by part of Shoulders" })));
  const [main, also] = [await results(page, "primary"), await results(page, "secondary")];
  assert.ok(main.includes("Face Pull") && also.includes("Barbell Row"));
  assert.equal(new Set([...main, ...also]).size, main.length + also.length);
  await dialog.getByRole("heading", { name: `Mainly works Rear delts (${main.length})` }).waitFor();
  await dialog.getByRole("heading", { name: `Also works Rear delts (${also.length})` }).waitFor();
  await shot("3-rear-delts");

  // Combined: muscle, equipment, search, gym.
  await page.getByTestId("picker-equipment").selectOption("CABLE");
  assert.match(await page.getByTestId("picker-equipment").evaluate((e) => getComputedStyle(e).fontWeight), /^600$/, "a menu that is on looks it");
  assert.ok((await results(page)).every((n) => lib[n].equipment === "CABLE"));
  await page.getByTestId("picker-gym").selectOption({ label: "Garage" });
  assert.deepEqual(await results(page), [], "a garage with only dumbbells has no cables");
  assert.equal(await page.getByTestId("picker-none").innerText(), "No exercise matches these filters.");
  await shot("4-none");
  const search = page.getByPlaceholder("Search exercises");
  await search.fill("Plank");
  assert.match(await page.getByTestId("picker-hidden").innerText(), /^Plank exists, but your filters hide it/);
  assert.equal(await page.getByRole("button", { name: "Create “Plank”" }).count(), 0, "and isn't offered as a new one");
  await press(page.getByTestId("picker-clear"));
  assert.deepEqual(await results(page), ["Plank"], "clearing the filters keeps the search");
  await search.fill("");
  await page.getByTestId("picker-gym").selectOption({ label: "Big Gym" });
  const there = await results(page);
  assert.ok(there.includes("Leg Press") && there.includes("Push-Up") && !there.includes("Back Squat"));
  assert.equal(await page.getByTestId("picker-result").filter({ hasText: "Smith Machine Squat" }).getByTestId("picker-needs").innerText(), "Needs a Smith machine, which Big Gym’s list can’t confirm");
  await press(chip("Quads"));
  await shot("5-gym");
  await page.getByTestId("picker-gym").selectOption({ label: "New Gym" });
  await page.getByTestId("picker-gym-empty").waitFor();
  await press(page.getByTestId("picker-clear"));
  assert.equal(await count(page), `${total} exercises`);

  // Searching by a muscle's name.
  await search.fill("rear delts");
  assert.equal(await page.getByTestId("picker-result").filter({ hasText: "Barbell Row" }).getByTestId("picker-why").innerText(), "also works Rear delts");
  await shot("6-search");
  await search.fill("");
  step(`${label}: filters alone and together, main and other muscles apart, nothing cut short`);

  // Sizes: everything to press is at least 44px high, and nothing runs past the screen.
  await press(chip("Back"));
  const small = await dialog.evaluate((d) => [...d.querySelectorAll("button, select, label, input:not([type=radio])")].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.slice(0, 30)));
  assert.deepEqual(small, [], "smaller than 44px");
  for (const width of touch ? [320, 375, 390] : [768, options.viewport.width]) {
    await page.setViewportSize({ width, height: options.viewport.height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: the page scrolls sideways`);
    const box = await dialog.boundingBox();
    for (const id of ["picker-equipment", "picker-gym", "picker-clear"]) assert.ok(await page.getByTestId(id).isVisible(), `${width}: ${id} stays in view`);
    assert.equal(await dialog.getByTestId("filters-open").count(), 0, "nothing is moved behind Filters here");
    assert.ok(box.x >= 0 && box.x + box.width <= width + 0.5, `${width}: the picker fits`);
    assert.ok(await page.getByTestId("picker-results").evaluate((e) => e.clientHeight >= 200 && e.scrollWidth <= e.clientWidth), `${width}: room for results`);
  }
  step(`${label}: 44px targets, no sideways scrolling`);

  // What a screen reader gets.
  await page.getByTestId("picker-count").waitFor();
  assert.equal(await page.getByTestId("picker-count").getAttribute("role"), "status");
  const tree = await dialog.ariaSnapshot();
  for (const want of [/group "Filter by muscle group"/, /radio "Back" \[checked\]/, /group "Filter by part of Back"/, /radio "All back" \[checked\]/, /radio "Lower back"/, /combobox "Filter by equipment"/, /combobox "Filter by gym"/, /textbox "Search exercises by name or muscle"/, /heading "Mainly works Back \(\d+\)"/, /region "Also works Back \(\d+\)"/]) assert.match(tree, want);
  assert.equal(await page.evaluate(() => [...document.body.children].filter((e) => !e.contains(document.querySelector('[aria-label="Choose exercise"]')) && !["SCRIPT", "STYLE", "TEMPLATE"].includes(e.tagName)).every((e) => e.hasAttribute("inert"))), true, "the page behind is out of reach");
  step(`${label}: names, groups, states, headings and the announced count`);

  // Keyboard alone: each row of choices is one stop; arrows choose; Escape closes, and focus returns. WebKit's Tab skips
  // controls unless the Mac setting is on, so it's checked in Chromium and Firefox.
  if (!touch && engine !== "webkit") {
    await page.getByTestId("picker-clear").click();
    await search.focus();
    const stops = [];
    for (let i = 0; i < 5; i++) { await page.keyboard.press("Tab"); stops.push(await page.evaluate(() => document.activeElement.dataset.testid ?? document.activeElement.name)); }
    assert.deepEqual(stops.slice(0, 4), ["picker-equipment", "picker-gym", "body-map-toggle", "picker-muscle"]);
    await page.keyboard.press("Shift+Tab");
    await page.evaluate(() => document.querySelector('input[name="picker-muscle"]:checked').focus());
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight"); // All, Upper body, Lower body, Chest
    assert.equal(await chip("Chest").locator("input").isChecked(), true);
    assert.notEqual(await chip("Chest").evaluate((e) => getComputedStyle(e).outlineStyle), "none", "the focus is visible");
    await shot("7-keyboard");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); // All chest, Pectoralis major, Upper chest
    await dialog.getByRole("heading", { name: /^Mainly works Upper chest/ }).waitFor();
    await page.keyboard.press("Tab"); // Clear filters
    assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-clear");
    for (let i = 0; i < 3 && (await page.evaluate(() => document.activeElement.dataset.testid)) !== "picker-result"; i++) await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-result", "then the results");
    step(`${label}: keyboard alone`);
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await opener.evaluate((e) => e === document.activeElement), true, "focus returns to what opened it");

  // Filters stay on at the next opening, in sight, as before; choosing still adds the exercise.
  await press(opener);
  if (!touch && engine !== "webkit") assert.equal(await chip("Upper chest", parts).locator("input").isChecked(), true);
  for (const row of await dialog.locator("fieldset").all()) {
    assert.ok(await row.evaluate((f) => { const r = f.querySelector("input:checked").getBoundingClientRect(), d = f.parentElement.getBoundingClientRect(); return r.left >= d.left && r.right <= d.right; }), "the chosen one is in view");
  }
  await press(page.getByTestId("picker-clear"));
  await press(page.getByTestId("picker-result").filter({ hasText: /^Ab Wheel Rollout|Arnold Press/ }).first());
  await dialog.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => [...document.body.children].some((e) => e.hasAttribute("inert"))), false, "the page is usable again");
  assert.deepEqual(errors, []);
  step(`${label}: closing and choosing`);
  await ctx.close();
}

/** From the swap sheet: Escape closes the picker, and not the sheet under it. */
async function overTheSwapSheet(browser) {
  const { user, page, ctx } = await signedIn(browser, "swap", { viewport: { width: 390, height: 844 } });
  const session = await prisma.workoutSession.create({ data: { userId: user.id, name: "Now", status: "IN_PROGRESS", exercises: { create: { exerciseId: lib["Back Squat"].id, position: 0 } } } });
  await require("./lib/logger-view.cjs").preferFullWorkout(ctx);
  await page.goto(`${BASE}/workouts/session/${session.id}`);
  await require("./lib/logger-view.cjs").openExercise(page, "Back Squat");
  await page.getByTestId("swap-exercise").first().click();
  await page.getByTestId("swap-choose-own").click();
  const dialog = page.getByRole("dialog", { name: "Choose exercise" });
  await page.getByTestId("picker-result").first().waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await page.getByTestId("swap-sheet").isVisible(), true);
  await page.getByTestId("swap-choose-own").click();
  await page.getByTestId("picker-result").filter({ hasText: "Plank" }).first().click();
  await page.getByTestId("swap-own-choice").waitFor();
  step("over the swap sheet: Escape closes only the picker, and a choice reaches the sheet");
  await ctx.close();
}

/** Phase 4: loading is said and shown as rows; a failure says so; without the gyms, everything else still works. */
async function states(browser) {
  const { plan, page, ctx } = await signedIn(browser, "states", { viewport: { width: 375, height: 812 }, hasTouch: true });
  let release; const held = new Promise((r) => { release = r; });
  await page.route("**/api/exercises", async (r) => { await held; await r.continue(); });
  await page.route("**/api/gyms", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Something went wrong." }) }));
  await page.goto(`${BASE}/workouts/plans/${plan.id}`, { waitUntil: "networkidle" });
  const opener = page.getByRole("button", { name: /Add exercise/ }).first(), dialog = page.getByRole("dialog", { name: "Choose exercise" });
  await opener.tap();
  await dialog.getByRole("status").filter({ hasText: "Loading exercises…" }).waitFor();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "explorer-phone-8-loading.png") });
  release(); await page.getByTestId("picker-result").first().waitFor();
  assert.equal(await dialog.getByText("Loading exercises…").count(), 0);
  await dialog.getByText("Your gyms couldn’t be loaded, so you can’t filter by gym now.").waitFor();
  assert.ok(await page.getByTestId("picker-equipment").isVisible()); assert.equal(await page.getByTestId("picker-gym").count(), 0);
  await page.getByTestId("picker-equipment").selectOption("CABLE"); assert.ok((await results(page)).every((n) => lib[n].equipment === "CABLE"));
  await page.getByPlaceholder("Search exercises").fill("zzz"); await page.getByTestId("picker-none-clear").tap();
  assert.equal(await page.getByTestId("picker-equipment").inputValue(), "ALL"); assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-count", "the focus isn't lost");
  await page.unroute("**/api/exercises"); await page.route("**/api/exercises", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Something went wrong." }) }));
  await page.reload({ waitUntil: "networkidle" }); await opener.tap();
  await dialog.getByRole("alert").waitFor(); assert.equal(await dialog.getByText("Loading exercises…").count(), 0);
  step("loading, failed and empty states, at 375px");
  await ctx.close();
}

/** The picker's body map in other sizes and engines, and in dark and forced colours. */
async function mapSizes(browser, engine) {
  const phone = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  for (const [name, options] of engine === "firefox" ? [["1280", { viewport: { width: 1280, height: 900 } }]] : [["320", { viewport: { width: 320, height: 640 }, ...phone }], ["390-dark", { viewport: { width: 390, height: 844 }, colorScheme: "dark", ...phone }], ["390-contrast", { viewport: { width: 390, height: 844 }, forcedColors: "active", ...phone }], ["1280", { viewport: { width: 1280, height: 900 } }]]) {
    const { plan, page, ctx, errors } = await signedIn(browser, `map${engine}${name}`, options);
    await page.goto(`${BASE}/workouts/plans/${plan.id}`, { waitUntil: "networkidle" });
    const opener = page.getByRole("button", { name: /Add exercise/ }).first(), touch = Boolean(options.hasTouch);
    await (touch ? opener.tap() : opener.click());
    await mapInPicker(page, `${engine} ${name}`, { touch, views: name === "320", shot: async () => { if (SHOTS && engine === "chromium") await page.screenshot({ path: path.join(SHOTS, `map-${name}.png`) }); } });
    if (!touch) { // By keyboard alone: open, choose with the arrows, go to the list.
      await opener.focus(); await page.keyboard.press("Enter"); await page.getByTestId("picker-result").first().waitFor(); await page.waitForTimeout(100);
      await page.getByTestId("body-map-toggle").focus(); await page.keyboard.press("Enter"); await page.getByTestId("body-map").waitFor();
      await page.getByTestId("body-map-figure").locator('[tabindex="0"]').focus(); await page.keyboard.press("ArrowDown");
      await page.getByTestId("body-map-jump").focus(); await page.keyboard.press("Enter"); await page.getByTestId("body-map").waitFor({ state: "detached" });
      assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-count");
    }
    assert.deepEqual(errors, []); await ctx.close();
  }
  step(`${engine}: the picker's body map at other sizes, in dark and forced colours, and by keyboard`);
}

(async () => {
  await target.verifyServer();
  for (const e of await prisma.exercise.findMany({ where: { userId: null } })) lib[e.name] = e;
  for (const engine of ["chromium", "firefox", "webkit"]) {
    const browser = await playwright[engine].launch(target.launchOptions(engine));
    try {
      if (engine !== "firefox") await flow(engine, browser, "phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await flow(engine, browser, "desktop", { viewport: { width: 1280, height: 900 }, deviceScaleFactor: engine === "firefox" ? 1 : 2 });
      if (engine === "chromium") { await overTheSwapSheet(browser); await states(browser); }
      await mapSizes(browser, engine);
    } finally { await browser.close(); }
  }
  console.log("EXERCISE EXPLORER E2E PASSED");
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await prisma.user.deleteMany({ where: { email: { contains: `x${run}@test.dev` } } });
  await prisma.$disconnect();
});
