// UI-02 to UI-08 in real browsers, on the production build, with disposable users only: choosing the active program
// with its preview (UI-06), the weekly schedule editor (UI-03/04), management and deletion dialogs (UI-05), the
// expandable Progress history (UI-02), and the Nutrition calendar and date range (UI-07/08). Chromium runs everything;
// Firefox and WebKit run the schedule editor and activation.
//   BASE_URL=… DATABASE_URL=<designated test database> node scripts/e2e-ux.cjs
const assert = require("node:assert/strict");
const playwright = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
const step = (s) => console.log(`✓ ${s}`);
const lib = {};
const LONG = "Mobility and recovery flow with a deliberately long name that has to wrap neatly on a phone";
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);

async function signedIn(browser, label, viewport = { width: 1280, height: 900 }) {
  const { user, token } = await createSignedInUser(prisma, `uxe2e${label}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Tester", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  const program = await prisma.workoutProgram.create({ data: { userId: user.id, name: "Push Pull Legs", origin: "manual" } });
  const plan = (name, i, exercise) => prisma.workoutTemplate.create({ data: { userId: user.id, name, programId: program.id, programPosition: i, exercises: { create: [{ exerciseId: lib[exercise].id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 }] } } });
  const push = await plan("Push", 0, "Barbell Bench Press");
  const pull = await plan("Pull", 1, "Machine Chest Press");
  const legs = await plan("Legs", 2, "Back Squat");
  const solo = await prisma.workoutTemplate.create({ data: { userId: user.id, name: LONG, exercises: { create: [{ exerciseId: lib["Dumbbell Bench Press"].id, position: 0, targetSets: 2, targetRepsMin: 10, targetRepsMax: 12 }] } } });
  await prisma.scheduleSlot.create({ data: { userId: user.id, weekday: 6, templateId: solo.id } });
  for (const [ago, kg] of [[10, 60], [3, 62.5]]) {
    await prisma.workoutSession.create({ data: { userId: user.id, templateId: push.id, name: "Push", status: "COMPLETED", startedAt: daysAgo(ago), endedAt: daysAgo(ago), exercises: { create: [{ exerciseId: lib["Barbell Bench Press"].id, position: 0, sets: { create: [{ setNumber: 1, reps: 8, weightKg: kg }, { setNumber: 2, reps: 8, weightKg: kg }] } }] } } });
  }
  const ctx = await target.guardContext(await browser.newContext({ viewport }));
  await ctx.addCookies([{ name: "fit_session", value: token, url: BASE, httpOnly: true, sameSite: "Lax", secure: false }]);
  const page = await ctx.newPage();
  const errors = [];
  // GR-0011 regression run: WebKit reports a link prefetch that navigation interrupted ("…?_rsc=… due to access control
  // checks") as a page error. It isn't the app's error; the same filter as TEST-WK1 (e2e-label-scan.cjs) ignores only it.
  page.on("pageerror", (e) => { if (/[?&]_rsc=\S* due to access control checks/.test(e.message)) return; errors.push(e.message); });
  return { user, program, push, pull, legs, solo, page, errors };
}
const slots = async (userId) => (await prisma.scheduleSlot.findMany({ where: { userId }, orderBy: [{ weekday: "asc" }, { position: "asc" }], include: { template: true } })).map((s) => `${s.weekday}:${s.template.name.slice(0, 8)}`);

/** UI-06: no program is active until one is chosen with its preview; the schedule then comes from it. */
async function activate(t, engine) {
  const { page, user } = t;
  await page.goto(`${BASE}/workouts`);
  await page.getByTestId("choose-active").waitFor();
  assert.match(await page.getByTestId("week-program").innerText(), /No active program/);
  assert.equal(await prisma.profile.findUnique({ where: { userId: user.id } }).then((p) => p.activeProgramId), null, "nothing was chosen for the person");
  await page.getByTestId("program").getByTestId("set-active").click();
  await page.waitForURL(/\/activate$/);
  const pressed = await page.getByTestId("activate-day").evaluateAll((els) => els.map((e) => [...e.querySelectorAll("[aria-pressed=true]")].map((b) => b.textContent)));
  assert.deepEqual(pressed, [["Mon"], ["Wed"], ["Fri"]], "a spread is suggested");
  assert.equal(await page.getByTestId("activate-help").innerText(), "Tap to add or remove");
  assert.equal(await page.getByTestId("activate-unchanged").innerText(), "Completed workouts and progress stay unchanged.");
  const doneWorkouts = () => prisma.workoutSession.findMany({ where: { userId: user.id, status: "COMPLETED" }, orderBy: { id: "asc" }, include: { exercises: { orderBy: { id: "asc" }, include: { sets: { orderBy: { id: "asc" } } } } } });
  const doneBefore = await doneWorkouts();
  assert.match(await page.getByTestId("activate-removed").innerText(), /Removed from the schedule \(1\)[\s\S]*Sunday: Mobility and recovery/, "the assignment that would go is shown");
  await page.getByTestId("activate-day").nth(2).getByRole("button", { name: /^Friday/ }).click();
  await page.getByTestId("activate-day").nth(2).getByRole("button", { name: /^Saturday/ }).click();
  assert.match(await page.getByTestId("activate-added").innerText(), /Saturday: Legs/);
  assert.deepEqual(await slots(user.id), ["6:Mobility"], "nothing changes before confirming");
  await page.getByTestId("activate-confirm").click();
  await page.waitForURL(/\/workouts$/);
  await page.getByTestId("active-program").waitFor();
  assert.match(await page.getByTestId("week-program").innerText(), /Push Pull Legs/);
  assert.deepEqual(await slots(user.id), ["0:Push", "2:Pull", "5:Legs"]);
  assert.ok(await prisma.workoutTemplate.findUnique({ where: { id: t.solo.id } }), "the plan taken off the schedule is kept");
  assert.ok(doneBefore.length > 0, "there are completed workouts to compare");
  assert.deepEqual(await doneWorkouts(), doneBefore, "and completed workouts are unchanged, as the page says");
  step(`${engine}: UI-06 the active program is chosen with a preview of exactly what changes; the schedule then comes from it`);
}

/** UI-03/04: the schedule as a draft, with clear, labelled actions and nothing chosen for the person. */
async function scheduleEditor(t, engine) {
  const { page, user } = t;
  await page.goto(`${BASE}/workouts/schedule`);
  assert.match(await page.getByTestId("schedule-scope").innerText(), /From Push Pull Legs/);
  // The week starts on Sunday (US calendar): Monday is the second day shown.
  assert.match(await page.getByTestId("schedule-day").nth(0).innerText(), /Sunday[\s\S]*Rest day/);
  const monday = page.getByTestId("schedule-day").nth(1);
  assert.match(await monday.getByTestId("schedule-slot").innerText(), /Push[\s\S]*Push Pull Legs · 1 exercise/);
  assert.match(await page.getByTestId("schedule-day").nth(2).innerText(), /Rest day/);

  await page.getByRole("button", { name: "Add a workout to Tuesday" }).click();
  const chooser = page.locator("dialog[open][data-testid=schedule-chooser]");
  await chooser.waitFor();
  const checked = () => chooser.locator("input[type=radio]:checked").count();
  assert.equal(await chooser.getByRole("button", { name: "Choose" }).isDisabled(), true, "nothing is preselected");
  assert.equal(await chooser.getByTestId("chooser-option").count(), 3, "only the active program's workouts");
  // UI-03 owner report: showModal() had focused the first workout's radio, and one key press chose it.
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "H2", "the title has focus, not a workout");
  for (const key of ["Space", "ArrowDown"]) await page.keyboard.press(key);
  assert.equal(await checked(), 0, "a stray key press chooses nothing");
  assert.equal(await chooser.getByRole("button", { name: "Choose" }).isDisabled(), true);
  await chooser.getByRole("radio", { name: /Legs/ }).check();
  assert.equal(await chooser.getByRole("button", { name: "Choose" }).isDisabled(), false, "Choose is enabled once a workout is picked");
  await chooser.getByRole("button", { name: "Cancel" }).click();
  await chooser.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Add a workout to Tuesday" }).click();
  await chooser.waitFor();
  assert.equal(await checked(), 0, "reopening starts with nothing selected again");
  assert.equal(await chooser.getByRole("button", { name: "Choose" }).isDisabled(), true);
  await page.keyboard.press("Escape");
  await chooser.waitFor({ state: "hidden" });
  assert.equal(await page.getByTestId("schedule-state").innerText(), "No changes");

  await page.getByRole("button", { name: /Change the workout on Wednesday/ }).click();
  await chooser.waitFor();
  assert.equal(await chooser.getByRole("radio", { name: /Pull/ }).isChecked(), true, "Change keeps the current workout selected");
  assert.equal(await checked(), 1);
  assert.equal(await chooser.getByRole("button", { name: "Choose" }).isDisabled(), true, "nothing to choose until it's a different workout");
  await page.keyboard.press("Space");
  assert.equal(await chooser.getByRole("radio", { name: /Pull/ }).isChecked(), true);
  await page.keyboard.press("Escape");
  await chooser.waitFor({ state: "hidden" });

  await page.getByRole("button", { name: "Add a workout to Tuesday" }).click();
  await chooser.getByRole("radio", { name: /Pull/ }).check();
  await chooser.getByRole("button", { name: "Choose" }).click();
  assert.equal(await page.getByTestId("schedule-state").innerText(), "Unsaved changes");
  await page.getByRole("button", { name: "Discard changes" }).click();
  assert.match(await page.getByTestId("schedule-day").nth(2).innerText(), /Rest day/, "discard goes back to the saved week");

  await page.getByRole("button", { name: "Add a workout to Tuesday" }).click();
  await chooser.getByRole("radio", { name: /Pull/ }).check();
  await chooser.getByRole("button", { name: "Choose" }).click();
  await page.getByRole("button", { name: "Move Push from Monday to another day" }).click();
  await page.getByTestId("schedule-move").getByRole("button", { name: "Thursday" }).click();
  await page.getByRole("button", { name: /Change the workout on Wednesday/ }).click();
  await chooser.getByRole("radio", { name: /Legs/ }).check();
  await chooser.getByRole("button", { name: "Choose" }).click();
  await page.getByRole("button", { name: "Remove Legs from Saturday" }).click();
  assert.equal(await page.getByRole("button", { name: "Add another workout to Thursday" }).count(), 1, "a second workout is a deliberate choice");
  assert.deepEqual(await slots(user.id), ["0:Push", "2:Pull", "5:Legs"], "nothing is saved yet");
  await page.getByRole("button", { name: "Save schedule" }).click();
  await page.waitForURL(/\/workouts$/);
  assert.deepEqual(await slots(user.id), ["1:Pull", "2:Legs", "3:Push"]);
  step(`${engine}: UI-03 add with nothing preselected, Escape, discard, change, move, remove and save; only saved on Save`);
}

/** UI-04 on a phone: long names wrap, actions are labelled and nothing spills sideways. */
async function phoneLayout(browser) {
  const t = await signedIn(browser, "phone", { width: 375, height: 800 });
  await t.page.goto(`${BASE}/workouts/schedule`);
  await t.page.getByTestId("schedule-slot").first().waitFor();
  const overflow = await t.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `no sideways scrolling (${overflow}px)`);
  const name = t.page.getByTestId("schedule-slot-name").first();
  assert.match(await name.innerText(), /Mobility and recovery/);
  const fits = await t.page.getByTestId("schedule-slot").first().evaluate((el) => [...el.querySelectorAll("button")].every((b) => b.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1 && b.offsetWidth >= 44));
  assert.ok(fits, "Change, Move and Remove are full-size and inside the row");
  for (const label of ["Change", "Move", "Remove"]) assert.equal(await t.page.getByTestId("schedule-slot").first().getByRole("button", { name: new RegExp(`^${label}`) }).count(), 1);
  step("UI-04 at 375 px: the long name wraps, the actions are labelled, full-size and inside the row, no sideways scrolling");
}

/**
 * UI-05 (owner report) and UI-09, on a separate disposable user: removing a workout from a program asks first, and
 * Cancel changes nothing; Confirm keeps the plan, its exercises, its schedule assignment and its history. The
 * management rows at 320, 375 and 390 px and on a desktop: the name has room, the actions are on their own row at
 * touch size, the reorder controls are labelled, and nothing spills sideways.
 */
async function programPage(browser) {
  const t = await signedIn(browser, "progpage");
  const { page, user, program, push } = t;
  await prisma.scheduleSlot.create({ data: { userId: user.id, weekday: 0, templateId: push.id } });
  const snapshot = async () => ({
    plan: await prisma.workoutTemplate.findUnique({ where: { id: push.id }, select: { name: true, programId: true, _count: { select: { exercises: true } } } }),
    slots: await slots(user.id),
    sessions: await prisma.workoutSession.count({ where: { userId: user.id, templateId: push.id, status: "COMPLETED" } }),
    sets: await prisma.setEntry.count({ where: { sessionExercise: { session: { userId: user.id } } } }),
  });
  const before = await snapshot();
  assert.equal(before.plan.programId, program.id);
  const writes = [];
  page.on("request", (r) => { if (r.method() !== "GET") writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });

  for (const [width, height] of [[320, 760], [375, 800], [390, 844], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${BASE}/workouts/programs/${program.id}`);
    const row = page.getByTestId("program-page-day").first();
    await row.waitFor();
    const m = await row.evaluate((el) => {
      const r = (x) => x.getBoundingClientRect();
      const name = el.querySelector("[data-testid=program-day-name]");
      const actions = el.querySelector("[data-testid=program-day-actions]");
      const controls = [...actions.querySelectorAll("button, a")];
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rowWidth: r(el).width, nameWidth: r(name).width, nameBottom: r(name).bottom, actionsTop: r(actions).top,
        small: controls.filter((c) => r(c).height < 44 || r(c).width < 44).map((c) => c.textContent),
        outside: controls.filter((c) => r(c).right > r(el).right + 1).length,
      };
    });
    assert.ok(m.overflow <= 0, `${width}px: no sideways scrolling (${m.overflow}px)`);
    assert.deepEqual(m.small, [], `${width}px: every control is at least 44 px`);
    assert.equal(m.outside, 0, `${width}px: the actions stay inside the row`);
    if (width < 1024) {
      assert.ok(m.nameWidth >= m.rowWidth * 0.6, `${width}px: the name has room (${Math.round(m.nameWidth)} of ${Math.round(m.rowWidth)} px)`);
      assert.ok(m.actionsTop >= m.nameBottom, `${width}px: the actions are on their own row`);
    }
    assert.equal(await row.getByRole("group", { name: "Reorder Push" }).count(), 1);
    for (const n of ["Move Push up", "Move Push down", "Remove Push from the program"]) assert.equal(await row.getByRole("button", { name: n }).count(), 1, n);
    assert.equal(await row.getByRole("link", { name: "Edit Push" }).count(), 1);
  }
  step("UI-09 Program management at 320, 375, 390 px and desktop: the name has room, actions on their own row at 44 px or more, reorder labelled, no sideways scrolling");

  await page.getByRole("button", { name: "Remove Push from the program" }).click();
  const dialog = page.locator("dialog[open][data-testid=program-remove-dialog]");
  await dialog.waitFor();
  const text = await dialog.innerText();
  assert.match(text, /Remove Push from Push Pull Legs\?/);
  assert.match(text, /individual plan\. Its exercises and history stay[\s\S]*stays on your schedule \(Mon\)/);
  assert.deepEqual(writes, [], "nothing is sent before confirming");
  await dialog.getByTestId("confirm-cancel").click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await snapshot(), before, "Cancel changes nothing");
  assert.equal(await page.getByTestId("program-page-day").count(), 3);

  await page.getByRole("button", { name: "Remove Push from the program" }).click();
  await dialog.getByTestId("confirm-ok").click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByText("“Push” was removed from the program").waitFor();
  const after = await snapshot();
  assert.equal(after.plan.programId, null, "only the program link is cleared");
  assert.deepEqual({ ...after, plan: { ...after.plan, programId: program.id } }, before, "the plan, its exercises, its schedule assignment, its sessions and sets are all kept");
  assert.equal(await page.getByTestId("program-page-day").count(), 2);
  assert.deepEqual(writes, [`PATCH /api/programs/${program.id}`], "one change, after confirming");
  assert.deepEqual(t.errors, []);
  step("UI-05 Remove from program: a confirmation that names what's kept; Cancel changes nothing; Confirm keeps the plan, exercises, schedule and history");
}

