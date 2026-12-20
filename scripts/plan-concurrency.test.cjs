// BH-1219 against a real database and the real app: saving or deleting a plan, starting a workout from it, changing its
// program and deleting the account, all at once, take turns. Nothing answers 500 or a false conflict, and nothing deadlocks.
//   BASE_URL=… DATABASE_URL=<designated test database> node --test scripts/plan-concurrency.test.cjs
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
const PASSWORD = "correct horse battery staple";
const ROUNDS = 12;
let counter = 0;
let lib;

async function newUser({ password } = {}) {
  const { user, token } = await createSignedInUser(prisma, `plancc${++counter}x${run}@test.dev`, { password });
  await prisma.profile.create({ data: { userId: user.id, name: "Turns", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "METRIC" } });
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, { method, headers: { Origin: ORIGIN, Cookie: `fit_session=${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: json, text };
  };
  const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, `${a[0]} ${a[1]}: ${r.text.slice(0, 200)}`); return r.body; };
  return { id: user.id, call, ok };
}
const entries = (sets) => Object.values(lib).map((exerciseId) => ({ exerciseId, targetSets: sets, targetRepsMin: 8, targetRepsMax: 10, targetWeightKg: 40 }));
const newPlan = async (u, name = "Push", sets = 3) => (await u.ok("POST", "/api/templates", { name, exercises: entries(sets) })).template;
const save = (u, t, sets) => u.call("PUT", `/api/templates/${t.id}`, { name: t.name, exercises: entries(sets) });
/** Every answer must be one of those a person could rightly be given. */
const only = (allowed, results, when) => { for (const r of results) assert.ok(allowed.includes(r.status), `${when}: ${r.status} ${r.text.slice(0, 200)}`); };

before(async () => {
  await target.verifyServer();
  const names = ["Barbell Bench Press", "Lat Pulldown", "Back Squat", "Triceps Pushdown"];
  lib = Object.fromEntries((await prisma.exercise.findMany({ where: { userId: null, name: { in: names } } })).map((r) => [r.name, r.id]));
  assert.equal(Object.keys(lib).length, names.length, "the built-in library is seeded");
});
after(() => prisma.$disconnect());

test("starting a workout while its plan is saved: both work, and the workout has one whole version of the plan", async () => {
  const u = await newUser();
  const t = await newPlan(u);
  for (let i = 0; i < ROUNDS; i++) {
    const [a, started, b] = await Promise.all([save(u, t, 4), u.call("POST", "/api/sessions", { templateId: t.id }), save(u, t, 5)]);
    only([200], [a, started, b], `round ${i}`);
    const rows = await prisma.sessionExercise.findMany({ where: { sessionId: started.body.session.id } });
    assert.equal(rows.length, 4);
    assert.equal(new Set(rows.map((r) => r.targetSets)).size, 1, "not a mixture of two versions");
    await u.ok("DELETE", `/api/sessions/${started.body.session.id}`);
  }
});

test("repeating a workout, and resetting one to its plan, while the plan is saved", async () => {
  const u = await newUser();
  const t = await newPlan(u);
  const first = (await u.ok("POST", "/api/sessions", { templateId: t.id })).session.id;
  for (const row of await prisma.sessionExercise.findMany({ where: { sessionId: first } })) await u.ok("POST", `/api/sessions/${first}/exercises/${row.id}/sets`, { reps: 8, weightKg: 40 });
  await u.ok("PATCH", `/api/sessions/${first}`, { finish: true });
  for (let i = 0; i < ROUNDS; i++) {
    const [a, again] = await Promise.all([save(u, t, 3 + (i % 3)), u.call("POST", "/api/sessions", { fromSessionId: first })]);
    only([200], [a, again], `repeat, round ${i}`);
    const id = again.body.session.id;
    const [b, reset] = await Promise.all([save(u, t, 4 + (i % 3)), u.call("POST", `/api/sessions/${id}/plan-setup`)]);
    only([200], [b], `save, round ${i}`);
    only([200, 409], [reset], `reset, round ${i}`); // 409 only where the workout has nothing to reset, asserted below not to be a conflict
    if (reset.status === 409) assert.doesNotMatch(reset.text, /try again/i, reset.text.slice(0, 200));
    await u.ok("DELETE", `/api/sessions/${id}`);
  }
});

test("saving and deleting a plan at once: the save is kept or the plan is gone, never an error", async () => {
  const u = await newUser();
  for (let i = 0; i < ROUNDS; i++) {
    const t = await newPlan(u, `Plan ${i}`);
    const [s1, gone, s2] = await Promise.all([save(u, t, 4), u.call("DELETE", `/api/templates/${t.id}`), save(u, t, 5)]);
    only([200, 404], [s1, s2], `save, round ${i}`);
    only([200], [gone], `delete, round ${i}`);
    assert.equal(await prisma.workoutTemplate.count({ where: { id: t.id } }), 0);
    assert.equal(await prisma.templateExercise.count({ where: { templateId: t.id } }), 0);
  }
});

test("deleting an account while its plans, program and workout change: the account goes, with everything it had", async () => {
  for (let i = 0; i < 6; i++) {
    const u = await newUser({ password: PASSWORD });
    const [a, b] = [await newPlan(u, "A"), await newPlan(u, "B")];
    const program = (await u.ok("POST", "/api/programs", { name: "Mine", templateIds: [a.id, b.id] })).program;
    const [removed, ...others] = await Promise.all([
      u.call("POST", "/api/account/delete", { password: PASSWORD, confirmation: "DELETE" }),
      save(u, a, 4), u.call("DELETE", `/api/templates/${b.id}`),
      u.call("PATCH", `/api/programs/${program.id}`, { name: "Renamed", templateIds: [a.id] }),
      u.call("POST", "/api/sessions", { templateId: a.id }),
    ]);
    only([200], [removed], `account, round ${i}`);
    // Whatever lost the race is told it isn't signed in or the thing is gone.
    // Between the sign-in check and the profile's, the account can go: the answer is then that there's no profile. That's
    // the only 409 allowed: one that says to try again would mean they got in each other's way.
    only([200, 400, 401, 404, 409], others, `round ${i}`);
    for (const r of others) if (r.status === 409) assert.match(r.text, /Complete your profile first/);
    assert.equal(await prisma.user.count({ where: { id: u.id } }), 0);
    assert.equal(await prisma.workoutTemplate.count({ where: { userId: u.id } }), 0);
    assert.equal(await prisma.workoutSession.count({ where: { userId: u.id } }), 0);
  }
});
