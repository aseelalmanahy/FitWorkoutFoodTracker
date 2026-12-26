// CR-0023 (W-4): the table reader end to end, through the real recognizer (tesseract.js, no network).
//
// 1. The owner's ORIGINAL three-table screenshot, when it is on this PC (.cache/plan-images, Git-ignored, never
//    committed): the full printed plan is asserted. Skipped when the image isn't there.
// 2. Tables DRAWN here, in other styles than the owner's (other colours, sizes, words, counts; dark headers with white
//    text; rules without fills): the method must not depend on that one image.
// 3. Pictures that are not tables side by side: declined (null), so the usual reading is used.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { pageRegion, readPlanLayout } from "./plan-layout";
import { renderPlanText, type TableReadResult } from "@/lib/workout-import/table-read";
import { REPO_ROOT } from "@/test/paths";

// PLAN_LAYOUT_TRACE=1 prints what each stage found; PLAN_LAYOUT_DUMP=<folder> also writes each picture read (for debugging only).
let dumped = 0;
/** Why the last reading was declined (the reader returns null and says why only to its trace). */
let declined = "";
const read = (bytes: Buffer) => {
  if (process.env.PLAN_LAYOUT_DUMP) writeFileSync(path.join(process.env.PLAN_LAYOUT_DUMP, `input-${++dumped}.png`), bytes);
  declined = "";
  return readPlanLayout(new Uint8Array(bytes), new AbortController().signal, {
    trace: (e) => {
      if (e.stage === "result" && e.detail.startsWith("declined: ")) declined = e.detail.slice("declined: ".length);
      if (process.env.PLAN_LAYOUT_TRACE) process.stdout.write(`[${e.stage}] ${e.detail}
`);
    },
    inspect: process.env.PLAN_LAYOUT_DUMP ? (png, what) => writeFileSync(path.join(process.env.PLAN_LAYOUT_DUMP!, `input-${dumped}-${what.replace(/[^a-z0-9]+/gi, "-")}.png`), png) : undefined,
  });
};
const plan = (r: TableReadResult | null) => r?.days.map((d) => [d.name, d.exercises.map((e) => [e.name, e.note, e.sets, e.reps ?? e.duration])]) ?? null;
const numberFlags = (r: TableReadResult | null) => r?.days.flatMap((d) => d.exercises.flatMap((e) => e.flags.filter((f) => (f.field === "sets" || f.field === "reps") && f.kind !== "time" && f.kind !== "low-confidence").map((f) => `${e.name}: ${f.field} ${f.kind}`))) ?? [];

// --- 1. The owner's image -------------------------------------------------------------------------------------------
const OWNER = path.join(REPO_ROOT, ".cache", "plan-images", "owner-three-column-original.png");
const PRINTED = [
  ["Push", [
    ["Dumbbell Incline Press", "Upper Chest", 3, "10"], ["Dumbbell/Machine Chest Bench Press", "Mid/Lower Chest", 3, "12"],
    ["High-to-Low Cable Crossovers", "Lower Chest Focus", 3, "15"], ["Dumbbell Shoulder Press", "Front Shoulders", 3, "10"],
    ["Dumbbell Lateral Raises", "Side Shoulders", 3, "15"], ["V-Bar Cable Pushdown", "Triceps", 3, "10"], ["Crunches", "Upper Abs", 3, "20"],
  ]],
  ["Pull", [
    ["Lat Pulldowns", "Lats / Upper Back", 3, "12"], ["Seated Cable Rows", "Mid-Back / Rhomboids", 3, "12"],
    ["Shrugs (Barbell or Dumbbell)", "Upper Traps", 3, "12"], ["Face Pulls", "Rear Shoulders / Rotator Cuff", 3, "12"],
    ["Hammer Curls", "Biceps Brachialis / Forearms", 3, "15"], ["Incline Dumbbell Curls", "Biceps Long Head", 3, "15"], ["Leg Raises", "Lower Abs", 3, "15"],
  ]],
  ["Full Body", [
    ["Squats", "Quads / Glutes", 3, "8"], ["Romanian Deadlift", "Hamstrings / Glutes / Lower Back", 3, "12"], ["Leg Press", "Quads / Glutes", 3, "12"],
    ["Leg Extension", "Quads", 3, "15"], ["Leg Curls", "Hamstrings", 3, "15"], ["Inner Thigh Machine", "Adductors", 3, "15"],
    ["Standing Calf Raises", "Upper Calf", 3, "15"], ["Seated Calf Raises", "Lower Calf", 3, "20"], ["Plank", "Core Stability", 3, "30s"],
  ]],
];

