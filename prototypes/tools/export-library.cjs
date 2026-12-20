// READ-ONLY. Writes the shared built-in exercises (real IDs and names; no account data) for the body-map prototype.
//   node --env-file=.env.test prototypes/tools/export-library.cjs
"use strict";
const path = require("node:path"), fs = require("node:fs");
const DB = process.env.DATABASE_URL;
if (!DB || new URL(DB).pathname !== "/fitdb_test") { console.error("REFUSED: fitdb_test only"); process.exit(4); }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
prisma.exercise.findMany({ where: { userId: null }, select: { id: true, name: true, primaryMuscle: true, equipment: true }, orderBy: { name: "asc" } })
  .then((rows) => { fs.writeFileSync(path.join(__dirname, "..", "body-map", "library.json"), "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n"); console.log(rows.length, "built-in exercises"); })
  .finally(() => prisma.$disconnect());