const today = () => (new Date().getUTCDay() + 6) % 7; // the fixtures' time zone is UTC; 0 = Monday
// Sent from inside the guarded page, so it goes through the same guarded browser context as every click.
const post = async (page, path, body) => {
  if (!page.url().startsWith(BASE)) await page.goto(`${BASE}/dashboard`);
  const r = await page.evaluate(async ([p, b]) => { const res = await fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); return { status: res.status, text: await res.text() }; }, [path, body]);
  return { status: () => r.status, text: async () => r.text, json: async () => JSON.parse(r.text) };
};

/**
 * UI-06B, UI-05B and UI-05C on a disposable user with an active program and a workout scheduled outside it: the
 * exception is shown the same way on Workouts, Today, the weekly schedule and the program; it's resolved by adding the
 * plan (at a chosen place, nothing copied) or by removing it from the schedule; removing a scheduled day from the
 * active program asks whether it leaves the schedule too. Cancel changes nothing.
 */
async function programsRound3(browser) {
  const t = await signedIn(browser, "round3");
  const { page, user, program, push, pull, legs, solo } = t;
  await prisma.profile.update({ where: { userId: user.id }, data: { activeProgramId: program.id } });
  for (const [weekday, templateId] of [[0, push.id], [2, pull.id], [4, legs.id]]) await prisma.scheduleSlot.create({ data: { userId: user.id, weekday, templateId } });
  if (today() !== 6) await prisma.scheduleSlot.create({ data: { userId: user.id, weekday: today(), templateId: solo.id, position: 5 } });
  const state = async () => ({
    plans: await prisma.workoutTemplate.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { name: true, programId: true, programPosition: true, _count: { select: { exercises: true } } } }),
    slots: await slots(user.id),
    sessions: await prisma.workoutSession.count({ where: { userId: user.id } }),
    sets: await prisma.setEntry.count({ where: { sessionExercise: { session: { userId: user.id } } } }),
  });

  await page.goto(`${BASE}/workouts`);
  assert.match(await page.getByTestId("week-program").innerText(), /Push Pull Legs · \d exceptions?/);
  assert.match(await page.getByTestId("schedule-exceptions").innerText(), /1 exception outside Push Pull Legs: Mobility and recovery/);
  assert.ok(await page.getByTestId("week-outside").count() >= 1);
  await page.goto(`${BASE}/dashboard`);
  if ((await page.getByText("Today’s workout").count()) > 0) assert.match(await page.getByTestId("today-exception").innerText(), /Exception\s+Mobility and recovery[\s\S]*not in Push Pull Legs/);
  await page.goto(`${BASE}/workouts/schedule`);
  assert.match(await page.getByTestId("schedule-exception").first().innerText(), /Exception not in your active program · add it to Push Pull Legs/);
  step("UI-06B the exception is named the same way on Workouts, Today and the weekly schedule, with how to resolve it");

  await page.goto(`${BASE}/workouts/programs/${program.id}`);
  const exc = page.getByTestId("program-exception");
  assert.equal(await exc.count(), 1);
  const before = await state();
  await exc.getByRole("button", { name: /Add Mobility and recovery .* to this program/ }).click();
  const add = page.locator("dialog[open][data-testid=program-add-dialog]");
  await add.waitFor();
  assert.equal(await add.getByTestId("add-option").count(), 1, "only individual plans are offered");
  assert.equal(await add.getByRole("radio", { name: /Mobility and recovery/ }).isChecked(), true, "the one chosen from the exception");
  await add.getByTestId("add-position").selectOption({ label: "Day 2, before Pull" });
  assert.match(await add.getByTestId("add-schedule-effect").innerText(), /Stays on your schedule \(.*Sun.*\)/);
  await add.getByTestId("confirm-cancel").click();
  await add.waitFor({ state: "hidden" });
  assert.deepEqual(await state(), before, "Cancel changes nothing");
  await page.getByTestId("program-add").click();
  await add.waitFor();
  assert.equal(await add.locator("input[type=radio]:checked").count(), 0, "opened from the button, nothing is chosen");
  assert.equal(await add.getByTestId("confirm-ok").isDisabled(), true);
  await add.getByRole("radio", { name: /Mobility and recovery/ }).check();
  await add.getByTestId("add-position").selectOption({ label: "Day 2, before Pull" });
  await add.getByTestId("confirm-ok").click();
  await page.getByTestId("program-note").filter({ hasText: "was added to the program as day 2" }).waitFor();
  const afterAdd = await state();
  assert.deepEqual(afterAdd.plans.map((p) => [p.name.slice(0, 8), p.programPosition]), [["Legs", 3], ["Mobility", 1], ["Pull", 2], ["Push", 0]]);
  assert.deepEqual([afterAdd.slots, afterAdd.sessions, afterAdd.sets, afterAdd.plans.length], [before.slots, before.sessions, before.sets, 4], "nothing scheduled, copied or deleted");
  // GR-0011 regression run: the exceptions come from the refreshed page, which can land after the note; wait for it
  // (up to 10 s), then still require that none is left.
  await page.getByTestId("program-exceptions").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
  assert.equal(await page.getByTestId("program-exceptions").count(), 0, "no exception left");
  step("UI-05B Add existing workout: from the exception or the button, at a chosen place, its schedule explained; Cancel changes nothing; nothing copied");

  const removeDialog = page.locator("dialog[open][data-testid=program-remove-dialog]");
  const openRemove = async (name) => { await page.getByRole("button", { name: `Remove ${name} from the program` }).click(); await removeDialog.waitFor(); };
  await openRemove("Pull");
  assert.match(await removeDialog.innerText(), /On your schedule \(Wed\)/);
  assert.equal(await removeDialog.locator("input[type=radio]:checked").count(), 0, "neither option is chosen for the person");
  assert.equal(await removeDialog.getByTestId("confirm-ok").isDisabled(), true);
  await removeDialog.getByTestId("remove-keep").check();
  await removeDialog.getByTestId("confirm-cancel").click();
  assert.deepEqual(await state(), afterAdd, "Cancel after choosing still changes nothing");
  await openRemove("Pull");
  assert.equal(await removeDialog.locator("input[type=radio]:checked").count(), 0, "reopened afresh");
  await removeDialog.getByTestId("remove-keep").check();
  await removeDialog.getByTestId("confirm-ok").click();
  await page.getByTestId("program-note").filter({ hasText: "still scheduled on Wed as an exception" }).waitFor();
  let now = await state();
  assert.deepEqual(now.slots, afterAdd.slots, "B: the schedule is kept");
  assert.equal(now.plans.find((p) => p.name === "Pull").programId, null);
  assert.match(await page.getByTestId("program-exception").innerText(), /Pull[\s\S]*Wed · individual plan/, "and it's now an exception");

  await page.getByRole("button", { name: "Add Pull to this program" }).click();
  await page.locator("dialog[open][data-testid=program-add-dialog]").getByTestId("confirm-ok").click();
  await page.getByTestId("program-note").filter({ hasText: "“Pull” was added" }).waitFor();
  await openRemove("Pull");
  await removeDialog.getByTestId("remove-remove").check();
  await removeDialog.getByTestId("confirm-ok").click();
  await page.getByTestId("program-note").filter({ hasText: "removed from the program and from your weekly schedule" }).waitFor();
  now = await state();
  assert.ok(!now.slots.some((s) => s.endsWith(":Pull")), "A: off the schedule");
  assert.deepEqual([now.plans.find((p) => p.name === "Pull")._count.exercises, now.sessions, now.sets, now.plans.length], [1, before.sessions, before.sets, 4], "the plan, its exercises and all history stay");
  assert.deepEqual(t.errors, []);
  step("UI-05C Remove from the active program asks: off the schedule too, or kept as an exception; nothing is chosen for the person; both keep the plan and history");
}