describe.skipIf(!existsSync(OWNER))("the owner's original three-table screenshot (only when it is on this PC)", { timeout: 120_000 }, () => {
  it("is read as printed: Push 7, Pull 7, Full Body 9, every name, note, sets and repetitions", async () => {
    const result = await read(readFileSync(OWNER));
    expect(plan(result)).toEqual(PRINTED);
    expect(numberFlags(result)).toEqual([]); // no number cell empty or doubted
    const plank = result!.days[2].exercises.at(-1)!;
    expect(plank).toMatchObject({ reps: null, duration: "30s" }); // a time, never repetitions
    expect(renderPlanText(result!).text.split("\n").filter((l) => l.startsWith("[[day]]"))).toEqual(["[[day]] Push", "[[day]] Pull", "[[day]] Full Body"]);
    // No doubt about any name or heading either: no ink that the recognizer didn't account for.
    expect(result!.days.flatMap((d) => [...d.flags, ...d.exercises.flatMap((e) => e.flags.filter((f) => f.field === "name"))])).toEqual([]);
  });

  it("finds the white page inside the phone's dark document viewer", async () => {
    const { data, info } = await sharp(readFileSync(OWNER)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const page = pageRegion({ rgb: data, width: info.width, height: info.height });
    // Relative to the picture, so the test says what a page is, not where this one is: full width, about a third of the height.
    expect((page.x1 - page.x0) / info.width).toBeGreaterThan(0.95);
    expect((page.y1 - page.y0) / info.height).toBeGreaterThan(0.3);
    expect((page.y1 - page.y0) / info.height).toBeLessThan(0.4);
  });

  it("reads the same plan from a JPEG copy at three-quarter size (what a messaging app sends on): same days and rows, no wrong number", async () => {
    const src = readFileSync(OWNER);
    const { width = 0 } = await sharp(src).metadata();
    const result = await read(await sharp(src).resize({ width: Math.round(width * 0.75) }).jpeg({ quality: 60 }).toBuffer());
    expect(result!.days.map((d) => [d.name, d.exercises.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
    result!.days.forEach((d, i) => d.exercises.forEach((e, j) => {
      if (e.sets !== null) expect(e.sets).toBe(PRINTED[i][1][j][2]);
      if (e.reps !== null) expect(e.reps).toBe(PRINTED[i][1][j][3]);
    }));
  });
});

// --- 2. Drawn tables, in other styles ---------------------------------------------------------------------------------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
type Row = [string[], string, string];
interface Style {
  page: string; ink: string; font: number;
  /** The header row: its fill (or none) and its text colour. */
  headFill: string | null; headInk: string;
  /** The heading above each table: on a band of this colour, or as plain text. */
  band: string | null; bandInk: string;
  /** Rules: their colour, or none. */
  rule: string | null;
  header: [string, string, string];
  /** A dark surround this wide around the page, as a document viewer draws; 0 for none. */
  surround: number;
  /** The typeface (default Arial), a title printed above all the tables, and a line of text under the first table. */
  family?: string; title?: string; footnote?: string;
  /** No heading is printed above the tables. */
  noHeadings?: boolean;
}
/** Tables side by side, each: a heading, a header row, then rows whose names may wrap; numbers centred beside the name. */
async function draw(tables: [string, Row[]][], st: Style): Promise<Buffer> {
  const f = st.font, line = Math.round(f * 1.25), padY = Math.round(f * 0.55), tableW = Math.round(f * 26), gap = Math.round(f * 2.2), margin = Math.round(f * 2);
  // The number columns stand at 70% and 85% of the table, or further left when a header word needs the room
  // ("Repetitions": about 0.62 of the font size a bold letter), so no header word runs out of its table.
  const wordW = (s: string) => s.length * f * 0.62;
  const repsX = Math.min(Math.round(tableW * 0.85), Math.round(tableW - wordW(st.header[2]) - f * 0.8));
  const setsX = Math.min(Math.round(tableW * 0.7), Math.round(repsX - wordW(st.header[1]) - f * 1.2));
  const headH = line + padY * 2, bandH = Math.round(f * 3);
  const family = st.family ?? "Arial", titleH = st.title ? Math.round(f * 4) : 0;
  let svg = "", height = 0;
  if (st.title) svg += `<text x="${margin}" y="${margin + f * 2}" font-family="${family}" font-weight="bold" font-size="${f * 2}" fill="${st.ink}">${esc(st.title)}</text>`;
  tables.forEach(([heading, rows], t) => {
    const x = margin + t * (tableW + gap);
    let y = margin + titleH;
    if (!st.noHeadings) {
      if (st.band) svg += `<rect x="${x}" y="${y}" width="${tableW}" height="${bandH}" fill="${st.band}"/>`;
      svg += `<text x="${x + tableW / 2}" y="${y + bandH / 2 + f * 0.5}" text-anchor="middle" font-family="${family}" font-weight="bold" font-size="${Math.round(f * 1.5)}" fill="${st.bandInk}">${esc(heading)}</text>`;
    }
    y += bandH + Math.round(f * 0.8);
    const top = y;
    if (st.headFill) svg += `<rect x="${x}" y="${y}" width="${tableW}" height="${headH}" fill="${st.headFill}"/>`;
    [[st.header[0], f * 0.6], [st.header[1], setsX], [st.header[2], repsX]].forEach(([text, dx]) => { svg += `<text x="${x + Number(dx)}" y="${y + padY + f * 0.9}" font-family="${family}" font-weight="bold" font-size="${f}" fill="${st.headInk}">${esc(String(text))}</text>`; });
    y += headH;
    const lines: number[] = [top, y];
    for (const [name, sets, reps] of rows) {
      const h = name.length * line + padY * 2;
      name.forEach((l, i) => { svg += `<text x="${x + f * 0.6}" y="${y + padY + i * line + f * 0.9}" font-family="${family}" font-size="${f}" fill="${st.ink}">${esc(l)}</text>`; });
      for (const [text, dx] of [[sets, setsX], [reps, repsX]] as [string, number][]) svg += `<text x="${x + dx}" y="${y + h / 2 + f * 0.36}" font-family="${family}" font-size="${f}" fill="${st.ink}">${esc(text)}</text>`;
      y += h;
      lines.push(y);
    }
    if (st.rule) {
      for (const ly of lines) svg += `<rect x="${x}" y="${ly}" width="${tableW}" height="${Math.max(1, Math.round(f / 12))}" fill="${st.rule}"/>`;
      for (const lx of [0, setsX - f * 0.6, repsX - f * 0.6, tableW - 1]) svg += `<rect x="${x + lx}" y="${top}" width="${Math.max(1, Math.round(f / 12))}" height="${y - top}" fill="${st.rule}"/>`;
    }
    if (st.footnote && t === 0) { y += Math.round(f * 2.4); svg += `<text x="${x}" y="${y}" font-family="${family}" font-size="${f}" fill="${st.ink}">${esc(st.footnote)}</text>`; }
    height = Math.max(height, y + margin);
  });
  const width = margin * 2 + tables.length * tableW + (tables.length - 1) * gap;
  const page = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${st.page}"/>${svg}</svg>`)).png().toBuffer();
  if (!st.surround) return page;
  return sharp(page).extend({ top: st.surround * 3, bottom: st.surround * 4, left: st.surround, right: st.surround, background: "#17181c" }).png().toBuffer();
}
const asPlan = (tables: [string, Row[]][]) => tables.map(([heading, rows]) => [heading, rows.map(([name, sets, reps]) => {
  const whole = name.join(" "), m = /^(.*\S)\s*\(([^()]+)\)$/.exec(whole);
  return [m ? m[1] : whole, m ? m[2] : null, Number(sets), reps];
})]);

const UPPER_LOWER: [string, Row[]][] = [
  ["Upper A", [[["Barbell Bench Press"], "4", "6-8"], [["Chest Supported Row", "(Upper Back)"], "4", "8-10"], [["Overhead Press"], "3", "8"], [["Cable Curl (Biceps)"], "2", "12-15"]]],
  ["Lower B", [[["Back Squat"], "5", "5"], [["Walking Lunges (Quads /", "Glutes)"], "3", "12"], [["Seated Leg Curl"], "3", "10-12"]]],
];
const FOUR_DAYS: [string, Row[]][] = [
  ["Chest", [[["Incline Press"], "4", "8"], [["Cable Fly"], "3", "12"]]],
  ["Back", [[["Lat Pulldown"], "4", "10"], [["Seated Row"], "3", "12"], [["Face Pull"], "2", "15"]]],
  ["Legs", [[["Leg Press"], "4", "12"], [["Calf Raise"], "3", "20"]]],
  ["Arms", [[["Hammer Curl"], "3", "10"], [["Rope Pushdown"], "3", "12"]]],
];

/**
 * What a reading may never do: leave a table or a row out, or show a heading, a name or a number that isn't the
 * printed one with no flag on it. Returns what it did (nothing, when the reading is faithful).
 */
function unfaithful(result: TableReadResult, tables: [string, Row[]][]): string[] {
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const wrong: string[] = [];
  if (result.days.length !== tables.length) wrong.push(`${result.days.length} days read, ${tables.length} printed`);
  for (const [d, [heading, rows]] of tables.entries()) {
    const day = result.days[d];
    if (!day) continue;
    if (key(day.name) !== key(heading) && !day.flags.length) wrong.push(`day ${d + 1}: "${day.name}" for "${heading}", no flag`);
    if (day.exercises.length !== rows.length) { wrong.push(`${heading}: ${day.exercises.length} rows read, ${rows.length} printed`); continue; }
    for (const [i, [name, sets, reps]] of rows.entries()) {
      const e = day.exercises[i], flagged = (field: string) => e.flags.some((f) => f.field === field);
      if (key(`${e.name}${e.note ?? ""}`) !== key(name.join("")) && !flagged("name")) wrong.push(`${heading} row ${i + 1}: name "${e.name}" / "${e.note ?? ""}", no flag`);
      if (e.sets === null ? !flagged("sets") : String(e.sets) !== sets) wrong.push(`${heading} row ${i + 1}: sets ${e.sets}, printed ${sets}`);
      const shown = e.reps ?? e.duration;
      if (shown === null ? !flagged("reps") : key(shown) !== key(reps)) wrong.push(`${heading} row ${i + 1}: reps ${shown}, printed ${reps}`);
      if (e.reps !== null && /[a-z:]/i.test(reps)) wrong.push(`${heading} row ${i + 1}: "${reps}" shown as repetitions`);
    }
  }
  return wrong;
}

const TIMES: [string, Row[]][] = [
  ["Core", [[["Plank (Core Stability)"], "3", "45s"], [["Wall Sit"], "2", "1:30"], [["Push Ups"], "3", "AMRAP"], [["Dead Bug"], "3", "10"]]],
  ["Carry", [[["Farmer Carry"], "4", "40 sec"], [["Suitcase Carry", "(each side)"], "3", "30s"], [["Sled Push"], "5", "20"]]],
];

// Three pictures here and in label-ocr-matrix.test.ts are read right only when drawn in real Arial, which Linux CI can't have (its licence).
// In a lookalike font a value comes back empty, never wrong. All pass on Linux with Arial installed (2026-12-25).
const withArial = it.skipIf(process.platform !== "win32");
describe("tables drawn here, in other styles than the owner's", { timeout: 120_000 }, () => {
  it("a serif typeface, pale rules, coloured bands, a title above and a line of text under the first table", async () => {
    const result = await read(await draw(UPPER_LOWER, { page: "#ffffff", ink: "#1b1b1b", font: 17, headFill: "#d9ead3", headInk: "#000000", band: "#fce5cd", bandInk: "#000000", rule: "#bbbbbb", header: ["Exercise", "Sets", "Reps"], surround: 0, family: "Times New Roman", title: "Strength Block, Weeks 1 to 4", footnote: "Rest 90 seconds." }));
    expect(result).not.toBeNull();
    expect(unfaithful(result!, UPPER_LOWER)).toEqual([]);
    expect(result!.days.map((d) => d.name)).toEqual(["Upper A", "Lower B"]); // the title is no table's heading
  });

  it("a dark page with light text (a phone's dark mode)", async () => {
    const result = await read(await draw(UPPER_LOWER, { page: "#1c1c1e", ink: "#f2f2f7", font: 20, headFill: "#3a3a3c", headInk: "#ffffff", band: null, bandInk: "#ffffff", rule: "#48484a", header: ["Exercise", "Sets", "Reps"], surround: 0 }));
    if (result) expect(unfaithful(result, UPPER_LOWER)).toEqual([]);
    expect(result === null ? declined : plan(result)).toEqual(asPlan(UPPER_LOWER));
  });

  it("times and words in the repetitions column: kept as written, never repetitions", async () => {
    const result = await read(await draw(TIMES, { page: "#ffffff", ink: "#111111", font: 20, headFill: "#cfe2f3", headInk: "#000000", band: "#eeeeee", bandInk: "#000000", rule: "#cccccc", header: ["Exercise", "Sets", "Reps"], surround: 0 }));
    expect(result === null ? declined : unfaithful(result, TIMES)).toEqual([]);
    const cells = result!.days.flatMap((d) => d.exercises.map((e) => [e.name, e.sets, e.reps, e.duration]));
    expect(cells).toEqual([["Plank", 3, null, "45s"], ["Wall Sit", 2, null, "1:30"], ["Push Ups", 3, null, null], ["Dead Bug", 3, "10", null], ["Farmer Carry", 4, null, "40 sec"], ["Suitcase Carry", 3, null, "30s"], ["Sled Push", 5, "20", null]]);
    expect(renderPlanText(result!).text.split("\n")).toEqual([
      "[[day]] Core", "Plank   3 x 45s   (Core Stability)", "Wall Sit   2 sets   (time as written: 1:30)", "Push Ups   3 sets   (as written: AMRAP)   [?reps]", "Dead Bug   3 x 10", "",
      "[[day]] Carry", "Farmer Carry   4 x 40 sec", "Suitcase Carry   3 x 30s   (each side)", "Sled Push   5 x 20",
    ]);
  });

  it("the same tables photographed a little askew and saved as a JPEG: the plan, or a clean decline, never part of it", async () => {
    const page = await draw(UPPER_LOWER, { page: "#ffffff", ink: "#222222", font: 22, headFill: "#1d3557", headInk: "#ffffff", band: null, bandInk: "#111111", rule: "#444444", header: ["Exercise", "Sets", "Reps"], surround: 30 });
    for (const angle of [1.5, -1]) {
      const result = await read(await sharp(page).rotate(angle, { background: "#17181c" }).jpeg({ quality: 70 }).toBuffer());
      expect(result === null ? [] : unfaithful(result, UPPER_LOWER)).toEqual([]);
    }
  });

  it("tables with no heading printed: days with no name, each flagged, and written so the parser leaves the name empty", async () => {
    const result = await read(await draw(UPPER_LOWER, { page: "#ffffff", ink: "#222222", font: 20, headFill: "#a5e8a0", headInk: "#000000", band: null, bandInk: "#000000", rule: "#dddddd", header: ["Exercise", "Sets", "Reps"], surround: 0, noHeadings: true }));
    expect(result!.days.map((d) => [d.name, d.flags.map((f) => `${f.field}:${f.kind}`), d.exercises.length])).toEqual([["", ["day:unread"], 4], ["", ["day:unread"], 3]]);
    expect(renderPlanText(result!).text.split("\n").filter((l) => l.includes("[?day]"))).toEqual(["Day 1:   [?day]", "Day 2:   [?day]"]);
  });


  withArial("two tables: dark header rows with white text, dark rules, plain headings, ranges of repetitions, a wrapped name", async () => {
    const result = await read(await draw(UPPER_LOWER, { page: "#ffffff", ink: "#222222", font: 22, headFill: "#1d3557", headInk: "#ffffff", band: null, bandInk: "#111111", rule: "#444444", header: ["Exercise", "Sets", "Reps"], surround: 0 }));
    expect(plan(result)).toEqual(asPlan(UPPER_LOWER));
    expect(numberFlags(result)).toEqual([]);
  });

  it("four small tables on a grey page inside a dark surround: pastel bands, white-on-dark headings, other header words", async () => {
    const result = await read(await draw(FOUR_DAYS, { page: "#f4f1ea", ink: "#1a1a1a", font: 13, headFill: "#cfe8ff", headInk: "#102a43", band: "#3d405b", bandInk: "#ffffff", rule: null, header: ["Movement", "SETS", "REPS"], surround: 40 }));
    expect(plan(result)).toEqual(asPlan(FOUR_DAYS));
    expect(numberFlags(result)).toEqual([]);
  });

  withArial("tables drawn with rules only, no fill anywhere", async () => {
    const result = await read(await draw(UPPER_LOWER, { page: "#ffffff", ink: "#000000", font: 18, headFill: null, headInk: "#000000", band: null, bandInk: "#000000", rule: "#000000", header: ["Exercise Name", "Sets", "Repetitions"], surround: 0 }));
    expect(plan(result)).toEqual(asPlan(UPPER_LOWER));
    expect(numberFlags(result)).toEqual([]);
  });
});

// --- 3. Not this layout: declined -----------------------------------------------------------------------------------
describe("pictures that are not tables side by side are declined (null)", { timeout: 120_000 }, () => {
  it("one table alone", async () => {
    expect(await read(await draw([UPPER_LOWER[0]], { page: "#ffffff", ink: "#222222", font: 20, headFill: "#a5e8a0", headInk: "#000000", band: "#ffd1a9", bandInk: "#000000", rule: "#dddddd", header: ["Exercise", "Sets", "Reps"], surround: 0 }))).toBeNull();
  });

  it("day columns of plain text with no table drawn (the column reading's own case)", async () => {
    const text = [["PUSH", "Bench Press 4 x 8", "Overhead Press 3 x 10"], ["PULL", "Deadlift 3 x 5", "Barbell Row 4 x 8"]]
      .map((col, c) => col.map((l, i) => `<text x="${40 + c * 420}" y="${60 + i * 44}" font-family="Arial" font-size="24" fill="#111">${l}</text>`).join("")).join("");
    expect(await read(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="860" height="220"><rect width="100%" height="100%" fill="#fff"/>${text}</svg>`)).png().toBuffer())).toBeNull();
  });

  it("two tables with a combined 'Sets x Reps' column: not understood, so not read", async () => {
    const rows = (x: number, names: string[]) => `<rect x="${x}" y="40" width="380" height="40" fill="#cde"/><text x="${x + 10}" y="68" font-family="Arial" font-weight="bold" font-size="20">Exercise</text><text x="${x + 230}" y="68" font-family="Arial" font-weight="bold" font-size="20">Sets x Reps</text>`
      + names.map((n, i) => `<text x="${x + 10}" y="${112 + i * 40}" font-family="Arial" font-size="20">${n}</text><text x="${x + 250}" y="${112 + i * 40}" font-family="Arial" font-size="20">3 x 10</text>`).join("");
    expect(await read(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="860" height="240"><rect width="100%" height="100%" fill="#fff"/>${rows(20, ["Squat", "Lunge", "Leg Curl"])}${rows(450, ["Bench", "Fly", "Dips"])}</svg>`)).png().toBuffer())).toBeNull();
  });

  it("a table with a further column (rest): not read here", async () => {
    const one = (x: number, heading: string, names: string[]) => `<text x="${x + 150}" y="30" font-family="Arial" font-weight="bold" font-size="24">${heading}</text><rect x="${x}" y="44" width="400" height="40" fill="#cde"/>`
      + [["Exercise", 10], ["Sets", 210], ["Reps", 275], ["Rest", 340]].map(([t, dx]) => `<text x="${x + Number(dx)}" y="72" font-family="Arial" font-weight="bold" font-size="20">${t}</text>`).join("")
      + names.map((n, i) => `<text x="${x + 10}" y="${116 + i * 40}" font-family="Arial" font-size="20">${n}</text><text x="${x + 215}" y="${116 + i * 40}" font-family="Arial" font-size="20">3</text><text x="${x + 280}" y="${116 + i * 40}" font-family="Arial" font-size="20">10</text><text x="${x + 340}" y="${116 + i * 40}" font-family="Arial" font-size="20">60s</text>`).join("");
    expect(await read(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="250"><rect width="100%" height="100%" fill="#fff"/>${one(20, "Legs", ["Squat", "Lunge", "Leg Curl"])}${one(470, "Chest", ["Bench", "Fly", "Dips"])}</svg>`)).png().toBuffer())).toBeNull();
    expect(declined).toContain("a column after sets and repetitions isn't read here");
  });

  it("four tables in two rows of two: each column of the page holds two tables, which isn't read here", async () => {
    const st: Style = { page: "#ffffff", ink: "#222222", font: 18, headFill: "#a5e8a0", headInk: "#000000", band: "#ffd1a9", bandInk: "#000000", rule: "#dddddd", header: ["Exercise", "Sets", "Reps"], surround: 0 };
    const top = await draw(FOUR_DAYS.slice(0, 2), st), bottom = await draw(FOUR_DAYS.slice(2), st);
    const a = await sharp(top).metadata(), b = await sharp(bottom).metadata();
    const grid = await sharp({ create: { width: Math.max(a.width!, b.width!), height: a.height! + b.height!, channels: 3, background: "#ffffff" } }).composite([{ input: top, left: 0, top: 0 }, { input: bottom, left: 0, top: a.height! }]).png().toBuffer();
    expect(await read(grid)).toBeNull();
    expect(declined).toContain("more than one header row in one table");
  });

  it("two drawn tables and a third day printed beside them as plain text: declined, as reading two of three days would drop one", async () => {
    const st: Style = { page: "#ffffff", ink: "#222222", font: 18, headFill: "#a5e8a0", headInk: "#000000", band: "#ffd1a9", bandInk: "#000000", rule: null, header: ["Exercise", "Sets", "Reps"], surround: 0 };
    const two = await draw(UPPER_LOWER, st), m = await sharp(two).metadata();
    const text = ["Conditioning", "Sled Push 5 x 20", "Rower 4 x 250", "Bike 6 x 30"].map((l, i) => `<text x="20" y="${90 + i * 44}" font-family="Arial" font-size="22" fill="#222">${l}</text>`).join("");
    const side = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="${m.height}"><rect width="100%" height="100%" fill="#fff"/>${text}</svg>`)).png().toBuffer();
    const page = await sharp({ create: { width: m.width! + 320, height: m.height!, channels: 3, background: "#ffffff" } }).composite([{ input: two, left: 0, top: 0 }, { input: side, left: m.width!, top: 0 }]).png().toBuffer();
    expect(await read(page)).toBeNull();
    expect(declined).toBe("text beside the tables belongs to none of them");
  });

  it("a photo-like picture with no text", async () => {
    const noise = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#8a6f4d", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).blur(3).png().toBuffer();
    expect(await read(noise)).toBeNull();
  });
});
