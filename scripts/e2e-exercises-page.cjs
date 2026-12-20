// Exercise Explorer, step 2: the Exercises page and its body map in real browsers, on the production build. Both figures
// and sides, every region by touch, the same exercises for both; keyboard; names and states; sizes; details; read-only.
//   BASE_URL=… DATABASE_URL=<designated test database> [SHOTS_DIR=…] node scripts/e2e-exercises-page.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

/** The app's own muscles and mapping, so the page is checked against them, and not against a copy. */
const load = (file) => { const m = { exports: {} }; new Function("module", "exports", "require", require("esbuild").buildSync({ entryPoints: [path.join(__dirname, "..", "src/lib", file)], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(m, m.exports, require); return m.exports; };
const { MUSCLES, MUSCLE_IDS, relationTo } = load("muscles.ts"), { EXERCISE_TARGETS } = load("exercise-targets.ts");

const BASE = target.baseUrl, SHOTS = process.env.SHOTS_DIR;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
const lib = {};

async function signedIn(browser, label, options) {
  const { user, token } = await createSignedInUser(prisma, `bodymap${label}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Map", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  await prisma.exercise.create({ data: { userId: user.id, name: "My Chest Squeeze", primaryMuscle: "CHEST", equipment: "DUMBBELL" } });
  await prisma.gymLocation.create({ data: { userId: user.id, name: "Garage", equipment: { create: [{ userId: user.id, kind: "DUMBBELL" }] } } });
  await prisma.workoutSession.create({ data: { userId: user.id, name: "Done", status: "COMPLETED", startedAt: new Date(Date.now() - 7200e3), endedAt: new Date(Date.now() - 3600e3), exercises: { create: { exerciseId: lib["Face Pull"].id, position: 0, sets: { create: { setNumber: 1, reps: 12, weightKg: 20 } } } } } });
  const ctx = await target.guardContext(await browser.newContext(options));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage(), errors = [], writes = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!["GET", "HEAD"].includes(r.method())) writes.push(`${r.method()} ${r.url()}`); });
  return { page, ctx, errors, writes };
}
const results = async (page, section) => (await (section ? page.getByTestId(`picker-section-${section}`) : page.getByTestId("exercise-results")).getByTestId("picker-result").evaluateAll((els) => els.map((e) => e.querySelector("span span").textContent))).sort();
/** A point of the region that really is that region: not covered by a neighbour. */
const pointIn = (page, m) => page.locator(`path[data-muscle="${m}"]`).first().evaluate((el) => {
  const b = el.getBBox(), k = el.getScreenCTM();
  for (let n = 0; n < 40; n++) for (let x = 0; x < 80; x++) {
    const p = new DOMPoint(b.x + (b.width * x) / 80, b.y + b.height * ((0.5 + n / 40) % 1));
    if (!el.isPointInFill(p)) continue;
    const q = p.matrixTransform(k);
    if ([[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([i, j]) => document.elementFromPoint(q.x + i, q.y + j)?.dataset?.muscle === el.dataset.muscle)) return [q.x, q.y];
  }
  return null;
});

async function flow(engine, browser, size, options) {
  const { page, ctx, errors, writes } = await signedIn(browser, `${engine}${size}`, options);
  const label = `${engine} ${size}`, touch = Boolean(options.hasTouch), press = (l) => (touch ? l.tap() : l.click());
  const shot = async (name) => { if (SHOTS && engine === "chromium") { await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `exercises-${size}-${name}.png`) }); } };
  await page.goto(`${BASE}/workouts`, { waitUntil: "networkidle" });
  await press(page.getByTestId("exercises-link"));
  await page.waitForURL("**/workouts/exercises");
  const map = page.getByTestId("body-map"), body = map.getByRole("radiogroup"), seg = (n) => map.getByRole("button", { name: n, exact: true });
  await page.waitForLoadState("networkidle");
  const toggle = page.getByTestId("body-map-toggle");
  // Phase 4: the map starts closed everywhere, under its own name, with the search, filters and results in sight.
  assert.equal(await toggle.getAttribute("aria-expanded"), "false"); assert.equal(await map.count(), 0);
  assert.equal(await toggle.innerText(), "Explore body muscles");
  for (const l of [page.getByPlaceholder("Search exercises"), page.getByTestId("picker-muscle"), page.getByTestId("filters-open"), toggle, page.getByTestId("picker-result").nth(3)]) { const b = await l.boundingBox(); assert.ok(b && b.y >= 0 && b.y + b.height < options.viewport.height - (touch ? 70 : 0), "in sight at first"); }
  // Equipment and gym are behind Filters: each applies at once, and what's on stays named on the page.
  const filters = page.getByRole("dialog", { name: "Filters" });
  const filter = async ({ equipment, gym }) => {
    await press(page.getByTestId("filters-open")); await filters.waitFor();
    if (equipment) await press(filters.getByTestId("filters-equipment").locator("label").filter({ hasText: new RegExp(`^${equipment}$`) }));
    if (gym) await press(filters.getByTestId("filters-gym").locator("label").filter({ hasText: new RegExp(`^${gym}$`) }));
    const said = await filters.getByTestId("filters-show").innerText();
    await press(filters.getByTestId("filters-show")); await filters.waitFor({ state: "detached" });
    assert.equal(said.replace(/^Show /, ""), (await page.getByTestId("picker-count").innerText()).split(":")[0], "the button says how many");
  };
  await shot("0-closed"); await press(toggle);
  await body.waitFor(); assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal((await results(page)).length, Object.keys(lib).length + 1, "every exercise, with no limit");
  await shot("1-page");

  // Every region of all four views answers a press, and lists exactly what the mapping says: the same for both figures.
  const drawn = {}, listed = {}, sizes = { whole: {}, zoomed: {} };
  for (const sex of ["Female", "Male"]) for (const side of ["Front", "Back"]) {
    await press(seg(sex)); await press(seg(side));
    await page.locator(`[data-figure="${sex.toLowerCase()}-${side.toLowerCase()}"]`).waitFor();
    const here = drawn[`${sex} ${side}`] = await body.getByRole("radio").evaluateAll((els) => els.map((e) => e.dataset.muscle));
    for (const m of here) {
      await body.evaluate((e) => e.scrollIntoView({ block: "center" }));
      const p = await pointIn(page, m);
      assert.ok(p, `${sex} ${side}: ${m} can be pressed`);
      await (touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
      await body.locator(`[role="radio"][data-muscle="${m}"][aria-checked="true"]`).waitFor({ timeout: 4000 }).catch(() => { throw new Error(`${sex} ${side}: pressing ${m} chooses it`); });
      assert.equal(await body.getByRole("radio", { checked: true }).count(), 1);
      const got = { primary: await results(page, "primary"), secondary: await results(page, "secondary") };
      for (const rel of ["primary", "secondary"]) assert.deepEqual(got[rel].filter((n) => n !== "My Chest Squeeze"), Object.keys(EXERCISE_TARGETS).filter((n) => relationTo(EXERCISE_TARGETS[n], m) === rel).sort(), `${sex} ${side} ${m} ${rel}`);
      listed[sex] = { ...listed[sex], [m]: got };
      const box = await page.locator(`path[data-muscle="${m}"]`).first().evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
      if (sex === "Female") sizes.whole[`${m} ${side}`] = box;
    }
    await press(page.getByTestId("picker-clear"));
    await body.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await shot(`2-${sex.toLowerCase()}-${side.toLowerCase()}`);
  }
  assert.deepEqual(drawn["Female Front"], drawn["Male Front"]); assert.deepEqual(drawn["Female Back"], drawn["Male Back"]);
  assert.deepEqual([...new Set(Object.values(drawn).flat())].sort(), [...MUSCLE_IDS].sort());
  assert.deepEqual(listed.Female, listed.Male, "both figures list the same exercises");
  step(`${label}: four views; all ${MUSCLE_IDS.length} muscles answer a ${touch ? "tap" : "click"} on both figures, with the same exercises`);

  // Every muscle has a 44px circle: pressed anywhere in it, the muscle is chosen, or offered as a 44px button.
  let most = 0, sum = 0, n = 0;
  if (touch) for (const sex of ["Female", "Male"]) for (const side of ["Front", "Back"]) for (const zoom of ["Whole body", "Upper", "Lower"]) {
    if (zoom !== "Whole body" && (sex === "Male" || engine !== "chromium")) continue;
    await press(seg(sex)); await press(seg(side)); await press(seg(zoom));
    await body.evaluate((e) => e.scrollIntoView({ block: "center" }));
    for (const m of await body.getByRole("radio").evaluateAll((els) => els.map((e) => e.dataset.muscle))) for (let i = -1; i < 4; i++) {
      const [x, y] = await body.locator(`[role="radio"][data-muscle="${m}"]`).evaluate((e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
      const a = (i + (i % 2) / 2) * (Math.PI / 2), r = i < 0 ? 0 : 21;
      await page.touchscreen.tap(x + r * Math.cos(a), y + r * Math.sin(a));
      const got = await page.evaluate(() => ({ chosen: document.querySelector('[data-testid="body-map-figure"] [aria-checked="true"]')?.dataset.muscle, offered: [...document.querySelectorAll('[data-testid="body-map-near"] button')].map((b) => [b.textContent, b.getBoundingClientRect().height]) }));
      assert.ok(got.chosen === m || got.offered.some(([t, h]) => t === MUSCLES[m].label && h >= 43.5), `${sex} ${side} ${zoom}: ${m}, ${i}: ${JSON.stringify(got)}`);
      most = Math.max(most, got.offered.length); sum += got.offered.length; n++;
    }
  }
  if (touch) { await press(seg("Whole body")); await press(page.getByTestId("picker-clear")); step(`${label}: ${n} taps within 21px of a muscle's centre all choose or offer it (${(sum / n).toFixed(1)} offered on average, ${most} at most)`); }

  // Zoom: only the muscles in sight are offered, and they're bigger.
  for (const side of ["Front", "Back"]) for (const zoom of ["Upper", "Lower"]) {
    await press(seg(side)); await press(seg(zoom));
    for (const m of await body.getByRole("radio").evaluateAll((els) => els.map((e) => e.dataset.muscle))) {
      const box = await page.locator(`path[data-muscle="${m}"]`).first().evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
      if (!sizes.zoomed[`${m} ${side}`] || box[0] > sizes.zoomed[`${m} ${side}`][0]) sizes.zoomed[`${m} ${side}`] = box;
    }
  }
  if (engine === "chromium") for (const k of ["whole", "zoomed"]) { const v = Object.entries(sizes[k]); console.log(`  ${size} ${k}: ${v.filter(([, [w, h]]) => Math.min(w, h) < 24).length} of ${v.length} regions under 24px, ${v.filter(([, [w, h]]) => Math.min(w, h) < 44).length} under 44px; smallest ${v.sort((a, b) => Math.min(...a[1]) - Math.min(...b[1])).slice(0, 3).map(([m, b]) => `${m} ${b.join("×")}`).join(", ")}`); }

  // The buttons and the map are one choice, both ways. A muscle out of sight turns the body round and zooms out.
  const groups = page.getByRole("group", { name: "Filter by muscle group" }), chip = (n, g = groups) => g.locator("label").filter({ hasText: new RegExp(`^${n}$`) });
  await press(seg("Front")); await press(seg("Lower"));
  await press(chip("Shoulders")); await press(chip("Rear delts", page.getByRole("group", { name: "Filter by part of Shoulders" })));
  await body.locator('[role="radio"][data-muscle="deltoid_posterior"][aria-checked="true"]').waitFor();
  assert.equal(await seg("Back").getAttribute("aria-pressed"), "true"); assert.equal(await seg("Whole body").getAttribute("aria-pressed"), "true");
  await body.evaluate((e) => e.scrollIntoView({ block: "center" })); await shot("3-rear-delts");
  await press(chip("Back"));
  assert.ok(await page.locator('path[data-state="primary"]').count() > 6, "a group marks all its muscles");
  assert.equal(await body.getByRole("radio", { checked: true }).count(), 0, "and claims no single one");
  await body.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const at = await pointIn(page, "teres_major"); await (touch ? page.touchscreen.tap(...at) : page.mouse.click(...at));
  assert.equal(await chip("Teres major", page.getByRole("group", { name: "Filter by part of Back" })).locator("input").isChecked(), true);
  // A small muscle: its neighbours are offered by name.
  const near = page.getByRole("group", { name: "Close to where you tapped" });
  assert.ok((await near.getByRole("button").allInnerTexts()).includes("Lats"));
  await shot("4-did-you-mean");
  await press(near.getByRole("button", { name: "Lats" }));
  assert.equal(await page.locator("#exercise-results").innerText(), "Lats");
  step(`${label}: the map and the buttons stay together; a near miss can be corrected`);

  // Together with equipment, gym and search, and the gaps in the library in words.
  await filter({ equipment: "Dumbbell", gym: "Garage" });
  const on = page.getByTestId("filters-on").getByRole("button");
  assert.deepEqual(await on.allInnerTexts(), ["Dumbbell", "Garage"]); assert.equal(await page.getByRole("button", { name: "Filters, 2 on" }).count(), 1);
  await page.evaluate(() => scrollTo(0, 0)); await shot("5-filters-on");
  const both = await results(page);
  assert.ok(both.length && both.every((n) => lib[n].equipment === "DUMBBELL")); assert.ok(both.includes("One-Arm Dumbbell Row"));
  await page.getByPlaceholder("Search exercises").fill("row");
  assert.ok((await results(page)).every((n) => /row/i.test(n)));
  await filter({ equipment: "Cable" });
  assert.match(await page.getByTestId("picker-none").innerText(), /^No exercise matches “row” with these filters\.$/);
  // Each can be removed on its own, or all from the empty result, and the focus isn't lost.
  await press(page.getByRole("button", { name: "Garage, remove this filter" }));
  assert.deepEqual(await on.allInnerTexts(), ["Cable"]); assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-count");
  await page.getByPlaceholder("Search exercises").fill("zzz"); await press(page.getByTestId("picker-none-clear"));
  assert.equal(await on.count(), 0); assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "picker-count");
  await page.getByPlaceholder("Search exercises").fill(""); assert.equal(await page.getByTestId("picker-clear").count(), 0);
  // Filters by keyboard: Enter opens, the arrows choose, Escape closes, and the focus comes back.
  await page.getByTestId("filters-open").focus(); await page.keyboard.press("Enter"); await filters.waitFor();
  assert.ok(await filters.evaluate((d) => d.contains(document.activeElement)));
  await filters.locator("input:checked").first().focus(); await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape"); await filters.waitFor({ state: "detached" });
  assert.deepEqual(await on.allInnerTexts(), ["Barbell"]); assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), "filters-open");
  await press(page.getByTestId("picker-clear"));
  await press(chip("Calves")); await press(chip("Shins", page.getByRole("group", { name: "Filter by part of Calves" })));
  assert.equal(await page.getByTestId("picker-none").innerText(), "The library has no exercise for Shins yet.");
  await shot("5-gap");
  await press(chip("Shoulders")); await press(chip("Rotator cuff", page.getByRole("group", { name: "Filter by part of Shoulders" })));
  assert.equal(await page.getByTestId("picker-no-primary").innerText(), "The library has no exercise that mainly works Rotator cuff yet.");
  assert.ok((await results(page, "secondary")).length);
  step(`${label}: filters combine; missing exercises are said, not hidden`);

  // Details: from the app's data, with the focus, similar movements and the way back.
  await press(chip("Rear delts", page.getByRole("group", { name: "Filter by part of Shoulders" })));
  if (touch) { await press(page.getByTestId("body-map-jump")); assert.equal(await page.evaluate(() => document.activeElement.id), "exercise-results"); assert.ok(await page.getByTestId("picker-result").first().evaluate((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom < innerHeight / 2; }), "the results come into sight"); await shot("6-results"); }
  const row = page.getByTestId("picker-result").filter({ hasText: "Face Pull" });
  await row.focus(); await page.keyboard.press("Enter");
  let dialog = page.getByRole("dialog", { name: "Face Pull" });
  await dialog.waitFor();
  assert.ok(await dialog.evaluate((d) => d.contains(document.activeElement)), "focus goes into the details");
  assert.match(await dialog.innerText(), /Mainly works\s+Rear delts\s+Also works\s+Middle traps\s+Rhomboids\s+Rotator cuff/i);
  assert.equal(await dialog.getByTestId("exercise-progress").getAttribute("href"), `/progress/${lib["Face Pull"].id}`);
  assert.equal(await dialog.locator('path[data-state="primary"][data-muscle="deltoid_posterior"]').count(), 2);
  assert.ok(await dialog.locator('path[data-state="secondary"]').count() >= 4);
  assert.doesNotMatch(await dialog.innerText(), /how to|isolate|reviewed|best/i);
  await shot("7-details");
  const next = dialog.getByTestId("exercise-similar").first(), nextName = await next.locator("span span").first().innerText();
  await next.focus(); await page.keyboard.press("Enter");
  dialog = page.getByRole("dialog", { name: nextName }); await dialog.waitFor();
  assert.ok(await dialog.evaluate((d) => d === document.activeElement), "another exercise starts with the focus at its top");
  assert.equal(await dialog.getByTestId("exercise-progress").count(), 0, "no progress link for one never logged");
  assert.deepEqual(await dialog.evaluate((d) => [...d.querySelectorAll("a, [data-testid]:is(button)")].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent)), []);
  await page.keyboard.press("Escape"); await dialog.waitFor({ state: "detached" });
  assert.equal(await row.evaluate((e) => e === document.activeElement), true, "focus returns to the result");
  await page.getByPlaceholder("Search exercises").fill("My Chest"); await press(page.getByTestId("picker-clear"));
  await press(page.getByTestId("picker-result").first());
  dialog = page.getByRole("dialog", { name: "My Chest Squeeze" }); await dialog.waitFor();
  assert.match(await dialog.innerText(), /Which muscles it works isn’t recorded/); assert.equal(await dialog.locator("svg[data-figure]").count(), 0, "nothing is guessed for the person's own");
  await page.keyboard.press("Escape"); await dialog.waitFor({ state: "detached" });
  await page.getByPlaceholder("Search exercises").fill("");
  step(`${label}: details, similar movements, own exercises, and focus in and back`);

  // Sizes, with every control open, and names and states for a screen reader.
  await filter({ equipment: "Dumbbell", gym: "Garage" }); await press(chip("Back"));
  for (const width of touch ? [320, 375, 390] : [768, 1024, options.viewport.width]) {
    await page.setViewportSize({ width, height: options.viewport.height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: the page scrolls sideways`);
    assert.deepEqual(await page.locator("main").evaluate((d) => [...d.querySelectorAll('[data-testid="body-map"] button, [data-testid="exercise-results"] button, [data-testid="body-map-toggle"], [data-testid="filters-open"], [data-testid="picker-clear"], [data-testid="filters-on"] button, select, fieldset label, input:not([type=radio])')].filter((e) => e.offsetWidth && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.textContent.slice(0, 30))), [], `${width}: smaller than 44px`);
    assert.deepEqual(await map.locator('[role="group"] button').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)), [], `${width}: words cut short`);
    await press(page.getByTestId("filters-open")); await filters.waitFor(); await page.waitForTimeout(350);
    assert.deepEqual(await filters.evaluate((d) => { const b = d.getBoundingClientRect(); return [d.scrollWidth <= d.clientWidth, b.left >= 0 && b.right <= innerWidth, ...[...d.querySelectorAll("label, select, [data-testid=filters-show]")].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent)]; }), [true, true], `${width}: Filters fits`);
    const close = await filters.getByRole("button", { name: "Close" }).boundingBox();
    await (touch ? page.touchscreen.tap(close.x + close.width / 2, close.y - 5) : page.mouse.click(close.x + close.width / 2, close.y - 5));
    await filters.waitFor({ state: "detached", timeout: 3000 });
  }
  await page.evaluate(() => scrollTo(0, 0)); await shot("7-all-on");
  await page.setViewportSize(options.viewport);
  const tree = await page.locator("main").ariaSnapshot();
  for (const want of [/heading "Exercises" \[level=1\]/, /region "Body map"/, /group "Side of the body"/, /button "Back" \[pressed\]/, /group "Figure"/, /radiogroup "Back of a male body\. Use the arrow keys to move between muscles\."/, /radio "Lats"/, /button "Explore body muscles" \[expanded\]/, /button "Filters, 2 on"/, /list "Filters on"/, /heading "Back" \[level=2\]/, /heading "Mainly works Back \(\d+\)" \[level=3\]/]) assert.match(tree, want);
  assert.equal(await page.getByTestId("picker-count").getAttribute("role"), "status");
  step(`${label}: 44px buttons, no sideways scrolling; names, states and headings`);

  // The map by keyboard alone: one Tab stop, arrows choose, the focus shows. WebKit's Tab skips controls unless a Mac setting is on.
  if (!touch) {
    await press(page.getByTestId("picker-clear")); await press(seg("Front"));
    if (engine === "webkit") await body.getByRole("radio").first().focus();
    else { await seg("Lower").focus(); await page.keyboard.press("Tab"); }
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("role")), "radio");
    assert.equal(await body.locator('[tabindex="0"]').count(), 1);
    await page.keyboard.press("Space"); const first = await page.locator("#exercise-results").innerText();
    await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
    const now = await page.evaluate(() => [document.activeElement.getAttribute("aria-label"), document.activeElement.getAttribute("aria-checked"), getComputedStyle(document.activeElement.nextElementSibling).stroke]);
    assert.notEqual(now[0], first); assert.equal(now[1], "true"); assert.notEqual(now[2], "none", "the focus is visible");
    assert.ok(await body.evaluate((b) => { const c = b.querySelector("[data-chosen]"), all = [...b.querySelectorAll("path")]; return getComputedStyle(c).fill !== "none" && all.indexOf(c) > all.indexOf(document.activeElement.nextElementSibling); }), "and doesn't cover the chosen colour");
    await body.evaluate((e) => e.scrollIntoView({ block: "center" })); await shot("8-keyboard");
    await press(page.getByTestId("body-map-toggle")); assert.equal(await map.count(), 0);
    await press(chip("Chest")); assert.ok((await results(page, "primary")).includes("My Chest Squeeze"), "everything works without the map");
    step(`${label}: the map by keyboard alone, and the page without the map`);
  }
  // The figure is remembered on this device, and nothing was written anywhere.
  await page.reload({ waitUntil: "networkidle" }); await press(toggle); await page.locator('[data-figure^="male-"]').first().waitFor();
  assert.deepEqual(writes, [], "read-only"); assert.deepEqual(errors, []);
  step(`${label}: read-only, no errors`);
  await ctx.close();
}

async function looks(browser) {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  for (const [name, extra] of [["dark", { colorScheme: "dark" }], ["high-contrast", { forcedColors: "active" }]]) {
    const { page, ctx } = await signedIn(browser, name, { ...phone, ...extra });
    await page.goto(`${BASE}/workouts/exercises`, { waitUntil: "networkidle" });
    await page.locator("[data-testid=body-map-toggle][aria-expanded=false]").waitFor();
    await page.getByTestId("body-map-toggle").tap();
    await page.getByRole("button", { name: "Back", exact: true }).last().tap();
    await page.locator("svg [data-muscle=latissimus_dorsi][role=radio]").click({ force: true });
    const fill = (s) => page.locator(`path[data-state="${s}"]`).first().evaluate((e) => getComputedStyle(e).fill);
    assert.notEqual(await fill("primary"), await fill("rest"), `${name}: the chosen muscle stands out`);
    await page.getByTestId("body-map-figure").evaluate((e) => e.scrollIntoView({ block: "center" }));
    if (SHOTS) { await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `exercises-phone-9-${name}.png`) }); }
    await ctx.close();
  }
  step("dark mode and forced colours: the chosen muscle stands out");
}

(async () => {
  await target.verifyServer();
  for (const e of await prisma.exercise.findMany({ where: { userId: null } })) lib[e.name] = e;
  assert.deepEqual(Object.keys(lib).sort(), Object.keys(EXERCISE_TARGETS).sort(), "the mapping covers the database's built-in exercises exactly");
  assert.ok(Object.keys(MUSCLES).length === 29);
  for (const engine of ["chromium", "firefox", "webkit"]) {
    const browser = await playwright[engine].launch(target.launchOptions(engine));
    try {
      if (engine !== "firefox") await flow(engine, browser, "phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await flow(engine, browser, "desktop", { viewport: { width: 1280, height: 900 }, deviceScaleFactor: engine === "firefox" ? 1 : 2 });
      if (engine === "chromium") await looks(browser);
    } finally { await browser.close(); }
  }
  console.log("EXERCISES PAGE E2E PASSED");
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await prisma.user.deleteMany({ where: { email: { contains: `x${run}@test.dev` } } });
  await prisma.$disconnect();
});
