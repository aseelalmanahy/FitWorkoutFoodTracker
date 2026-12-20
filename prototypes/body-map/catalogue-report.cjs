// Writes docs/phase2/EXERCISE_CATALOGUE.md from the two data files, so the tables can't drift from the data. Checks them first.
//   node prototypes/body-map/catalogue-report.cjs
"use strict";
const fs = require("node:fs"), path = require("node:path"), esbuild = require("esbuild");
const root = path.join(__dirname, "..", "..");
const load = (f) => { const m = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: [path.join(root, f)], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(m, m.exports, require); return m.exports; };
const { MUSCLES } = load("src/lib/muscles.ts"), { PATTERNS, BUILT_IN_PATTERNS } = load("src/lib/movement-patterns.ts"), { EQUIPMENT_LABELS, MUSCLE_LABELS } = load("src/lib/labels.ts");
const library = require("./library.json"), { EXERCISE_TARGETS: targets } = load("src/lib/exercise-targets.ts"), proposed = require("./proposed-exercises.json");
const fail = (c, m) => { if (c) throw new Error(m); };
const names = new Set(library.map((e) => e.name));
fail(names.size !== library.length || library.length !== Object.keys(targets).length || library.some((e) => !targets[e.name]), "the mapping and the library differ");
const valid = (t) => { const [m, e] = t.split(":"); return m in MUSCLES && (!e || MUSCLES[m].emphases?.includes(e)); };
for (const [n, t] of [...Object.entries(targets), ...proposed.map((p) => [p.name, p.targets])]) { fail(!t.primary.length, `${n}: no primary`); for (const x of [...t.primary, ...t.secondary]) fail(!valid(x), `${n}: ${x}`); fail(t.primary.some((x) => t.secondary.some((y) => y.split(":")[0] === x.split(":")[0])), `${n}: the same muscle twice`); }
const all = new Set([...names, ...proposed.map((p) => p.name)]), seen = new Set([...names].map((n) => n.toLowerCase()));
for (const p of proposed) { for (const n of [p.name, ...p.aliases]) { fail(seen.has(n.toLowerCase()), `duplicate: ${n}`); seen.add(n.toLowerCase()); } for (const a of p.alternatives) fail(!all.has(a), `${p.name}: no ${a}`); fail(!p.sources.length || !p.instructions.length || !p.mistakes.length || !p.safety.length, `${p.name}: incomplete`); }

