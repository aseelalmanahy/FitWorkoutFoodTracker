// Image and document import accuracy (2026-11-10): a varied corpus of workout plans, each with its ground truth, run
// through the same functions the import screen uses (text, CSV, DOCX, XLSX parsing; images through the server's OCR).
// Measured per exercise, separately: name read, sets, reps, weight, day; extra rows that aren't in the plan (noise
// accepted as exercises); and the library match (autofilled correctly, wrongly, or left for the person to choose).
// Safety is asserted (no extra rows from an unrelated image, no wrong library autofill, no invented values);
// accuracy is recorded. Set WORKOUT_CORPUS_OUT to a file to get the measurements as JSON lines.
// Two real plan images can be added locally (never committed) in .cache/plan-images: failed-3day.jpg and
// sets-reps-columns.jpg; they're measured when present.
// 2026-11-10, round 2: names from images are scored as the review shows them: a known misreading repaired ("TRIGEP" is
// "TRICEP"), and a name with words that aren't an exercise's shown as unclear text, not as a name (match.ts). An
// unclear row is never counted as found; an extra row is counted as shown as a name, or as unclear text.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { validateImage } from "@/lib/server/images/validate";
import { recognizePlanText } from "@/lib/server/labels/local-ocr";
import { readCsv, readDocx, readXlsx, readXlsxSheets } from "./documents";
import { matchExercise, repairOcrName, unclearWords } from "./match";
import { combineSheets, parseWorkoutTable, parseWorkoutText, type Draft } from "./parse";
import { REPO_ROOT } from "@/test/paths";

// ─── Ground truth ──────────────────────────────────────────────────────────────
type TE = { name: string; sets: number | null; reps: [number, number] | null; kg?: number | null; lib?: string | null };
type TDay = { exercises: TE[] };
const e = (name: string, sets: number | null, reps: [number, number] | null, kg: number | null = null, lib: string | null = null): TE => ({ name, sets, reps, kg, lib });

// The app's exercise library, as seeded (prisma/seed.ts).
const LIBRARY = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "[A-Z_]+", "[A-Z_]+"\]/gm)].map((m, i) => ({ id: `lib-${i}`, name: m[1], userId: null }));
const libId = (name: string | null | undefined) => (name ? LIBRARY.find((x) => x.name === name)?.id ?? null : null);

