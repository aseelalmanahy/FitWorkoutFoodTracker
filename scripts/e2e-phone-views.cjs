// Phone check: the views TEXT-1 changed, at 390 x 844 in Chromium and WebKit, for a temporary account with data behind
// every changed line. Fails on a page wider than the phone, a label or description naming a missing element, a doubled
// sentence, an unnamed control, a restored line not shown exactly once, or any browser error. Screenshots only when
// PHONE_SHOTS names a folder outside the repository. PROBE=1 logs one error on purpose, to show errors are still caught.
const path = require("node:path");
const { chromium, webkit } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const { preferFullWorkout, openExercise } = require("./lib/logger-view.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();
const BASE = target.baseUrl, SHOTS = process.env.PHONE_SHOTS, DAY = 864e5, run = Date.now();
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const problems = [], notes = [];
const day0 = (n) => new Date(new Date(Date.now() + n * DAY).toISOString().slice(0, 10) + "T00:00:00Z");
const inspect = () => {
  const out = { overflow: document.documentElement.scrollWidth - window.innerWidth, dangling: [], doubled: [], unnamed: [] };
  for (const a of ["aria-describedby", "aria-labelledby"]) for (const el of document.querySelectorAll(`[${a}]`))
    for (const id of el.getAttribute(a).split(/\s+/)) if (id && !document.getElementById(id)) out.dangling.push(`${a}=${id.replace(/cm[a-z0-9]{20,}/, "<id>")} on ${el.tagName.toLowerCase()}${el.getClientRects().length ? "" : " (not shown)"}`);
  for (const el of document.querySelectorAll("p,li,h1,h2,h3,span,legend,label")) {
    const t = (el.innerText || "").replace(/\s+/g, " ").trim(), m = /(\b[A-Z][^.!?]{11,}?)[ .]+\1/.exec(t);
    if (m && el.matches("p,li")) out.doubled.push(t);
  }
  for (const el of document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea")) {
    if (!el.getClientRects().length) continue;
    const name = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.labels && el.labels.length) || (el.textContent || "").trim() || el.getAttribute("title") || el.getAttribute("placeholder") || el.querySelector("[aria-label],title,img[alt]");
    if (!name) out.unnamed.push(el.outerHTML.slice(0, 120));
  }
  return out;
};
const ONLY = new Set(["import","build","activate","history-detail","gyms","add-food","workouts","nutrition","dialog-delete-plan","dialog-export","session-note"]);
const SAYS = { import: "Nothing is saved until you press Save.", build: "Nothing is saved until you press Save.", activate: "Completed workouts and progress stay unchanged.", "session-note": "Results are compared only with this machine.", "history-detail": "Results are compared only with this machine." };
const seen = new Set();
async function look(page, engine, name, errors) {
  seen.add(name);
  if (SAYS[name]) { const l = page.getByText(SAYS[name]); if (await l.count() !== 1 || !(await l.isVisible())) problems.push(engine + " " + name + ": doesn't show once: " + SAYS[name]); else notes.push(engine + " " + name + ": shows “" + SAYS[name] + "” once"); }
  const r = await page.evaluate(inspect);
  if (r.overflow > 0) problems.push(`${engine} ${name}: ${r.overflow}px wider than the phone`);
  for (const k of ["dangling", "doubled", "unnamed"]) for (const x of new Set(r[k])) problems.push(`${engine} ${name}: ${k}: ${x}`);
  // PROBE=1: the Workouts view logs one error on purpose, to show that real errors are still caught.
  if (process.env.PROBE && name === "workouts") { await page.evaluate(() => console.error("WK-RSC-1 probe: a real console error")); await page.waitForTimeout(300); }
  for (const e of errors.splice(0)) problems.push(`${engine} ${name}: browser error: ${e.slice(0, 160)}`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${engine}-${name}.png`), fullPage: true });
  console.log(`✓ [${engine}] ${name}`);
}
async function main(type, engine) {
  const browser = await type.launch(target.launchOptions(engine));
  const ex = async (name) => prisma.exercise.findFirstOrThrow({ where: { userId: null, name } });
  const squat = await ex("Back Squat"), bench = await ex("Barbell Bench Press");
  const mk = async (label) => {
    const { user, token } = await createSignedInUser(prisma, `phone${label}${engine}x${run}@test.dev`);
    await prisma.profile.create({ data: { userId: user.id, name: "Reader", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
    const ctx = await target.guardContext(await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: "UTC" }));
    await preferFullWorkout(ctx);
    await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    // WK-RSC-1: a forced page load cancels Next.js link prefetches still in flight, which WebKit logs as errors. Before
    // each forced load, wait (at most 5 s) for those prefetches to finish. Every console error is still recorded.
    const prefetching = new Set();
    const isPrefetch = (r) => r.url().includes("_rsc=") && !!r.headers()["next-router-prefetch"];
    page.on("request", (r) => isPrefetch(r) && prefetching.add(r));
    for (const ev of ["requestfinished", "requestfailed"]) page.on(ev, (r) => prefetching.delete(r));
    const settle = async () => { const end = Date.now() + 5000; while (prefetching.size && Date.now() < end) await page.waitForTimeout(100); if (prefetching.size) notes.push(`${engine}: ${prefetching.size} prefetch(es) still pending after 5 s`); };
    const visit = async (url, name, after) => {
      if (!ONLY.has(name)) return;
      try { await settle(); await page.goto(BASE + url); await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {}); if (after) await after(); await look(page, engine, name, errors); }
      catch (e) { problems.push(`${engine} ${name}: couldn't be checked: ${e.message.split("\n")[0]}`); }
    };
    return { user, page, visit, ctx };
  };
  // A person with data behind every changed line.
  const { user, page, visit, ctx } = await mk("full");
  const u = user.id;
  const plan = (name, more = {}) => prisma.workoutTemplate.create({ data: { userId: u, name, ...more, exercises: { create: { exerciseId: squat.id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 } } } });
  const A = await prisma.workoutProgram.create({ data: { userId: u, name: "Program A" } }), B = await prisma.workoutProgram.create({ data: { userId: u, name: "Program B" } });
  const a1 = await plan("Day one", { programId: A.id, programPosition: 0 }); await plan("Day B", { programId: B.id, programPosition: 0 });
  const solo = await plan("Solo plan"); await plan("Other plan");
  for (const [weekday, templateId] of [[0, a1.id], [2, solo.id]]) await prisma.scheduleSlot.create({ data: { userId: u, weekday, templateId } });
  const runRow = (status, from, to) => prisma.programRun.create({ data: { userId: u, programId: A.id, programName: "Program A", status, startDate: day0(from), endDate: day0(to), originalEndDate: day0(to), plan: [{ templateId: a1.id, name: a1.name, weekdays: [0] }] } });
  const done = await runRow("COMPLETED", -90, -35); await runRow("ACTIVE", -30, 20);
  await prisma.profile.update({ where: { userId: u }, data: { activeProgramId: A.id } });
  const gym = await prisma.gymLocation.create({ data: { userId: u, name: "City Gym" } });
  const rack = await prisma.gymEquipment.create({ data: { userId: u, gymId: gym.id, kind: "MACHINE", name: "Rack 3" } });
  const past = []; for (const [n, kg] of [[60, 60], [40, 65], [10, 70], [3, 72]]) past.push(await prisma.workoutSession.create({ data: { userId: u, templateId: a1.id, name: "Day one", status: "COMPLETED", gymLocationId: gym.id, startedAt: new Date(Date.now() - n * DAY), endedAt: new Date(Date.now() - n * DAY + 36e5), exercises: { create: [{ exerciseId: squat.id, position: 0, gymEquipmentId: rack.id, sets: { create: { setNumber: 1, weightKg: kg, reps: 5 } } }, { exerciseId: bench.id, position: 1, sets: { create: { setNumber: 1, weightKg: kg, reps: 5 } } }] } } }));
  for (const [n, value] of [[20, 80], [10, 79.5], [1, 79]]) await prisma.bodyMetric.create({ data: { userId: u, date: day0(-n), value } });
  await prisma.nutritionTarget.create({ data: { userId: u, kcal: 2000, proteinG: 150, carbsG: 200, fatG: 60, source: "MANUAL", effectiveFrom: day0(-20) } }).catch((e) => notes.push(`${engine}: target not seeded: ${e.message.split("\n").pop()}`));
  for (const n of [0, 2, 9]) await prisma.foodEntry.create({ data: { userId: u, date: day0(-n), mealType: "LUNCH", foodName: "Partly reported soup", basisUnit: "G", kcalPer100: 100, servingLabel: "100 g", servingAmount: 100, quantity: 2, kcal: 200 } });
  for (const [url, n] of [["/dashboard", "today"], ["/workouts", "workouts"], ["/workouts/schedule", "schedule"], [`/workouts/programs/${A.id}`, "program"], [`/workouts/programs/${B.id}/activate`, "activate"], ["/workouts/programs/new", "new-program"], ["/workouts/programs/new/build", "build"], ["/workouts/programs/new/group", "group"], ["/workouts/programs/new/template", "builder"], [`/workouts/programs/reports/${done.id}`, "report"], ["/workouts/import", "import"], ["/workouts/gyms", "gyms"], ["/workouts/exercises", "exercises"], ["/workouts/history", "history"], [`/workouts/history/${past[3].id}`, "history-detail"], ["/progress", "progress"], ["/progress?view=programs", "progress-programs"], [`/progress/${squat.id}`, "exercise-progress"], [`/progress/${squat.id}/compare`, "compare"], ["/progress/weight", "weight"], ["/nutrition", "nutrition"], ["/nutrition/history", "nutrition-history"], ["/nutrition/targets", "targets"], ["/nutrition/add", "add-food"], ["/nutrition/scan", "scan"], ["/nutrition/meal", "meal"], ["/profile", "profile"], ["/account", "account"], ["/feedback", "feedback"]]) await visit(url, n);
  await visit("/workouts", "dialog-delete-plan", async () => { await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; })); await page.getByTestId("plan-delete").first().click(); await page.locator("dialog[open][data-testid=plan-delete-dialog]").waitFor({ timeout: 5000 }); });
  await visit("/account", "dialog-export", async () => { await page.getByRole("button", { name: "Download my data (JSON)" }).click(); await page.getByRole("dialog").waitFor(); });
  await visit(`/workouts/programs/${A.id}`, "dialog-delete-program", async () => { await page.getByRole("button", { name: /delete/i }).last().click(); await page.getByTestId("program-delete-dialog").waitFor({ timeout: 5000 }); });
  await visit("/account", "dialog-delete-account", async () => { await page.getByRole("button", { name: "Delete my account" }).click(); await page.getByRole("dialog").waitFor(); });
  // The workout screen: the exercise note, then left open earlier today, then on an earlier day.
  const open = (startedAt) => prisma.workoutSession.create({ data: { userId: u, name: "Open workout", startedAt, exercises: { create: { exerciseId: squat.id, position: 0, gymEquipmentId: rack.id, sets: { create: { setNumber: 1, weightKg: 60, reps: 5, createdAt: startedAt } } } } } });
  const now = await open(new Date(Date.now() - 6e5));
  await visit(`/workouts/session/${now.id}`, "session-note", async () => { await openExercise(page, "Back Squat"); await page.getByRole("button", { name: "Add a note" }).first().click(); });
  for (const [n, at] of [["left-open-today", new Date(Math.max(day0(0).getTime() + 6e4, Date.now() - 7 * 36e5))], ["left-open-earlier", new Date(Date.now() - 2 * DAY)]]) {
    await prisma.workoutSession.deleteMany({ where: { userId: u, status: "IN_PROGRESS" } });
    const s = await open(at);
    await visit(`/workouts/session/${s.id}`, n, async () => { await page.getByTestId("left-open").waitFor({ timeout: 8000 }); notes.push(`${engine} ${n} reads: ${(await page.getByTestId("left-open").innerText()).replace(/\s+/g, " ")}`); });
  }
  await ctx.close();
  await browser.close();
}
(async () => {
  await target.verifyServer();
  await main(chromium, "chromium"); await main(webkit, "webkit");
  await prisma.$disconnect();
  console.log("views: "+[...seen].join(", ")+"; missing: "+[...ONLY].filter((x)=>!seen.has(x)).join(", "));console.log("\nNOTES\n" + notes.join("\n")); console.log(`\nPROBLEMS (${problems.length})\n` + problems.join("\n"));
  console.log(problems.length ? "PHONE CHECK FOUND PROBLEMS" : "PHONE CHECK PASSED");
  process.exit(problems.length ? 1 : 0);
})().catch(async (e) => { console.error(e.message); await prisma.$disconnect().catch(() => {}); process.exit(2); });
