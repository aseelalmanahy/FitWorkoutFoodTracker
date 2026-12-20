// E2E-1218-3: what the shared-catalogue cleanup may remove, without a database.
//   node --test scripts/catalogue-cleanup.test.cjs
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SIGNATURES, FIXED_BARCODE_FIXTURE, removeRunFoods } = require("./lib/catalogue-cleanup.cjs");

/** A stand-in for Prisma's food model: findMany honours the filters the cleanup uses, deleteMany records what it got. */
function fakeDb(foods) {
  const deleted = [];
  const str = (v, f) => {
    if (f === undefined) return true;
    if (typeof f === "string") return v === f;
    if (f.in && !f.in.includes(v)) return false;
    if (f.startsWith && !(v ?? "").startsWith(f.startsWith)) return false;
    if (f.not !== undefined && v === f.not) return false;
    return true;
  };
  const match = (food, w) => {
    if (w.AND) return w.AND.every((x) => match(food, x));
    if ("userId" in w && food.userId !== w.userId) return false;
    if (w.createdAt?.gte && food.createdAt < w.createdAt.gte) return false;
    if (w.id !== undefined && !str(food.id, w.id)) return false;
    return ["source", "sourceId", "barcode", "name"].every((k) => str(food[k], w[k]));
  };
  return {
    deleted,
    food: {
      findMany: async ({ where }) => foods.filter((f) => match(f, where)).map((f) => ({ id: f.id, entries: f.entries.map((email) => ({ user: { email } })) })),
      deleteMany: async ({ where }) => { const ids = foods.filter((f) => where.id.in.includes(f.id) && f.userId === where.userId).map((f) => f.id); deleted.push(...ids); return { count: ids.length }; },
    },
  };
}
const food = (over) => ({ userId: null, entries: [], createdAt: new Date("2026-12-18T12:00:00Z"), barcode: null, ...over });
const RUN = "1797618798770";
const runUser = (email) => email.endsWith(`x${RUN}@test.dev`);

test("account-data: removes only this run's shared food", async () => {
  const db = fakeDb([
    food({ id: "mine", source: "USDA", sourceId: `acct-shared-${RUN}`, name: `Shared food ${RUN}`, entries: [`acctadd1x${RUN}@test.dev`] }),
    food({ id: "older-run", source: "USDA", sourceId: "acct-shared-1797000000000", name: "Shared food 1797000000000" }),
    food({ id: "real-usda", source: "USDA", sourceId: "171077", name: "Chicken, broilers or fryers, breast" }),
    food({ id: "custom", userId: "u1", source: "USDA", sourceId: `acct-shared-${RUN}-x`, name: `Shared food ${RUN}` }),
  ]);
  const r = await removeRunFoods(db, { where: { ...SIGNATURES["account-data"], id: "mine", sourceId: `acct-shared-${RUN}` }, isRunUser: runUser });
  assert.deepEqual(r, { removed: ["mine"], kept: [] });
  assert.deepEqual(db.deleted, ["mine"], "an older run's row, a real food and an owned food are never touched");
});

test("a food logged by anyone outside the run is kept, never removed", async () => {
  const db = fakeDb([food({ id: "mine", source: "USDA", sourceId: `acct-shared-${RUN}`, name: `Shared food ${RUN}`, entries: ["me@fit.test"] })]);
  const r = await removeRunFoods(db, { where: { ...SIGNATURES["account-data"], id: "mine" }, isRunUser: runUser });
  assert.deepEqual(r, { removed: [], kept: ["mine"] });
  assert.deepEqual(db.deleted, []);
});

test("provider-malformed: the run's generated products only; real products and e2e-barcode's fixture stay", async () => {
  const db = fakeDb([
    food({ id: "ok", source: "OPEN_FOOD_FACTS", barcode: "7776185454619", name: "Generated 7776185454619" }),
    food({ id: "fixture", source: "OPEN_FOOD_FACTS", barcode: FIXED_BARCODE_FIXTURE, name: `Generated ${FIXED_BARCODE_FIXTURE}` }),
    food({ id: "nutella", source: "OPEN_FOOD_FACTS", barcode: "3017624010961", name: "Nutella" }),
    food({ id: "other-77", source: "OPEN_FOOD_FACTS", barcode: "7790000000001", name: "Real product from Argentina" }),
  ]);
  const r = await removeRunFoods(db, { where: { ...SIGNATURES["provider-malformed"], barcode: { in: ["7776185454619", "7776185454626"] } }, isRunUser: () => true });
  assert.deepEqual(db.deleted, ["ok"]);
  assert.deepEqual(r.removed, ["ok"]);
});

test("the runner's backstop: signature plus made since the suite started, so older rows are never touched", async () => {
  const since = new Date("2026-12-18T18:00:00Z");
  const db = fakeDb([
    food({ id: "this-run", source: "OPEN_FOOD_FACTS", barcode: "7776185454619", name: "Generated 7776185454619", createdAt: new Date("2026-12-18T18:29:37Z") }),
    food({ id: "historical", source: "OPEN_FOOD_FACTS", barcode: "7762000000006", name: "Generated 7762000000006", createdAt: new Date("2026-11-04T20:40:19Z") }),
    food({ id: "fixture-now", source: "OPEN_FOOD_FACTS", barcode: FIXED_BARCODE_FIXTURE, name: `Generated ${FIXED_BARCODE_FIXTURE}`, createdAt: new Date("2026-12-18T18:30:00Z") }),
  ]);
  await removeRunFoods(db, { where: { ...SIGNATURES["provider-malformed"], createdAt: { gte: since } }, isRunUser: () => true });
  assert.deepEqual(db.deleted, ["this-run"]);
});
