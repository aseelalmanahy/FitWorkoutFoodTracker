// CR-0036 on real rows, through the app's own API and pages: a person never has two workouts in progress, however many
// requests arrive at once, and a workout that was left open is never saved as one of days or weeks. Run through
// scripts/run-guarded-suites.cjs. Users are removed by this run's own addresses.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { createSignedInUser, addSession } = require("./lib/test-users.cjs");
const target = require("./lib/test-target-guard.cjs").requireSafeTarget();

const BASE = target.baseUrl;
const ORIGIN = new URL(BASE).origin;
const prisma = new PrismaClient({ datasources: { db: { url: target.databaseUrl } } });
const SUFFIX = `x${Date.now()}@test.dev`;
const HOUR = 3_600_000, DAY = 24 * HOUR;
let counter = 0;

function device(token) {
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, { method, redirect: "manual", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), Origin: ORIGIN, Cookie: `fit_session=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json, text };
  };
  return { post: (p, b) => call("POST", p, b), patch: (p, b) => call("PATCH", p, b), del: (p) => call("DELETE", p), page: async (p) => { const r = await call("GET", p); assert.equal(r.status, 200, p); return r.text.replace(/<!-- -->/g, ""); } };
}
async function newUser(label, timezone = "UTC") {
  const { user, token } = await createSignedInUser(prisma, `life${label}${++counter}${SUFFIX}`);
  await prisma.profile.create({ data: { userId: user.id, name: "Lifter", birthDate: new Date("1990-01-01T00:00:00Z"), unitSystem: "METRIC", timezone } });
  const exercise = await prisma.exercise.create({ data: { userId: user.id, name: `Row ${user.id}`, primaryMuscle: "BACK", equipment: "CABLE" } });
  const plan = await prisma.workoutTemplate.create({ data: { userId: user.id, name: "Pull", exercises: { create: { exerciseId: exercise.id, position: 0, targetSets: 3, targetRepsMin: 8, targetRepsMax: 10 } } } });
  return { user, exercise, plan, phone: device(token), tablet: device(await addSession(prisma, user.id)) };
}
/** A workout started at `startedAt`, with a set logged at each of these times. */
const openWorkout = (u, startedAt, setTimes, more = {}) => prisma.workoutSession.create({ data: {
  userId: u.user.id, name: "Pull", startedAt, templateId: u.plan.id, ...more,
  exercises: { create: { exerciseId: u.exercise.id, position: 0, sets: { create: setTimes.map((createdAt, i) => ({ setNumber: i + 1, reps: 10, weightKg: 50 + i, createdAt })) } } },
} });
const row = (id) => prisma.workoutSession.findUniqueOrThrow({ where: { id }, include: { exercises: { include: { sets: { orderBy: { setNumber: "asc" } } } } } });
const active = (u) => prisma.workoutSession.count({ where: { userId: u.user.id, status: "IN_PROGRESS" } });
const finish = (d, id, more = {}) => d.patch(`/api/sessions/${id}`, { finish: true, ...more });
const ago = (ms) => new Date(Date.now() - ms);

before(() => target.verifyServer());
after(async () => {
  const ids = (await prisma.user.findMany({ where: { email: { endsWith: SUFFIX } }, select: { id: true } })).map((u) => u.id);
  await prisma.workoutSession.deleteMany({ where: { userId: { in: ids } } });
  await prisma.programRun.deleteMany({ where: { userId: { in: ids } } });
  await prisma.workoutTemplate.deleteMany({ where: { userId: { in: ids } } });
  await prisma.exercise.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

// ─── One workout in progress per person ──────────────────────────────────────

/** Every answer is the workout that started, a pointer to it, or "busy, nothing saved"; and exactly one started. */
async function exactlyOne(u, answers, label) {
  const started = answers.filter((r) => r.status === 200);
  assert.equal(started.length, 1, `${label}: ${answers.map((r) => r.status).join(" ")}`);
  assert.equal(await active(u), 1, `${label}: one in progress`);
  for (const r of answers.filter((x) => x.status !== 200)) {
    assert.ok([409, 503].includes(r.status), `${label}: ${r.status} ${r.text.slice(0, 120)}`);
    if (r.status === 409) assert.equal(r.body.details.sessionId, started[0].body.session.id, `${label}: the refusal names the workout to resume`);
  }
  return started[0].body.session;
}

test("30 starts at once, from two devices, for every way of starting: exactly one workout, with its exercises", async () => {
  const u = await newUser("burst");
  const earlier = await openWorkout(u, ago(3 * DAY), [ago(3 * DAY - HOUR)], { status: "COMPLETED", endedAt: ago(3 * DAY - HOUR) });
  const gym = await prisma.gymLocation.create({ data: { userId: u.user.id, name: "City" } });
  const ways = { plan: { templateId: u.plan.id }, "plan at a gym": { templateId: u.plan.id, gymLocationId: gym.id }, repeat: { fromSessionId: earlier.id }, empty: { name: "Workout" } };
  for (const [label, body] of Object.entries(ways)) {
    const answers = await Promise.all(Array.from({ length: 30 }, (_, i) => (i % 2 ? u.phone : u.tablet).post("/api/sessions", body)));
    const s = await exactlyOne(u, answers, label);
    assert.equal(await prisma.sessionExercise.count({ where: { sessionId: s.id } }), label === "empty" ? 0 : 1, `${label}: its exercises, once`);
    assert.equal((await u.phone.del(`/api/sessions/${s.id}`)).status, 200);
  }
  const mixed = Object.values(ways);
  await exactlyOne(u, await Promise.all(Array.from({ length: 28 }, (_, i) => (i % 2 ? u.phone : u.tablet).post("/api/sessions", mixed[i % mixed.length]))), "every way together");
});

test("two devices pressing Start together, 25 times over: always one", async () => {
  const u = await newUser("pair");
  for (let i = 0; i < 25; i++) {
    const s = await exactlyOne(u, await Promise.all([u.phone.post("/api/sessions", { name: "A" }), u.tablet.post("/api/sessions", { templateId: u.plan.id })]), `round ${i + 1}`);
    await prisma.workoutSession.delete({ where: { id: s.id } });
  }
});

test("one person's burst doesn't stop anyone else from starting", async () => {
  const people = await Promise.all(["a", "b", "c", "d"].map((x) => newUser(`many${x}`)));
  const answers = await Promise.all(people.map((u) => Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? u.phone : u.tablet).post("/api/sessions", { templateId: u.plan.id })))));
  for (const [i, u] of people.entries()) await exactlyOne(u, answers[i], `person ${i + 1}`);

  // While one person's row is held, their start waits and everybody else's doesn't.
  const [held, free] = [await newUser("held"), await newUser("free")];
  let release;
  const gate = new Promise((r) => { release = r; });
  let locked;
  const ready = new Promise((r) => { locked = r; });
  const holder = prisma.$transaction(async (tx) => { await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${held.user.id} FOR NO KEY UPDATE`; locked(); await gate; }, { timeout: 20_000 });
  await ready;
  let answered = false;
  const waiting = held.phone.post("/api/sessions", { name: "Waits" }).then((r) => { answered = true; return r; });
  const other = await free.phone.post("/api/sessions", { name: "Doesn't" });
  assert.equal(other.status, 200);
  assert.equal(answered, false, "the held person's start is still waiting for their row, which is what makes starts take turns");
  release();
  await holder;
  assert.equal((await waiting).status, 200);
});

