// E2E-1218-3: read-only inventory of the synthetic shared-catalogue foods earlier test runs left behind, and a dry run
// of removing them. It never writes: every query runs in one READ ONLY transaction, and nothing is deleted here.
//   node --env-file=.env.test scripts/catalogue-residue-report.cjs --confirm=fitdb_test --out=<report.md> [--json=<rows.json>]
// A row is a candidate only if it matches a leaking suite's exact signature (see scripts/lib/catalogue-cleanup.cjs),
// has no owner, and nobody has logged it. e2e-barcode's fixed stand-in product is listed, never a candidate.
"use strict";
const fs = require("node:fs");
const { databaseUrlProblem, environmentProblems, readDatabaseIdentity } = require("./lib/test-target-guard.cjs");
const { TEST_DB_MARKER_PREFIX } = require("./lib/test-db-guard.cjs");
const { FIXED_BARCODE_FIXTURE } = require("./lib/catalogue-cleanup.cjs");
const { PERMANENT_EMAILS } = require("./lib/permanent-accounts.cjs");

const TARGET = "fitdb_test";
const refuse = (message) => { console.error(`REFUSED: ${message}`); process.exit(4); };
const args = process.argv.slice(2);
const arg = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const OUT = arg("out");
const JSON_OUT = arg("json");
if (arg("confirm") !== TARGET) refuse(`use exactly --confirm=${TARGET}.`);
if (!OUT) refuse("use --out=<report.md> [--json=<rows.json>]");
const DB = process.env.DATABASE_URL;
const problems = [databaseUrlProblem(DB), ...environmentProblems(process.env)].filter(Boolean);
if (problems.length) refuse(problems.map((p) => p.message).join(" | "));
const dbName = decodeURIComponent(new URL(DB).pathname.slice(1));
if (dbName !== TARGET) refuse(`DATABASE_URL must name ${TARGET} exactly.`);
if (process.env.NODE_ENV === "production") refuse("NODE_ENV is production.");
const { PrismaClient } = require("@prisma/client");

/** Which leaking suite made a row, by its exact shape; null if it isn't one of theirs. */
function suiteOf(f) {
  if (f.userId !== null) return null;
  const acct = /^acct-shared-(\d{13})$/.exec(f.sourceId);
  if (f.source === "USDA" && acct && f.name === `Shared food ${acct[1]}` && f.barcode === null) return "account-data";
  if (f.source === "OPEN_FOOD_FACTS" && /^77\d{11}$/.test(f.barcode ?? "") && f.sourceId === f.barcode && f.name === `Generated ${f.barcode}`) {
    return f.barcode === FIXED_BARCODE_FIXTURE ? "e2e-barcode fixture" : "provider-malformed";
  }
  return null;
}

