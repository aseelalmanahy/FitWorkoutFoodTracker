// CR-0030 against a real database: saving a program from the guided builder.
//   BASE_URL=… DATABASE_URL=<designated test database> node --test scripts/program-builder-api.test.cjs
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

function client(token) {
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, { method, headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), Origin: ORIGIN, Cookie: `fit_session=${token}`, ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: "manual" });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json, text };
  };
  return { call, get: (p) => call("GET", p), post: (p, b, h) => call("POST", p, b, h) };
}
async function newUser(label) {
  const { user, token } = await createSignedInUser(prisma, `cr30${label}${++counter}x${run}@test.dev`);
  await prisma.profile.create({ data: { userId: user.id, name: "Builder", birthDate: new Date("1990-01-01T00:00:00Z"), timezone: "UTC", unitSystem: "IMPERIAL" } });
  return { user, c: client(token) };
}

let lib;
before(async () => {
  await target.verifyServer();
  const names = ["Barbell Bench Press", "Lat Pulldown", "Back Squat", "Triceps Pushdown"];
  const rows = await prisma.exercise.findMany({ where: { userId: null, name: { in: names } } });
  lib = Object.fromEntries(rows.map((r) => [r.name, r.id]));
  assert.equal(Object.keys(lib).length, names.length, "the built-in library is seeded");
});
after(() => prisma.$disconnect());

const ex = (name, over = {}) => ({ exerciseId: lib[name], targetSets: 3, targetRepsMin: 8, targetRepsMax: 12, targetWeightKg: null, restSeconds: 60, ...over });
const ppl = (over = {}) => ({
  template: { id: "ppl-6", version: 1 },
  programName: "My PPL",
  days: [
    { name: "Push", weekdays: [0, 3], exercises: [ex("Barbell Bench Press", { targetSets: 4, targetRepsMin: 6, targetRepsMax: 8, targetWeightKg: 61.23 }), ex("Triceps Pushdown")] },
    { name: "Pull", weekdays: [1, 4], exercises: [ex("Lat Pulldown")] },
    { name: "Legs", weekdays: [2, 5], exercises: [ex("Back Squat", { targetSets: 20 })] },
  ],
  ...over,
});

/** A person with an active program, a weekly schedule and a completed workout: none of it may change on save. */
async function withActiveProgram(label) {
  const u = await newUser(label);
  const program = await prisma.workoutProgram.create({ data: { userId: u.user.id, name: "Old Program", templates: { create: [{ userId: u.user.id, name: "Old A", programPosition: 0, exercises: { create: [{ exerciseId: lib["Back Squat"], position: 0, targetSets: 3, targetRepsMin: 5, targetRepsMax: 5 }] } }] } }, include: { templates: true } });
  const t = program.templates[0];
  await prisma.scheduleSlot.createMany({ data: [{ userId: u.user.id, weekday: 0, templateId: t.id, position: 0 }, { userId: u.user.id, weekday: 2, templateId: t.id, position: 0 }] });
  await prisma.profile.update({ where: { userId: u.user.id }, data: { activeProgramId: program.id } });
  const session = await prisma.workoutSession.create({ data: { userId: u.user.id, templateId: t.id, name: "Old A", status: "COMPLETED", endedAt: new Date(), exercises: { create: [{ exerciseId: lib["Back Squat"], position: 0, sets: { create: [{ setNumber: 1, reps: 5, weightKg: 100 }] } }] } } });
  return { ...u, program, template: t, session };
}
const snapshot = async (userId) => ({
  slots: (await prisma.scheduleSlot.findMany({ where: { userId }, orderBy: [{ weekday: "asc" }, { position: "asc" }], select: { weekday: true, templateId: true, position: true } })),
  active: (await prisma.profile.findUnique({ where: { userId } })).activeProgramId,
  sets: await prisma.setEntry.count({ where: { sessionExercise: { session: { userId } } } }),
  runs: await prisma.programRun.count({ where: { userId } }),
});