/**
 * UI-10 and GYM-01: the One exercise view (the default until a view is chosen) and Full workout, with partly logged
 * sets, typed values, a swap and the rest timer carried across every switch; switching back after a swap.
 */
async function focusMode(browser, engine) {
  const t = await signedIn(browser, `focus${engine}`, { width: 390, height: 844 });
  const { page, user } = t;
  const plan = await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Three moves", exercises: { create: ["Barbell Bench Press", "Back Squat", "Machine Chest Press"].map((n, i) => ({ exerciseId: lib[n].id, position: i, targetSets: 2, targetRepsMin: 8, targetRepsMax: 10 })) } } });
  const started = await post(page, "/api/sessions", { templateId: plan.id });
  assert.equal(started.status(), 200, await started.text());
  const sid = (await started.json()).session.id;
  await page.goto(`${BASE}/workouts/session/${sid}`);
  const visible = page.locator("[data-testid=logger-exercise]:not([hidden])");
  await page.getByTestId("focus-nav").waitFor();
  assert.equal(await page.getByTestId("view-focus").getAttribute("aria-pressed"), "true", "One exercise is the default");
  assert.equal(await visible.count(), 1);
  assert.equal(await page.getByTestId("focus-position").innerText(), "Exercise 1 of 3");
  const cardOf = (name) => require("./lib/logger-view.cjs").exerciseCard(page, name);

  const bench = cardOf("Barbell Bench Press");
  await bench.getByLabel("Weight", { exact: true }).fill("60");
  await bench.getByLabel("Reps", { exact: true }).fill("8");
  await bench.getByLabel("Log set", { exact: true }).click();
  await page.getByText(/^Rest \d:\d\d$/).waitFor();
  await bench.getByLabel("Weight", { exact: true }).fill("62.5"); // typed, not logged
  // CR-0026: the card says where the exercise stands; the numbered steps across the top go to another exercise.
  assert.equal(await bench.getByTestId("card-sets").innerText(), "1/2 sets");
  assert.equal(await page.getByTestId("progress-row").nth(0).getAttribute("data-status"), await page.getByTestId("logger-exercise").nth(0).getAttribute("data-status"), "the step's colour is the exercise's status");
  await page.getByTestId("progress-row").nth(1).click();
  assert.equal(await page.getByTestId("focus-position").innerText(), "Exercise 2 of 3");
  await cardOf("Back Squat").getByLabel("Reps", { exact: true }).fill("9");
  await page.getByTestId("view-full").click();
  assert.equal(await visible.count(), 3, "Full workout shows every exercise");
  assert.equal(await bench.getByLabel("Weight", { exact: true }).inputValue(), "62.5", "typed values survive the switch");
  assert.equal(await cardOf("Back Squat").getByLabel("Reps", { exact: true }).inputValue(), "9");
  assert.ok(await page.getByText(/^Rest \d:\d\d$/).isVisible(), "the rest timer keeps running");
  await page.getByTestId("view-focus").click();
  assert.equal(await page.getByTestId("focus-position").innerText(), "Exercise 2 of 3", "back where it was");
  await page.getByTestId("progress-row").nth(2).click();
  assert.equal(await page.getByTestId("focus-position").innerText(), "Exercise 3 of 3");

  // GYM-01 in the One exercise view: swap, then switch back while nothing is logged on the replacement.
  await cardOf("Machine Chest Press").getByTestId("swap-exercise").click();
  await page.getByTestId("swap-sheet").waitFor();
  await page.getByTestId("swap-option").filter({ hasText: "Dumbbell Bench Press" }).first().click();
  await page.getByTestId("swap-confirm").click();
  await page.getByTestId("focus-position").filter({ hasText: "Exercise 4 of 4" }).waitFor();
  assert.ok(await cardOf("Dumbbell Bench Press").isVisible(), "the replacement is shown");
  await cardOf("Dumbbell Bench Press").getByTestId("swap-back").click();
  await page.getByTestId("focus-position").filter({ hasText: "Exercise 3 of 3" }).waitFor();
  assert.ok(await cardOf("Machine Chest Press").isVisible());
  assert.equal(await cardOf("Machine Chest Press").getByTestId("swap-exercise").count(), 1, "the original can be logged, or swapped, again");
  const rows = await prisma.sessionExercise.findMany({ where: { sessionId: sid }, orderBy: { position: "asc" }, include: { exercise: true, sets: true } });
  assert.deepEqual(rows.map((r) => [r.exercise.name, r.sets.length]), [["Barbell Bench Press", 1], ["Back Squat", 0], ["Machine Chest Press", 0]]);
  assert.equal((await prisma.templateExercise.count({ where: { templateId: plan.id } })), 3, "the plan is untouched");

  await page.reload();
  await page.getByTestId("focus-nav").waitFor();
  assert.equal(await page.getByTestId("view-focus").getAttribute("aria-pressed"), "true", "the chosen view is remembered");
  await page.getByTestId("view-full").click();
  await page.reload();
  await page.locator("[data-testid=view-full][aria-pressed=true]").waitFor();
  assert.equal(await page.getByTestId("focus-nav").count(), 0);
  assert.deepEqual(t.errors, []);
  step(`${engine}: UI-10 One exercise by default, Full workout on request; switching keeps typed values, logged sets and the rest timer; GYM-01 switch back after a swap`);
}