test("pressing Start again resumes the same workout, and one can start again after a finish or a discard", async () => {
  const u = await newUser("again");
  const first = await u.phone.post("/api/sessions", { templateId: u.plan.id });
  for (const d of [u.phone, u.tablet, u.phone]) {
    const r = await d.post("/api/sessions", { templateId: u.plan.id });
    assert.deepEqual([r.status, r.body.details.sessionId], [409, first.body.session.id]);
  }
  const se = await prisma.sessionExercise.findFirstOrThrow({ where: { sessionId: first.body.session.id } });
  assert.equal((await u.phone.post(`/api/sessions/${first.body.session.id}/exercises/${se.id}/sets`, { reps: 5, weightKg: 40 })).status, 200);
  assert.equal((await finish(u.tablet, first.body.session.id)).status, 200);
  const second = await u.phone.post("/api/sessions", { name: "Next" });
  assert.equal(second.status, 200);
  assert.equal((await u.tablet.del(`/api/sessions/${second.body.session.id}`)).status, 200);
  assert.equal((await u.tablet.post("/api/sessions", { name: "Third" })).status, 200);
  assert.equal(await active(u), 1);
});

test("someone else's plan, workout or gym still can't be used, and nothing is started", async () => {
  const [a, b] = [await newUser("own"), await newUser("other")];
  const theirs = await openWorkout(b, ago(2 * DAY), [ago(2 * DAY - HOUR)], { status: "COMPLETED", endedAt: ago(2 * DAY - HOUR) });
  const gym = await prisma.gymLocation.create({ data: { userId: b.user.id, name: "Theirs" } });
  for (const body of [{ templateId: b.plan.id }, { fromSessionId: theirs.id }, { name: "X", gymLocationId: gym.id }]) assert.equal((await a.phone.post("/api/sessions", body)).status, 404, JSON.stringify(Object.keys(body)));
  assert.equal(await active(a), 0);
});

// ─── A workout that was left open ────────────────────────────────────────────

