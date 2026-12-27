// BH-O1: writes an approval list that lets the guarded migrate step run ALL 14 migrations on a DISPOSABLE database.
//   node scripts/rehearsal-approvals.cjs --authorization=BH-O1 --out=<file outside the repository>
// It needs the owner's scoped authorization (BH-O1), which this flag only records. The six pending migrations are added
// only if each file still has the hash that was reviewed (docs/release/MIGRATION_APPROVAL_PACKAGE.md). The repository's
// own prisma/approved-migrations.json, the permanent registry, is read and never written: production still refuses.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { sha256 } = require("./lib/approved-migrations.cjs");

const ROOT = path.join(__dirname, "..");
const REVIEWED = {
  "20261108120000_feedback": "23a3268b9948508ef54fb73022815355323cd4db7eaea963f6b7dbe9699f4b5b",
  "20261109120000_multi_gym": "16e04fa8c38bcf3457ea1bfdb9ce66b0e23d1dd2aebae2b2e0738d9a572bbc5d",
  "20261110120000_workout_programs": "a60c205f9d86e66f2960388795b651d9e629923ccaf6d3f48e75540e15ec25ea",
  "20261111120000_active_program": "047ef513a357233fa3d89c3dccb0bfd10411afac55cb433bb5016a55cd89bf8b",
  "20261115120000_program_runs": "a20af4724c65d7554b6b566e9094aab1846db040ed7cfc8a80035524219ec1c0",
  "20261217120000_session_target_sets": "d6538f57466bcc8f98dba0ec399eac57f0601f90b488edf38b826db535448e78",
};

function disposableApprovals(root = ROOT) {
  const list = JSON.parse(fs.readFileSync(path.join(root, "prisma", "approved-migrations.json"), "utf8"));
  for (const [name, hash] of Object.entries(REVIEWED)) {
    const got = sha256(path.join(root, "prisma", "migrations", name, "migration.sql"));
    if (got !== hash) throw new Error(`${name}: its hash ${got} isn't the reviewed one`);
    if (!list.approved.includes(name)) list.approved.push(name);
    list.sha256[name] = hash;
  }
  list.note = "DISPOSABLE REHEARSAL ONLY (BH-O1). Not committed; not a production approval.";
  return list;
}

if (require.main === module) {
  const refuse = (m) => { console.error(`REFUSED (nothing was written): ${m}`); process.exit(4); };
  const args = process.argv.slice(2);
  const out = args.find((a) => a.startsWith("--out="))?.slice(6);
  if (!args.includes("--authorization=BH-O1") || !out || args.length !== 2) refuse("use --authorization=BH-O1 (the owner's scoped authorization) and --out=<file>.");
  const inside = path.relative(ROOT, path.resolve(out));
  if (!inside.startsWith("..") && !path.isAbsolute(inside)) refuse("--out must be outside the repository, so it can't be committed or built into a release.");
  let list;
  try { list = disposableApprovals(); } catch (e) { refuse(e.message); }
  fs.writeFileSync(out, JSON.stringify(list, null, 2));
  console.log(`disposable approvals written for ${Object.keys(REVIEWED).length} migrations`);
}
module.exports = { disposableApprovals, REVIEWED };
