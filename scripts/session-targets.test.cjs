// QA17-9 against a real database and the real app: a workout keeps the number of sets it was started with.
//   BASE_URL=… DATABASE_URL=<designated test database> node --test scripts/session-targets.test.cjs
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const ORIGIN = new URL(BASE).origin;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const run = Date.now();
let counter = 0;
let lib;

async function newUser() {
  const { user, token } = await createSignedInUser(prisma, `targets${++counter}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Targets", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  const headers = { Origin: ORIGIN, Cookie: `fit_session=${token}` };
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, { method, headers: { ...headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* a page */ }
    return { status: res.status, body: json, text };
  };
  const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, `${a[0]} ${a[1]}: ${r.text.slice(0, 200)}`); return r.body; };
  /** A page's visible text, without its scripts. */
  const page = async (path) => { const r = await call("GET", path); assert.equal(r.status, 200, path); return r.text.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); };
  return { id: user.id, call, ok, page };
}
const entry = (name, targetSets) => ({ exerciseId: lib[name], targetSets, targetRepsMin: 8, targetRepsMax: 10, targetWeightKg: 40 });
const plan = async (u, name, ...entries) => (await u.ok("POST", "/api/templates", { name, exercises: entries })).template;
const edit = (u, t, ...entries) => u.ok("PUT", `/api/templates/${t.id}`, { name: t.name, exercises: entries });
const start = async (u, body) => (await u.ok("POST", "/api/sessions", body)).session.id;
const rows = (sessionId) => prisma.sessionExercise.findMany({ where: { sessionId }, orderBy: { position: "asc" } });
const targets = async (sessionId) => (await rows(sessionId)).map((r) => r.targetSets);
const log = async (u, sessionId, row, n) => { for (let i = 0; i < n; i++) await u.ok("POST", `/api/sessions/${sessionId}/exercises/${row.id}/sets`, { reps: 8, weightKg: 40 }); };
const finish = (u, id) => u.ok("PATCH", `/api/sessions/${id}`, { finish: true });

before(async () => {
  await target.verifyServer();
  const names = ["Barbell Bench Press", "Lat Pulldown", "Back Squat", "Triceps Pushdown"];
  lib = Object.fromEntries((await prisma.exercise.findMany({ where: { userId: null, name: { in: names } } })).map((r) => [r.name, r.id]));
  assert.equal(Object.keys(lib).length, names.length, "the built-in library is seeded");
});
after(() => prisma.$disconnect());

test("a finished workout reads the same after its plan is edited, then deleted, in History, on Today and in the export", async () => {
  const u = await newUser();
  const t = await plan(u, "Push", entry("Barbell Bench Press", 3), entry("Triceps Pushdown", 4));
  const id = await start(u, { templateId: t.id });
  assert.deepEqual(await targets(id), [3, 4]);
  const [bench, triceps] = await rows(id);
  await log(u, id, bench, 3);
  await log(u, id, triceps, 2);
  await finish(u, id);
  const check = async (when) => {
    assert.deepEqual(await targets(id), [3, 4], when);
    const history = await u.page(`/workouts/history/${id}`), today = await u.page("/dashboard");
    for (const [where, text] of [["history", history], ["today", today]]) {
      assert.match(text, /1 of 2 exercises completed/, `${where}, ${when}`);
      assert.match(text, /3\/3 sets/, `${where}, ${when}`);
      assert.match(text, /2\/4 sets/, `${where}, ${when}`);
    }
  };
  await check("as finished");
  await edit(u, t, entry("Barbell Bench Press", 5), entry("Triceps Pushdown", 2));
  await check("after the plan's sets changed");
  await edit(u, t, entry("Back Squat", 1));
  await check("after its exercises were replaced");
  await u.ok("DELETE", `/api/templates/${t.id}`);
  await check("after the plan was deleted");
});

test("a period's report and its workouts stay the same when the plan is edited, then deleted with its program", async () => {
  const u = await newUser();
  const t = await plan(u, "Full", entry("Barbell Bench Press", 3));
  const { program } = await u.ok("POST", "/api/programs", { name: "P", templateIds: [t.id] });
  const today = new Date().toISOString().slice(0, 10), end = new Date(Date.now() + 27 * 86400000).toISOString().slice(0, 10);
  const preview = await u.ok("GET", `/api/programs/${program.id}/activate`);
  const { runId } = await u.ok("POST", `/api/programs/${program.id}/activate`, { weekdays: { [t.id]: [(new Date().getUTCDay() + 6) % 7] }, version: preview.version, duration: { kind: "timed", start: today, end } });
  const id = await start(u, { templateId: t.id });
  await log(u, id, (await rows(id))[0], 3);
  await finish(u, id);
  await edit(u, t, entry("Barbell Bench Press", 6));
  await u.ok("DELETE", `/api/programs/${program.id}`);
  const before = await u.page(`/workouts/programs/reports/${runId}`);
  assert.match(before, /1 \/ 1/);
  await u.ok("DELETE", `/api/templates/${t.id}`);
  assert.equal(await u.page(`/workouts/programs/reports/${runId}`), before);
  assert.match(await u.page(`/workouts/history/${id}`), /3\/3 sets/);
});

test("a plan edited during a workout doesn't change what that workout is counted against, there or once finished", async () => {
  const u = await newUser();
  const t = await plan(u, "Mid", entry("Barbell Bench Press", 3), entry("Lat Pulldown", 2));
  const id = await start(u, { templateId: t.id });
  await log(u, id, (await rows(id))[0], 2);
  await edit(u, t, entry("Barbell Bench Press", 5));
  const open = await u.page(`/workouts/session/${id}`);
  assert.match(open, /2\/3/);
  assert.doesNotMatch(open, /2\/5/);
  await finish(u, id);
  assert.deepEqual(await targets(id), [3, 2]);
  assert.match(await u.page(`/workouts/history/${id}`), /2\/3 sets/);
});

test("swaps: the replacement has the replaced one's number, with or without changing the plan; back again; and plan as written", async () => {
  const u = await newUser();
  const t = await plan(u, "Swap", entry("Barbell Bench Press", 4), entry("Lat Pulldown", 2));
  const id = await start(u, { templateId: t.id });
  const [bench] = await rows(id);
  const swap = async (row, name, updatePlan = false) => (await u.ok("POST", `/api/sessions/${id}/exercises/${row.id}/substitute`, { exerciseId: lib[name], updatePlan })).sessionExercise;
  const first = await swap(bench, "Triceps Pushdown", true);
  assert.equal(first.targetSets, 4);
  await swap(first, "Back Squat");
  assert.deepEqual(await targets(id), [4, 4, 4, 2], "a swap of a swap, too");
  await u.ok("POST", `/api/sessions/${id}/plan-setup`);
  assert.deepEqual(await targets(id), [4, 2]);
});

test("started at a gym like last time: the restored swap has the plan's number as it is now", async () => {
  const u = await newUser();
  const { gym } = await u.ok("POST", "/api/gyms", { name: "Gym" });
  const t = await plan(u, "Gym plan", entry("Barbell Bench Press", 3));
  const a = await start(u, { templateId: t.id, gymLocationId: gym.id });
  const se = (await u.ok("POST", `/api/sessions/${a}/exercises/${(await rows(a))[0].id}/substitute`, { exerciseId: lib["Back Squat"] })).sessionExercise;
  await log(u, a, se, 1);
  await finish(u, a);
  const b = await start(u, { templateId: t.id, gymLocationId: gym.id });
  assert.deepEqual((await rows(b)).map((r) => [r.exerciseId, r.targetSets]), [[lib["Barbell Bench Press"], 3], [lib["Back Squat"], 3]]);
});

test("an exercise added during the workout, and an empty workout's, has none, even one the plan also has", async () => {
  const u = await newUser();
  const t = await plan(u, "Add", entry("Barbell Bench Press", 3));
  const id = await start(u, { templateId: t.id });
  await u.ok("POST", `/api/sessions/${id}/exercises`, { exerciseId: lib["Barbell Bench Press"] });
  assert.deepEqual(await targets(id), [3, null]);
  await u.ok("DELETE", `/api/sessions/${id}`);
  const empty = await start(u, { name: "Empty" });
  await u.ok("POST", `/api/sessions/${empty}/exercises`, { exerciseId: lib["Back Squat"] });
  assert.deepEqual(await targets(empty), [null]);
});

test("repeating keeps the numbers the workout recorded, whatever its plan says now, or with no plan; the original never changes", async () => {
  const u = await newUser();
  const t = await plan(u, "Repeat", entry("Barbell Bench Press", 3), entry("Lat Pulldown", 2));
  const first = await start(u, { templateId: t.id });
  const [bench, lat] = await rows(first);
  const squat = (await u.ok("POST", `/api/sessions/${first}/exercises/${bench.id}/substitute`, { exerciseId: lib["Back Squat"] })).sessionExercise;
  await log(u, first, squat, 3);
  await log(u, first, lat, 2);
  await finish(u, first);
  const recorded = await targets(first);
  await edit(u, t, entry("Barbell Bench Press", 5), entry("Lat Pulldown", 2));
  const again = await start(u, { fromSessionId: first });
  assert.deepEqual((await rows(again)).map((r) => [r.exerciseId, r.targetSets]), [[lib["Back Squat"], 3], [lib["Lat Pulldown"], 2]]);
  // What to aim for per set isn't recorded, so today's plan isn't shown as if it were that workout's.
  assert.doesNotMatch(await u.page(`/workouts/session/${again}`), /Target \d|\/5/);
  await u.ok("DELETE", `/api/sessions/${again}`);
  const fromPlan = await start(u, { templateId: t.id });
  assert.deepEqual(await targets(fromPlan), [5, 2], "starting the plan uses the plan as it is now");
  await u.ok("DELETE", `/api/sessions/${fromPlan}`);
  await u.ok("DELETE", `/api/templates/${t.id}`);
  const without = await start(u, { fromSessionId: first });
  assert.deepEqual(await targets(without), [3, 2]);
  assert.deepEqual(await targets(first), recorded);
});

test("repeating a swapped-in exercise the plan now has itself: it's the plan's own, not a swap, and keeps its recorded number", async () => {
  for (const how of ["plan edited since", "swap that changed the plan"]) {
    const u = await newUser();
    const t = await plan(u, "Own", entry("Barbell Bench Press", 3));
    const first = await start(u, { templateId: t.id });
    const se = (await u.ok("POST", `/api/sessions/${first}/exercises/${(await rows(first))[0].id}/substitute`, { exerciseId: lib["Back Squat"], updatePlan: how !== "plan edited since" })).sessionExercise;
    await log(u, first, se, 3);
    await finish(u, first);
    if (how === "plan edited since") await edit(u, t, entry("Lat Pulldown", 2), entry("Back Squat", 4));
    const again = await start(u, { fromSessionId: first });
    assert.deepEqual((await rows(again)).map((r) => [r.exerciseId, r.plannedExerciseId, r.targetSets]), [[lib["Back Squat"], null, 3]], how);
  }
});

test("QF-12: continuing as ongoing keeps the period's report, its workouts and the active program", async () => {
  const DAY = 86400000, date = (n) => new Date(new Date(Date.now() + n * DAY).toISOString().slice(0, 10) + "T00:00:00Z");
  const u = await newUser();
  const t = await plan(u, "Block day", entry("Barbell Bench Press", 3));
  const { program } = await u.ok("POST", "/api/programs", { name: "Winter block", templateIds: [t.id] });
  await prisma.profile.update({ where: { userId: u.id }, data: { activeProgramId: program.id } });
  const workout = (ago) => prisma.workoutSession.create({ data: { userId: u.id, templateId: t.id, name: "Block day", status: "COMPLETED", startedAt: new Date(date(-ago).getTime() + 12 * 3600000), endedAt: new Date(date(-ago).getTime() + 13 * 3600000), exercises: { create: { exerciseId: lib["Barbell Bench Press"], position: 0, targetSets: 3, sets: { create: { setNumber: 1, reps: 8, weightKg: 40 } } } } } });
  const period = (from, to, more = {}) => prisma.programRun.create({ data: { userId: u.id, programId: program.id, programName: "Winter block", startDate: date(from), endDate: date(to), originalEndDate: date(to), plan: [{ templateId: t.id, name: "Block day", weekdays: [0, 1, 2, 3, 4, 5, 6] }], ...more } });
  for (const ago of [20, 10]) await workout(ago);
  const p = await period(-28, -1);
  // What Finish would have reported, to compare with.
  const twin = await period(-28, -1, { status: "COMPLETED", finishedAt: new Date() });
  const kept = ({ status, finishedAt, ...rest }) => rest;

  const { run } = await u.ok("PATCH", `/api/program-runs/${p.id}`, { action: "ongoing" });
  const stored = await prisma.programRun.findUnique({ where: { id: p.id } });
  assert.deepEqual(kept(stored), kept(p), "dates, program and plan are as they were");
  const report = await u.page(`/workouts/programs/reports/${p.id}`);
  assert.equal(report, await u.page(`/workouts/programs/reports/${twin.id}`), "the same report as finishing gives");
  assert.match(report, /2 \/ 28/);
  assert.equal(run.status, "COMPLETED");
  assert.equal((await prisma.profile.findUnique({ where: { userId: u.id } })).activeProgramId, program.id, "the program goes on");
  assert.match((await u.call("GET", "/workouts")).text, new RegExp(`reports/${p.id}`), "listed");
  assert.equal((await u.call("PATCH", `/api/program-runs/${p.id}`, { action: "ongoing" })).status, 409, "once only");

  // What comes after belongs to the ongoing program, not to the period; nor does deleting it take the report.
  await workout(0);
  assert.equal(await u.page(`/workouts/programs/reports/${p.id}`), report);
  await u.ok("DELETE", `/api/programs/${program.id}`);
  await u.ok("DELETE", `/api/templates/${t.id}`);
  assert.equal(await u.page(`/workouts/programs/reports/${p.id}`), report);

  // One an earlier version hid is readable again, with nothing rewritten.
  const hidden = await period(-28, -1, { status: "ONGOING", finishedAt: new Date(), programId: null });
  assert.match(await u.page(`/workouts/programs/reports/${hidden.id}`), /Completed/);
  assert.equal((await prisma.programRun.findUnique({ where: { id: hidden.id } })).status, "ONGOING");
  // Before its end date (only the API allows it): reported up to that day, and not as completed.
  const midway = await period(-7, 7, { programId: null });
  await u.ok("PATCH", `/api/program-runs/${midway.id}`, { action: "ongoing" });
  assert.match(await u.page(`/workouts/programs/reports/${midway.id}`), /Covers 8 days · Changed to ongoing/);
  assert.equal((await (await newUser()).call("GET", `/workouts/programs/reports/${p.id}`)).status, 404, "and only its owner sees it");
});

test("finishing a period while its program or plan is deleted: no deadlock, and the report is kept", async () => {
  for (let i = 0; i < 10; i++) {
    const u = await newUser();
    const t = await plan(u, "Race", entry("Barbell Bench Press", 3));
    const { program } = await u.ok("POST", "/api/programs", { name: "R", templateIds: [t.id] });
    const preview = await u.ok("GET", `/api/programs/${program.id}/activate`);
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const { runId } = await u.ok("POST", `/api/programs/${program.id}/activate`, { weekdays: { [t.id]: [0] }, version: preview.version, duration: { kind: "timed", start: day(0), end: day(27) } });
    const [f, d] = await Promise.all([u.call("PATCH", `/api/program-runs/${runId}`, { action: "finish" }), u.call("DELETE", i % 2 ? `/api/programs/${program.id}` : `/api/templates/${t.id}`)]);
    assert.equal(d.status, 200, d.text.slice(0, 200));
    assert.ok([200, 409].includes(f.status), `${f.status} ${f.text.slice(0, 200)}`);
    await u.page(`/workouts/programs/reports/${runId}`);
  }
});

test("a workout from before this was recorded: its number isn't taken from the plan as it is now, or shown as 0", async () => {
  const u = await newUser();
  const t = await plan(u, "Old", entry("Barbell Bench Press", 7));
  const old = await prisma.workoutSession.create({ data: { userId: u.id, templateId: t.id, name: "Old", status: "COMPLETED", endedAt: new Date(), exercises: { create: { exerciseId: lib["Barbell Bench Press"], position: 0, sets: { create: [1, 2].map((setNumber) => ({ setNumber, reps: 8, weightKg: 40 })) } } } } });
  const text = await u.page(`/workouts/history/${old.id}`);
  for (const shown of [text, await u.page("/dashboard")]) {
    assert.match(shown, /\b2 sets\b/);
    assert.match(shown, /Target not recorded/);
    assert.match(shown, /1 of 1 exercises performed, target not recorded/);
    assert.doesNotMatch(shown, /2\/\d sets|exercises completed/);
  }
  assert.deepEqual(await targets(old.id), [null], "reading it records nothing");
  assert.deepEqual(await targets(await start(u, { fromSessionId: old.id })), [null], "and repeating it doesn't make one up");
});

test("another person can't change it through their own plan, or this one", async () => {
  const a = await newUser(), b = await newUser();
  const t = await plan(a, "Mine", entry("Barbell Bench Press", 3));
  const id = await start(a, { templateId: t.id });
  assert.equal((await b.call("PUT", `/api/templates/${t.id}`, { name: "x", exercises: [entry("Barbell Bench Press", 9)] })).status, 404);
  assert.equal((await b.call("POST", "/api/sessions", { fromSessionId: id })).status, 404);
  assert.equal((await b.call("POST", "/api/sessions", { templateId: t.id })).status, 404);
  assert.deepEqual(await targets(id), [3]);
  // A value sent by the app's client is ignored or refused, never stored.
  await a.call("PATCH", `/api/sessions/${id}/exercises/${(await rows(id))[0].id}`, { targetSets: 99 });
  assert.deepEqual(await targets(id), [3]);
});