// ─── Building the inputs ───────────────────────────────────────────────────────
function zip(entries: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, body] of Object.entries(entries)) {
    const raw = Buffer.from(body), data = deflateRawSync(raw), n = Buffer.from(name);
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc32(raw), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc32(raw), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    parts.push(head, n, data); central.push(c, n); offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, end]));
}
const inflate = async (d: Uint8Array, max: number) => new Uint8Array(inflateRawSync(d, { maxOutputLength: max }));
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const wp = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r></w:p>`;
const wtbl = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${wp(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
const docx = (body: string) => zip({ "[Content_Types].xml": "<Types/>", "word/document.xml": `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>` });
/** A workbook of one sheet, or of named sheets in order (with the workbook's list of sheets and its links). */
function xlsx(rows: string[][] | { name: string; rows: string[][]; hidden?: boolean }[]): Uint8Array {
  const sheets = typeof (rows[0] as { name?: string })?.name === "string" ? (rows as { name: string; rows: string[][]; hidden?: boolean }[]) : null;
  const strings: string[] = [];
  const idx = (s: string) => { const i = strings.indexOf(s); return i >= 0 ? i : strings.push(s) - 1; };
  const col = (i: number) => String.fromCharCode(65 + i);
  const sheetXml = (rs: string[][]) => `<worksheet><sheetData>${rs.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => (/^\d+(\.\d+)?$/.test(c) ? `<c r="${col(ci)}${ri + 1}"><v>${c}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="s"><v>${idx(c)}</v></c>`)).join("")}</row>`).join("")}</sheetData></worksheet>`;
  if (!sheets) {
    const sheet = sheetXml(rows as string[][]);
    const shared = `<sst>${strings.map((s) => `<si><t>${xmlEsc(s)}</t></si>`).join("")}</sst>`;
    return zip({ "[Content_Types].xml": "<Types/>", "xl/workbook.xml": "<workbook/>", "xl/sharedStrings.xml": shared, "xl/worksheets/sheet1.xml": sheet });
  }
  const files: Record<string, string> = {};
  sheets.forEach((sh, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sh.rows); });
  const shared = `<sst>${strings.map((s) => `<si><t>${xmlEsc(s)}</t></si>`).join("")}</sst>`;
  const workbook = `<workbook xmlns:r="r"><sheets>${sheets.map((sh, i) => `<sheet name="${xmlEsc(sh.name)}" sheetId="${i + 1}"${sh.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`;
  const rels = `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`;
  return zip({ "[Content_Types].xml": "<Types/>", "xl/workbook.xml": workbook, "xl/_rels/workbook.xml.rels": rels, "xl/sharedStrings.xml": shared, ...files });
}

type Look = { width?: number; size?: number; font?: string; dark?: boolean; rotate?: number; blur?: number; jpeg?: number; gradient?: boolean; cols?: number[]; fill?: string; rowFill?: Record<number, string>; rowShift?: Record<number, number>; rowSize?: Record<number, number> };
/** A plan drawn as rows of cells (x positions in `cols`, as fractions of the width). */
async function drawn(rows: string[][], look: Look = {}): Promise<Buffer> {
  const width = look.width ?? 1200, size = look.size ?? 30, step = Math.round(size * 1.6), cols = look.cols ?? [0.04, 0.55, 0.78];
  const height = 80 + rows.length * step;
  const fg = look.dark ? "#f2f2f2" : "#111", bg = look.dark ? "#1c1c1e" : "#fff";
  // Per row: a colour, a vertical shift (in steps: -0.45 draws a heading over the bottom of the row above) and a size.
  const text = rows.map((r, i) => r.map((c, j) => `<text x="${Math.round(cols[j] * width)}" y="${Math.round(60 + (i + (look.rowShift?.[i] ?? 0)) * step)}" font-family="${look.font ?? "Arial, Helvetica, sans-serif"}" font-size="${look.rowSize?.[i] ?? size}" font-weight="${look.rowFill?.[i] ? "bold" : "normal"}" fill="${look.rowFill?.[i] ?? look.fill ?? fg}">${xmlEsc(c)}</text>`).join("")).join("");
  const shade = look.gradient ? `<defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>` : "";
  let img = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/>${text}${shade}</svg>`)).png();
  let buf = await img.toBuffer();
  if (look.blur) buf = await sharp(buf).blur(look.blur).png().toBuffer();
  if (look.rotate) buf = await sharp(buf).rotate(look.rotate, { background: bg }).png().toBuffer();
  img = sharp(buf);
  return look.jpeg ? img.jpeg({ quality: look.jpeg }).toBuffer() : img.png().toBuffer();
}

