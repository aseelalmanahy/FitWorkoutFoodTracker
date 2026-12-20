// Owner decision 2026-11-16, and CR-0036: fitdb_test holds exactly two permanent accounts. The earlier demo account is
// retired. Nothing makes a third: scripts only check that these are there, and never create, change or remove them.
"use strict";

const PERMANENT_EMAILS = Object.freeze(["me@fit.test", "wife@fit.test"]);

/** Reads each permanent account's counts through `query(sql, ...values)`, a read. Throws if one isn't there. */
async function readPermanentAccounts(query) {
  const found = [];
  for (const email of PERMANENT_EMAILS) {
    const [row] = await query(`SELECT (SELECT count(*)::int FROM "WorkoutTemplate" WHERE "userId" = u.id) AS plans, (SELECT count(*)::int FROM "WorkoutSession" WHERE "userId" = u.id) AS workouts, (SELECT count(*)::int FROM "FoodEntry" WHERE "userId" = u.id) AS foods FROM "User" u WHERE u.email = $1`, email);
    found.push({ email, row: row ?? null });
  }
  const missing = found.filter((f) => !f.row).map((f) => f.email);
  if (missing.length) throw new Error(`the permanent account${missing.length > 1 ? "s" : ""} ${missing.join(" and ")} ${missing.length > 1 ? "aren't" : "isn't"} in this database. This never creates accounts`);
  return found.map((f) => ({ email: f.email, ...f.row }));
}

module.exports = { PERMANENT_EMAILS, readPermanentAccounts };
