// IMG-01, end to end through the real on-server recognizer (tesseract.js, no network) and the parser's OCR mode.
// Generated images cover each layout; the owner's real images, which aren't committed (third-party graphics), are
// read too when they're present in the Git-ignored .cache/plan-images folder.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { insertHeadingLines, insertHeadings, invertDarkBands, lineHeightOnPage, readPlanImage, recognizePlanText, separateColours, tailConfidences } from "./local-ocr";
import { validateImage } from "../images/validate";
import { parseWorkoutText } from "@/lib/workout-import/parse";
import { applyDoubts } from "@/lib/workout-import/cross-read";
import { toRow } from "@/lib/workout-import/review-row";
import { REPO_ROOT } from "@/test/paths";

const read = async (png: Buffer) => parseWorkoutText(await recognizePlanText(new Uint8Array(png), new AbortController().signal), { ocr: true });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A plan drawn as text on white: rows of cells at x positions, one row per line. */
async function drawn(rows: [number, string][][], { width, height, size }: { width: number; height: number; size: number }) {
  const lineH = Math.round(size * 1.6);
  const text = rows.map((cells, i) => cells.map(([x, t]) => `<text x="${x}" y="${(i + 2) * lineH}" font-family="Arial" font-size="${size}" fill="#111">${esc(t)}</text>`).join("")).join("");
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${text}</svg>`)).png().toBuffer();
}
const DAYS: [string, string[]][] = [
  ["MONDAY", ["Barbell Bench Press", "Incline Dumbbell Press", "Cable Flyes"]],
  ["WEDNESDAY", ["Seated Cable Rows", "Face Pulls", "Barbell Curls", "Hammer Curls"]],
  ["FRIDAY", ["Romanian Deadlifts", "Leg Press"]],
];
const summary = (d: Awaited<ReturnType<typeof read>>) => d.days.map((x) => [x.name, x.weekday, x.exercises.map((e) => `${e.name} ${e.sets}x${e.repsMin}-${e.repsMax}`)]);
const expected = (reps: string) => DAYS.map(([day, ex], i) => [day, [0, 2, 4][i], ex.map((e) => `${e} ${reps}`)]);

describe("plan images through the real recognizer (IMG-01)", { timeout: 120_000 }, () => {
  it("a small three-column table, day | exercise | sets & reps, as a phone saves it (420 px wide)", async () => {
    const rows = DAYS.flatMap(([day, ex]) => ex.map((e, i): [number, string][] => [...(i === 0 ? [[10, day] as [number, string]] : []), [120, e], [300, "3 sets of 8-12 reps"]]));
    expect(summary(await read(await drawn(rows, { width: 420, height: 420, size: 10 })))).toEqual(expected("3x8-12"));
  });

  it("separate sets and reps columns", async () => {
    const rows = DAYS.flatMap(([day, ex]): [number, string][][] => [[[20, day]], ...ex.map((e): [number, string][] => [[20, e.toUpperCase()], [420, "4"], [520, "6-10"]])]);
    const d = await read(await drawn([[[20, "EXERCISE"], [420, "SETS"], [520, "REPS"]], ...rows], { width: 640, height: 520, size: 16 }));
    expect(d.days.map((x) => [x.name, x.exercises.map((e) => `${e.sets}x${e.repsMin}-${e.repsMax}`)])).toEqual(DAYS.map(([day, ex]) => [day, ex.map(() => "4x6-10")]));
  });

  it("a list without a table, several days, different counts per day", async () => {
    const rows = DAYS.flatMap(([day, ex]): [number, string][][] => [[[20, `${day[0]}${day.slice(1).toLowerCase()}`]], ...ex.map((e): [number, string][] => [[40, `${e} 3x10`]])]);
    const d = await read(await drawn(rows, { width: 900, height: 560, size: 22 }));
    expect(d.days.map((x) => [x.weekday, x.exercises.length])).toEqual([[0, 3], [2, 4], [4, 2]]);
    expect(d.days.flatMap((x) => x.exercises).every((e) => e.sets === 3 && e.repsMin === 10 && e.repsMax === 10)).toBe(true);
  });

  it("a partly unreadable image: what's readable is kept, nothing is invented for the rest", async () => {
    const clear = await drawn([[[20, "MONDAY"]], [[20, "Leg Press 3x12"]], [[20, "Leg Extension 3x15"]]], { width: 900, height: 300, size: 24 });
    // The lower part is blurred past reading.
    const smudged = await sharp(clear).composite([{ input: await sharp(clear).extract({ left: 0, top: 120, width: 900, height: 180 }).blur(12).toBuffer(), left: 0, top: 120 }]).png().toBuffer();
    const d = await read(smudged);
    const ex = d.days.flatMap((x) => x.exercises);
    expect(ex.map((e) => e.name)).toContain("Leg Press");
    expect(ex.every((e) => e.sets !== null && e.repsMin !== null)).toBe(true); // only rows that were read
    expect(ex.length).toBeLessThan(2);
  });

  const REAL = path.join(REPO_ROOT, ".cache", "plan-images", "failed-3day.jpg");
  it.skipIf(!existsSync(REAL))("the owner's real image that failed, as uploaded (through the upload's own re-encoding): 3 days, 18 exercises, 3 x 8-12 each", async () => {
    const v = await validateImage(new Uint8Array(readFileSync(REAL)));
    if (!v.ok) throw new Error(`the upload check refused it: ${v.code}`);
    for (const bytes of [v.sanitized, new Uint8Array(readFileSync(REAL))]) {
      const d = parseWorkoutText(await recognizePlanText(bytes, new AbortController().signal), { ocr: true });
      // CR-0023 (W-c2): each day is named with the group printed above its first row ("PUSH (CHEST, SHOULDERS, TRICEPS)"),
      // and keeps its weekday. Before, the group's line was dropped and the days were "MONDAY", "WEDNESDAY", "FRIDAY".
      expect(d.days.map((x) => [x.name, x.weekday, x.exercises.length])).toEqual([["MONDAY · PUSH", 0, 6], ["WEDNESDAY · PULL", 2, 6], ["FRIDAY · LEGS", 4, 6]]);
      expect(d.days.flatMap((x) => x.exercises).map((e) => `${e.sets}x${e.repsMin}-${e.repsMax}`)).toEqual(Array(18).fill("3x8-12"));
    }
  });
});

describe("coloured day headings (2026-11-10, round 2)", () => {
  it("separates coloured pixels from dark text, and leaves grey, black and white alone", () => {
    // Black, white, mid grey, red, a skin tone.
    const rgb = new Uint8Array([0, 0, 0, 255, 255, 255, 128, 128, 128, 232, 50, 43, 200, 140, 100]);
    const { share, ink, colour } = separateColours(rgb, 5);
    expect([...ink]).toEqual([0, 255, 128, 255, 255]);
    expect([...colour]).toEqual([255, 255, 255, 0, 255]);
    expect(share).toBeCloseTo(1 / 5);
  });

  it("puts each heading before the first line below it, and only headings, once", () => {
    const base = [{ y: 10, text: "BENCH PRESS   3   6-8" }, { y: 50, text: "SQUAT   3   6-8" }, { y: 120, text: "LEG PRESS   3   10-15" }];
    const colour = [{ y: 5, text: "SESSION 1" }, { y: 90, text: "SESSION 2" }, { y: 0, text: "ROUTINE" }, { y: 60, text: "REPS" }];
    expect(insertHeadings(base, colour)).toBe("SESSION 1\nBENCH PRESS   3   6-8\nSQUAT   3   6-8\nSESSION 2\nLEG PRESS   3   10-15");
    expect(insertHeadings(base, [{ y: 0, text: "REPS" }])).toBeNull();
    expect(insertHeadings([{ y: 5, text: "SESSION 1" }, ...base], [{ y: 5, text: "SESSION 1" }])).toBeNull();
  });

  it("a plan whose red headings overlap the rows above them reads as its days, with clean names", async () => {
    const step = 42, rows: string[] = [];
    const days = [["Barbell Bench Press", "Cable Fly", "Triceps Pushdown"], ["Barbell Row", "Lat Pulldown", "Overhead Cable Triceps Extension"], ["Back Squat", "Leg Press", "Seated Leg Curl"]];
    let y = 70;
    days.forEach((names, d) => {
      rows.push(`<text x="40" y="${d === 0 ? y : y - Math.round(step * 0.45)}" font-family="Arial" font-weight="bold" font-size="34" fill="#e8322b">SESSION ${d + 1}</text>`);
      y += d === 0 ? step : Math.round(step * 0.55);
      for (const n of names) { rows.push(`<text x="40" y="${y}" font-family="Arial" font-size="26" fill="#111">${n.toUpperCase()}</text><text x="640" y="${y}" font-family="Arial" font-size="26" fill="#111">3 sets</text><text x="800" y="${y}" font-family="Arial" font-size="26" fill="#111">8-12 reps</text>`); y += step; }
    });
    const png = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${y + 40}"><rect width="100%" height="100%" fill="#fff"/>${rows.join("")}</svg>`)).png().toBuffer();
    const draft = await read(png);
    expect(draft.days.map((d) => d.name)).toEqual(["SESSION 1", "SESSION 2", "SESSION 3"]);
    expect(draft.days.map((d) => d.exercises.map((e) => e.name.toLowerCase()))).toEqual(days.map((d) => d.map((n) => n.toLowerCase())));
  }, 120_000);
});