/** UI-12: ounces for a food measured by weight, with the total before logging; ml-only foods aren't offered ounces. */
async function ounces(t) {
  const { page, user } = t;
  const made = await post(page, "/api/foods", { name: "Chicken test fillet", basisUnit: "G", servingLabel: "1 fillet", servingAmount: 150, perServing: { kcal: 247.5, protein: 46.5, carbs: 0, fat: 5.4, fiber: null } });
  assert.equal(made.status(), 200, await made.text());
  const juice = await post(page, "/api/foods", { name: "Juice test carton", basisUnit: "ML", servingLabel: "1 glass", servingAmount: 250, perServing: { kcal: 110, protein: 1, carbs: 26, fat: 0, fiber: null } });
  assert.equal(juice.status(), 200, await juice.text());
  await page.goto(`${BASE}/nutrition/add?meal=SNACK`);
  await page.getByLabel("Search foods").fill("Juice test carton");
  await page.getByTestId("food-result").filter({ hasText: "Juice test carton" }).first().click();
  await page.getByRole("dialog").waitFor();
  let units = await page.getByTestId("portion-unit").locator("option").allInnerTexts();
  assert.ok(units.length > 0, `a unit choice is shown: ${await page.getByRole("dialog").innerText()}`);
  // CR-0018 P2: a food measured in ml is offered fluid ounces (a volume), and never ounces (a weight): no density is known.
  assert.ok(!units.some((u) => /\bounces \(oz\)|^oz$/.test(u)), `no weight ounces for a food measured in ml: ${units}`);
  assert.ok(units.includes("US fluid ounces (fl oz)") && units.includes("millilitres (ml)"), String(units));
  await page.getByTestId("portion-unit").selectOption({ label: "US fluid ounces (fl oz)" });
  await page.getByTestId("portion-quantity").fill("8");
  assert.equal(await page.getByTestId("portion-total").innerText(), "This entry · 8 US fl oz = 236.6 ml (1 US fl oz = 29.574 ml)");
  await page.getByRole("dialog").getByRole("button", { name: /^Add to/ }).click();
  await page.getByText(/^Added/).first().waitFor();
  const juiceEntry = await prisma.foodEntry.findFirst({ where: { userId: user.id, foodName: "Juice test carton" }, orderBy: { createdAt: "desc" } });
  assert.deepEqual([juiceEntry.servingLabel, Number(juiceEntry.servingAmount), Number(juiceEntry.quantity), juiceEntry.basisUnit], ["fl oz (US)", 29.574, 8, "ML"], "stored as 8 × 29.574 ml, never as grams");
  await page.goto(`${BASE}/nutrition/add?meal=SNACK`);
  await page.getByLabel("Search foods").fill("Chicken test fillet");
  await page.getByTestId("food-result").filter({ hasText: "Chicken test fillet" }).first().click();
  await page.getByRole("dialog").filter({ hasText: "Chicken test fillet" }).waitFor();
  units = await page.getByTestId("portion-unit").locator("option").allInnerTexts();
  assert.ok(units.includes("ounces (oz)") && units.includes("grams (g)"), String(units));
  await page.getByTestId("portion-unit").selectOption({ label: "ounces (oz)" });
  await page.getByTestId("portion-quantity").fill("4");
  assert.equal(await page.getByTestId("portion-total").innerText(), "This entry · 4 oz = 113.4 g (1 oz = 28.35 g)");
  assert.match(await page.getByRole("dialog").innerText(), /187\s*kcal/i);
  await page.getByRole("dialog").getByRole("button", { name: /^Add to/ }).click();
  await page.getByText(/^Added/).first().waitFor();
  const e = await prisma.foodEntry.findFirst({ where: { userId: user.id, foodName: "Chicken test fillet" } });
  assert.deepEqual([e.servingLabel, Number(e.servingAmount), Number(e.quantity), Number(e.kcal), Number(e.protein)], ["oz", 28.35, 4, 187.11, 35.15]);
  const food = await prisma.food.findFirst({ where: { userId: user.id, name: "Chicken test fillet" }, include: { servings: true } });
  assert.deepEqual([Number(food.kcalPer100), food.servings.map((s) => s.label).sort()], [165, ["1 fillet (150 g)", "100 g"].sort()], "the food's own data isn't changed");
  step("UI-12 ounces for a food measured by weight, total shown before logging, stored as 4 × 28.35 g; CR-0018 fluid ounces (never weight ounces) for a food measured in ml, stored as 8 × 29.574 ml; the food unchanged");
}

/** UI-11 and UI-09: Feedback in the main navigation, and the program page and navigation at phone widths. */
async function navigation(browser) {
  const t = await signedIn(browser, "nav", { width: 320, height: 700 });
  const { page, program } = t;
  await page.goto(`${BASE}/workouts`);
  const bottom = page.getByRole("navigation", { name: "Main" }).filter({ has: page.getByRole("link", { name: "Feedback" }) }).last();
  for (const w of [320, 375, 390]) {
    await page.setViewportSize({ width: w, height: 760 });
    const clipped = await page.evaluate(() => [...document.querySelectorAll("nav[aria-label=Main] a")].filter((a) => a.offsetParent && a.scrollWidth > a.clientWidth + 1).map((a) => a.textContent));
    assert.deepEqual(clipped, [], `${w}px: every navigation label fits`);
  }
  await bottom.getByRole("link", { name: "Feedback" }).click();
  await page.waitForURL(/\/feedback\?from=\/workouts$/);
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await page.waitForURL(/\/workouts$/);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Feedback" }).click();
  await page.waitForURL(/\/feedback\?from=\/workouts$/);
  step("UI-11 Feedback in the side bar and the bottom bar, labels fitting at 320 to 390 px, and Back returns to the page it came from");

  await prisma.workoutProgram.update({ where: { id: program.id }, data: { name: "My current training program for the autumn block" } });
  for (const w of [320, 375]) {
    await page.setViewportSize({ width: w, height: 700 });
    await page.goto(`${BASE}/workouts/programs/${program.id}`);
    const title = await page.getByTestId("page-title").evaluate((h) => ({ cut: h.scrollWidth > h.clientWidth + 1 || getComputedStyle(h).textOverflow === "ellipsis", text: h.textContent }));
    assert.deepEqual(title, { cut: false, text: "My current training program for the autumn block" }, `${w}px: the program's title wraps, uncut`);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const covered = await page.evaluate(() => {
      const nav = [...document.querySelectorAll("nav[aria-label=Main]")].find((n) => n.getBoundingClientRect().height > 0 && n.getBoundingClientRect().top > 0);
      const last = [...document.querySelectorAll("main a, main button")].filter((e) => e.offsetParent).at(-1);
      return nav && last && last.getBoundingClientRect().bottom > nav.getBoundingClientRect().top ? `${last.outerHTML.slice(0, 160)} bottom ${last.getBoundingClientRect().bottom}, bar top ${nav.getBoundingClientRect().top}, scrollY ${scrollY}, height ${document.body.scrollHeight}` : false;
    });
    assert.equal(covered, false, `${w}px: the bottom bar doesn't cover the last control`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `${w}px: no sideways scrolling`);
  }
  assert.deepEqual(t.errors, []);
  step("UI-09 a long program title wraps at 320 and 375 px; the bottom bar covers nothing; no sideways scrolling");
}