test("PPL ×2 saves three workouts (not six), each on two weekdays, as an independent copy; the schedule and active program don't change", async () => {
  const { user, c, program: old } = await withActiveProgram("ok");
  const before = await snapshot(user.id);
  const r = await c.post("/api/programs/from-template", ppl());
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body.days.map((d) => [d.name, d.weekdays]), [["Push", [0, 3]], ["Pull", [1, 4]], ["Legs", [2, 5]]]);
  const saved = await prisma.workoutProgram.findUnique({ where: { id: r.body.program.id }, include: { templates: { orderBy: { programPosition: "asc" }, include: { exercises: { orderBy: { position: "asc" } }, slots: true } } } });
  assert.equal(saved.userId, user.id);
  assert.equal(saved.name, "My PPL");
  assert.equal(saved.origin, "template:ppl-6@1", "the origin comes from the server's catalog");
  assert.equal(saved.templates.length, 3, "one workout per definition, not one per weekday");
  assert.deepEqual(saved.templates[0].exercises.map((e) => [e.exerciseId, e.targetSets, e.targetRepsMin, e.targetRepsMax, e.targetWeightKg, e.restSeconds]), [[lib["Barbell Bench Press"], 4, 6, 8, 61.23, 60], [lib["Triceps Pushdown"], 3, 8, 12, null, 60]]);
  assert.equal(saved.templates[2].exercises[0].targetSets, 20, "the existing ceiling of 20 sets is allowed");
  assert.ok(saved.templates.every((t) => t.slots.length === 0), "saving puts nothing on the schedule");
  assert.deepEqual(await snapshot(user.id), before, "schedule, active program, history and periods are untouched");
  assert.ok(await prisma.workoutProgram.findUnique({ where: { id: old.id } }), "the old program stays");
});

test("only catalog templates and versions; the client can't set the origin; one workout per weekday; the bounds hold", async () => {
  const { user, c } = await newUser("bad");
  for (const [label, body] of [
    ["unknown template", ppl({ template: { id: "made-up", version: 1 } })],
    ["unknown version", ppl({ template: { id: "ppl-6", version: 2 } })],
    ["origin from the client", { ...ppl(), origin: "template:ppl-6@1" }],
    ["a weekday with two workouts", ppl({ days: [{ name: "A", weekdays: [0], exercises: [ex("Back Squat")] }, { name: "B", weekdays: [0], exercises: [ex("Back Squat")] }] })],
    ["21 sets", ppl({ days: [{ name: "A", weekdays: [0], exercises: [ex("Back Squat", { targetSets: 21 })] }] })],
    ["0 sets", ppl({ days: [{ name: "A", weekdays: [0], exercises: [ex("Back Squat", { targetSets: 0 })] }] })],
    ["0 reps", ppl({ days: [{ name: "A", weekdays: [0], exercises: [ex("Back Squat", { targetRepsMin: 0 })] }] })],
    ["101 reps", ppl({ days: [{ name: "A", weekdays: [0], exercises: [ex("Back Squat", { targetRepsMax: 101 })] }] })],
    ["a workout with no exercises", ppl({ days: [{ name: "A", weekdays: [0], exercises: [] }] })],
    ["weekday 7", ppl({ days: [{ name: "A", weekdays: [7], exercises: [ex("Back Squat")] }] })],
  ]) {
    const r = await c.post("/api/programs/from-template", body);
    assert.equal(r.status, 400, `${label}: ${r.text}`);
  }
  assert.equal(await prisma.workoutProgram.count({ where: { userId: user.id } }), 0, "nothing was saved");
});

test("another person's copy is invisible, and their own exercises can't be used", async () => {
  const a = await newUser("iso-a");
  const b = await newUser("iso-b");
  const mine = await prisma.exercise.create({ data: { userId: a.user.id, name: `A's own ${run}`, primaryMuscle: "CHEST", equipment: "MACHINE" } });
  const saved = await a.c.post("/api/programs/from-template", ppl({ days: [{ name: "Push", weekdays: [0], exercises: [{ ...ex("Back Squat"), exerciseId: mine.id }] }] }));
  assert.equal(saved.status, 200, saved.text);
  assert.equal((await b.c.get(`/api/programs/${saved.body.program.id}`)).body?.program ?? null, null, "B can't read A's program");
  assert.equal((await b.c.get(`/api/programs/${saved.body.program.id}/activate`)).status, 404, "B can't preview activating it");
  const theirs = await b.c.post("/api/programs/from-template", ppl({ days: [{ name: "Push", weekdays: [0], exercises: [{ ...ex("Back Squat"), exerciseId: mine.id }] }] }));
  assert.equal(theirs.status, 400, "B can't use A's own exercise");
  assert.equal(await prisma.workoutProgram.count({ where: { userId: b.user.id } }), 0);
});