(async () => {
  const own = await readDatabaseIdentity(DB, TARGET);
  if (own.marker !== TEST_DB_MARKER_PREFIX + TARGET) refuse("the database doesn't carry its test marker.");
  const prisma = new PrismaClient({ datasources: { db: { url: DB } }, errorFormat: "minimal" });
  try {
    const r = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const near = await tx.food.findMany({
        where: { userId: null, OR: [{ sourceId: { startsWith: "acct-shared-" } }, { name: { startsWith: "Shared food " } }, { name: { startsWith: "Generated " } }, { barcode: { startsWith: "77" } }] },
        select: { id: true, userId: true, source: true, sourceId: true, barcode: true, name: true, createdAt: true, servings: { select: { id: true, label: true, amount: true }, orderBy: { position: "asc" } }, _count: { select: { entries: true } } },
        orderBy: { createdAt: "asc" },
      });
      const rows = near.map((f) => ({ ...f, suite: suiteOf(f) }));
      const ids = rows.map((f) => f.id);
      const permanent = await tx.user.findMany({ where: { email: { in: PERMANENT_EMAILS } }, select: { id: true } });
      const counts = {
        food: await tx.food.count(),
        foodServing: await tx.foodServing.count(),
        sharedFood: await tx.food.count({ where: { userId: null } }),
        sharedServing: await tx.foodServing.count({ where: { food: { userId: null } } }),
        foodEntry: await tx.foodEntry.count(),
        users: await tx.user.count(),
      };
      const refs = {
        entriesOnThese: await tx.foodEntry.count({ where: { foodId: { in: ids } } }),
        permanentEntriesOnThese: await tx.foodEntry.count({ where: { foodId: { in: ids }, userId: { in: permanent.map((u) => u.id) } } }),
        // FoodEntry keeps a snapshot; an entry with the same name but no link would be one these rows once fed.
        unlinkedEntriesWithTheseNames: await tx.foodEntry.count({ where: { foodId: null, foodName: { in: [...new Set(rows.map((f) => f.name))] } } }),
      };
      const fks = await tx.$queryRawUnsafe(`SELECT tc.table_name AS "table", kcu.column_name AS "column", rc.delete_rule AS "onDelete"
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
        JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND ccu.table_name IN ('Food', 'FoodServing') ORDER BY 1`);
      return { rows, counts, refs, fks, permanentFound: permanent.length };
    }, { timeout: 60_000 });

    const candidates = r.rows.filter((f) => (f.suite === "account-data" || f.suite === "provider-malformed") && f._count.entries === 0);
    const notCandidates = r.rows.filter((f) => !candidates.includes(f));
    const cServ = candidates.reduce((n, f) => n + f.servings.length, 0);
    const bySuite = (s) => candidates.filter((f) => f.suite === s);
    const after = { food: r.counts.food - candidates.length, foodServing: r.counts.foodServing - cServ, sharedFood: r.counts.sharedFood - candidates.length, sharedServing: r.counts.sharedServing - cServ };
    const day = (d) => d.toISOString().slice(0, 10);
    const span = (list) => (list.length ? `${day(list[0].createdAt)} to ${day(list.at(-1).createdAt)}` : "none");

    const md = [];
    md.push("# E2E-1218-3: synthetic shared-catalogue foods, inventory and cleanup dry run", "");
    md.push(`Generated ${new Date().toISOString()} on \`${dbName}\` by \`scripts/catalogue-residue-report.cjs\`, in one READ ONLY transaction. Nothing was deleted. Removing these rows needs the owner's separate approval.`, "");
    md.push("## Summary", "");
    md.push("| | Rows | Servings | Logged (FoodEntry) | Created |", "|---|---|---|---|---|");
    for (const s of ["account-data", "provider-malformed"]) md.push(`| Candidates from \`${s}\` | ${bySuite(s).length} | ${bySuite(s).reduce((n, f) => n + f.servings.length, 0)} | ${bySuite(s).reduce((n, f) => n + f._count.entries, 0)} | ${span(bySuite(s))} |`);
    md.push(`| **All candidates** | **${candidates.length}** | **${cServ}** | **0** | ${span(candidates)} |`);
    for (const f of notCandidates) md.push(`| Not a candidate: ${f.suite ?? "no suite signature"} (\`${f.barcode ?? f.sourceId}\`) | 1 | ${f.servings.length} | ${f._count.entries} | ${day(f.createdAt)} |`);
    md.push("", `Rows found near the signatures: ${r.rows.length}. The earlier count of 109 is these candidates plus e2e-barcode's fixed stand-in product, which every e2e-barcode run reuses (it isn't a leak, and the stand-in recreates it if it's ever removed).`, "");
    md.push("## Expected row counts", "", "| Table | Now | After removing the candidates | Change |", "|---|---|---|---|");
    md.push(`| Food (all) | ${r.counts.food} | ${after.food} | -${candidates.length} |`);
    md.push(`| FoodServing (all) | ${r.counts.foodServing} | ${after.foodServing} | -${cServ} (ON DELETE CASCADE) |`);
    md.push(`| Food, shared (no owner) | ${r.counts.sharedFood} | ${after.sharedFood} | -${candidates.length} |`);
    md.push(`| FoodServing on shared foods | ${r.counts.sharedServing} | ${after.sharedServing} | -${cServ} |`);
    md.push(`| FoodEntry | ${r.counts.foodEntry} | ${r.counts.foodEntry} | 0 (none points at a candidate) |`);
    md.push(`| User | ${r.counts.users} | ${r.counts.users} | 0 |`, "");
    md.push("## References and dependencies", "");
    md.push("Foreign keys into Food and FoodServing:", "");
    for (const k of r.fks) md.push(`- \`${k.table}.${k.column}\`: ON DELETE ${k.onDelete}`);
    md.push("", `- FoodEntry rows pointing at any row found: ${r.refs.entriesOnThese}; of them, the permanent accounts' (${r.permanentFound} found): ${r.refs.permanentEntriesOnThese}.`);
    md.push(`- Unlinked FoodEntry snapshots carrying one of these names: ${r.refs.unlinkedEntriesWithTheseNames}.`);
    md.push("- No other table refers to a food: the only JSON column (`ProgramRun.plan`) holds workout templates. In code, only the two suites, e2e-barcode's fixed code and the stand-in provider name these rows; typed food search returns none of them.", "");
    md.push("## Every candidate", "", "| # | Suite | Food id | sourceId | Barcode | Name | Created (UTC) | Serving id (label) |", "|---|---|---|---|---|---|---|---|");
    candidates.forEach((f, i) => md.push(`| ${i + 1} | ${f.suite} | \`${f.id}\` | \`${f.sourceId}\` | ${f.barcode ? `\`${f.barcode}\`` : ""} | ${f.name} | ${f.createdAt.toISOString().replace(".000Z", "Z")} | ${f.servings.map((s) => `\`${s.id}\` (${s.label})`).join(", ")} |`));
    md.push("", "## Proposed removal, for approval only (not run)", "");
    md.push("Inside one transaction, the exact ids above, refused unless the counts match this report:", "", "```sql",
      "BEGIN;",
      `-- expect ${candidates.length} rows; FoodServing follows by ON DELETE CASCADE (expect ${cServ}); no FoodEntry points at them`,
      `DELETE FROM "Food" WHERE "userId" IS NULL AND id IN (<the ${candidates.length} ids above>);`,
      "-- check: Food, FoodServing and FoodEntry counts equal the 'After' column; otherwise ROLLBACK",
      "COMMIT;", "```", "");
    fs.writeFileSync(OUT, md.join("\n"));
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ generatedAt: new Date().toISOString(), db: dbName, counts: r.counts, after, refs: r.refs, candidates: candidates.map(({ _count, userId, ...f }) => ({ ...f, entries: _count.entries })), notCandidates: notCandidates.map(({ _count, userId, ...f }) => ({ ...f, entries: _count.entries })) }, null, 2));
    console.log(`candidates ${candidates.length} (servings ${cServ}); not candidates ${notCandidates.length}; Food ${r.counts.food} -> ${after.food}; FoodServing ${r.counts.foodServing} -> ${after.foodServing}; entries on them ${r.refs.entriesOnThese}`);
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => { console.error(String(e.message).replace(/postgres(ql)?:\/\/\S+/g, "<url>").slice(0, 400)); process.exit(1); });
