/**
 * CR-0018: reading a plan page by its columns. A plan laid out side by side (PUSH | PULL | FULL BODY, each column its
 * own day) was read straight across the page, so every line joined three different exercises, the days merged into
 * one, and a merged line was matched to its first exercise while the other two were silently lost.
 *
 * From positioned text (a PDF's text items, or the OCR's words with their boxes), this finds the empty vertical bands
 * between columns, reads each column top to bottom, and returns the text column by column. It's used only when at
 * least two columns each hold their own exercises (a name with its sets): a table whose names are in one column and
 * whose sets and reps are in another is a row layout, and keeps the usual reading (null is returned).
 *
 * CR-0023 (W-c3): the columns are days of their own only when the page has a heading row: every column that holds
 * exercises has a cell that isn't an exercise above its first one, and none has a second heading lower down. Each
 * such column is then given as a day named by its heading as printed, whatever its words ("CHEST & TRICEPS", "PUSH
 * (Chest, Shoulders, Triceps)"), with a marker line the parser reads (`COLUMN_DAY`). A page whose columns only save
 * space (one day flowing down two columns) keeps the reading it had, and says it was read as columns (`columnsNote`).
 * W-c12: a column's own labels ("EXERCISE", "SETS x REPS") are never a day's name, and are left out.
 *
 * Pure: no positions are invented, no text is changed, nothing unreadable becomes an exercise.
 */
import { COLUMN_DAY, columnsNote, isPlanHeading, parseExerciseLine } from "./parse";

/** A piece of text and its box, in any units, with y growing downwards. */
export interface PlacedText { text: string; x0: number; x1: number; y0: number; y1: number; /** CR-0023: the recognizer's confidence in the word, 0 to 100, when it has one. */ conf?: number }
/** CR-0023: one line of the column reading's text, with where it stood (null for the lines this adds itself). */
export interface ColumnLine { text: string; y: number | null; column: number | null; /** The confidence in each of the line's words that has a digit, left to right. */ tail?: number[] }

/** Bands across the page's width that coverage is counted in. */
const BINS = 800;
/** A column is a day only with at least this many exercise lines of its own. */
const MIN_SECTION_EXERCISES = 2;

interface Line { y: number; tokens: PlacedText[] }
const hasContent = (t: PlacedText) => /[A-Za-z0-9]/.test(t.text) && !isRule(t.text);
/** A drawn divider between columns, as a recognizer reads it ("|", "l", "I"): never text of the plan's. */
const isRule = (text: string) => /^[|Il!\[\]/\\]{1,2}$/.test(text);
/** CR-0023: a mark that joins two words of one phrase ("CHEST & TRICEPS", "Pull-Ups / Lat Pulldowns"): text, between words. */
const isJoiner = (text: string) => /^[&/+]$/.test(text);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Tokens on one baseline form a line, whatever their x: a page's line runs across all its columns. */
function groupLines(tokens: PlacedText[], height: number): Line[] {
  const sorted = [...tokens].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const lines: Line[] = [];
  for (const t of sorted) {
    const cy = (t.y0 + t.y1) / 2;
    const last = lines[lines.length - 1];
    if (last && Math.abs(cy - last.y) <= height * 0.5) {
      last.tokens.push(t);
      last.y = (last.y * (last.tokens.length - 1) + cy) / last.tokens.length;
    } else lines.push({ y: cy, tokens: [t] });
  }
  for (const l of lines) l.tokens.sort((a, b) => a.x0 - b.x0);
  return lines;
}

/** Runs of words separated by ordinary spaces (not a column's gap): a title is one phrase even when it's several words. */
function phrases(tokens: PlacedText[], height: number): { x0: number; x1: number; text: string }[] {
  const out: { x0: number; x1: number; text: string }[] = [];
  for (const t of tokens) {
    const last = out[out.length - 1];
    if (last && t.x0 - last.x1 <= height * 1.2) { last.x1 = Math.max(last.x1, t.x1); last.text += ` ${t.text}`; }
    else out.push({ x0: t.x0, x1: t.x1, text: t.text });
  }
  return out;
}

const isExercise = (text: string) => { const e = parseExerciseLine(text); return !!e && (e.sets !== null || e.repsMin !== null); };
/** Only sets, repetitions or a time ("3 x 12", "4 sets of 8-10", "3 x 30 sec"): the right-hand part of a column. */
const isSetsOnly = (text: string) => /\d/.test(text) && !/[A-Za-z]{3,}/.test(text.replace(/\b(?:sets?|reps?|secs?|seconds?|mins?|minutes?|of|x|each|side)\b/gi, ""));
/**
 * CR-0023 (W-c12): a column's own labels under its heading ("EXERCISE", "SETS x REPS"; or a part of them, where a wide
 * label was cut at a gap: "EXERCISE SETS", "x REPS"). Never a day's name and never an exercise.
 */
