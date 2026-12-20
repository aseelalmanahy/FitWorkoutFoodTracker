// E2E-1218-3: shared-catalogue foods a test run made itself, and how to remove exactly those.
//
// A food with no owner (userId null) is shared: every account can find and log it. Two suites add one each run, and
// before this they never removed it: account-data makes "Shared food <run>" itself, and provider-malformed has the app
// cache a generated Open Food Facts product for a barcode made from the run's time. Account cleanup can't reach them,
// because they belong to nobody.
//
// Removal is always narrow: no owner, matching the suite's own signature, and (from the runner) made since the suite
// started. A food that someone outside the run has logged is kept and reported, never removed. Deleting a food removes
// its servings (FoodServing, ON DELETE CASCADE); a FoodEntry that pointed at it keeps its own snapshot and loses only the
// link (ON DELETE SET NULL).
"use strict";

/** e2e-barcode's stand-in product: one fixed code, reused by every run, so not a leak. Never removed from here. */
const FIXED_BARCODE_FIXTURE = "7700000000019";

/** What each suite's own shared foods look like. Used by the suites themselves and by the runner's backstop. */
const SIGNATURES = {
  "account-data": { source: "USDA", sourceId: { startsWith: "acct-shared-" }, name: { startsWith: "Shared food " } },
  "provider-malformed": { source: "OPEN_FOOD_FACTS", barcode: { startsWith: "77", not: FIXED_BARCODE_FIXTURE }, name: { startsWith: "Generated " } },
};

/**
 * Removes the unowned foods matching `where`, except any logged by someone `isRunUser` doesn't accept.
 * Returns { removed: ids, kept: ids }.
 */
async function removeRunFoods(db, { where, isRunUser }) {
  const foods = await db.food.findMany({
    where: { AND: [where, { userId: null }] },
    select: { id: true, entries: { select: { user: { select: { email: true } } } } },
  });
  const kept = foods.filter((f) => f.entries.some((e) => !isRunUser(e.user.email))).map((f) => f.id);
  const removed = foods.map((f) => f.id).filter((id) => !kept.includes(id));
  if (removed.length) await db.food.deleteMany({ where: { id: { in: removed }, userId: null } });
  return { removed, kept };
}

/** Shared foods and their servings, counted. */
async function sharedCatalogueCounts(db) {
  const [foods, servings] = await Promise.all([db.food.count({ where: { userId: null } }), db.foodServing.count({ where: { food: { userId: null } } })]);
  return { foods, servings };
}

module.exports = { FIXED_BARCODE_FIXTURE, SIGNATURES, removeRunFoods, sharedCatalogueCounts };