test("a normal workout finishes now, without being asked", async () => {
  const u = await newUser("normal");
  const startedAt = ago(70 * 60_000);
  const s = await openWorkout(u, startedAt, [ago(60 * 60_000), ago(5 * 60_000)]);
  const r = await finish(u.phone, s.id);
  assert.equal(r.status, 200);
  const saved = await row(s.id);
  assert.ok(Math.abs(saved.endedAt - Date.now()) < 30_000);
  assert.equal(saved.startedAt.getTime(), startedAt.getTime());
  assert.match(await u.phone.page(`/workouts/history/${s.id}`), /1h 1\dm/);
});

test("a 24-day-old workout isn't finished silently: nothing changes until the person says when it ended", async () => {
  const u = await newUser("old");
  const startedAt = ago(24 * DAY), last = new Date(startedAt.getTime() + 65 * 60_000);
  const s = await openWorkout(u, startedAt, [new Date(startedAt.getTime() + 10 * 60_000), last]);
  const original = await row(s.id);

  const asked = await finish(u.phone, s.id, { notes: "not to be saved yet" });
  assert.equal(asked.status, 409);
  assert.deepEqual(asked.body.details, { needsEnd: true, startedAt: startedAt.toISOString(), lastSetEnd: last.toISOString() });
  assert.deepEqual(await row(s.id), original, "the refusal changed nothing");

  for (const [label, endedAt] of [["now: 576 hours", new Date()], ["before it started", new Date(startedAt.getTime() - HOUR)], ["in the future", new Date(Date.now() + DAY)], ["over a day long", new Date(startedAt.getTime() + 25 * HOUR)], ["not a date", "yesterday"]]) {
    assert.equal((await finish(u.phone, s.id, { endedAt: typeof endedAt === "string" ? endedAt : endedAt.toISOString() })).status, 400, label);
  }
  assert.deepEqual(await row(s.id), original, "no refused end changed anything");
  assert.equal((await u.phone.patch(`/api/sessions/${s.id}`, { endedAt: last.toISOString() })).status, 400, "an end without finishing");

  assert.equal((await finish(u.phone, s.id, { endedAt: last.toISOString() })).status, 200);
  const saved = await row(s.id);
  assert.deepEqual([saved.status, saved.startedAt.getTime(), saved.endedAt.getTime()], ["COMPLETED", startedAt.getTime(), last.getTime()]);
  assert.deepEqual(saved.exercises, original.exercises, "every set is kept as it was");
  assert.match(await u.phone.page(`/workouts/history/${s.id}`), /1h 5m/);
  const today = await u.phone.page("/dashboard");
  assert.doesNotMatch(today, /57\dh/);
  assert.match(today, />0<span[^>]*> \/ 0 workouts/, "it isn't one of this week's");
});

test("decision C: the last set's time isn't saved as the end once that set was deleted on another device", async () => {
  const u = await newUser("lastgone");
  const startedAt = ago(5 * DAY), first = new Date(startedAt.getTime() + 20 * 60_000), last = new Date(startedAt.getTime() + HOUR);
  const s = await openWorkout(u, startedAt, [first, last]);
  const gone = (await row(s.id)).exercises.flatMap((e) => e.sets.map((x) => ({ ...x, se: e.id }))).find((x) => x.createdAt.getTime() === last.getTime());
  assert.equal((await u.tablet.del(`/api/sessions/${s.id}/exercises/${gone.se}/sets/${gone.id}`)).status, 200);
  const original = await row(s.id);
  const asked = await finish(u.phone, s.id, { endedAt: last.toISOString(), endIsLastSet: true });
  assert.deepEqual([asked.status, asked.body.details.needsEnd, asked.body.details.lastSetEnd], [409, true, first.toISOString()]);
  assert.deepEqual(await row(s.id), original, "the refusal changed nothing");
  assert.equal((await finish(u.phone, s.id, { endedAt: first.toISOString(), endIsLastSet: true })).status, 200);
  assert.equal((await row(s.id)).endedAt.getTime(), first.getTime());
});

test("\"I don't know\" saves it with no duration, counted and shown as not recorded", async () => {
  const u = await newUser("unknown");
  const startedAt = ago(13 * HOUR);
  const s = await openWorkout(u, startedAt, [ago(12.5 * HOUR)]);
  assert.equal((await finish(u.phone, s.id)).status, 409);
  assert.equal((await finish(u.phone, s.id, { endedAt: null })).status, 200);
  const saved = await row(s.id);
  assert.deepEqual([saved.status, saved.endedAt, saved.startedAt.getTime()], ["COMPLETED", null, startedAt.getTime()]);
  assert.match(await u.phone.page(`/workouts/history/${s.id}`), /Not recorded/);
  assert.match(await u.phone.page("/workouts/history"), /no duration/);
});