// ─── The corpus ────────────────────────────────────────────────────────────────
const PPL: TDay[] = [
  { exercises: [e("Barbell Bench Press", 4, [8, 10], 60, "Barbell Bench Press"), e("Dumbbell Incline Press", 3, [10, 12], null, "Dumbbell Incline Press"), e("Cable Fly", 3, [12, 15], null, "Cable Fly")] },
  { exercises: [e("Barbell Row", 4, [8, 10], 50), e("Lat Pulldown", 3, [10, 12], null, "Lat Pulldown"), e("Dumbbell Curl", 3, [12, 12])] },
  { exercises: [e("Back Squat", 5, [5, 5], 100), e("Romanian Deadlift", 3, [8, 10], 80, "Romanian Deadlift"), e("Leg Press", 3, [12, 15], null, "Leg Press")] },
];
const pplLines = (headers: string[], fmt: (x: TE) => string) => PPL.flatMap((d, i) => [headers[i], ...d.exercises.map(fmt)]).join("\n");
const std = (x: TE) => `${x.name} ${x.sets}x${x.reps![0] === x.reps![1] ? x.reps![0] : `${x.reps![0]}-${x.reps![1]}`}${x.kg ? ` @ ${x.kg}kg` : ""}`;
const tableRows = (withDay: boolean) => PPL.flatMap((d, i) => d.exercises.map((x) => [...(withDay ? [`Day ${i + 1}`] : []), x.name, String(x.sets), x.reps![0] === x.reps![1] ? String(x.reps![0]) : `${x.reps![0]}-${x.reps![1]}`, x.kg ? String(x.kg) : ""]));
const imageRows = PPL.flatMap((d, i) => [[`DAY ${i + 1}`, "", ""], ...d.exercises.map((x) => [x.name, `${x.sets} sets`, x.reps![0] === x.reps![1] ? `${x.reps![0]} reps` : `${x.reps![0]}-${x.reps![1]} reps`])]);
const PPL_NO_KG: TDay[] = PPL.map((d) => ({ exercises: d.exercises.map((x) => ({ ...x, kg: null })) }));
// Day headings in red, bold and larger, drawn over the bottom of the row above them, as on the real R2 image.
const sessionRows = PPL.flatMap((d, i) => [[`SESSION ${i + 1}`, "", ""], ...d.exercises.map((x) => [x.name.toUpperCase(), `${x.sets} sets`, x.reps![0] === x.reps![1] ? `${x.reps![0]} reps` : `${x.reps![0]}-${x.reps![1]} reps`])]);
const sessionAt = sessionRows.flatMap((r, i) => (r[0].startsWith("SESSION") ? [i] : []));
const red = Object.fromEntries(sessionAt.map((i) => [i, "#e8322b"]));

type Item = { id: string; kind: "txt" | "csv" | "docx" | "xlsx" | "image" | "real-image"; title: string; truth: TDay[]; read: () => Promise<Draft>; unrelated?: boolean; local?: string };
const fromImage = (item: Item) => item.kind === "image" || item.kind === "real-image";
const text = (s: string) => async () => parseWorkoutText(s);
const ocr = (make: () => Promise<Buffer>) => async () => {
  const v = await validateImage(new Uint8Array(await make()));
  if (!v.ok) throw new Error(`image refused: ${v.code}`);
  return parseWorkoutText(await recognizePlanText(v.sanitized, new AbortController().signal), { ocr: true });
};
const exerciseCount = (d: Draft) => d.days.reduce((n, x) => n + x.exercises.length, 0);
const better = (a: Draft, b: Draft) => (exerciseCount(b) > exerciseCount(a) ? b : a); // as the import screen chooses (plan-extract.ts)

