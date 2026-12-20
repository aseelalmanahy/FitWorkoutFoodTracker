// QA17-9 (MIG-TARGET): fills SessionExercise.targetSets for workouts started before it was recorded, where, and only
// where, the original number is certain: the row is still linked to the plan entry it was started from. Saving a plan
// replaces its entries and deleting one removes them, each clearing that link, and no code changes an entry's number of
// sets, so a linked entry still has the number it had. Every other row stays null: its number can't be known.
//   node --env-file=.env.test scripts/backfill-target-sets.cjs                       counts only, in a read-only transaction
//   node --env-file=.env.test scripts/backfill-target-sets.cjs --apply --owner-authorized=fitdb_test
// fitdb_test only. Running it again fills only rows made since by code that doesn't record the number. Prints no
// address, credential, or workout content.
"use strict";
const { PrismaClient } = require("@prisma/client");
const { databaseUrlProblem, environmentProblems, readDatabaseIdentity } = require("./lib/test-target-guard.cjs");
const { TEST_DB_MARKER_PREFIX } = require("./lib/test-db-guard.cjs");

const TARGET = "fitdb_test";
const refuse = (m) => { console.error(`REFUSED (nothing was changed): ${m}`); process.exit(4); };
const args = process.argv.slice(2);
const apply = args.includes("--apply");
if (args.some((a) => !["--apply", `--owner-authorized=${TARGET}`].includes(a))) refuse(`use no option, or --apply --owner-authorized=${TARGET}.`);
if (apply && !args.includes(`--owner-authorized=${TARGET}`)) refuse("applying needs the owner's authorization.");
const DB = process.env.DATABASE_URL;
const problems = [databaseUrlProblem(DB), ...environmentProblems(process.env)].filter(Boolean);
if (problems.length) refuse(problems.map((p) => p.message).join(" | "));
if (decodeURIComponent(new URL(DB).pathname.slice(1)) !== TARGET) refuse(`DATABASE_URL must name ${TARGET}.`);

const COUNTS = `SELECT s.status::text AS status, count(*)::int AS "rows", count(se."targetSets")::int AS recorded,
    (count(*) FILTER (WHERE se."targetSets" IS NULL AND se."templateExerciseId" IS NOT NULL))::int AS certain,
    (count(*) FILTER (WHERE se."targetSets" IS NULL AND se."templateExerciseId" IS NULL))::int AS unknown
  FROM "SessionExercise" se JOIN "WorkoutSession" s ON s.id = se."sessionId" GROUP BY 1 ORDER BY 1`;

(async () => {
  const id = await readDatabaseIdentity(DB, TARGET);
  if (id.marker !== `${TEST_DB_MARKER_PREFIX}${TARGET}`) refuse(`${TARGET} doesn't carry its own test-database marker.`);
  const db = new PrismaClient({ datasources: { db: { url: DB } }, errorFormat: "minimal" });
  try {
    await db.$transaction(async (tx) => {
      if (!apply) await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      console.log("before", JSON.stringify(await tx.$queryRawUnsafe(COUNTS)));
      if (!apply) return console.log("Nothing was changed (no --apply).");
      const n = await tx.$executeRawUnsafe(`UPDATE "SessionExercise" se SET "targetSets" = te."targetSets" FROM "TemplateExercise" te WHERE te.id = se."templateExerciseId" AND se."targetSets" IS NULL`);
      console.log(`filled ${n}`);
      console.log("after ", JSON.stringify(await tx.$queryRawUnsafe(COUNTS)));
    }, { maxWait: 10_000, timeout: 60_000 });
  } finally { await db.$disconnect(); }
})().catch((e) => { console.error(`STOPPED (rolled back): ${String(e.message).replace(/postgres(ql)?:\/\/\S+/g, "<url>").slice(0, 300)}`); process.exit(1); });
