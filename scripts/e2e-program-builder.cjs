// CR-0030 in a real browser at phone size, on the production build: the guided builder from New program to Saved.
// Days → split → arrange the week (a swap) → exercises → make it yours (+/−, the 8-set warning, replace, edit sheet)
// → review → save. No horizontal overflow on any step; screenshots of choosing a split and customizing.
//   BASE_URL=… DATABASE_URL=<designated test database> node scripts/e2e-program-builder.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
const SHOTS = path.join(__dirname, "..", "docs", "qa-evidence", "CR-0030");

async function noOverflow(page, where) {
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  assert.ok(w.scroll <= w.client, `${where}: page is ${w.scroll}px wide in a ${w.client}px screen`);
}

(async () => {
  await target.verifyServer();
  fs.mkdirSync(SHOTS, { recursive: true });
  const { user, token } = await createSignedInUser(prisma, `cr30e2e${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Builder", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "IMPERIAL" } });
  const browser = await playwright.chromium.launch(target.launchOptions("chromium"));
  try {
    const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" }));
    await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
    const page = await ctx.newPage();
    const posts = [];
    page.on("request", (r) => { if (r.method() !== "GET") posts.push(new URL(r.url()).pathname); });

    await page.goto(`${BASE}/workouts/programs/new`);
    await page.getByTestId("new-program-template").click();
    await page.getByTestId("builder-days").waitFor();
    await noOverflow(page, "days");
    for (const day of ["Monday", "Wednesday", "Friday"]) await page.getByRole("button", { name: day, exact: true }).click();
    assert.match(await page.getByTestId("builder-day-count").innerText(), /3\s*days a week/);
    step("days: Mon, Wed, Fri picked, nothing preselected");
    await page.getByTestId("builder-continue").click();

    await page.getByTestId("builder-split").waitFor();
    const splits = await page.getByTestId("builder-split-option").allInnerTexts();
    assert.equal(splits.length, 2, "3 days offers two splits");
    assert.ok(splits.some((s) => s.includes("Push / Pull / Legs")) && splits.some((s) => s.includes("Full Body")));
    assert.ok(!(await page.content()).match(/Beginner|Intermediate|Pick for me/), "no levels and no Pick for me");
    await page.getByTestId("builder-split-option").filter({ hasText: "Push / Pull / Legs" }).click();
    await noOverflow(page, "split");
    await page.screenshot({ path: path.join(SHOTS, "cr30-split-390.png"), fullPage: true });
    step("split: only splits that fit 3 days");
    await page.getByTestId("builder-continue").click();

    await page.getByTestId("builder-week").waitFor();
    const before = await page.getByTestId("builder-week-day").allInnerTexts();
    assert.match(before[0], /Mon[\s\S]*Push/); assert.match(before[1], /Wed[\s\S]*Pull/);
    await page.getByTestId("builder-week-day").nth(0).click();
    await page.getByTestId("builder-week-day").nth(1).click();
    const after = await page.getByTestId("builder-week-day").allInnerTexts();
    assert.match(after[0], /Mon[\s\S]*Pull/); assert.match(after[1], /Wed[\s\S]*Push/);
    await noOverflow(page, "week");
    step("week: Push and Pull swapped");
    await page.getByTestId("builder-continue").click();

    await page.getByTestId("builder-exercises").waitFor();
    await noOverflow(page, "exercises");
    await page.getByTestId("builder-continue").click();

    await page.getByTestId("builder-edit").waitFor();
    await page.getByTestId("builder-tab").filter({ hasText: "Push" }).click();
    const row = page.getByTestId("builder-row").first();
    assert.equal(await row.getByTestId("builder-reps-value").innerText(), "6–8");
    await row.getByTestId("builder-reps-plus").click();
    assert.equal(await row.getByTestId("builder-reps-value").innerText(), "7–9", "reps shift both ends");
    for (let i = 0; i < 5; i++) await row.getByTestId("builder-sets-plus").click();
    assert.equal(await row.getByTestId("builder-sets-value").innerText(), "9");
    await row.getByTestId("builder-warn").waitFor();
    assert.ok(await page.getByTestId("builder-continue").isDisabled(), "Review waits for the warning's answer");
    await page.screenshot({ path: path.join(SHOTS, "cr30-customize-warning-390.png"), fullPage: true });
    await row.getByTestId("builder-warn-keep").click();
    step("make it yours: reps 6–8 → 7–9, 9 sets asked about and kept");

    await page.getByTestId("builder-row-replace").nth(2).click();
    await page.getByTestId("builder-replace").waitFor();
    await page.getByTestId("replace-option").first().click();
    assert.equal(await page.getByTestId("builder-row").nth(2).getByText("Replaced").count(), 1);
    step("replace: same-movement alternative chosen");

    await page.getByTestId("builder-row-open").nth(1).click();
    await page.getByTestId("builder-edit-sheet").waitFor();
    await page.getByTestId("sheet-weight").fill("50");
    await page.getByTestId("sheet-up").click();
    await noOverflow(page, "edit sheet");
    await page.screenshot({ path: path.join(SHOTS, "cr30-edit-sheet-390.png") });
    await page.getByTestId("sheet-done").click();
    assert.match(await page.getByTestId("builder-row").first().innerText(), /50 lb/, "moved up, with its weight");
    await page.getByTestId("builder-workout-name").fill("Chest Day");
    await noOverflow(page, "make it yours");
    await page.screenshot({ path: path.join(SHOTS, "cr30-customize-390.png"), fullPage: true });
    step("edit sheet: weight 50 lb, moved up; workout renamed");
    await page.getByTestId("builder-continue").click();

    await page.getByTestId("builder-review").waitFor();
    await page.getByTestId("builder-program-name").fill(`CR30 PPL ${run}`);
    await noOverflow(page, "review");
    assert.deepEqual(posts.filter((p) => p.startsWith("/api/")), [], "nothing is saved before Save");
    await page.getByTestId("builder-save").click();
    await page.getByTestId("builder-saved").waitFor();
    await noOverflow(page, "saved");
    await page.screenshot({ path: path.join(SHOTS, "cr30-saved-390.png"), fullPage: true });
    const href = await page.getByTestId("builder-activate").getAttribute("href");
    assert.match(href, /\/activate\?w=/);

    const program = await prisma.workoutProgram.findFirst({ where: { userId: user.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" }, include: { exercise: true } } } } } });
    assert.equal(program.origin, "template:ppl-6@1");
    assert.deepEqual(program.templates.map((t) => t.name), ["Chest Day", "Pull", "Legs"]);
    const push = program.templates[0].exercises;
    assert.equal(push[0].exercise.name, "Dumbbell Incline Press");
    assert.equal(push[0].targetWeightKg, 22.68);
    assert.deepEqual([push[1].targetSets, push[1].targetRepsMin, push[1].targetRepsMax], [9, 7, 9]);
    assert.equal(await prisma.scheduleSlot.count({ where: { userId: user.id } }), 0, "saving doesn't touch the schedule");
    step("saved: one copy, origin template:ppl-6@1, schedule unchanged");

    await page.getByTestId("builder-activate").click();
    await page.getByTestId("activate-day").first().waitFor();
    const pressed = await page.getByTestId("activate-day").evaluateAll((cards) => cards.map((c) => [c.querySelector("p").innerText, [...c.querySelectorAll("[aria-pressed=true]")].map((b) => b.innerText)]));
    assert.deepEqual(pressed.map(([, d]) => d), [["Wed"], ["Mon"], ["Fri"]], "the activation preview starts from the builder's (swapped) weekdays");
    await noOverflow(page, "activation preview");
    step("activation preview: weekdays carried over, nothing confirmed");
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
  console.log("e2e-program-builder: all passed");
})().catch((e) => { console.error(e); process.exit(1); });