const ITEMS: Item[] = [
  { id: "T1", kind: "txt", title: "Clean three-day text, \"Day N - name\" headers, NxR @ kg", truth: PPL, read: text(`Push Pull Legs\n${pplLines(["Day 1 - Push", "Day 2 - Pull", "Day 3 - Legs"], std)}`) },
  { id: "T2", kind: "txt", title: "Weekday headers (\"Monday: Push\")", truth: PPL, read: text(pplLines(["Monday: Push", "Wednesday: Pull", "Friday: Legs"], std)) },
  { id: "T3", kind: "txt", title: "Day titles outside the usual words (\"Chest & Triceps\", \"Back & Biceps\", \"Leg Day\")", truth: PPL, read: text(`My Program\n${pplLines(["Chest & Triceps", "Back & Biceps", "Leg Day"], std)}`) },
  // CR-0020: "Benchpress", "Lat pull-down" (T4) and "Bench Press" (T6, T7, R2) are now matched for certain, by an
  // approved alias or as the same name spaced differently; their expected exercise is given, so a wrong match still fails.
  { id: "T4", kind: "txt", title: "\"3 sets of 10\", \"4 × 6\", \"8-12 reps\" forms and unusual spellings", truth: [{ exercises: [e("Benchpress", 3, [10, 10], null, "Barbell Bench Press"), e("Lat pull-down", 4, [6, 6], null, "Lat Pulldown"), e("RDL", 3, [8, 12]), e("DB Shoulder Press", 3, [10, 12])] }],
    read: text("Day 1\nBenchpress 3 sets of 10\nLat pull-down 4 × 6\nRDL 3 sets 8-12 reps\nDB Shoulder Press 3x10-12") },
  { id: "T5", kind: "txt", title: "Missing sets, reps or weights are left empty, never invented", truth: [{ exercises: [e("Plank", null, null), e("Squat", null, [5, 5]), e("Deadlift", 3, null), e("Leg Curl", 3, [12, 12])] }],
    read: text("Day 1\nPlank\nSquat 5 reps\nDeadlift 3 sets\nLeg Curl 3x12") },
  { id: "T6", kind: "txt", title: "Instruction and note lines among exercises", truth: [{ exercises: [e("Bench Press", 3, [8, 8], null, "Barbell Bench Press"), e("Overhead Press", 3, [10, 10])] }],
    read: text("Day 1\nNotes: Do 3 sets of each\nBench Press 3x8\nTip: do 2 sets of warm-ups first\nOverhead Press 3x10\nRest 60s between 3 sets") },
  { id: "T7", kind: "txt", title: "Ranges, AMRAP and percentages kept as notes, not forced into fields", truth: [{ exercises: [e("Bench Press", null, [8, 10], null, "Barbell Bench Press"), e("Squat", 3, [8, 8]), e("Deadlift", 3, [5, 5])] }],
    read: text("Day 1\nBench Press 3-4 x 8-10\nSquat 3x8 + 1xAMRAP\nDeadlift 3x5 @ 75%") },
  { id: "C1", kind: "csv", title: "CSV with Day, Exercise, Sets, Reps, Weight (kg) columns", truth: PPL, read: async () => parseWorkoutTable(readCsv(["Day,Exercise,Sets,Reps,Weight (kg)", ...tableRows(true).map((r) => r.join(","))].join("\n"))) },
  { id: "C2", kind: "csv", title: "CSV headed \"Exercise Name,Sets,Reps\" (one day)", truth: [{ exercises: PPL[0].exercises.map((x) => ({ ...x, kg: null })) }],
    read: async () => parseWorkoutTable(readCsv(["Exercise Name,Sets,Reps", ...PPL[0].exercises.map((x) => `${x.name},${x.sets},${x.reps![0]}-${x.reps![1]}`)].join("\n"))) },
  { id: "C3", kind: "csv", title: "CSV with a combined \"Sets x Reps\" column", truth: [{ exercises: PPL[0].exercises.map((x) => ({ ...x, kg: null })) }],
    read: async () => parseWorkoutTable(readCsv(["Exercise,Sets x Reps", ...PPL[0].exercises.map((x) => `${x.name},${x.sets}x${x.reps![0]}-${x.reps![1]}`)].join("\n"))) },
  { id: "D1", kind: "docx", title: "DOCX: a heading and a table for each of two days", truth: [PPL_NO_KG[0], PPL_NO_KG[1]],
    read: async () => { const r = await readDocx(docx(`${wp("Monday - Push")}${wtbl([["Exercise", "Sets", "Reps"], ...PPL[0].exercises.map((x) => [x.name, String(x.sets), `${x.reps![0]}-${x.reps![1]}`])])}${wp("Thursday - Pull")}${wtbl([["Exercise", "Sets", "Reps"], ...PPL[1].exercises.map((x) => [x.name, String(x.sets), x.reps![0] === x.reps![1] ? String(x.reps![0]) : `${x.reps![0]}-${x.reps![1]}`])])}`), inflate); return better(parseWorkoutText(r.text), parseWorkoutTable(r.rows)); } },
  { id: "D2", kind: "docx", title: "DOCX: paragraphs only, \"Day N\" and NxR lines", truth: PPL, read: async () => { const r = await readDocx(docx(pplLines(["Day 1", "Day 2", "Day 3"], std).split("\n").map(wp).join("")), inflate); return better(parseWorkoutText(r.text), parseWorkoutTable(r.rows)); } },
  { id: "X1", kind: "xlsx", title: "XLSX: Day, Exercise, Sets, Reps, Weight columns", truth: PPL, read: async () => parseWorkoutTable(await readXlsx(xlsx([["Day", "Exercise", "Sets", "Reps", "Weight (kg)"], ...tableRows(true)]), inflate)) },
  { id: "X2", kind: "xlsx", title: "XLSX: one sheet per day (\"Push\", \"Pull\", \"Legs\"), a notes sheet and a hidden sheet", truth: PPL,
    read: async () => {
      const day = (d: TDay) => [["Exercise", "Sets", "Reps", "Weight (kg)"], ...d.exercises.map((x) => [x.name, String(x.sets), x.reps![0] === x.reps![1] ? String(x.reps![0]) : `${x.reps![0]}-${x.reps![1]}`, x.kg ? String(x.kg) : ""])];
      const sheets = await readXlsxSheets(xlsx([{ name: "Push", rows: day(PPL[0]) }, { name: "Notes", rows: [["Warm up for 10 minutes before each session"]] }, { name: "Pull", rows: day(PPL[1]) }, { name: "Old", rows: day(PPL[1]), hidden: true }, { name: "Legs", rows: day(PPL[2]) }]), inflate);
      const { sheets: _each, ...draft } = combineSheets(sheets.map((x) => ({ name: x.name, draft: parseWorkoutTable(x.rows) })));
      return draft;
    } },
  { id: "I1", kind: "image", title: "Clean table image (1200 px), \"DAY N\" rows, sets and reps columns", truth: PPL_NO_KG, read: ocr(() => drawn(imageRows)) },
  { id: "I2", kind: "image", title: "Phone screenshot, dark mode (1170 px)", truth: PPL_NO_KG, read: ocr(() => drawn(imageRows, { width: 1170, size: 40, dark: true })) },
  { id: "I3", kind: "image", title: "Photo-like: tilted 3°, slight blur, shadow, JPEG 60", truth: PPL_NO_KG, read: ocr(() => drawn(imageRows, { rotate: 3, blur: 0.8, gradient: true, jpeg: 60 })) },
  { id: "I4", kind: "image", title: "Handwriting-style font", truth: PPL_NO_KG, read: ocr(() => drawn(imageRows, { font: "Segoe Print, Ink Free, Comic Sans MS, cursive", size: 30 })) },
  { id: "I5", kind: "image", title: "Weekday list without a table (\"MONDAY\", one line per exercise)", truth: PPL, read: ocr(() => drawn(pplLines(["MONDAY", "WEDNESDAY", "FRIDAY"], std).split("\n").map((l) => [l]), { cols: [0.05] })) },
  { id: "I6", kind: "image", title: "Low-resolution screenshot (420 px wide, 11 px text)", truth: PPL_NO_KG, read: ocr(() => drawn(imageRows, { width: 420, size: 11 })) },
  { id: "I7", kind: "image", title: "Red day headings (\"SESSION 2\") drawn over the bottom of the row above, as on real plan images", truth: PPL_NO_KG,
    read: ocr(() => drawn(sessionRows, { width: 1000, size: 26, rowFill: red, rowShift: Object.fromEntries(sessionAt.slice(1).map((i) => [i, -0.45])), rowSize: Object.fromEntries(sessionAt.map((i) => [i, 34])) })) },
  { id: "I8", kind: "image", title: "A plan printed in blue, with red day headings (nothing to separate)", truth: PPL_NO_KG,
    read: ocr(() => drawn(sessionRows, { width: 1000, size: 26, fill: "#1f4fc8", rowFill: red })) },
  { id: "U1", kind: "image", title: "Unrelated image: a nutrition label", truth: [], unrelated: true,
    read: ocr(() => drawn([["Nutrition Facts"], ["Serving size 2/3 cup (55g)"], ["Calories 230"], ["Total Fat 8g"], ["Total Carbohydrate 37g"], ["Protein 3g"]], { cols: [0.05] })) },
  { id: "U2", kind: "image", title: "Unrelated image: a shopping receipt", truth: [], unrelated: true,
    read: ocr(() => drawn([["FRESH MARKET #204"], ["Chicken strips 1 @ 8.99"], ["Protein bar 2 @ 2.49"], ["Bananas 1.2 kg 1.43"], ["TOTAL 20.39"]], { cols: [0.05] })) },
  { id: "R1", kind: "real-image", title: "Real: three-day routine image (local only)", local: "failed-3day.jpg",
    truth: [["Barbell Bench Press", "Incline Dumbbell Press", "Dumbbell Shoulder Press", "Cable Flyes", "Tricep Pushdowns", "Overhead Tricep Extension"], ["Pull-Ups / Lat Pulldowns", "Barbell Bent Over Rows", "Seated Cable Rows", "Face Pulls", "Barbell Curls", "Hammer Curls"], ["Barbell Squats", "Romanian Deadlifts", "Leg Press", "Leg Extensions", "Lying Leg Curls", "Standing Calf Raises"]]
      // CR-0023 (W4): "Barbell Bent Over Row" is now a reviewed exact alias of Barbell Row, so that is the right library exercise for it.
      .map((d) => ({ exercises: d.map((n) => e(n, 3, [8, 12], null, n === "Barbell Bent Over Rows" ? "Barbell Row" : null)) })),
    read: async () => { throw new Error("set below"); } },
  { id: "R2", kind: "real-image", title: "Real: three-session table with sets and reps columns (local only)", local: "sets-reps-columns.jpg",
    truth: [
      [["Bench Press", 3, 6, 8, "Barbell Bench Press"], ["Neutral Grip Lat Pull Down", 3, 10, 12, "Lat Pulldown"], ["Squat", 3, 6, 8], ["Leg Curl", 3, 10, 12], ["Dumbbell Shoulder Press", 2, 6, 8], ["Incline Curl", 2, 10, 15], ["Tricep Press Down", 2, 10, 15, "Triceps Pushdown"]],
      [["Incline Dumbbell Press", 3, 8, 12], ["Seated Cable Row", 3, 8, 12], ["Leg Press", 3, 10, 15], ["Romanian Deadlift", 3, 10, 15], ["Lateral Raise", 2, 10, 15], ["Dumbbell Hammer Curl", 2, 10, 15, "Hammer Curl"], ["Overhead Triceps Extension", 2, 10, 15]],
      [["Cable Crossover", 3, 10, 15, "Cable Fly"], ["Wide Grip Front Lat Pulldown", 3, 8, 12, "Lat Pulldown"], ["Leg Extension", 3, 10, 15], ["Seated Leg Curl", 3, 10, 15], ["Cable Face Pulls", 2, 10, 15, "Face Pull"], ["Preacher Curl", 2, 10, 15], ["Skull Crushers", 2, 10, 15]],
    // CR-0020: a fifth value is the library exercise the line is (an approved alias or a spacing difference).
    // CR-0023 (W4): four more of this image's names are reviewed exact aliases now, each of the one exercise named here.
    ].map((d) => ({ exercises: d.map(([n, s, a, b, lib]) => e(n as string, s as number, [a as number, b as number], null, (lib as string | undefined) ?? null)) })),
    read: async () => { throw new Error("set below"); } },
];
for (const item of ITEMS.filter((x) => x.local)) {
  const file = path.join(REPO_ROOT, ".cache", "plan-images", item.local!);
  item.read = ocr(async () => readFileSync(file));
}