// CR-0018 P4: the owner's plan was laid out in three side-by-side columns, PUSH | PULL | FULL BODY. Read straight
// across, every line joined three exercises from three days and the days merged into one.
describe("a plan in three side-by-side columns (CR-0018)", { timeout: 180_000 }, () => {
  const F = createRequire(import.meta.url)("../../../../scripts/lib/plan-fixtures.cjs") as {
    THREE_COLUMN_PLAN: { title: string; columns: { day: string; rows: [string, string][] }[] };
    threeColumnImage: (plan?: unknown, o?: { format?: string; dividers?: boolean; background?: string }) => Promise<Buffer>;
  };
  const want = F.THREE_COLUMN_PLAN.columns.map((c) => [c.day, c.rows.map(([n]) => n)]);
  const check = (d: Awaited<ReturnType<typeof read>>) => {
    expect(d.days.map((x) => [x.name, x.exercises.map((e) => e.name)])).toEqual(want);
    const sets = d.days.flatMap((x) => x.exercises.map((e) => [e.name, e.sets, e.repsMin, e.repsMax]));
    expect(sets).toContainEqual(["Barbell Bench Press", 4, 8, 10]);
    expect(sets).toContainEqual(["Lateral Raises", 3, 12, 15]);
    expect(sets).toContainEqual(["Deadlift", 3, 5, 5]);
    // A plank's 30 seconds is a time: no repetitions are made up for it, and the time is kept as written.
    const plank = d.days[2].exercises.find((e) => e.name === "Plank")!;
    expect([plank.sets, plank.repsMin, plank.repsMax]).toEqual([3, null, null]);
    expect(plank.notes.join(" ")).toMatch(/30 sec/);
  };
  it("a PNG with drawn dividers: each column its own day, sets and reps kept", async () => check(await read(await F.threeColumnImage())));
  it("a JPEG on an off-white background, without dividers", async () => check(await read(await F.threeColumnImage(undefined, { format: "jpeg", dividers: false, background: "#f6f4ee" }))));
});