test("a retried save with the same key returns the first save, never a second program; a changed retry is refused", async () => {
  const { user, c } = await newUser("idem");
  const key = { "Idempotency-Key": `cr30-${run}-abcdefghijklmnop` };
  const first = await c.post("/api/programs/from-template", ppl(), key);
  const again = await c.post("/api/programs/from-template", ppl(), key);
  assert.equal(first.status, 200, first.text);
  assert.equal(again.status, 200, again.text);
  assert.equal(again.body.program.id, first.body.program.id);
  assert.equal(again.body.repeated, true);
  assert.deepEqual(again.body.days, first.body.days, "the weekdays come back the same");
  const changed = await c.post("/api/programs/from-template", ppl({ programName: "Changed" }), key);
  assert.equal(changed.status, 409, changed.text);
  assert.equal(await prisma.workoutProgram.count({ where: { userId: user.id } }), 1);
});

test("activation afterwards uses the chosen weekdays, repeated ones included, and keeps history and the old program", async () => {
  const { user, c, program: old, session } = await withActiveProgram("act");
  const saved = await c.post("/api/programs/from-template", ppl());
  assert.equal(saved.status, 200, saved.text);
  const preview = await c.get(`/api/programs/${saved.body.program.id}/activate`);
  assert.equal(preview.status, 200, preview.text);
  const weekdays = Object.fromEntries(saved.body.days.map((d) => [d.id, d.weekdays]));
  const done = await c.post(`/api/programs/${saved.body.program.id}/activate`, { weekdays, version: preview.body.version });
  assert.equal(done.status, 200, done.text);
  const slots = await prisma.scheduleSlot.findMany({ where: { userId: user.id }, orderBy: { weekday: "asc" } });
  const name = Object.fromEntries(saved.body.days.map((d) => [d.id, d.name]));
  assert.deepEqual(slots.map((s) => [s.weekday, name[s.templateId]]), [[0, "Push"], [1, "Pull"], [2, "Legs"], [3, "Push"], [4, "Pull"], [5, "Legs"]]);
  assert.equal((await prisma.profile.findUnique({ where: { userId: user.id } })).activeProgramId, saved.body.program.id);
  assert.ok(await prisma.workoutProgram.findUnique({ where: { id: old.id } }), "the old program stays");
  assert.equal(await prisma.setEntry.count({ where: { sessionExercise: { sessionId: session.id } } }), 1, "history stays");
});

test("deleting the copy leaves the person's other programs, and the import and hand-built saves keep their origins", async () => {
  const { user, c, program: old } = await withActiveProgram("del");
  const saved = await c.post("/api/programs/from-template", ppl());
  const hand = await c.post("/api/workouts/import", { programName: "By hand", source: "hand", days: [{ name: "D", weekday: 0, exercises: [{ ...ex("Back Squat"), notes: null }] }] });
  const file = await c.post("/api/workouts/import", { programName: "From file", days: [{ name: "D", weekday: null, exercises: [{ ...ex("Back Squat"), notes: null }] }] });
  assert.equal(hand.status, 200, hand.text);
  assert.equal(file.status, 200, file.text);
  const origin = async (id) => (await prisma.workoutProgram.findUnique({ where: { id } })).origin;
  assert.equal(await origin(hand.body.program.id), "manual");
  assert.equal(await origin(file.body.program.id), "import");
  const del = await c.call("DELETE", `/api/programs/${saved.body.program.id}`);
  assert.equal(del.status, 200, del.text);
  for (const id of [old.id, hand.body.program.id, file.body.program.id]) assert.ok(await prisma.workoutProgram.findUnique({ where: { id } }), "other programs stay");
  assert.equal((await prisma.profile.findUnique({ where: { userId: user.id } })).activeProgramId, old.id);
});