const label = (t) => { const [m, e] = t.split(":"); return MUSCLES[m].label + (e ? ` (${e})` : ""); };
const add = proposed.filter((p) => p.decision === "add"), ask = proposed.filter((p) => p.decision !== "add");
const has = (t, key) => t.some((x) => x === key || x.split(":")[0] === key);
const n = (list, rel, key) => list.filter((x) => has(x[rel], key)).length;
const built = library.map((e) => targets[e.name]), addT = add.map((p) => p.targets);
const keys = Object.entries(MUSCLES).flatMap(([id, m]) => [[id, m.label], ...(m.emphases ?? []).map((e) => [`${id}:${e}`, `\u2003${m.label}, ${e} emphasis`])]);
const judge = (b, a, s) => (b >= 3 ? "Covered" : b > 0 ? (a ? "Thin now; improved" : "Thin") : a ? "Missing now; filled" : s ? "Only as a secondary muscle" : "Missing");
const rows = keys.map(([k, l]) => { const b = n(built, "primary", k), bs = n(built, "secondary", k), a = n(addT, "primary", k), as = n(addT, "secondary", k); return `| ${l} | ${b} | ${bs} | ${a} | ${as} | ${judge(b, a, bs)} |`; });
const pat = (p) => (p === null ? "None" : p in PATTERNS ? PATTERNS[p] : `${p.replace("new:", "").replaceAll("_", " ")} (new)`);
const count = (f) => Object.entries(library.reduce((o, e) => ({ ...o, [f(e)]: (o[f(e)] ?? 0) + 1 }), {})).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(", ");
const entry = (p) => `#### ${p.name}\n\n- **Aliases:** ${p.aliases.join(", ") || "none"}\n- **Mainly works:** ${p.targets.primary.map(label).join(", ")}. **Also works:** ${p.targets.secondary.map(label).join(", ") || "nothing listed"}\n- **Equipment:** ${EQUIPMENT_LABELS[p.equipment]}${p.equipmentDetail ? `, needs ${p.equipmentDetail}` : ""}. **Pattern:** ${pat(p.pattern)}. **Level:** ${p.difficulty}. **Group in the app:** ${MUSCLE_LABELS[p.group]}. **Measured in:** ${p.measure}\n- **Already in the library:** no\n- **Why:** ${p.reason}\n- **How (draft):** ${p.instructions.join(" ")}\n- **Common mistakes (draft):** ${p.mistakes.join("; ")}. **Care (draft):** ${p.safety.join(" ")}\n- **Alternatives:** ${p.alternatives.map((a) => a + (names.has(a) ? "" : " (proposed)")).join(", ") || "none"}\n- **Sources:** ${p.sources.map((s) => `[${s.title}](${s.url})`).join("; ")}\n`;
/** Equipment a gym's list can't confirm, as EQUIPMENT_DETAIL does for the built-ins. */
const NEEDS = { "Back Extension": "a back extension bench", "Hanging Knee Raise": "a pull-up bar", "Prone Dumbbell Y Raise": "an incline bench", "Chest-Supported Dumbbell Row": "an incline bench" };
const PAT = { "Push-Up Plus": "None yet: nothing else on this list trains it", "Back Extension": "None yet: nothing else on this list trains it", "Tibialis Raise": "None yet: nothing else on this list trains it", "Cable Hip Adduction": "hip adduction (new), with Machine Hip Adduction moved into it", "Cable Woodchop": "trunk rotation (new), with Russian Twist moved into it" };
const byPriority = (list) => ["P1", "P2", "P3"].map((x) => [x, list.filter((p) => p.priority === x)]).filter(([, l]) => l.length);
const singles = Object.keys(PATTERNS).filter((p) => library.filter((e) => BUILT_IN_PATTERNS[e.name] === p).length < 2).map((p) => PATTERNS[p]);
fs.writeFileSync(path.join(root, "docs/phase2/EXERCISE_CATALOGUE.md"), `# Exercise catalogue: inventory, coverage and proposals

**Research proposal, not a feature.** Nothing here is in the app or its database. The tables are written from \`prototypes/body-map/*.json\` by \`catalogue-report.cjs\`, which refuses unknown muscles, duplicate names or aliases, and alternatives that don't exist. Sources, licences and rejected candidates are in [EXERCISE_SOURCES.md](EXERCISE_SOURCES.md).

**No qualified trainer or clinician has reviewed this.** The wording is original, and is a draft. Instructions were rejected for now in CR-0020 because nobody owns their content (open decision PS-Q11), so they stay here until that's decided.

## The library today

${library.length} built-in exercises. Each has one muscle group and one kind of equipment. Secondary muscles, instructions, levels and aliases aren't stored.

- **By group:** ${count((e) => MUSCLE_LABELS[e.primaryMuscle])}
- **By equipment:** ${count((e) => EQUIPMENT_LABELS[e.equipment])}
- **Patterns with one exercise, so no alternative to offer:** ${singles.join(", ") || "none"}. **With no pattern:** ${library.filter((e) => !BUILT_IN_PATTERNS[e.name]).map((e) => e.name).join(", ")}

## Coverage by muscle

How many exercises work each muscle mainly, or also. "Proposed" counts the ${add.length} recommended additions only, not the ${ask.length} that need a decision. Emphases are parts of one muscle that an exercise leans towards; none isolates one.

| Muscle | Today: mainly | Today: also | Proposed: mainly | Proposed: also | Result |
|---|---|---|---|---|---|
${rows.join("\n")}

The internal obliques, and the deeper lower-back stabilizers such as the multifidus, are counted with the obliques and the lower back, because exercises don't separate them.

## Recommended additions (${add.length})

${byPriority(add).map(([x, l]) => `**${x} (${l.length}):** ${l.map((p) => p.name).join(", ")}.`).join("\n\n")}

The product review advises starting with 10 to 15 of these, not all of them.

## Need a decision first (${ask.length})

The app records repetitions and weight. It can't record time, distance or a band honestly, and CR-0020 postponed all three.

| Exercise | Measured in | Why it waits |
|---|---|---|
${ask.map((p) => `| ${p.name} | ${p.measure} | ${p.reason} |`).join("\n")}

## Every proposal

${byPriority(add).map(([x, l]) => `### ${x}\n\n${l.map(entry).join("\n")}`).join("\n")}
### Need a decision

${ask.map(entry).join("\n")}`);

const short = require("./shortlist.json"), picked = Object.keys(short).map((x) => proposed.find((p) => p.name === x));
fail(picked.length < 10 || picked.length > 15 || picked.some((p) => !p || p.decision !== "add" || p.priority !== "P1"), "the shortlist isn't 10 to 15 of the P1 additions");
const usable = (p) => p.alternatives.filter((a) => names.has(a) || a in short);
fs.writeFileSync(path.join(root, "docs/phase2/EXERCISE_SHORTLIST.md"), `# Exercise shortlist: ${picked.length} additions

**Proposal. Nothing has been added to the app or its database.** Adding any of these needs the owner's approval, a qualified reviewer, and then a separate approval to seed them. Written by \`catalogue-report.cjs\` from the data files.

Chosen from the 22 high-priority candidates to fill muscles that nothing, or almost nothing, trains today. All are counted in repetitions, and in kg where loaded, so the app can record them as it is.

## What was checked

- **Not already there:** no name or alias matches any of the ${library.length} built-in exercises or their aliases, using the app's own name matching (word order, spacing, plurals, abbreviations). Neither permanent account has a custom exercise with any of these names.
- **One alias was removed:** "Standing Toe Raise" for Tibialis Raise, as people also use it for a calf raise.
- **Muscles:** compared again with the abstract of each cited study. "Evidence" below is how well the sources support the *main* muscle.
- **Equipment:** each fits a kind the app already has. Four also need something a gym list can't confirm, shown as "needs".
- **Sources:** facts are cited, and nothing is copied. The journals and ACE keep their copyright; that doesn't stop anyone citing them. The instructions are original wording.
- **Instructions:** read again against the sources, and nothing contradicts them. **That isn't a professional review.** Every entry needs a qualified person before its instructions are shown; the last column says what to look at first.

## The shortlist

| # | Exercise | Mainly works | Also works | Equipment | Evidence | What the sources show | For the qualified reviewer |
|---|---|---|---|---|---|---|---|
${picked.map((p, i) => `| ${i + 1} | ${p.name} | ${p.targets.primary.map(label).join(", ")} | ${p.targets.secondary.map(label).join(", ") || "—"} | ${EQUIPMENT_LABELS[p.equipment]}${NEEDS[p.name] ? `; needs ${NEEDS[p.name]}` : ""} | ${short[p.name].evidence} | ${short[p.name].says} | ${short[p.name].review} |`).join("\n")}

**Look at first:** Cable Woodchop and Tibialis Raise (weak sources), and Back Extension, Hanging Knee Raise and Cable Woodchop (back cautions). If a shorter list is wanted, leave out Cable Woodchop and one of the two shrugs.

## Alternatives, and what they need in the code

The app offers alternatives by movement pattern, so a new exercise needs a pattern with at least two exercises in it.

| Exercise | Pattern | Alternatives (only ones that exist or are on this list) |
|---|---|---|
${picked.map((p) => `| ${p.name} | ${PAT[p.name] ?? pat(p.pattern)} | ${usable(p).join(", ") || "None"} |`).join("\n")}

Where the pattern is "None", the app would offer nothing by itself, so those alternatives would appear only as "similar" suggestions, if that's built.

## Left out of the 22

| Exercise | Why not now |
|---|---|
| Copenhagen Adduction | Advanced, and can cause strong soreness. Cable Hip Adduction covers the muscle |
| Cable Hip Flexion | The sources don't test the cable version. Hanging Knee Raise covers the muscle |
| Pelvic Drop | Side-Lying Hip Abduction covers the muscle, and is better known |
| Dumbbell Seated Calf Raise | The soleus is already covered |
| Kettlebell Clean, Kettlebell Shoulder Press, Kettlebell Deadlift | Add equipment choice, not a missing muscle. The clean also needs teaching |

The ${ask.length} exercises that wait for a decision are **not** part of this list: see [MEASUREMENT_MODEL.md](MEASUREMENT_MODEL.md).

## Full entries

${picked.map((p) => entry({ ...p, alternatives: usable(p), equipmentDetail: NEEDS[p.name] ?? p.equipmentDetail })).join("\n")}`);
console.log(`shortlist written: ${picked.length}`);
console.log(`catalogue written: ${library.length} built-ins, ${add.length} to add, ${ask.length} to decide`);
