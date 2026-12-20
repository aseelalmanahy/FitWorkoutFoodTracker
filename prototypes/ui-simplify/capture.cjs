// PHASE 4, "BEFORE": the current app at 375px and on a desktop, from a production build that already exists (it builds
// nothing), with a made-up person in fitdb_test who is removed at the end. Also counts controls and page length.
//   node --env-file=.env.test prototypes/ui-simplify/capture.cjs <output folder>
"use strict";
const path = require("node:path");
const S = (f) => path.join(__dirname, "..", "..", "scripts", "lib", f);
const { startApp, killAll } = require(S("test-servers.cjs"));
const { databaseUrlProblem } = require(S("test-target-guard.cjs"));
const DB = process.env.DATABASE_URL;
if (databaseUrlProblem(DB) || new URL(DB).pathname !== "/fitdb_test") { console.error("REFUSED: fitdb_test only"); process.exit(4); }
const OUT = path.resolve(process.argv[2]);

(async () => {
  for (const k of ["FDC_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL"]) delete process.env[k];
  const app = await startApp({ DATABASE_URL: DB, FDC_API_KEY: "", EXPOSE_DB_IDENTITY: "1", ANTHROPIC_API_KEY: "", ANTHROPIC_BASE_URL: "" });
  process.env.BASE_URL = app.url;
  const target = require(S("test-target-guard.cjs")).requireSafeTarget();
  const { PrismaClient } = require("@prisma/client");
  const { createSignedInUser } = require(S("test-users.cjs"));
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const { chromium } = require("playwright");
  const DAY = 86_400_000, now = Date.now(), iso = (t) => new Date(new Date(t).toISOString().slice(0, 10));
  let browser, userId;
  try {
    await target.verifyServer();
    const { user, token } = await createSignedInUser(prisma, `screens${now}@test.dev`);
    userId = user.id;
    const lib = Object.fromEntries((await prisma.exercise.findMany({ where: { userId: null } })).map((e) => [e.name, e.id]));
    await prisma.profile.create({ data: { userId, name: "Sam", birthDate: new Date("1992-04-01"), sex: "MALE", heightCm: 180, currentWeightKg: 82, goalWeightKg: 79, goal: "FAT_LOSS", activityLevel: "MODERATE", timezone: "UTC", unitSystem: "IMPERIAL" } }).catch(async () => prisma.profile.create({ data: { userId, name: "Sam", birthDate: new Date("1992-04-01"), timezone: "UTC", unitSystem: "IMPERIAL" } }));
    const program = await prisma.workoutProgram.create({ data: { userId, name: "Push Pull Legs", origin: "manual" } });
    const days = { Push: ["Barbell Bench Press", "Dumbbell Incline Press", "Overhead Press", "Dumbbell Lateral Raise", "Triceps Pushdown"], Pull: ["Lat Pulldown", "Barbell Row", "Seated Cable Row", "Face Pull", "Dumbbell Curl"], Legs: ["Back Squat", "Romanian Deadlift", "Leg Press", "Seated Leg Curl", "Standing Calf Raise"] };
    const base = { "Barbell Bench Press": 70, "Dumbbell Incline Press": 24, "Overhead Press": 42.5, "Dumbbell Lateral Raise": 10, "Triceps Pushdown": 30, "Lat Pulldown": 60, "Barbell Row": 65, "Seated Cable Row": 57.5, "Face Pull": 25, "Dumbbell Curl": 14, "Back Squat": 95, "Romanian Deadlift": 85, "Leg Press": 160, "Seated Leg Curl": 45, "Standing Calf Raise": 80 };
    const tpl = {};
    let pos = 0;
    for (const [name, list] of Object.entries(days)) tpl[name] = await prisma.workoutTemplate.create({ data: { userId, name, programId: program.id, programPosition: pos++, exercises: { create: list.map((e, position) => ({ exerciseId: lib[e], position, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10, targetWeightKg: base[e], restSeconds: 120 })) } }, include: { exercises: { orderBy: { position: "asc" } } } });
    await prisma.profile.update({ where: { userId }, data: { activeProgramId: program.id } });
    const today = (new Date().getUTCDay() + 6) % 7;
    const slots = [[today, "Push"], [(today + 2) % 7, "Pull"], [(today + 4) % 7, "Legs"]];
    for (const [weekday, n] of slots) await prisma.scheduleSlot.create({ data: { userId, weekday, templateId: tpl[n].id } });
    for (let w = 8; w >= 1; w--) for (const [off, n] of [[0, "Push"], [2, "Pull"], [4, "Legs"]]) {
      const startedAt = new Date(now - (w * 7 - off) * DAY);
      if (startedAt.getTime() > now - DAY) continue;
      await prisma.workoutSession.create({ data: { userId, templateId: tpl[n].id, name: n, status: "COMPLETED", startedAt, endedAt: new Date(startedAt.getTime() + 58 * 60_000), exercises: { create: tpl[n].exercises.map((e, position) => ({ exerciseId: e.exerciseId, position, targetSets: 3, templateExerciseId: e.id, sets: { create: [1, 2, 3].map((setNumber) => ({ setNumber, weightKg: Math.round((e.targetWeightKg * (1 - w * 0.015)) / 1.25) * 1.25, reps: 10 - ((setNumber + w) % 3) })) } })) } } });
    }
    for (let d = 60; d >= 0; d -= 2) await prisma.bodyMetric.create({ data: { userId, date: iso(now - d * DAY), value: Math.round((81.2 + d * 0.035 + Math.sin(d) * 0.35) * 10) / 10 } });
    await prisma.nutritionTarget.create({ data: { userId, effectiveFrom: iso(now - 60 * DAY), kcal: 2300, proteinG: 165, carbsG: 240, fatG: 75, source: "MANUAL" } }).catch((e) => console.log("no targets:", e.message.split("\n").pop().slice(0, 120)));
    // Made-up entries of a synthetic user, with round values, only to fill the screens.
    const foods = [["BREAKFAST", "Rolled oats", 80, 375, 13, 60, 7], ["BREAKFAST", "Greek yogurt", 200, 73, 10, 4, 2], ["LUNCH", "Chicken and rice bowl", 420, 145, 11, 17, 3], ["LUNCH", "Bakery soup of the day", 300, null, null, null, null], ["SNACK", "Banana", 118, 89, 1.1, 23, 0.3]];
    for (let d = 0; d < 14; d++) for (const [mealType, foodName, g, k, p, c, f] of foods) { const x = (v) => (v === null ? null : Math.round(v * g) / 100); await prisma.foodEntry.create({ data: { userId, date: iso(now - d * DAY), mealType: mealType, foodName, basisUnit: "G", kcalPer100: k, proteinPer100: p, carbsPer100: c, fatPer100: f, servingLabel: `${g} g`, servingAmount: g, quantity: 1, kcal: x(k), protein: x(p), carbs: x(c), fat: x(f) } }); }
    const bench = lib["Barbell Bench Press"];
    browser = await chromium.launch(target.launchOptions("chromium"));
    const shot = async (viewport, colorScheme, list, tag, scale) => {
      const ctx = await target.guardContext(await browser.newContext({ viewport, colorScheme, timezoneId: "UTC", deviceScaleFactor: scale, hasTouch: viewport.width < 500 }));
      await ctx.addCookies([{ name: "fit_session", value: token, url: app.url, httpOnly: true, sameSite: "Lax", secure: false }]);
      const page = await ctx.newPage();
      for (const [name, url, act] of list) {
        await page.goto(app.url + url); await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
        if (act) await act(page);
        await page.waitForTimeout(400);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(OUT, `${name}-${tag}.png`) });
        const m = await page.evaluate(() => {
          const root = document.querySelector("dialog[open],[role=dialog]") ?? document.querySelector("main") ?? document.body;
          const els = [...root.querySelectorAll("a[href],button,input,select,textarea,summary,[role=radio]")].filter((e) => !e.closest("nav") && e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1);
          const seen = els.filter((e) => { const b = e.getBoundingClientRect(); return b.top < innerHeight - 60 && b.bottom > 0; });
          const small = els.filter((e) => { const b = (e.closest("label") ?? e).getBoundingClientRect(); return b.height < 43.5; });
          return { screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(1), controls: els.length, firstScreen: seen.length, under44: small.length };
        });
        console.log(`${tag.padEnd(14)} ${name.padEnd(18)} ${JSON.stringify(m)}`);
        if (viewport.width < 500 && colorScheme === "light") await page.screenshot({ path: path.join(OUT, `${name}-${tag}-full.png`), fullPage: true });
      }
      await ctx.close();
    };
    const PAGES = [["today", "/dashboard"], ["workouts", "/workouts"], ["schedule", "/workouts/schedule"], ["program", `/workouts/programs/${program.id}`], ["exercises", "/workouts/exercises"], ["nutrition", "/nutrition"], ["food-search", "/nutrition/add", async (p) => { await p.getByLabel("Search foods").fill("yogurt"); await p.waitForTimeout(6000); }], ["progress", "/progress"], ["exercise-progress", `/progress/${bench}`], ["weight", "/progress/weight"], ["history", "/nutrition/history"], ["profile", "/profile"]];
    const phone = { width: 375, height: 812 }, desktop = { width: 1280, height: 900 };
    await shot(phone, "light", PAGES, "phone-light", 2);
    await shot(phone, "dark", PAGES.filter(([n]) => ["today", "nutrition", "exercises"].includes(n)), "phone-dark", 2);
    await shot(desktop, "light", PAGES.filter(([n]) => ["today", "workouts", "nutrition", "progress", "exercises"].includes(n)), "desktop-light", 1);
    const s = await prisma.workoutSession.create({ data: { userId, templateId: tpl.Push.id, name: "Push", status: "IN_PROGRESS", startedAt: new Date(now - 12 * 60_000), exercises: { create: tpl.Push.exercises.map((e, position) => ({ exerciseId: e.exerciseId, position, targetSets: 3, templateExerciseId: e.id, sets: position === 0 ? { create: [{ setNumber: 1, weightKg: 70, reps: 10 }] } : undefined })) } } });
    await shot(phone, "light", [["logger", `/workouts/session/${s.id}`], ["exercise-picker", `/workouts/session/${s.id}`, async (p) => { await p.getByRole("button", { name: "Add exercise" }).click(); await p.waitForTimeout(700); }]], "phone-light", 2);
    await shot(desktop, "light", [["logger", `/workouts/session/${s.id}`]], "desktop-light", 1);
    await shot(phone, "dark", [["logger", `/workouts/session/${s.id}`]], "phone-dark", 2);
    console.log("screenshots written");
  } finally {
    await browser?.close();
    if (userId) { await prisma.workoutSession.deleteMany({ where: { userId } }); await prisma.workoutTemplate.deleteMany({ where: { userId } }); await prisma.user.delete({ where: { id: userId } }); }
    console.log("users left:", (await prisma.user.findMany({ select: { email: true } })).length);
    await prisma.$disconnect(); await killAll();
  }
})().catch(async (e) => { console.error(e.message.slice(0, 900)); await killAll(); process.exit(1); });
