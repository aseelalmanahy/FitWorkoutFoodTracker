// PHASE 4, STAGE 1: the same tasks and pictures on two production builds, with the same made-up person (removed afterwards).
//   node --env-file=.env.test <copy>/stage1-compare.cjs <now|stage1> <output folder>     (from a build's own folder)
// A press is one tap or click. Choosing from a menu is two: one opens it, one picks. Typing isn't counted as presses.
"use strict";
const path = require("node:path"), fs = require("node:fs");
const S = (f) => path.join(process.cwd(), "scripts", "lib", f);
const { startApp, killAll } = require(S("test-servers.cjs"));
const { databaseUrlProblem } = require(S("test-target-guard.cjs"));
const DB = process.env.DATABASE_URL;
if (databaseUrlProblem(DB) || new URL(DB).pathname !== "/fitdb_test") { console.error("REFUSED: fitdb_test only"); process.exit(4); }
const [, , which, out] = process.argv, isNew = which === "stage1", OUT = path.resolve(out);
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  for (const k of ["FDC_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL"]) delete process.env[k];
  const app = await startApp({ DATABASE_URL: DB, FDC_API_KEY: "", EXPOSE_DB_IDENTITY: "1", ANTHROPIC_API_KEY: "", ANTHROPIC_BASE_URL: "" });
  process.env.BASE_URL = app.url;
  const target = require(S("test-target-guard.cjs")).requireSafeTarget();
  const { PrismaClient } = require("@prisma/client"), { createSignedInUser } = require(S("test-users.cjs"));
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } }), result = { build: fs.readFileSync(".next/BUILD_ID", "utf8"), tasks: {}, density: {} };
  let browser, userId;
  try {
    await target.verifyServer();
    const { user, token } = await createSignedInUser(prisma, `stageone${Date.now()}@test.dev`);
    userId = user.id;
    await prisma.profile.create({ data: { userId, name: "Sam", birthDate: new Date("1992-04-01"), timezone: "UTC", unitSystem: "METRIC" } });
    await prisma.gymLocation.create({ data: { userId, name: "Home", equipment: { create: [{ userId, kind: "DUMBBELL" }] } } });
    const squat = await prisma.exercise.findFirst({ where: { userId: null, name: "Back Squat" } });
    const plan = await prisma.workoutTemplate.create({ data: { userId, name: "Push", exercises: { create: [{ exerciseId: squat.id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 }] } } });
    browser = await (require("playwright").chromium).launch(target.launchOptions("chromium"));
    const open = async (width, height, colorScheme = "light") => {
      const ctx = await target.guardContext(await browser.newContext({ viewport: { width, height }, colorScheme, hasTouch: width < 500, isMobile: width < 500, deviceScaleFactor: 2, timezoneId: "UTC" }));
      await ctx.addCookies([{ name: "fit_session", value: token, url: app.url, httpOnly: true, sameSite: "Lax", secure: false }]);
      return { ctx, page: await ctx.newPage() };
    };
    const places = { page: async (p) => { await p.goto(`${app.url}/workouts/exercises`, { waitUntil: "networkidle" }); }, picker: async (p) => { await p.goto(`${app.url}/workouts/plans/${plan.id}`, { waitUntil: "networkidle" }); await p.getByRole("button", { name: /Add exercise/ }).first().click(); await p.getByTestId("picker-gym").waitFor({ state: "attached" }); await p.getByTestId("picker-result").first().waitFor(); await p.waitForTimeout(300); } };
    const group = (p, n, part) => p.getByTestId(part ? "picker-part" : "picker-muscle").locator("label").filter({ hasText: new RegExp(`^${n}$`) });
    /** The steps of a task, as a person does them. Returns presses. */
    const act = (p, where) => {
      const c = { presses: 0, swipes: 0 };
      const press = async (l) => { // a choice out of sight in its row needs a sideways swipe first
        const hidden = await l.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2; let box = e.parentElement; while (box && box.scrollWidth <= box.clientWidth + 1) box = box.parentElement; const b = box && box !== document.documentElement && box !== document.body ? box.getBoundingClientRect() : { left: 0, right: innerWidth }; return x < Math.max(0, b.left) || x > Math.min(innerWidth, b.right); });
        if (hidden) c.swipes++;
        await l.click(); c.presses++;
      };
      const set = async (id, label) => { await p.getByTestId(id).selectOption({ label }); c.presses += 2; };
      const inSheet = isNew && where === "page", d = p.getByRole("dialog", { name: "Filters" });
      return { c, press, muscle: (n) => press(group(p, n)), part: (n) => press(group(p, n, true)), type: (t) => { c.presses++; return p.getByPlaceholder("Search exercises").fill(t); },
        narrow: async ({ equipment, gym }) => {
          if (!inSheet) { if (equipment) await set("picker-equipment", equipment); if (gym) await set("picker-gym", gym); return; }
          await press(p.getByTestId("filters-open"));
          if (equipment) await press(d.getByTestId("filters-equipment").locator("label").filter({ hasText: new RegExp(`^${equipment}$`) }));
          if (gym) await press(d.getByTestId("filters-gym").locator("label").filter({ hasText: new RegExp(`^${gym}$`) }));
          await press(p.getByTestId("filters-show")); await d.waitFor({ state: "detached" });
        } };
    };
    const TASKS = {
      "Search by name: Face Pull": ["Face Pull", (a) => a.type("face pull")],
      "Muscle: Chest, then Cable Fly": ["Cable Fly", (a) => a.muscle("Chest")],
      "Part: Rear delts, then Face Pull": ["Face Pull", async (a) => { await a.muscle("Shoulders"); await a.part("Rear delts"); }],
      "Equipment: Cable, then Face Pull": ["Face Pull", (a) => a.narrow({ equipment: "Cable" })],
      "Gym: Home, then Hammer Curl": ["Hammer Curl", (a) => a.narrow({ gym: "Home" })],
      "Back with dumbbells, then One-Arm Dumbbell Row": ["One-Arm Dumbbell Row", async (a) => { await a.muscle("Back"); await a.narrow({ equipment: "Dumbbell" }); }],
      "Browse all, then Hammer Curl": ["Hammer Curl", async () => {}],
    };
    for (const [size, w, h] of [["phone", 375, 812], ["desktop", 1280, 900]]) for (const where of ["page", "picker"]) for (const [task, [want, steps]] of Object.entries(TASKS)) {
      const { ctx, page } = await open(w, h); await places[where](page);
      const a = act(page, where); await steps(a);
      const row = page.getByTestId("picker-result").filter({ has: page.getByText(want, { exact: true }) }).first();
      await row.waitFor();
      // How far the list must be scrolled, from where the person is, for the whole row to be in sight above the bar at the bottom.
      const scroll = await row.evaluate((e, bar) => { const s = e.closest('[data-testid="picker-results"]'), r = e.getBoundingClientRect(); const bottom = s ? s.getBoundingClientRect().bottom : innerHeight - bar; return Math.max(0, Math.round(r.bottom - bottom)); }, size === "phone" ? 62 : 0);
      a.c.presses++; await row.click();
      if (where === "picker") await page.getByRole("dialog", { name: "Choose exercise" }).waitFor({ state: "detached" }); else await page.getByRole("dialog", { name: want, exact: true }).waitFor();
      result.tasks[`${size} | ${where} | ${task}`] = { ...a.c, scroll };
      await ctx.close();
    }
    // Pictures, and how many whole results are in sight at first, and with a muscle and two filters on.
    for (const [size, w, h] of [["320", 320, 640], ["375", 375, 812], ["390", 390, 844], ["desktop", 1280, 900]]) for (const scheme of ["light", "dark"]) for (const where of ["page", "picker"]) {
      const { ctx, page } = await open(w, h, scheme); await places[where](page);
      const rows = () => page.getByTestId("picker-result").evaluateAll((els, bar) => els.filter((e) => { const r = e.getBoundingClientRect(), s = e.closest('[data-testid="picker-results"]')?.getBoundingClientRect(); return r.top >= (s?.top ?? 0) && r.bottom <= (s?.bottom ?? innerHeight - bar); }).length, w < 500 ? 62 : 0);
      const shot = async (n) => { await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, `${which}-${where}-${size}-${scheme}-${n}.png`) }); };
      const first = await rows(); await shot("1-start");
      const a = act(page, where); await a.muscle("Back"); await a.narrow({ equipment: "Dumbbell", gym: "Home" });
      await page.evaluate(() => scrollTo(0, 0)); const filtered = await rows(); await shot("2-filtered");
      if (isNew && where === "page") { await page.getByTestId("filters-open").click(); await shot("3-filters"); await page.keyboard.press("Escape"); await page.getByTestId("filters-open").waitFor(); }
      if (where === "page" && (isNew || w < 1024)) { await page.getByTestId("picker-clear").click(); await page.getByTestId("body-map-toggle").click(); await page.getByTestId("body-map").waitFor(); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, `${which}-${where}-${size}-${scheme}-4-map.png`), fullPage: false }); }
      if (scheme === "light") result.density[`${where} ${size}`] = { first, filtered };
      await ctx.close();
    }
    fs.writeFileSync(path.join(OUT, `${which}.json`), JSON.stringify(result, null, 1));
  } finally {
    await browser?.close();
    if (userId) await prisma.user.delete({ where: { id: userId } });
    console.log("users left:", await prisma.user.count()); await prisma.$disconnect(); await killAll();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