/** UI-05: every program and plan has visible actions; deleting explains, can be cancelled, and keeps history. */
async function manage(t) {
  const { page, user } = t;
  await page.goto(`${BASE}/workouts`);
  const soloCard = page.getByTestId("plan").filter({ hasText: "Mobility and recovery" });
  for (const n of ["Start", "Edit"]) assert.equal(await soloCard.getByRole("button", { name: n }).or(soloCard.getByRole("link", { name: new RegExp(`^${n}`) })).count() >= 1, true, n);
  await soloCard.getByTestId("plan-delete").click();
  const dialog = page.locator("dialog[open][data-testid=plan-delete-dialog]");
  assert.match(await dialog.innerText(), /isn't on your weekly schedule[\s\S]*No workouts have been logged/);
  await dialog.getByTestId("confirm-cancel").click();
  assert.ok(await prisma.workoutTemplate.findUnique({ where: { id: t.solo.id } }), "cancel deletes nothing");

  const pushRow = page.getByTestId("active-program").getByTestId("program-day").filter({ hasText: "Push" });
  await pushRow.getByTestId("plan-delete").click();
  assert.match(await dialog.innerText(), /on your weekly schedule on Thu[\s\S]*Your 2 logged workouts from it stay/);
  await dialog.getByTestId("confirm-cancel").click();

  await page.getByTestId("active-program").getByTestId("program-delete").click();
  const pd = page.locator("dialog[open][data-testid=program-delete-dialog]");
  assert.match(await pd.innerText(), /3 workout plans stay[\s\S]*your active program/);
  const before = await slots(user.id);
  await pd.getByTestId("confirm-ok").click();
  await page.getByTestId("programs-empty").waitFor();
  assert.equal(await prisma.workoutProgram.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.workoutTemplate.count({ where: { userId: user.id } }), 4, "every plan is kept");
  assert.deepEqual(await slots(user.id), before, "the schedule is kept");
  assert.equal((await prisma.profile.findUnique({ where: { userId: user.id } })).activeProgramId, null);
  assert.equal(await prisma.workoutSession.count({ where: { userId: user.id, status: "COMPLETED" } }), 2, "history is kept");
  step("UI-05 Start, Edit and Delete on every plan; deletion explains its effect, can be cancelled, and keeps plans, schedule and history");
}

/** UI-02: program, month, workout date, then an exercise's details as they stood on that date. */
async function progress(t) {
  const { page } = t;
  await page.goto(`${BASE}/progress`);
  const program = page.getByTestId("progress-program").filter({ hasText: "Push Pull Legs" });
  await program.waitFor();
  const latest = program.getByTestId("progress-workout").first();
  if (!(await latest.getByTestId("progress-exercise").first().isVisible())) await latest.locator("summary").first().click();
  const ex = latest.getByTestId("progress-exercise").first();
  assert.match(await ex.innerText(), /Barbell Bench Press[\s\S]*Improved/);
  await ex.locator("summary").first().click();
  const details = ex.getByTestId("progress-exercise-details");
  await details.waitFor();
  assert.match(await details.innerText(), /62\.5 kg/);
  assert.match(await ex.getByTestId("progress-exercise-previous").innerText(), /60 kg/);
  assert.ok(await ex.getByTestId("progress-exercise-history").locator("li").count() >= 2);
  assert.match(await ex.getByTestId("progress-exercise-chart").getAttribute("href"), /^\/progress\//);
  step("UI-02 Training programs: a workout date opens to its exercises; an exercise opens to its sets, the previous comparable workout, history and chart link");
}

/** UI-07/08: the Nutrition day calendar and the History date range. */
async function nutrition(t) {
  const { page } = t;
  const yesterday = iso(daysAgo(1));
  await page.goto(`${BASE}/nutrition`);
  // A11Y-DP1: while closed, the calendar's dialog names no title that isn't there; open, it's named by its title, focus
  // is inside it, Escape closes it and returns focus to the button, and the keyboard alone chooses a day.
  const picker = page.getByTestId("nutrition-date-picker");
  const dangling = () => page.evaluate(() => [...document.querySelectorAll("[aria-labelledby]")].filter((el) => !el.getAttribute("aria-labelledby").split(/\s+/).every((id) => document.getElementById(id))).length);
  if (await dangling()) throw new Error("A11Y-DP1: a label names a missing element while the calendar is closed");
  await picker.click();
  await page.getByRole("dialog", { name: "Choose date" }).waitFor();
  if (await dangling()) throw new Error("A11Y-DP1: a label names a missing element while the calendar is open");
  if (!(await page.evaluate(() => !!document.activeElement?.closest("dialog[open]")))) throw new Error("A11Y-DP1: focus isn't in the open calendar");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  if (!(await picker.evaluate((el) => el === document.activeElement))) throw new Error("A11Y-DP1: Escape didn't return focus to the date button");
  if (await dangling()) throw new Error("A11Y-DP1: a label names a missing element after the calendar closed");
  await picker.press("Enter");
  await page.getByTestId("nutrition-date-input").fill(yesterday);
  await page.getByTestId("nutrition-date-input").press("Enter");
  await page.waitForURL(new RegExp(`date=${yesterday}`));
  step("A11Y-DP1 the calendar is named only by a title that exists, keeps focus right, and works by keyboard");
  await page.getByTestId("nutrition-today").click();
  await page.waitForURL(/\/nutrition$/);
  await page.getByTestId("nutrition-date-picker").click();
  await page.getByTestId("nutrition-date-input").fill(yesterday);
  await page.getByTestId("nutrition-date-go").click();
  await page.waitForURL(new RegExp(`date=${yesterday}`));
  await page.getByTestId("nutrition-today").click();
  await page.waitForURL(/\/nutrition$/);
  step("UI-07 the date opens a calendar; a chosen day loads; Jump to today returns");

  await page.goto(`${BASE}/nutrition/history`);
  await page.getByTestId("history-range-picker").click();
  // One calendar: the first day picked is the start, the next the end. A day before the start becomes the new start, so a
  // reversed range can't be chosen here (the address check below still refuses one).
  const day = async (d) => {
    const b = page.getByTestId(`history-range-day-${d}`);
    for (let i = 0; i < 3 && !(await b.count()); i++) await page.getByRole("button", { name: "Previous month" }).click();
    for (let i = 0; i < 6 && !(await b.count()); i++) await page.getByRole("button", { name: "Next month" }).click();
    await b.click();
  };
  await day(iso(daysAgo(5)));
  await day(iso(daysAgo(15)));
  assert.equal(await page.getByTestId(`history-range-day-${iso(daysAgo(15))}`).getAttribute("aria-pressed"), "true", "the earlier day is the new start");
  assert.equal(page.url().includes("from="), false, "nothing is shown until an end is picked");
  await day(iso(daysAgo(5)));
  await page.waitForURL(/from=.*&to=/);
  assert.ok(page.url().includes(`from=${iso(daysAgo(15))}&to=${iso(daysAgo(5))}`), page.url());
  const body = await page.locator("main").innerText();
  assert.match(body, /AVERAGES FOR THIS PERIOD|Averages for this period/i);
  assert.match(body, /Nothing logged in this period/);
  assert.match(body, /8-week trend · /i);
  await page.goto(`${BASE}/nutrition/history?from=2026-10-20&to=2026-10-01`);
  assert.match(await page.getByTestId("history-range-error").innerText(), /after the end date[\s\S]*Showing this week/);
  await page.getByRole("link", { name: "Previous week" }).click();
  await page.getByTestId("history-this-week").click();
  await page.waitForURL(/\/nutrition\/history$/);
  step("UI-08 a custom range is chosen and validated, with its own averages and an empty-period message; a reversed address is refused; back to this week");
}

/**
 * CR-0018 P0/P1/P2: a packaged food whose record doesn't match the package. The person makes their own version from
 * the record (prefilled with the record's values, nothing invented, a value it lacks left empty), corrects it to the
 * label (87 g and 100 kcal per serving, 3 servings), sees one serving and the whole container before saving, and logs
 * 3 servings: exactly 300 kcal. The provider's record and the entry already logged from it are unchanged.
 */
async function packageVersion(browser, engine) {
  const t = await signedIn(browser, `pkg${engine}`, { width: 390, height: 844 });
  const { page, user } = t;
  const CODE = "8800000000138";
  const dialog = page.getByRole("dialog");
  await page.goto(`${BASE}/nutrition/add?meal=SNACK`);
  await page.waitForFunction(() => !(document.querySelector("main")?.innerText ?? "").includes("Loading…")); // hydrated (WebKit hydrates later: typing before then is reset)
  await page.getByLabel("Search foods").fill("Stub light ice cream");
  await page.getByTestId("food-result").filter({ hasText: "Stub light ice cream vanilla" }).first().click();
  await dialog.waitFor();
  const options = await dialog.getByTestId("portion-unit").locator("option").allInnerTexts();
  assert.ok(options.includes("1 serving (85 g)") && !options.some((o) => /1 serving · 1 serving/.test(o)), `the serving is named once: ${options}`);
  // First, one serving from the record as it is: logged at the record's values.
  await dialog.getByTestId("portion-quantity").fill("1");
  await dialog.getByRole("button", { name: /^Add to/ }).click();
  await page.getByText(/^Added/).first().waitFor();
  const before = await prisma.foodEntry.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  assert.deepEqual([Number(before.servingAmount), Number(before.kcal)], [85, 90], "the record's own serving: 85 g, 90 kcal");
  const offBefore = await prisma.food.findFirst({ where: { source: "OPEN_FOOD_FACTS", sourceId: CODE }, include: { servings: true } });

  await page.getByTestId("food-result").filter({ hasText: "Stub light ice cream vanilla" }).first().click();
  // CR-0018 (reconciliation): "Nutrition incorrect?" offers a corrected version (or a report).
  await dialog.getByTestId("food-incorrect").click();
  // CR-0023 (F2, F-c6): this suite's server has no label reader, so there's no photo option: manual entry alone, as before.
  // (With a reader, the two equal options and the whole photo journey are checked in e2e-label-scan.cjs.)
  assert.equal(await dialog.getByTestId("food-correct-photo").count(), 0, "no photo option where no reader is set up");
  assert.equal(await dialog.getByTestId("food-create-corrected").innerText(), "Enter manually");
  await dialog.getByTestId("food-create-corrected").click();
  await page.getByRole("dialog", { name: "Your corrected version" }).waitFor();
  assert.match(await dialog.getByTestId("food-create-prefill").innerText(), new RegExp(`Open Food Facts · ${CODE}: 1 serving = 85 g, 90 kcal`));
  // CR-0023 (F-c12): each prefilled value says it's the record's until it's changed, so nothing untouched passes as the
  // person's; a value the record lacks is empty, with no origin claimed.
  const mark = (k) => dialog.getByTestId(`custom-origin-${k}`).innerText();
  assert.deepEqual([await mark("name"), await mark("barcode"), await mark("servingAmount"), await mark("kcal"), await mark("fiber")], ["From the record, unchanged", "From the record, unchanged", "From the record, unchanged", "From the record, unchanged", "Empty"]);
  assert.equal(await dialog.getByTestId("custom-photo-instead").count(), 0, "and no link to a label reader that isn't there");
  const value = (label) => dialog.getByLabel(label, { exact: true }).inputValue();
  // Brand and Barcode carry the hint "Optional" inside their label, so their names start with the field's.
  const named = (re) => dialog.getByLabel(re).inputValue();
  assert.deepEqual([await value("Name"), await named(/^Brand/), await named(/^Barcode/), await value("Serving name"), await value("Size (g)")], ["Stub light ice cream vanilla", "Example", CODE, "1 serving", "85"]);
  assert.deepEqual([await dialog.getByTestId("custom-kcal").inputValue(), await dialog.getByTestId("custom-protein").inputValue(), await dialog.getByTestId("custom-carbs").inputValue(), await dialog.getByTestId("custom-fat").inputValue()], ["90", "6", "19", "2.5"], "the record's values at its serving size");
  assert.equal(await dialog.getByTestId("custom-fiber").inputValue(), "", "a value the record doesn't have is left empty, not 0");
  assert.match(await dialog.getByTestId("food-create-kept").innerText(), /Still the record's values, not your label's: calories, protein, carbs, fat/);
  // Corrected to the package: 2/3 cup (87 g), 100 kcal per serving, 3 servings per container. A new serving size clears
  // the record's per-serving values (they were per 85 g), so each is typed from the label.
  await dialog.getByLabel("Size (g)", { exact: true }).fill("87");
  assert.deepEqual([await dialog.getByTestId("custom-kcal").inputValue(), await dialog.getByTestId("custom-protein").inputValue(), await dialog.getByTestId("custom-carbs").inputValue(), await dialog.getByTestId("custom-fat").inputValue()], ["", "", "", ""], "the 85 g values aren't kept as 87 g ones");
  await dialog.getByTestId("food-create-cleared").waitFor();
  assert.match(await dialog.getByTestId("food-create-reference").innerText(), /The record, per 85 g: 90 kcal · protein 6 g · carbs 19 g · fat 2.5 g · fiber not reported/);
  await dialog.getByTestId("custom-kcal").fill("100");
  await dialog.getByTestId("custom-protein").fill("6");
  await dialog.getByTestId("custom-carbs").fill("20");
  await dialog.getByTestId("custom-fat").fill("2.5");
  await dialog.getByTestId("custom-per-container").fill("3");
  assert.equal(await dialog.getByTestId("food-create-kept").count(), 0, "every value is now the person's");
  assert.match(await dialog.getByTestId("custom-preview-serving").innerText(), /One serving \(87 g\): 100 kcal/);
  assert.match(await dialog.getByTestId("custom-preview-container").innerText(), /Whole container \(3 servings = 261 g\): 300 kcal/);
  assert.match(await dialog.getByTestId("food-create-changed").innerText(), /serving size, calories, carbs/);
  assert.deepEqual([await mark("servingAmount"), await mark("kcal"), await mark("perContainer"), await mark("name")], ["Entered manually", "Entered manually", "Entered manually", "From the record, unchanged"]);
  // CR-0023 (F-c12, F5): a correction typed by hand needs the person's own say-so, like one read from a photo. Neither
  // save works before the tick, and any change after it asks again. The fixed line says what a label does and doesn't show.
  assert.deepEqual([await dialog.getByTestId("custom-save-log").isDisabled(), await dialog.getByTestId("custom-save-only").isDisabled()], [true, true], "not saved before the tick");
  assert.match(await dialog.getByTestId("custom-confirm-panel").innerText(), /I checked every value against my package's label\.[\s\S]*The app can't verify a label\. A photo shows what was printed on one package; it doesn't prove the values are right\./);
  await dialog.getByTestId("custom-confirm-checked").check();
  assert.equal(await dialog.getByTestId("custom-save-log").isEnabled(), true);
  await dialog.getByTestId("custom-fat").fill("2.6");
  assert.deepEqual([await dialog.getByTestId("custom-confirm-checked").isChecked(), await dialog.getByTestId("custom-save-log").isDisabled()], [false, true], "a change after the tick asks again");
  await dialog.getByTestId("custom-fat").fill("2.5");
  await dialog.getByTestId("custom-confirm-checked").check(); // the tick is bound to the values it was given for
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "."}/cr18-own-version-${engine}.png`, fullPage: true });
  await dialog.getByTestId("custom-save-log").dblclick(); // twice at once: one food
  await page.getByRole("dialog", { name: "Stub light ice cream vanilla" }).waitFor();
  // CR-0023 (F6): the person's own food says, in one added sentence, that how its values were entered isn't recorded.
  assert.match(await dialog.getByTestId("food-provenance").innerText(), /No one has independently checked them, and that record isn't changed\. How each value was entered isn't recorded\./);
  const mine = await prisma.food.findMany({ where: { userId: user.id, source: "CUSTOM", name: "Stub light ice cream vanilla" }, include: { servings: { orderBy: { position: "asc" } } } });
  assert.equal(mine.length, 1, "one food, however many clicks");
  assert.deepEqual(mine[0].servings.map((s) => [s.label, Number(s.amount)]), [["1 serving (87 g)", 87], ["1 container (261 g)", 261], ["100 g", 100]]);
  assert.deepEqual([mine[0].barcode, Number(mine[0].kcalPer100)], [CODE, 114.943]);

  // 3 servings: 261 g, 300 kcal, shown before logging and stored exactly.
  await dialog.getByTestId("portion-quantity").fill("3");
  assert.equal(await dialog.getByTestId("portion-total").innerText(), "This entry · 3 × 87 g = 261 g");
  assert.match(await dialog.innerText(), /300\s*kcal/);
  await dialog.getByRole("button", { name: /^Add to/ }).click();
  await page.getByText("Added 2 items").waitFor(); // the first entry's "Added" is already on screen
  const three = await prisma.foodEntry.findFirst({ where: { userId: user.id, foodId: mine[0].id }, orderBy: { createdAt: "desc" } });
  assert.deepEqual([Number(three.quantity), Number(three.servingAmount), Number(three.kcal)], [3, 87, 300], "3 × 87 g at 100 kcal per serving is 300 kcal");
  // The whole container as one serving: the same 300 kcal.
  const container = mine[0].servings.find((s) => s.label.startsWith("1 container"));
  const whole = await post(page, "/api/nutrition/entries", { date: iso(new Date()), mealType: "SNACK", foodId: mine[0].id, servingId: container.id, quantity: 1 });
  assert.equal(whole.status(), 200, await whole.text());
  assert.equal((await whole.json()).entry.nutrients.kcal, 300);

  // Nothing else changed: the record, and the entry logged from it before.
  const offAfter = await prisma.food.findFirst({ where: { source: "OPEN_FOOD_FACTS", sourceId: CODE }, include: { servings: true } });
  assert.deepEqual([Number(offAfter.kcalPer100), offAfter.servings.map((s) => [s.label, Number(s.amount)]).sort()], [Number(offBefore.kcalPer100), offBefore.servings.map((s) => [s.label, Number(s.amount)]).sort()], "the provider's record isn't changed");
  const still = await prisma.foodEntry.findUnique({ where: { id: before.id } });
  assert.deepEqual([Number(still.servingAmount), Number(still.kcal), still.foodId], [85, 90, before.foodId], "the earlier entry isn't changed");

  // Scanning the code again: the person's corrected version and the record are both offered, labelled, and neither is
  // chosen for them, as they disagree. With the unified resolver or without (CR-0018: the legacy route chose it silently).
  const scanned = await page.evaluate(async (c) => (await fetch(`/api/foods/barcode/${c}`)).json(), CODE);
  assert.equal(scanned.conflict, true, "the record and the person's version disagree, so neither is chosen for them");
  assert.equal(scanned.food, null);
  assert.ok(scanned.foods.some((f) => f.id === mine[0].id && f.dataType === `Correction:OPEN_FOOD_FACTS:${CODE}`) && scanned.foods.some((f) => f.source === "OPEN_FOOD_FACTS"));

  // The diary: servings, serving size, total, calories per serving and in all, each distinct.
  await page.goto(`${BASE}/nutrition`);
  const amounts = await page.getByTestId("entry-amount").allInnerTexts();
  assert.ok(amounts.includes("3 × 1 serving (87 g) = 261 g · 100 kcal each"), String(amounts));
  assert.ok(amounts.includes("1 × 1 serving (85 g) = 85 g · 90 kcal each"), String(amounts));
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "."}/cr18-diary-${engine}.png`, fullPage: true });

  // Saving a food without logging it: said so, and nothing logged.
  const entries = await prisma.foodEntry.count({ where: { userId: user.id } });
  await page.goto(`${BASE}/nutrition/add?meal=SNACK`);
  await page.waitForFunction(() => !(document.querySelector("main")?.innerText ?? "").includes("Loading…")); // hydrated (WebKit hydrates later: typing before then is reset)
  await page.getByLabel("Search foods").fill("Stub light ice cream");
  await page.getByTestId("food-result").filter({ hasText: "Example" }).filter({ hasText: "Open Food Facts" }).filter({ hasNotText: "My corrected version" }).first().click(); // the record, not the person's own version of it
  await dialog.getByTestId("food-incorrect").click();
  await dialog.getByTestId("food-create-corrected").click();
  await dialog.getByLabel("Name", { exact: true }).fill("Stub light ice cream, my pint");
  assert.equal(await dialog.getByTestId("custom-save-only").isDisabled(), true, "CR-0023 (F-c12): saving to my foods needs the tick too");
  await dialog.getByTestId("custom-confirm-checked").check();
  await dialog.getByTestId("custom-save-only").click();
  await page.getByTestId("food-saved-only").waitFor();
  assert.equal(await prisma.foodEntry.count({ where: { userId: user.id } }), entries, "saving to my foods logs nothing");
  assert.equal(await prisma.food.count({ where: { userId: user.id, name: "Stub light ice cream, my pint" } }), 1);
  assert.deepEqual(t.errors, []);
  step(`${engine}: CR-0018 a record that differs from the package: own version prefilled from it (fibre left empty; the record's values cleared once the serving size changed, and typed from the label), corrected to 87 g / 100 kcal / 3 servings, previewed as 100 and 300 kcal, saved once; 3 servings logged as exactly 300 kcal, the container as 300; the record and the earlier entry unchanged; the diary shows servings, size, total and kcal each; saving without logging logs nothing`);
}