// CR-0023 (W1, W-c8, W-c9, W-c12): the workout import's own reading. `recognizePlanText` above is unchanged and still
// serves the package-photo route; the workout route calls `readPlanImage`.
describe("CR-0023: the pieces of the workout import's reading", () => {
  const w = (text: string, confidence: number) => ({ text, confidence });

  it("the confidence of each closing number of a line, left to right: the sets, then the repetitions", () => {
    expect(tailConfidences([w("Barbell", 96), w("Bench", 95), w("Press", 96), w("3", 71), w("sets", 90), w("of", 91), w("8-12", 64), w("reps", 93)])).toEqual([71, 64]);
    expect(tailConfidences([w("BENCH", 96), w("PRESS", 96), w("3", 88), w("6-8", 92)])).toEqual([88, 92]);
    // A number inside the name isn't one of them, and a rule read at the line's end is passed over.
    expect(tailConfidences([w("21s", 80), w("Curl", 90), w("3", 70), w("x", 90), w("7", 60), w("|", 10)])).toEqual([70, 60]);
    expect(tailConfidences([w("SESSION", 96), w("1", 90)])).toEqual([90]);
    expect(tailConfidences([w("Leg", 96), w("Press", 96)])).toEqual([]);
  });

  it("where a line stands is the middle of its words, not of its box: one tall mark read into it doesn't move it", () => {
    const word = (text: string, y0: number, y1: number) => ({ text, bbox: { x0: 0, x1: 10, y0, y1 } });
    const line = [word("La", 300, 420), word("¢", 345, 355), word("Dumbbell", 340, 360), word("Shoulder", 340, 360), word("Press", 340, 360), word("3", 341, 359), word("sets", 344, 360)];
    expect(lineHeightOnPage(line, { x0: 0, x1: 900, y0: 300, y1: 420 }, 1000)).toBe(0.35);
    // With no word to go by, the box; with no height, nothing.
    expect(lineHeightOnPage([word("|", 10, 30)], { x0: 0, x1: 5, y0: 100, y1: 200 }, 1000)).toBe(0.15);
    expect(lineHeightOnPage(line, undefined, 0)).toBeNull();
  });

  it("W-c9: headings read from the coloured text are put among a reading's lines by their height, keeping every line's place", () => {
    const base = [{ text: "BENCH PRESS   3   6-8", y: 0.1, column: null }, { text: "SQUAT   3   6-8", y: 0.2, column: null }, { text: "LEG PRESS   3   10-15", y: 0.4, column: null }];
    const colour = [{ text: "SESSION 2", y: 0.3, column: null }, { text: "SESSION 1 ", y: 0.05, column: null }, { text: "ROUTINE", y: 0.01, column: null }, { text: "REPS", y: 0.25, column: null }, { text: "SESSION 9", y: null, column: null }];
    expect(insertHeadingLines(base, colour)!.map((l) => [l.text, l.y])).toEqual([["SESSION 1", 0.05], ["BENCH PRESS   3   6-8", 0.1], ["SQUAT   3   6-8", 0.2], ["SESSION 2", 0.3], ["LEG PRESS   3   10-15", 0.4]]);
    expect(insertHeadingLines(base, [{ text: "REPS", y: 0, column: null }])).toBeNull();
    expect(insertHeadingLines([{ text: "SESSION 1", y: 0.05, column: null }, ...base], [{ text: "session  1", y: 0.05, column: null }])).toBeNull();
  });

  it("W-c12: a dark band is turned dark on light, text and all; a thin rule, heavy type and a photograph's shadow are left alone", () => {
    const W = 400, H = 200;
    const grey = new Uint8Array(W * H).fill(255);
    const fill = (x0: number, x1: number, y0: number, y1: number, tone: (x: number) => number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) grey[y * W + x] = tone(x); };
    fill(40, 360, 20, 60, () => 30); // a band, with two blocks of white "text" on it
    fill(100, 120, 30, 50, () => 255); fill(200, 220, 30, 50, () => 255);
    fill(0, W, 100, 104, () => 30); // a rule, 4 px thick
    fill(10, 30, 120, 160, () => 30); // a narrow dark block: heavy type, or a logo
    fill(100, 300, 120, 180, (x) => Math.round((x - 100) * 0.45)); // a dark area of many tones: a photograph
    const { pixels, bands } = invertDarkBands(grey, W, H);
    const at = (x: number, y: number) => pixels[y * W + x];
    expect(bands).toBe(1);
    expect([at(50, 25), at(105, 35), at(30, 25), at(50, 61)]).toEqual([225, 0, 255, 255]); // the band's ground, its text, beside it, below it
    expect([at(50, 101), at(15, 130), at(200, 150)]).toEqual([30, 30, 45]); // the rule, the block and the photograph, untouched
    // No band: the very array given. A whole dark page (a phone's dark mode) is one band.
    const plain = new Uint8Array(W * H).fill(255);
    expect(invertDarkBands(plain, W, H)).toEqual({ pixels: plain, bands: 0 });
    expect(invertDarkBands(plain, W, H).pixels).toBe(plain);
    const dark = new Uint8Array(W * H).fill(20);
    for (let y = 80; y < 100; y++) for (let x = 60; x < 340; x += 2) dark[y * W + x] = 240;
    const turned = invertDarkBands(dark, W, H);
    expect([turned.bands, turned.pixels[5 * W + 5], turned.pixels[85 * W + 60]]).toEqual([1, 235, 15]);
  });
});