test("forgotten overnight, and resumed weeks later with a new set: both are asked about", async () => {
  const u = await newUser("forgot");
  const overnight = await openWorkout(u, ago(9 * HOUR), [ago(8 * HOUR)]);
  assert.equal((await finish(u.phone, overnight.id)).status, 409);
  assert.equal((await u.phone.del(`/api/sessions/${overnight.id}`)).status, 200, "discarding needs no end");
  const resumed = await openWorkout(u, ago(20 * DAY), [ago(20 * DAY - HOUR)]);
  const se = await prisma.sessionExercise.findFirstOrThrow({ where: { sessionId: resumed.id } });
  assert.equal((await u.phone.post(`/api/sessions/${resumed.id}/exercises/${se.id}/sets`, { reps: 6, weightKg: 60 })).status, 200, "it can be resumed");
  const asked = await finish(u.phone, resumed.id);
  assert.equal(asked.status, 409);
  assert.equal(asked.body.details.lastSetEnd, null, "a set logged today isn't offered as the end of a workout from 20 days ago");
});

test("finishing again, or from two devices at once, saves once and changes nothing after", async () => {
  const u = await newUser("repeat");
  const startedAt = ago(10 * DAY), end = new Date(startedAt.getTime() + HOUR), later = new Date(startedAt.getTime() + 2 * HOUR);
  const s = await openWorkout(u, startedAt, [end]);
  const both = await Promise.all(Array.from({ length: 6 }, (_, i) => finish(i % 2 ? u.phone : u.tablet, s.id, { endedAt: end.toISOString() })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409]);
  const saved = await row(s.id);
  for (const more of [{}, { endedAt: later.toISOString() }, { endedAt: null }]) {
    const r = await finish(u.phone, s.id, more);
    assert.deepEqual([r.status, r.body.details], [409, { finished: true }], "so the app opens its report");
  }
  assert.deepEqual(await row(s.id), saved);
});

test("time zones: an old workout counts on the local day and in the local program period it started in", async () => {
  // 03:30 UTC on Sunday Nov 1 is Saturday evening, Oct 31, in Los Angeles, and Sunday in UTC.
  const startedAt = new Date("2026-11-01T03:30:00Z"), end = new Date("2026-11-01T04:30:00Z");
  for (const [zone, day, inPeriod] of [["America/Los_Angeles", "Saturday, October 31, 2026", 1], ["UTC", "Sunday, November 1, 2026", 0]]) {
    const u = await newUser("zone", zone);
    const s = await openWorkout(u, startedAt, [end]);
    // A period that ended on Oct 31, finished long before this workout was.
    const period = await prisma.programRun.create({ data: { userId: u.user.id, programName: "Block", startDate: new Date("2026-10-04"), endDate: new Date("2026-10-31"), originalEndDate: new Date("2026-10-31"), status: "COMPLETED", finishedAt: new Date("2026-11-02T12:00:00Z"), plan: [{ templateId: u.plan.id, name: "Pull", weekdays: [5] }] } });
    const done = async () => Number(/data-testid="ov-workouts">(\d+)/.exec(await u.phone.page(`/workouts/programs/reports/${period.id}`))[1]);
    assert.equal(await done(), 0, "not while it's open");
    assert.equal((await finish(u.phone, s.id, { endedAt: end.toISOString() })).status, 200);
    assert.equal(await done(), inPeriod, `${zone}: in the period by its local start`);
    const report = await u.phone.page(`/workouts/history/${s.id}`);
    assert.ok(report.includes(day), `${zone}: shown on ${day}`);
    assert.match(report, /1h 0m/);
  }
});

test("records keep their order: an old workout finished late is compared as of its own day", async () => {
  const u = await newUser("records");
  const old = await openWorkout(u, ago(20 * DAY), [ago(20 * DAY - HOUR)]); // 50 kg
  const recent = await openWorkout(u, ago(5 * DAY), [ago(5 * DAY - HOUR), ago(5 * DAY - HOUR)], { status: "COMPLETED", endedAt: ago(5 * DAY - HOUR) }); // up to 51 kg
  const before = await row(recent.id);
  assert.equal((await finish(u.phone, old.id, { endedAt: ago(20 * DAY - HOUR).toISOString() })).status, 200);
  assert.deepEqual(await row(recent.id), before, "the other workout isn't touched");
  const previous = await u.phone.page(`/workouts/history/${recent.id}`);
  assert.match(previous, /vs /, "the recent workout is now compared with the earlier one");
  assert.doesNotMatch(await u.phone.page(`/workouts/history/${old.id}`), /· vs /, "and the earlier one with nothing after it");
});