/**
 * CR-0018 P3: a diary row slides left to show Edit and Delete. Delete asks first (Cancel keeps it); a tap still opens
 * the entry; a vertical drag never opens a row; while closed, the actions can't be reached.
 */
async function diarySwipe(browser, engine, viewport) {
  const t = await signedIn(browser, `swipe${engine}${viewport.width}`, viewport);
  const { page, user } = t;
  const food = await (await post(page, "/api/foods", { name: "Swipe test oats", basisUnit: "G", servingLabel: "1 bowl", servingAmount: 40, perServing: { kcal: 150, protein: 5, carbs: 27, fat: 3, fiber: 4 } })).json();
  for (const q of [1, 2]) assert.equal((await post(page, "/api/nutrition/entries", { date: iso(new Date()), mealType: "BREAKFAST", foodId: food.food.id, servingId: food.food.servings[0].id, quantity: q })).status(), 200);
  await page.goto(`${BASE}/nutrition`);
  const rows = page.getByTestId("entry-row");
  await rows.first().waitFor();
  // A gesture needs the page's script: React doesn't replay pointer moves made while it's still hydrating (WebKit
  // hydrates later than the others). A person can't swipe within milliseconds of the page appearing; a script can.
  const ready = async () => {
    await page.waitForFunction(() => Object.keys(document.querySelector("[data-testid=entry-open]") ?? {}).some((k) => k.startsWith("__reactProps")));
    await page.waitForLoadState("networkidle");
  };
  await ready();
  assert.equal(await rows.count(), 2);
  assert.equal(await rows.first().getByTestId("entry-open").evaluate((b) => getComputedStyle(b).touchAction), "pan-y", "vertical scrolling stays the browser's");
  assert.equal(await page.getByRole("button", { name: /^Delete Swipe test oats/ }).count(), 0, "a closed row's actions can't be reached");
  const swipe = async (row, dx, dy = 0) => {
    const box = await row.getByTestId("entry-open").boundingBox();
    const x = box.x + box.width - 30, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx / 3, y + dy / 3, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  // A mostly vertical drag (a scroll) doesn't open the row, or the entry.
  await swipe(rows.first(), -12, 40);
  assert.equal(await rows.first().getAttribute("data-open"), "false");
  assert.equal(await page.getByRole("dialog").count(), 0, "a drag isn't a tap");
  // A swipe left opens it; Delete asks first, and Cancel keeps the entry.
  await swipe(rows.first(), -170);
  assert.equal(await rows.first().getAttribute("data-open"), "true");
  await rows.first().getByTestId("entry-swipe-delete").click();
  const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
  await confirm.waitFor();
  assert.match(await confirm.getByTestId("entry-delete-what").innerText(), /Swipe test oats, 1 × 1 bowl \(40 g\) = 40 g · 150 kcal each, 150 kcal, from Breakfast/);
  await confirm.getByTestId("entry-delete-cancel").click();
  assert.equal(await prisma.foodEntry.count({ where: { userId: user.id } }), 2, "Cancel deletes nothing");
  // Confirmed, only that entry goes, and the diary shows it after a reload.
  await swipe(rows.first(), -170);
  await rows.first().getByTestId("entry-swipe-delete").click();
  await confirm.getByTestId("entry-delete-confirm").click();
  await confirm.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelectorAll("[data-testid=entry-row]").length === 1);
  assert.deepEqual((await prisma.foodEntry.findMany({ where: { userId: user.id } })).map((e) => Number(e.quantity)), [2], "only the confirmed entry was deleted");
  await page.reload();
  await rows.first().waitFor();
  await ready();
  assert.equal(await rows.count(), 1);
  // Edit from the swipe opens the entry; so does a plain tap, which is the way without swiping.
  await swipe(rows.first(), -170);
  await rows.first().getByTestId("entry-swipe-edit").click();
  await page.getByTestId("entry-provenance").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await rows.first().getByTestId("entry-open").click();
  await page.getByTestId("entry-provenance").waitFor();
  assert.equal(await page.getByRole("dialog").getByRole("button", { name: "Delete" }).count(), 1, "the entry itself has Delete too");
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "."}/cr18-swipe-${engine}-${viewport.width}.png` });
  assert.deepEqual(t.errors, []);
  step(`${engine} ${viewport.width}px: CR-0018 swipe left shows Edit and Delete; Delete asks first and Cancel keeps the entry; only the confirmed entry is deleted; a vertical drag opens nothing; a tap still opens the entry`);
}

/**
 * CR-0018 (reconciliation): a provider record whose values contradict each other (the stand-in's copy of Open Food Facts'
 * Labne: 6.667 kcal per 100 g with 20 g of fat). It's flagged where it's shown; "Nutrition incorrect?" makes the
 * person's private corrected version, prefilled only with what can be trusted; the correction is found again by name
 * and barcode, labelled, beside the original, with nothing chosen for the person; it's logged, edited without changing
 * the diary's history, and the original is reported. Nothing about the provider's record changes.
 */
async function correction(browser, engine) {
  const t = await signedIn(browser, `corr${engine}`, { width: 390, height: 844 });
  const { page, user } = t;
  const CODE = "8800000000145";
  const NAME = `Stub labne kefir cheese (my label ${engine})`;
  const dialog = page.getByRole("dialog");
  const hydrated = () => page.waitForFunction(() => !(document.querySelector("main")?.innerText ?? "").includes("Loading…"));
  const search = async (q) => {
    await page.goto(`${BASE}/nutrition/add?meal=SNACK`);
    await hydrated();
    await page.getByLabel("Search foods").fill(q);
  };

  // Flagged in search, and in its details, as its calories contradict its fat.
  await search("Stub labne");
  const original = page.getByTestId("food-result").filter({ hasText: "Stub labne kefir cheese" }).filter({ hasText: "Open Food Facts" }).filter({ hasNotText: "My corrected version" }).first();
  await original.waitFor();
  assert.match(await original.getByTestId("food-inconsistent-badge").innerText(), /Values contradict each other/);
  await original.click();
  await dialog.waitFor();
  assert.match(await dialog.getByTestId("food-inconsistent").innerText(), /Per 100 g this lists 7 kcal, but its protein and fat alone usually supply about 193\. One of these is probably wrong/);
  const providerRow = await prisma.food.findFirst({ where: { source: "OPEN_FOOD_FACTS", sourceId: CODE } });

  // Nutrition incorrect? → a corrected version: the contradicting values aren't filled in; the record's stay in view.
  await dialog.getByTestId("food-incorrect").click();
  await dialog.getByTestId("food-incorrect-panel").waitFor();
  await dialog.getByTestId("food-create-corrected").click();
  await page.getByRole("dialog", { name: "Your corrected version" }).waitFor();
  assert.match(await dialog.getByTestId("food-create-untrusted").innerText(), /none of its nutrition values were filled in: enter them from your package's label/);
  const values = async () => Promise.all(["custom-kcal", "custom-protein", "custom-carbs", "custom-fat", "custom-fiber"].map((id) => dialog.getByTestId(id).inputValue()));
  assert.deepEqual(await values(), ["", "", "", "", ""], "nothing from a self-contradicting record is prefilled, not even its 0 g fibre");
  assert.match(await dialog.getByTestId("food-create-reference").innerText(), /The record, per 100 g: 6\.7 kcal · protein 3\.3 g · carbs 6\.7 g · fat 20 g · fiber 0 g\. These contradict each other\./);
  assert.equal(await dialog.getByLabel(/^Barcode/).inputValue(), CODE);

  // Typing the record's own contradiction is flagged, and needs a tick: flagged, never refused.
  await dialog.getByLabel("Name", { exact: true }).fill(NAME);
  await dialog.getByLabel("Serving name", { exact: true }).fill("2 tbsp");
  await dialog.getByLabel("Size (g)", { exact: true }).fill("30");
  for (const [id, v] of [["custom-kcal", "2"], ["custom-protein", "1"], ["custom-carbs", "2"], ["custom-fat", "6"]]) await dialog.getByTestId(id).fill(v);
  assert.match(await dialog.getByTestId("custom-inconsistent").innerText(), /Per serving \(30 g\) this lists 2 kcal, but its protein and fat alone usually supply about 58/);
  assert.equal(await dialog.getByTestId("custom-save-log").isDisabled(), true, "a severe contradiction holds the save until confirmed");
  await dialog.getByTestId("custom-confirm-inconsistent").check();
  // CR-0023 (F-c12): this expectation changed on purpose. Confirming the contradiction used to be enough to save. A
  // correction now also needs the tick that says every value was checked, so both are needed, in either order.
  assert.equal(await dialog.getByTestId("custom-save-log").isDisabled(), true, "and the correction's own tick is still needed");
  await dialog.getByTestId("custom-confirm-checked").check();
  assert.equal(await dialog.getByTestId("custom-save-log").isEnabled(), true, "the person can confirm it: it's never refused");
  // The package's real label: 2 tbsp (30 g) = 60 kcal, 2 g protein, 2 g carbs, 5 g fat; 15 servings.
  for (const [id, v] of [["custom-kcal", "60"], ["custom-protein", "2"], ["custom-fat", "5"], ["custom-per-container", "15"]]) await dialog.getByTestId(id).fill(v);
  assert.equal(await dialog.getByTestId("custom-inconsistent").count(), 0, "consistent label values aren't flagged");
  assert.match(await dialog.getByTestId("custom-preview-serving").innerText(), /One serving \(30 g\): 60 kcal · P 2 g · C 2 g · F 5 g/);
  assert.match(await dialog.getByTestId("custom-preview-100").innerText(), /Per 100 g: 200 kcal · P 6\.7 g · C 6\.7 g · F 16\.7 g/);
  assert.match(await dialog.getByTestId("custom-preview-container").innerText(), /Whole container \(15 servings = 450 g\): 900 kcal/);
  // CR-0023 (F-c12): the values changed since the tick, so it's asked for again before saving.
  assert.equal(await dialog.getByTestId("custom-save-log").isDisabled(), true, "new values need the tick again");
  await dialog.getByTestId("custom-confirm-checked").check();
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "."}/cr18-correction-${engine}.png`, fullPage: true });
  await dialog.getByTestId("custom-save-log").click();
  await page.getByRole("dialog", { name: NAME }).waitFor();
  const mine = await prisma.food.findFirst({ where: { userId: user.id, name: NAME }, include: { servings: true } });
  assert.deepEqual([mine.source, mine.dataType, mine.barcode, Number(mine.kcalPer100)], ["CUSTOM", `Correction:OPEN_FOOD_FACTS:${CODE}`, CODE, 200]);
  assert.equal(await dialog.getByTestId("food-incorrect").count(), 0, "the person's own food is edited, not reported");
  await dialog.getByTestId("portion-quantity").fill("1");
  await dialog.getByRole("button", { name: /^Add to/ }).click();
  await page.getByText(/^Added/).first().waitFor();
  const logged = await prisma.foodEntry.findFirst({ where: { userId: user.id, foodId: mine.id } });
  assert.equal(Number(logged.kcal), 60);

  // Found again by name, labelled, beside the original ...
  await search("Stub labne");
  const corrected = page.getByTestId("food-result").filter({ hasText: NAME }).first();
  await corrected.waitFor();
  assert.match(await corrected.getByTestId("food-source").innerText(), new RegExp(`My corrected version · Open Food Facts ${CODE}`));
  assert.equal(await page.getByTestId("food-result").filter({ hasText: "Open Food Facts" }).filter({ hasText: "Stub labne kefir cheese" }).filter({ hasNotText: "My corrected version" }).count() >= 1, true, "the original is still there, labelled as the provider's");
  // ... and by barcode: both offered, labelled, none chosen.
  // CR-0032 (owner): the live scanner only scans, and typing is offered where the camera can't be used. This browser's
  // camera is refused here, as a person may, so the code is typed.
  await page.evaluate(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("refused", "NotAllowedError")); });
  await page.getByTestId("scan-barcode").click();
  await page.getByTestId("barcode-typed").fill(CODE);
  await page.getByTestId("barcode-lookup").click();
  const choose = page.getByTestId("barcode-choose");
  await choose.waitFor();
  const choices = await choose.getByTestId("barcode-choice").allInnerTexts();
  assert.equal(choices.length, 2, String(choices));
  assert.match(choices[0], new RegExp(`My corrected version · Open Food Facts ${CODE}`));
  assert.match(choices[1], /Open Food Facts · per 100 g: 7 kcal/);
  assert.equal(await page.getByTestId("barcode-found").count(), 0, "nothing chosen for the person");
  await page.keyboard.press("Escape");

  // Edited: the label said 65 kcal. What's in the diary keeps 60; the provider's record is unchanged.
  await search("Stub labne");
  await page.getByTestId("food-result").filter({ hasText: NAME }).first().click();
  await page.getByRole("dialog", { name: NAME }).waitFor();
  await dialog.getByTestId("food-edit").click();
  await page.getByRole("dialog", { name: "Edit food" }).waitFor();
  assert.match(await dialog.getByTestId("food-edit-note").innerText(), /Past diary entries don't change/);
  assert.deepEqual(await values(), ["60", "2", "2", "5", ""]);
  assert.equal(await dialog.getByTestId("custom-per-container").inputValue(), "15");
  // CR-0023 (F-c2, F4): how an existing food's values were entered was never recorded, and the form says that rather
  // than guess; a value changed now is the person's. An edit needs no tick (only a correction does).
  assert.match(await dialog.getByTestId("food-edit-note").innerText(), /How each value was entered isn't recorded\./);
  assert.deepEqual([await dialog.getByTestId("custom-origin-kcal").innerText(), await dialog.getByTestId("custom-origin-fiber").innerText()], ["Origin not recorded", "Empty"]);
  await dialog.getByTestId("custom-kcal").fill("65");
  assert.deepEqual([await dialog.getByTestId("custom-origin-kcal").innerText(), await dialog.getByTestId("custom-origin-protein").innerText()], ["Entered manually", "Origin not recorded"]);
  assert.equal(await dialog.getByTestId("custom-confirm-checked").count(), 0, "an edit isn't a correction: no tick");
  await dialog.getByTestId("custom-save-edit").click();
  await page.getByRole("dialog", { name: NAME }).waitFor();
  assert.match(await dialog.innerText(), /65\s*kcal/);
  assert.equal(Number((await prisma.food.findUnique({ where: { id: mine.id } })).kcalPer100), 216.667);
  assert.equal(Number((await prisma.foodEntry.findUnique({ where: { id: logged.id } })).kcal), 60, "the diary's history isn't changed by the edit");
  const providerAfter = await prisma.food.findUnique({ where: { id: providerRow.id } });
  assert.deepEqual([Number(providerAfter.kcalPer100), Number(providerAfter.fatPer100), providerAfter.updatedAt.getTime()], [Number(providerRow.kcalPer100), 20, providerRow.updatedAt.getTime()], "the provider's record isn't touched");
  await page.keyboard.press("Escape");

  // Reported: the original, through the app's own feedback, with the food and its values.
  await search("Stub labne");
  await page.getByTestId("food-result").filter({ hasText: "Open Food Facts" }).filter({ hasText: "Stub labne kefir cheese" }).filter({ hasNotText: "My corrected version" }).first().click();
  await dialog.getByTestId("food-incorrect").click();
  await dialog.getByTestId("food-report").click();
  await page.getByRole("dialog", { name: "Report incorrect nutrition" }).waitFor();
  assert.match(await dialog.getByTestId("food-report-effect").innerText(), /This tells the app's team\. It won't change the record/);
  assert.match(await dialog.getByTestId("food-report-context").innerText(), new RegExp(`Open Food Facts · ${CODE}\\. Shown per 100 g: 7 kcal, protein 3\\.3 g, carbs 6\\.7 g, fat 20 g, fiber 0 g\\. App's check: Per 100 g this lists 7 kcal`));
  // The link to openfoodfacts.org is only for records from the real Open Food Facts; this one is the test stand-in's.
  assert.equal(await dialog.getByTestId("food-report-off").count(), 0);
  await dialog.getByTestId("food-report-text").fill("The label says 60 kcal and 5 g fat per 2 tbsp (30 g).");
  await dialog.getByTestId("food-report-send").click();
  await dialog.getByTestId("food-report-sent").waitFor();
  const report = await prisma.feedback.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  assert.deepEqual([report.category, report.route], ["BUG", "/nutrition/add"]);
  assert.match(report.description, new RegExp(`^Food data: nutrition incorrect\\. Stub labne kefir cheese, Open Food Facts · ${CODE}\\..*What's wrong: The label says 60 kcal`));
  assert.doesNotMatch(report.description.split("What's wrong:")[0], /Snack|Breakfast|kcal each|\d{4}-\d{2}-\d{2}|quantity/i, "nothing from the diary is sent");

  // The diary, reloaded: the entry as it was logged.
  await page.goto(`${BASE}/nutrition`);
  const row = page.getByTestId("entry-row").filter({ hasText: NAME });
  await row.waitFor();
  assert.match(await row.innerText(), /1 × 2 tbsp \(30 g\) = 30 g · 60 kcal each[\s\S]*60\s*kcal/);

  // CR-0020 (D2, F-06): editing, a new serving size makes the old size's values not apply: the untyped ones are cleared,
  // said so, and come back when the size is put back; a value the person typed is kept. Nothing is saved by trying.
  const openEdit = async () => {
    await search("Stub labne");
    await page.getByTestId("food-result").filter({ hasText: NAME }).first().click();
    await page.getByRole("dialog", { name: NAME }).waitFor();
    await dialog.getByTestId("food-edit").click();
    await page.getByRole("dialog", { name: "Edit food" }).waitFor();
  };
  await openEdit();
  const size = dialog.getByLabel("Size (g)", { exact: true });
  assert.deepEqual(await values(), ["65", "2", "2", "5", ""]);
  assert.equal(await dialog.getByTestId("food-edit-cleared").count(), 0);
  await size.fill("45");
  assert.deepEqual(await values(), ["", "", "", "", ""], "30 g's values don't belong to 45 g");
  assert.match(await dialog.getByTestId("food-edit-cleared").innerText(), /The serving size changed from 30 g, so values you hadn't typed were cleared\. Enter each one for 45 g from your label\./);
  assert.equal(await dialog.getByTestId("custom-save-edit").isEnabled(), true);
  await size.fill("30");
  assert.deepEqual(await values(), ["65", "2", "2", "5", ""], "the food's own size brings its values back");
  assert.equal(await dialog.getByTestId("food-edit-cleared").count(), 0);
  await dialog.getByTestId("custom-kcal").fill("70");
  await size.fill("45");
  assert.deepEqual(await values(), ["70", "", "", "", ""], "what the person typed is theirs, whatever the size");
  await page.keyboard.press("Escape");
  assert.equal(Number((await prisma.food.findUnique({ where: { id: mine.id } })).kcalPer100), 216.667, "closing saves nothing");

  // CR-0020 (D3, F-05): the person's own food is deleted only after a confirmation; the diary keeps its entry and values;
  // the food is offered nowhere any more; the provider's record isn't touched.
  await openEdit();
  await dialog.getByTestId("custom-delete").click();
  assert.match(await dialog.getByTestId("custom-delete-panel").innerText(), /Delete “[^”]+” from your foods\?[\s\S]*Your diary isn't changed\. This can't be undone\./);
  await dialog.getByTestId("custom-delete-cancel").click();
  assert.equal(await dialog.getByTestId("custom-delete-panel").count(), 0, "Keep it: nothing happens");
  assert.equal(await prisma.food.count({ where: { id: mine.id } }), 1);
  await dialog.getByTestId("custom-delete").click();
  await dialog.getByTestId("custom-delete-confirm").click();
  await page.getByTestId("food-deleted").waitFor();
  const deletedText = await page.getByTestId("food-deleted").innerText();
  assert.ok(deletedText.includes(`Deleted “${NAME}” from your foods`), deletedText);
  assert.match(deletedText, /Your diary isn't changed/);
  assert.equal(await page.getByRole("dialog").count(), 0, "the sheet is closed");
  assert.equal(await page.getByTestId("food-result").filter({ hasText: NAME }).count(), 0, "gone from the results shown");
  assert.equal(await prisma.food.count({ where: { id: mine.id } }), 0);
  const keptEntry = await prisma.foodEntry.findUnique({ where: { id: logged.id } });
  assert.deepEqual([keptEntry.foodId, Number(keptEntry.kcal)], [null, 60], "the diary keeps the entry, with its own values");
  const providerLast = await prisma.food.findUnique({ where: { id: providerRow.id } });
  assert.equal(providerLast.updatedAt.getTime(), providerRow.updatedAt.getTime(), "the provider's record isn't touched");
  await search("Stub labne");
  await page.getByTestId("food-result").filter({ hasText: "Stub labne kefir cheese" }).first().waitFor();
  assert.equal(await page.getByTestId("food-result").filter({ hasText: NAME }).count(), 0, "not found again by name");
  await page.goto(`${BASE}/nutrition`);
  const stillLogged = page.getByTestId("entry-row").filter({ hasText: NAME });
  await stillLogged.waitFor();
  assert.match(await stillLogged.innerText(), /60\s*kcal/);
  assert.deepEqual(t.errors, []);
  step(`${engine}: CR-0020 editing a food, a new serving size clears the old size's untyped values (said so, restored when put back, typed ones kept); deleting it asks first, keeps the diary's entry at 60 kcal, and it's found nowhere after`);
  step(`${engine}: CR-0018 a self-contradicting record is flagged in search and its details; "Nutrition incorrect?" makes a private corrected version, prefilled only with trustworthy values; a severe contradiction is flagged and needs a tick, never refused; per serving, per 100 g and per container shown live; saved once, logged at 60 kcal; found by name and barcode beside the labelled original, nothing chosen; edited to 65 kcal with the diary's 60 kcal kept and the provider's record untouched; the original reported with its values`);
}

(async () => {
  await target.verifyServer();
  for (const name of ["Barbell Bench Press", "Dumbbell Bench Press", "Machine Chest Press", "Back Squat"]) {
    lib[name] = await prisma.exercise.findFirst({ where: { userId: null, name } });
    assert.ok(lib[name], name);
  }
  for (const engine of ["chromium", "firefox", "webkit"]) {
    const browser = await playwright[engine].launch(target.launchOptions(engine));
    try {
      const t = await signedIn(browser, engine);
      await activate(t, engine);
      await scheduleEditor(t, engine);
      if (engine === "chromium") {
        await progress(t);
        await manage(t);
        await nutrition(t);
        await phoneLayout(browser);
        await programPage(browser);
        await programsRound3(browser);
        await ounces(t);
        await navigation(browser);
      }
      await packageVersion(browser, engine);
      await correction(browser, engine);
      await diarySwipe(browser, engine, { width: 390, height: 844 });
      if (engine !== "webkit") await diarySwipe(browser, engine, { width: 1280, height: 900 });
      await focusMode(browser, engine);
      assert.deepEqual(t.errors, [], `${engine}: no page errors`);
    } finally { await browser.close(); }
  }
  console.log("ALL UX CHECKS PASSED");
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
