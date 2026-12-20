// Browser check of the built prototype, opened as a local file: no server, database or network.
//   node prototypes/body-map/muscle-explorer.check.cjs [folder for screenshots]
"use strict";
const assert = require("node:assert/strict"), path = require("node:path"), { pathToFileURL } = require("node:url");
const { chromium, webkit } = require("playwright");
const PAGE = pathToFileURL(path.join(__dirname, "dist", "muscle-explorer.html")).href, OUT = process.argv[2];
const library = require("./library.json"), esbuild = require("esbuild");
// The mapping is the app's own, so the prototype is checked against what the app uses.
const load = (file) => { const m = { exports: {} }; new Function("module", "exports", esbuild.buildSync({ entryPoints: [path.join(__dirname, "..", "..", file)], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(m, m.exports); return m.exports; };
const { EXERCISE_TARGETS: targets } = load("src/lib/exercise-targets.ts");
const ok = (s) => console.log(`✓ ${s}`);

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(), name = engine.name();
    const open = async (opts) => {
      const ctx = await browser.newContext(opts), page = await ctx.newPage(), bad = [];
      page.on("pageerror", (e) => bad.push(e.message)); page.on("console", (m) => m.type() === "error" && bad.push(m.text()));
      page.on("request", (r) => !r.url().startsWith("file:") && bad.push("asked for " + r.url()));
      await page.goto(PAGE); await page.getByRole("radiogroup").waitFor({ timeout: 8000 }).catch((e) => { throw new Error(bad.join("\n").slice(0, 600) || e.message); });
      return { page, bad, done: async () => { assert.deepEqual(bad, []); await ctx.close(); } };
    };
    const shot = async (page, f) => { if (OUT && engine === chromium) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, f) }); } };
    const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };

    // Both figures, both sides: the same muscles, and every one is listed.
    let { page, done } = await open(phone);
    const drawn = {};
    for (const sex of ["Female", "Male"]) for (const side of ["Front", "Back"]) {
      await page.getByRole("button", { name: sex, exact: true }).click(); await page.getByRole("button", { name: side, exact: true }).click();
      drawn[`${sex} ${side}`] = await page.getByRole("radio").evaluateAll((els) => els.map((e) => e.dataset.muscle));
      await shot(page, `${sex.toLowerCase()}-${side.toLowerCase()}-phone.png`);
    }
    assert.deepEqual(drawn["Female Front"], drawn["Male Front"]); assert.deepEqual(drawn["Female Back"], drawn["Male Back"]);
    const seen = new Set(Object.values(drawn).flat());
    ok(`${name}: both figures draw the same ${seen.size} muscles`);

    // Every muscle in the list gives exactly the exercises the mapping says, from the real library, each once.
    await page.getByRole("button", { name: "Muscle list" }).click();
    const chips = page.locator(".bm-picker .bm-chip");
    assert.equal(await chips.count(), seen.size, "every muscle drawn is in the list, and the other way round");
    let empty = [];
    const reached = new Set();
    for (let i = 0; i < await chips.count(); i++) {
      await chips.nth(i).click();
      const names = await page.getByTestId("exercise").locator("b").allInnerTexts();
      assert.equal(new Set(names).size, names.length, "no exercise twice");
      names.forEach((n) => { assert.ok(library.some((e) => e.name === n), n); reached.add(n); });
      const label = await page.getByTestId("chosen").locator("h2").innerText();
      if (!names.length) { empty.push(label); await page.getByText("no exercise for this muscle yet").waitFor(); }
    }
    assert.deepEqual([...reached].sort(), library.map((e) => e.name).sort(), "every exercise can be reached through a muscle");
    assert.equal(library.filter((e) => !targets[e.name]?.primary.length).length, 0);
    ok(`${name}: all ${library.length} real exercises can be reached by muscle${empty.length ? `; none yet for ${empty.join(", ")}` : ""}`);
    await shot(page, "muscle-list-phone.png");
    await done();

    // A tap on the drawing: the muscle under the finger, its neighbours offered, details, alternatives, back again.
    ({ page, done } = await open(phone));
    const at = async (m) => page.locator(`path[data-muscle="${m}"]`).first().evaluate((el) => {
      const b = el.getBBox(), k = el.getScreenCTM();
      for (let y = 0.5, n = 0; n < 40; n++) for (let x = 0; x < 80; x++) { const p = new DOMPoint(b.x + (b.width * x) / 80, b.y + b.height * ((y + n / 40) % 1)); if (el.isPointInFill(p)) { const q = p.matrixTransform(k); if ([[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([i, j]) => document.elementFromPoint(q.x + i, q.y + j)?.dataset?.muscle === el.dataset.muscle)) return [q.x, q.y]; } }
    });
    await page.getByRole("radiogroup").scrollIntoViewIfNeeded();
    const hits = [], off = [];
    for (const side of ["Front", "Back"]) {
      await page.getByRole("button", { name: side, exact: true }).click();
      for (const m of drawn[`Female ${side}`]) {
        const p = await at(m); assert.ok(p, `${m} can be touched`);
        await page.touchscreen.tap(...p);
        await page.locator(`[role="radio"][data-muscle="${m}"][aria-checked="true"]`).waitFor({ timeout: 2000 }).catch(() => { throw new Error(`tapping ${m} chooses it`); });
        // Its centre is inside it: a screen reader or voice control taps there.
        const centre = await page.locator(`[role="radio"][data-muscle="${m}"]`).evaluate((el) => { const b = el.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.dataset?.muscle; });
        if (centre !== m) off.push(`${m} (${side}): ${centre}`);
        hits.push(await page.locator(`path[data-muscle="${m}"]`).first().evaluate((el) => { const b = el.getBoundingClientRect(); return [el.dataset.muscle, Math.round(b.width), Math.round(b.height)]; }));
      }
    }
    ok(`${name}: all ${hits.length} regions answer a tap at phone size`);
    assert.deepEqual(off, [], "regions whose centre is another muscle");
    await page.getByRole("button", { name: "Front", exact: true }).click();
    await page.touchscreen.tap(...await at("brachialis"));
    const near = page.getByRole("group", { name: "Close to where you tapped" });
    assert.ok((await near.getByRole("button").allInnerTexts()).includes("Biceps"));
    await near.getByRole("button", { name: "Biceps" }).click();
    assert.equal(await page.getByTestId("chosen").locator("h2").innerText(), "Biceps");
    await page.getByTestId("exercise").filter({ hasText: "Barbell Curl" }).first().click();
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.getByRole("heading", { level: 2 }).innerText(), "Barbell Curl");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Barbell Curl", "focus goes into the details");
    await page.waitForTimeout(150); await shot(page, "details-phone.png");
    await dialog.getByTestId("exercise").first().click();
    assert.notEqual(await dialog.getByRole("heading", { level: 2 }).innerText(), "Barbell Curl");
    await page.keyboard.press("Escape"); await dialog.waitFor({ state: "detached" });
    ok(`${name}: a near miss can be corrected; details, alternatives and Escape work`);

    // Filters combine, and say so when nothing is left.
    await page.getByRole("combobox", { name: "Gym" }).selectOption("home");
    await page.getByTestId("exercise").filter({ hasText: "Barbell ·" }).first().waitFor({ state: "detached" });
    for (const t of await page.getByTestId("exercise").locator("small").allInnerTexts()) assert.match(t, /^(Dumbbell|Bodyweight) ·/);
    await page.getByRole("combobox", { name: "Equipment" }).selectOption("BARBELL");
    await page.getByRole("button", { name: "Clear filters" }).click();
    assert.ok(await page.getByTestId("exercise").count() > 5);
    await page.getByRole("combobox", { name: "Gym" }).selectOption("full");
    assert.equal(await page.getByText("needs an EZ-bar").count(), 0, "a special bar is never assumed to be there");
    await page.getByRole("combobox", { name: "Gym" }).selectOption("any");
    await page.getByRole("radio", { name: "Chest", exact: true }).click({ force: true });
    const all = await page.getByTestId("exercise").count();
    await page.getByRole("button", { name: "Upper emphasis" }).click();
    const upper = await page.getByTestId("exercise").count();
    assert.ok(upper > 0 && upper < all);
    await page.getByRole("button", { name: "Any part" }).click();
    await page.evaluate(() => scrollTo(0, 130)); await shot(page, "chest-chosen-phone.png");
    await page.getByRole("button", { name: `Chest: see ${all} exercises` }).click();
    assert.ok((await page.getByTestId("chosen").boundingBox()).y < 60, "the button goes to the exercises"); await shot(page, "chest-results-phone.png");
    await page.getByLabel("Search exercises").fill("incline dumb");
    await page.getByTestId("exercise").filter({ hasText: "Barbell Bench" }).first().waitFor({ state: "detached" });
    assert.ok((await page.getByTestId("exercise").locator("b").allInnerTexts()).every((n) => /incline/i.test(n) && /dumb/i.test(n)));
    await page.getByLabel("Search exercises").fill("");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Muscle list" }).click(); await page.getByRole("button", { name: /^Shins/ }).click();
    assert.ok((await page.getByTestId("exercise").allInnerTexts()).every((t) => t.includes("Proposed, not in the app")));
    ok(`${name}: equipment, gym, emphasis, search and proposals filter correctly`);

    // Sizes and sideways scrolling, down to 320px.
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px scrolls sideways`);
      const small = await page.evaluate(() => [...document.querySelectorAll("button, select, input:not([type=checkbox]), label:has([type=checkbox])")].filter((e) => e.offsetWidth).map((e) => [e.textContent.slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
      assert.deepEqual(small, [], `${width}px`);
    }
    ok(`${name}: every control is at least 44px tall, and nothing scrolls sideways from 320px`);
    await done();

    // Keyboard only: one stop for the body, arrows move between muscles, names and states are exposed.
    ({ page, done } = await open({ viewport: { width: 1280, height: 900 } }));
    await page.getByRole("button", { name: "Male", exact: true }).focus();
    await page.keyboard.press(name === "webkit" ? "Alt+Tab" : "Tab");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("role")), "radio");
    await page.keyboard.press("Space");
    const first = await page.getByTestId("chosen").locator("h2").innerText();
    await page.keyboard.press("ArrowDown");
    const second = await page.getByTestId("chosen").locator("h2").innerText();
    assert.notEqual(first, second);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), second);
    assert.equal(await page.getByRole("radio", { checked: true }).count(), 1);
    assert.equal(await page.locator('[data-muscle][tabindex="0"]').count(), 1, "one Tab stop");
    await shot(page, "keyboard-focus-desktop.png");
    ok(`${name}: the body works by keyboard alone`);
    await page.getByRole("radio", { name: "Quads" }).click({ force: true });
    await shot(page, "quads-desktop.png");
    await page.getByTestId("exercise").filter({ hasText: "Back Squat" }).first().click(); await page.waitForTimeout(150);
    await shot(page, "details-desktop.png");
    await done();
    if (OUT && engine === chromium) {
      ({ page, done } = await open({ ...phone, colorScheme: "dark" }));
      await page.getByRole("button", { name: "Back", exact: true }).click(); await page.getByRole("radio", { name: "Lats" }).click({ force: true });
      await shot(page, "lats-phone-dark.png"); await done();
      ({ page, done } = await open({ ...phone, forcedColors: "active" })); await page.getByRole("radio", { name: "Abs", exact: true }).click({ force: true }); await shot(page, "abs-high-contrast-phone.png"); await done();
    }
    if (OUT && engine === chromium) {
      ({ page, done } = await open(phone));
      await page.getByRole("button", { name: "Upper", exact: true }).click(); await page.touchscreen.tap(...await at("brachialis"));
      await page.getByRole("radiogroup").evaluate((e) => e.scrollIntoView()); await shot(page, "zoom-and-nearby-phone.png"); await done();
    }
    await browser.close();
    if (engine === chromium) console.log("  smallest regions at 390px (w×h, one side):", hits.sort((a, b) => a[2] - b[2]).slice(0, 5).map((h) => `${h[0]} ${h[1]}×${h[2]}`).join(", "));
  }
  console.log("MUSCLE EXPLORER CHECK PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