const LABEL = /^(?:exercises?|workouts?|movements?|days?|sets?|reps?|repetitions)$/i;
export const isSubHeader = (text: string) => {
  const words = text.replace(/[&/×]/g, " ").trim().split(/\s+/).filter((w) => w && !/^(?:x|and)$/i.test(w));
  return words.length > 0 && words.length <= 4 && words.every((w) => LABEL.test(w));
};
/** A heading lower down a column, after its first exercise: the usual day words, or a group with its muscles in brackets. */
const isLowerHeading = (text: string) => isPlanHeading(text) || /^(?:push|pull|legs?|upper|lower|full[- ]body|arms?|chest|back|shoulders?|core|cardio)\b\s*[(\[{]/i.test(text.trim());

export function readByColumns(input: PlacedText[]): { text: string; columns: number; days: boolean; lines: ColumnLine[] } | null {
  // Dividers are left out: they only mark the gaps this finds by itself, and a recognizer reads them as letters.
  const tokens = input.filter((t) => t.text.trim() !== "" && t.x1 > t.x0 && t.y1 > t.y0).map((t) => ({ ...t, text: t.text.trim() }));
  const content = tokens.filter(hasContent);
  if (content.length < 6) return null;
  const height = median(content.map((t) => t.y1 - t.y0)) || 1;
  const lines = groupLines(content, height);
  if (lines.length < 3) return null;

  // How many lines cover each band of the page. A band almost no line reaches is a gap between columns; a title or
  // footer across the page may cross it (up to 15% of the lines).
  const minX = Math.min(...content.map((t) => t.x0)), maxX = Math.max(...content.map((t) => t.x1));
  const span = maxX - minX;
  if (span <= 0) return null;
  const bin = (x: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((x - minX) / span) * BINS)));
  const coverage = new Int32Array(BINS);
  for (const line of lines) {
    const covered = new Uint8Array(BINS);
    for (const t of line.tokens) for (let b = bin(t.x0); b <= bin(t.x1); b++) covered[b] = 1;
    for (let b = 0; b < BINS; b++) coverage[b] += covered[b];
  }
  const allowed = Math.max(1, Math.floor(lines.length * 0.15));
  const minGap = Math.max(Math.ceil(BINS * 0.02), Math.ceil((height / span) * BINS));
  const gutters: { from: number; to: number }[] = [];
  for (let b = 0; b < BINS; ) {
    if (coverage[b] > allowed) { b++; continue; }
    let e = b;
    while (e + 1 < BINS && coverage[e + 1] <= allowed) e++;
    if (b > 0 && e < BINS - 1 && e - b + 1 >= minGap) gutters.push({ from: minX + (b / BINS) * span, to: minX + ((e + 1) / BINS) * span });
    b = e + 1;
  }
  if (gutters.length === 0) return null;

  // CR-0023: "&", "/" and "+" between two words of one phrase are text ("CHEST & TRICEPS" was read "CHEST TRICEPS", and
  // an "A / B" row lost its slash). They are put back only now, so a divider read as "/" can never fill a gap: one
  // that stands in a gap, or isn't close to a word on both sides, stays out.
  for (const t of tokens.filter((x) => isJoiner(x.text))) {
    const cx = (t.x0 + t.x1) / 2, cy = (t.y0 + t.y1) / 2;
    if (gutters.some((g) => cx >= g.from && cx <= g.to)) continue;
    const line = lines.find((l) => Math.abs(cy - l.y) <= height * 0.5);
    if (!line) continue;
    const left = [...line.tokens].reverse().find((o) => o.x1 <= t.x0 + height * 0.2), right = line.tokens.find((o) => o.x0 >= t.x1 - height * 0.2);
    if (!left || !right || t.x0 - left.x1 > height * 0.8 || right.x0 - t.x1 > height * 0.8) continue;
    line.tokens.push(t);
    line.tokens.sort((a, b) => a.x0 - b.x0);
  }

  // Split each line at the gaps. A line with a phrase across a gap (the title) spans the page and is kept whole.
  const edges = gutters.map((g) => (g.from + g.to) / 2);
  const column = (x: number) => edges.filter((e) => x > e).length;
  type Row = { y: number; cells: string[]; tails: number[][]; overlaps: boolean };
  const rows: Row[] = [], spanning: { y: number; text: string }[] = [];
  for (const line of lines) {
    const ps = phrases(line.tokens, height);
    const across = ps.some((p) => gutters.some((g) => p.x0 < g.from && p.x1 > g.to));
    const text = line.tokens.map((t) => t.text).join(" ");
    if (across) { spanning.push({ y: line.y, text }); continue; }
    const cells = Array.from({ length: gutters.length + 1 }, () => [] as string[]);
    const tails = Array.from({ length: gutters.length + 1 }, () => [] as number[]);
    for (const t of line.tokens) {
      cells[column((t.x0 + t.x1) / 2)].push(t.text);
      if (t.conf !== undefined && /\d/.test(t.text)) tails[column((t.x0 + t.x1) / 2)].push(t.conf);
    }
    // W-c12: a column's own labels are dropped here, so they neither stop its sets from being joined to its names
    // (below) nor end up as a day's name.
    rows.push({ y: line.y, tails, cells: cells.map((c) => c.join(" ")).map((c) => (isSubHeader(c) ? "" : c)), overlaps: ps.some((p) => gutters.some((g) => p.x0 < g.to && p.x1 > g.from)) });
  }
  // Above the columns, a line in one cell that reaches into a gap, or that is neither an exercise nor a day's heading,
  // is the page's title (a centred title can sit inside one column's width). A day's heading stays in its column.
  while (rows.length && rows[0].cells.filter(Boolean).length <= 1) {
    const only = rows[0].cells.find(Boolean);
    if (only === undefined) { rows.shift(); continue; } // a line of labels alone
    if (!rows[0].overlaps && (isExercise(only) || isPlanHeading(only))) break;
    spanning.push({ y: rows[0].y, text: only });
    rows.shift();
  }

  // A part that holds only sets and repetitions belongs to the names on its left (sets right-aligned in a column).
  let width = gutters.length + 1;
  for (let c = width - 1; c >= 1; c--) {
    const filled = rows.map((r) => r.cells[c]).filter(Boolean);
    if (filled.length > 0 && filled.every(isSetsOnly)) {
      for (const r of rows) { r.cells[c - 1] = [r.cells[c - 1], r.cells[c]].filter(Boolean).join("  "); r.cells.splice(c, 1); r.tails[c - 1] = [...r.tails[c - 1], ...r.tails[c]]; r.tails.splice(c, 1); }
      width--;
    }
  }
  // Columns that are days: each with exercises of its own. Fewer than two, and it's a single list or a row table.
  const sections = Array.from({ length: width }, (_, c) => rows.filter((r) => r.cells[c] && isExercise(r.cells[c])).length);
  if (sections.filter((n) => n >= MIN_SECTION_EXERCISES).length < 2) return null;

  // CR-0023 (W-c3): is there a heading row? For each column with exercises: what stands above its first exercise, and
  // whether a heading comes again lower down (then the columns only save space, and the days are the headings' own).
  const firstExercise = Array.from({ length: width }, (_, c) => rows.findIndex((r) => r.cells[c] && isExercise(r.cells[c])));
  const withExercises = firstExercise.flatMap((at, c) => (at >= 0 ? [c] : []));
  const headingOf = (c: number) => rows.slice(0, firstExercise[c]).map((r) => r.cells[c]).filter((t) => t && t.trim() && !isSetsOnly(t)).join(" ").trim();
  const secondHeading = (c: number) => rows.slice(firstExercise[c] + 1).some((r) => r.cells[c] && !isExercise(r.cells[c]) && isLowerHeading(r.cells[c]));
  const days = withExercises.length >= 2 && withExercises.every((c) => headingOf(c) !== "") && !withExercises.some(secondHeading);

  const top = rows.length ? rows[0].y : 0;
  const out: ColumnLine[] = [];
  if (!days) out.push({ text: columnsNote(width), y: null, column: null });
  for (const s of spanning.filter((x) => x.y < top)) out.push({ text: s.text, y: s.y, column: null });
  for (let c = 0; c < width; c++) {
    out.push({ text: "", y: null, column: null });
    const isDay = days && firstExercise[c] >= 0;
    if (isDay) out.push({ text: `${COLUMN_DAY} ${headingOf(c)}`, y: rows.slice(0, firstExercise[c]).find((r) => r.cells[c] && r.cells[c].trim())?.y ?? null, column: c });
    for (const [i, r] of rows.entries()) {
      if (isDay && i < firstExercise[c]) continue; // the heading's own cells, given above as the day's name
      if (r.cells[c] && r.cells[c].trim()) out.push({ text: r.cells[c], y: r.y, column: c, ...(r.tails[c].length ? { tail: r.tails[c] } : {}) });
    }
  }
  const after = spanning.filter((x) => x.y >= top);
  if (after.length) out.push({ text: "", y: null, column: null }, ...after.map((s) => ({ text: s.text, y: s.y, column: null })));
  // The text starts and ends on a line with something on it, as it always has.
  while (out.length && out[0].text === "") out.shift();
  while (out.length && out[out.length - 1].text === "") out.pop();
  return { text: out.map((l) => l.text).join("\n"), columns: width, days, lines: out };
}

/** A PDF's text items (pdf.js: transform [a, b, c, d, x, y], y growing upwards) as placed text. */
export function placedFromPdfItems(items: { str: string; transform: number[]; width: number; height?: number }[]): PlacedText[] {
  return items.filter((i) => Array.isArray(i.transform) && i.transform.length >= 6).map((i) => {
    const size = Math.abs(i.transform[3]) || i.height || 10;
    return { text: i.str, x0: i.transform[4], x1: i.transform[4] + (i.width || size * i.str.length * 0.5), y0: -(i.transform[5] + size), y1: -i.transform[5] };
  });
}