describe("CR-0023: readPlanImage through the real recognizer", { timeout: 300_000 }, () => {
  const F = createRequire(import.meta.url)("../../../../scripts/lib/plan-fixtures.cjs") as {
    screenshot: (lines: string[]) => Promise<Buffer>; PLAN_LINES: string[];
    THREE_COLUMN_PLAN: { title: string; columns: { day: string; rows: [string, string][] }[] };
  };
  const LIBRARY = [...readFileSync(path.join(REPO_ROOT, "prisma", "seed.ts"), "utf8").matchAll(/^\s*\["([^"]+)", "[A-Z_]+", "[A-Z_]+"\]/gm)].map((m, i) => ({ id: `lib-${i}`, name: m[1], userId: null }));
  /** The whole way the app goes for an image: the upload's clean copy, the reading, the parser, the doubts, the review's rows. */
  async function through(file: Uint8Array) {
    const v = await validateImage(file);
    if (!v.ok) throw new Error(`the upload check refused it: ${v.code}`);
    const how: string[] = [];
    // These check what is read, not how fast: a fixed, generous time budget, so a busy machine (the full parallel run)
    // can't cut the extra readings short and change the result. The app's own budget (PLAN_READ_BUDGET_MS) is unchanged.
    const answer = await readPlanImage(v.sanitized, new AbortController().signal, { budgetMs: 120_000, trace: (e) => { if ("tables" in e) how.push(`tables ${e.tables}`); else if ("reading" in e) how.push(e.reading.id); } });
    const draft = parseWorkoutText(answer.text, { ocr: true, fallbackName: "IMG 0001" });
    const placed = applyDoubts(draft, answer.doubts ?? []);
    return { answer, how, draft, ...placed, days: draft.days.map((d) => ({ name: d.name, doubt: d.doubt, rows: d.exercises.map((e) => ({ e, row: toRow(e, LIBRARY, true) })) })) };
  }
  const amount = (r: { repsMin: string; repsMax: string }) => (r.repsMin === r.repsMax ? r.repsMin : `${r.repsMin}-${r.repsMax}`);

  it("a clean screenshot of a plan: the answer is the text alone, with nothing marked, read three times and compared", async () => {
    const got = await through(new Uint8Array(await F.screenshot(F.PLAN_LINES)));
    expect(Object.keys(got.answer)).toEqual(["text"]); // what scripts/workout-import-api.test.cjs pins for the route
    expect(got.answer.text).not.toMatch(/\[\?/);
    expect(got.how).toEqual(["tables declined", "as-uploaded", "text-32", "text-48"]);
    expect(got.days.map((d) => [d.name, d.rows.map((x) => `${x.row.name} ${x.row.sets}x${amount(x.row)}`)])).toEqual([["Monday - Upper", ["Barbell Bench Press 4x6-8", "Pull-Up 3x8"]], ["Thursday - Lower", ["Squat 5x5", "RDL 3x10"]]]);
    expect(got.days.flatMap((d) => d.rows).every((x) => !x.row.doubt)).toBe(true);
    // The printed weights too: "lbs" is often read "Ibs", and the weight used to be lost without a word.
    expect(got.days.flatMap((d) => d.rows).map((x) => x.e.weight)).toEqual([{ value: 80, unit: "kg" }, null, { value: 225, unit: "lb" }, null]);
    // W-c8: the package-photo route's function is as it was: a plain string, the same plan.
    const plain = await recognizePlanText(new Uint8Array(await F.screenshot(F.PLAN_LINES)), new AbortController().signal);
    expect(typeof plain).toBe("string");
    expect(parseWorkoutText(plain, { ocr: true }).days.map((d) => [d.name, d.exercises.length])).toEqual([["Monday - Upper", 2], ["Thursday - Lower", 2]]);
  });

  it("W-c12, W-c3: three columns under headings in white on a dark band, with each column's own labels: three days of five", async () => {
    const plan = F.THREE_COLUMN_PLAN, xs = [60, 660, 1260];
    const parts = [`<rect width="100%" height="100%" fill="#ffffff"/>`, `<text x="900" y="90" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="52" fill="#111111">${plan.title}</text>`];
    plan.columns.forEach((c, i) => {
      parts.push(`<rect x="${xs[i] - 20}" y="170" width="560" height="70" fill="#0b3d1f"/>`, `<text x="${xs[i]}" y="220" font-family="Arial" font-weight="bold" font-size="46" fill="#ffffff">${c.day}</text>`);
      parts.push(`<text x="${xs[i]}" y="290" font-family="Arial" font-weight="bold" font-size="28" fill="#444444">EXERCISE</text>`, `<text x="${xs[i] + 520}" y="290" text-anchor="end" font-family="Arial" font-weight="bold" font-size="28" fill="#444444">SETS x REPS</text>`);
      c.rows.forEach(([name, sr], r) => parts.push(`<text x="${xs[i]}" y="${370 + r * 108}" font-family="Arial" font-size="36" fill="#222222">${name}</text>`, `<text x="${xs[i] + 520}" y="${370 + r * 108}" text-anchor="end" font-family="Arial" font-size="36" fill="#222222">${sr}</text>`));
    });
    const got = await through(new Uint8Array(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1000">${parts.join("")}</svg>`)).jpeg({ quality: 88 }).toBuffer()));
    expect(got.days.map((d) => [d.name, d.rows.map((x) => x.row.name)])).toEqual(plan.columns.map((c) => [c.day, c.rows.map(([n]) => n)]));
    expect(got.days.flatMap((d) => d.rows).map((x) => `${x.row.sets} x ${x.e.repsMin === null ? x.e.notes.join(" ").replace("Reps as written: ", "") : amount(x.row)}`)).toEqual(plan.columns.flatMap((c) => c.rows.map(([, sr]) => sr)));
    expect(got.days.map((d) => d.doubt)).toEqual([undefined, undefined, undefined]);
  });

  const A = path.join(REPO_ROOT, ".cache", "plan-images", "failed-3day.jpg");
  it.skipIf(!existsSync(A))("the owner's Monday / Wednesday / Friday image: three days of six, each 3 x 8-12, none shown wrongly", async () => {
    const got = await through(new Uint8Array(readFileSync(A)));
    expect(got.days.map((d) => [d.name, d.rows.length])).toEqual([["MONDAY · PUSH", 6], ["WEDNESDAY · PULL", 6], ["FRIDAY · LEGS", 6]]);
    expect(got.draft.days.map((d) => d.weekday)).toEqual([0, 2, 4]);
    for (const { row } of got.days.flatMap((d) => d.rows)) {
      // A number is the printed one, or it is empty, or it waits to be confirmed: never another number shown as read.
      if (row.sets !== "" && !row.doubt?.sets) expect(row.sets, row.source).toBe("3");
      if (row.repsMin !== "" && !row.doubt?.reps) expect(amount(row), row.source).toBe("8-12");
    }
    expect(got.days.flatMap((d) => d.rows).filter((x) => x.row.sets === "3" && amount(x.row) === "8-12").length).toBe(18);
    // W-c1, W4: the row that used to need the person is chosen by its reviewed alias, and the plan's words are kept.
    const rows = got.days[1].rows.map((x) => x.row);
    expect(rows.filter((r) => r.matchedVia === "Barbell Bent Over Row").map((r) => [r.name, r.matched])).toEqual([["Barbell Bent Over Rows", "Barbell Row"]]);
  });

  const B = path.join(REPO_ROOT, ".cache", "plan-images", "sets-reps-columns.jpg");
  it.skipIf(!existsSync(B))("the owner's SESSION 1 / 2 / 3 image: three sessions of seven, with the printed sets and repetitions", async () => {
    const got = await through(new Uint8Array(readFileSync(B)));
    expect(got.days.map((d) => [d.name, d.rows.length])).toEqual([["SESSION 1", 7], ["SESSION 2", 7], ["SESSION 3", 7]]);
    const printed = ["3x6-8", "3x10-12", "3x6-8", "3x10-12", "2x6-8", "2x10-15", "2x10-15", "3x8-12", "3x8-12", "3x10-15", "3x10-15", "2x10-15", "2x10-15", "2x10-15", "3x10-15", "3x8-12", "3x10-15", "3x10-15", "2x10-15", "2x10-15", "2x10-15"];
    const rows = got.days.flatMap((d) => d.rows).map((x) => x.row);
    rows.forEach((row, i) => {
      const [sets, reps] = printed[i].split("x");
      if (row.sets !== "" && !row.doubt?.sets) expect(row.sets, row.source).toBe(sets);
      if (row.repsMin !== "" && !row.doubt?.reps) expect(amount(row), row.source).toBe(reps);
    });
    expect(got.days.map((d) => d.doubt)).toEqual([undefined, undefined, undefined]);
  });

  // The first acceptance case for workout import: the owner's original PUSH | PULL | FULL BODY screenshot (never committed).
  const ORIGINAL = path.join(REPO_ROOT, ".cache", "plan-images", "owner-three-column-original.png");
  it.skipIf(!existsSync(ORIGINAL))("the owner's original three-table screenshot, from the image to the review's rows", async () => {
    const PRINTED: [string, [string, string, string][]][] = [
      ["Push", [["Dumbbell Incline Press", "3", "10"], ["Dumbbell/Machine Chest Bench Press", "3", "12"], ["High-to-Low Cable Crossovers", "3", "15"], ["Dumbbell Shoulder Press", "3", "10"], ["Dumbbell Lateral Raises", "3", "15"], ["V-Bar Cable Pushdown", "3", "10"], ["Crunches", "3", "20"]]],
      ["Pull", [["Lat Pulldowns", "3", "12"], ["Seated Cable Rows", "3", "12"], ["Shrugs (Barbell or Dumbbell)", "3", "12"], ["Face Pulls", "3", "12"], ["Hammer Curls", "3", "15"], ["Incline Dumbbell Curls", "3", "15"], ["Leg Raises", "3", "15"]]],
      ["Full Body", [["Squats", "3", "8"], ["Romanian Deadlift", "3", "12"], ["Leg Press", "3", "12"], ["Leg Extension", "3", "15"], ["Leg Curls", "3", "15"], ["Inner Thigh Machine", "3", "15"], ["Standing Calf Raises", "3", "15"], ["Seated Calf Raises", "3", "20"], ["Plank", "3", "30s"]]],
    ];
    const got = await through(new Uint8Array(readFileSync(ORIGINAL)));
    // Read table by table (not straight across the page), within the route's time, and with nothing left in doubt.
    expect(got.how).toEqual(["tables read"]);
    expect(Object.keys(got.answer)).toEqual(["text"]);
    expect(got.unplaced).toEqual([]);
    // Three days, Push, Pull and Full Body, with 7, 7 and 9 exercises.
    expect(got.days.map((d) => [d.name, d.rows.length])).toEqual([["Push", 7], ["Pull", 7], ["Full Body", 9]]);
    expect(got.days.map((d) => d.doubt)).toEqual([undefined, undefined, undefined]);
    // Every exercise under its day, in the printed order, with its sets and repetitions as printed.
    for (const [d, [, rows]] of PRINTED.entries()) {
      expect(got.days[d].rows.map((x) => [x.row.name, x.row.sets, x.row.repsMin === "" ? "" : amount(x.row)])).toEqual(rows.map(([name, sets, reps]) => [name, sets, reps === "30s" ? "" : reps]));
    }
    // The plank's "30s" is a time: never repetitions, kept as written in its notes.
    const plank = got.days[2].rows[8];
    expect([plank.row.repsMin, plank.row.repsMax, plank.e.notes]).toEqual(["", "", ["Reps as written: 30s", "Core Stability"]]);
    // The bracketed muscle note is each row's note, not part of the name that is matched.
    expect(got.days[0].rows[0].e.notes).toEqual(["Upper Chest"]);
    expect(got.days.flatMap((d) => d.rows).every((x) => !x.row.doubt && !x.row.unclear)).toBe(true);
    // How each name stands against the library: chosen only where the text names one exercise; "not in the library" is never something else.
    const stands = (name: string) => { const r = got.days.flatMap((d) => d.rows).find((x) => x.row.name === name)!.row; return [r.matchClass, r.matched ?? r.chips.map((c) => c.name).join(" / ")]; };
    expect(stands("V-Bar Cable Pushdown")).toEqual(["alias", "Triceps Pushdown"]);
    expect(stands("High-to-Low Cable Crossovers")).toEqual(["alias", "Cable Fly"]);
    expect(stands("Inner Thigh Machine")).toEqual(["alias", "Machine Hip Adduction"]);
    expect(stands("Dumbbell/Machine Chest Bench Press")).toEqual(["ambiguous", "Dumbbell Bench Press / Machine Chest Press"]);
    expect(stands("Squats")[0]).toBe("ambiguous");
    expect(stands("Crunches")).toEqual(["unrecognized", ""]);
    expect(stands("Shrugs (Barbell or Dumbbell)")).toEqual(["unrecognized", ""]);
    // No title is read from the tables: the file's name is the only name, and it is never offered or filled in.
    expect([got.draft.programName, got.draft.programNameRead]).toEqual(["IMG 0001", undefined]);
  });
});