// ─── Scoring ───────────────────────────────────────────────────────────────────
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").map((w) => w.replace(/yes$/, "y").replace(/s$/, "")).join(" ");
type Measure = {
  id: string; kind: string; title: string; truthExercises: number; found: number; extra: number; extraNames: string[];
  /** Rows shown as unclear text rather than a name: real exercises among them (read wrongly), and extra rows. */
  unclear: { ofReal: number; ofExtra: number }; repaired: number;
  /** Exercises of the plan that weren't found, each with what the reading gave instead (for the report). */
  missed: { name: string; day: number }[];
  fields: Record<"sets" | "reps" | "weight" | "day", { correct: number; missing: number; incorrect: number }>;
  library: { correct: number; wrong: number; left: number }; wrongMatches: string[]; days: { truth: number; read: number };
};
function score(item: Item, d: Draft): Measure {
  const image = fromImage(item);
  const predicted = d.days.flatMap((day, di) => day.exercises.map((x) => {
    const shown = image ? repairOcrName(x.name, LIBRARY) : x.name;
    const repaired = shown !== x.name;
    const match = matchExercise(shown, LIBRARY);
    const unclear = image && match.kind !== "exact" && unclearWords(shown, LIBRARY).length > 0;
    return { x: { ...x, name: shown }, di, used: false, unclear, repaired };
  }));
  const blank = () => ({ correct: 0, missing: 0, incorrect: 0 });
  const m: Measure = { id: item.id, kind: item.kind, title: item.title, truthExercises: 0, found: 0, extra: 0, extraNames: [], fields: { sets: blank(), reps: blank(), weight: blank(), day: blank() }, library: { correct: 0, wrong: 0, left: 0 }, wrongMatches: [], missed: [], unclear: { ofReal: 0, ofExtra: 0 }, repaired: predicted.filter((q) => q.repaired && !q.unclear).length, days: { truth: item.truth.length, read: d.days.filter((x) => x.exercises.length).length } };
  const tally = (f: keyof Measure["fields"], want: unknown, got: unknown) => {
    const key = got === null || got === undefined ? (want === null || want === undefined ? "correct" : "missing") : JSON.stringify(got) === JSON.stringify(want) ? "correct" : "incorrect";
    m.fields[f][key]++;
  };
  item.truth.forEach((day, ti) => day.exercises.forEach((t) => {
    m.truthExercises++;
    const p = predicted.find((q) => !q.used && !q.unclear && norm(q.x.name) === norm(t.name));
    if (!p) { m.missed.push({ name: t.name, day: ti + 1 }); return; }
    p.used = true;
    m.found++;
    tally("sets", t.sets, p.x.sets);
    tally("reps", t.reps, p.x.repsMin === null && p.x.repsMax === null ? null : [p.x.repsMin, p.x.repsMax]);
    tally("weight", t.kg ?? null, p.x.weight ? (p.x.weight.unit === "kg" ? p.x.weight.value : Math.round(p.x.weight.value * 0.45359237 * 10) / 10) : null);
    m.fields.day[p.di === ti ? "correct" : "incorrect"]++;
    const match = matchExercise(p.x.name, LIBRARY);
    const want = libId(t.lib);
    const words = (s: string) => norm(s).split(" ").sort().join(" ");
    if (match.kind === "exact" && !p.repaired) {
      const right = (want && match.exercise.id === want) || words(match.exercise.name) === words(t.name);
      m.library[right ? "correct" : "wrong"]++;
      if (!right) m.wrongMatches.push(`${t.name} → ${match.exercise.name}`);
    } else m.library.left++;
  }));
  for (const q of predicted.filter((q) => !q.used)) {
    if (q.unclear) { m.unclear.ofExtra++; continue; }
    m.extra++; m.extraNames.push(q.x.name);
  }
  // An unclear row that stands where a real exercise is: counted once per day position, for the report.
  m.unclear.ofReal = Math.min(m.unclear.ofExtra, m.truthExercises - m.found);
  return m;
}

const OUT = process.env.WORKOUT_CORPUS_OUT;
describe("workout import corpus: accuracy recorded, safety asserted", () => {
  for (const item of ITEMS) {
    const skip = item.local ? !existsSync(path.join(REPO_ROOT, ".cache", "plan-images", item.local)) : false;
    it.skipIf(skip)(`${item.id} ${item.kind}: ${item.title}`, async () => {
      const t0 = Date.now();
      const d = await item.read();
      const scored = score(item, d);
      // For an input with misses, the lines that weren't read as exercises, to explain them (local output only).
      const m = { ...scored, ms: Date.now() - t0, unparsed: d.unparsed.length, unparsedLines: scored.missed.length ? d.unparsed : [] };
      if (OUT) appendFileSync(OUT, `${JSON.stringify(m)}\n`);
      // Safety: an image that isn't a workout plan gives no exercises.
      if (item.unrelated) expect(m.extra, `exercises read from an unrelated image: ${m.extraNames.join(", ")}`).toBe(0);
      // Safety: an exercise is autofilled from the library only when it's the right one.
      expect(m.library.wrong, `wrong library matches in ${item.id}`).toBe(0);
    }, 300_000);
  }
});
