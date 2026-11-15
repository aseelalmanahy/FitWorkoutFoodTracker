/**
 * CR-0023 (W-4): a workout plan printed as TABLES SIDE BY SIDE, one table per day, rebuilt from where its words stand.
 *
 * The recognizer reads a page as lines straight across it, so a page with three tables side by side came back with
 * each line joining the cells of three tables, wrapped names interleaved, and the days merged into one. Here each
 * table has already been cut out of the page and read on its own (src/lib/server/labels/plan-layout.ts); this module
 * is given only the words with their boxes and confidences, and puts them back together as the table is printed:
 *
 *   1. The header row is the line holding a word like "Sets" and a word like "Reps" (close misspellings accepted by
 *      edit distance: the owner's own table says "Raps"). Those two words give the two number columns.
 *   2. The rows are the bands of ink in the number columns (found in the pixels, so a row exists even when a number
 *      could not be read). Each band was read a second time on its own.
 *   3. A name's lines (left of the number columns) belong to the row whose vertical extent they stand in, which
 *      joins a name wrapped over two or three lines.
 *   4. The day's name is the text above the header row.
 *   5. A number is kept only when the two readings agree. Otherwise the cell is EMPTY and flagged with what each
 *      reading saw. A time ("30s") is kept as written and is never repetitions.
 *   6. A name is shown as first read, and flagged when its own second reading differs, when the recognizer was unsure
 *      of a word, or when the pixels show ink in the name's place that no recognized word accounts for.
 *
 * Nothing is invented: no number is guessed or repaired, a layout this doesn't understand is declined (so the usual
 * reading is used), and nothing here knows this plan's words, sizes or positions. Pure: no image code, no recognizer.
 */

/** A recognized word and its box, in the pixels of the table image it was read from; conf is the recognizer's 0-100. */
export interface TableWord { text: string; x0: number; y0: number; x1: number; y1: number; conf: number }

/** One band of ink in the number columns (a table row), and the words of its own second reading. */
export interface NumericRow { y0: number; y1: number; words: TableWord[] }

/** Everything recorded about one table cut out of the page. Coordinates are the table image's own pixels. */
export interface RecordedTable {
  /** Where the table stands on the page, in the page's pixels: only used to order the days and compare the tables. */
  region: { x0: number; y0: number; x1: number; y1: number };
  width: number;
  height: number;
  /** The first reading: the whole table image. */
  words: TableWord[];
  /** The rows found in the pixels of the number columns, each with its second reading. Absent: nothing is cross-checked. */
  numericRows?: NumericRow[];
  /**
   * Where ink stands in the name column (left of the number columns, below the header row), from the pixels: one band
   * per printed line or group of touching lines, with the stretches of columns that hold ink. It says what was PRINTED,
   * whether or not the recognizer read it. Absent: a name line the recognizer dropped can't be noticed.
   */
  nameInk?: InkBand[];
  /** The same above the header row: the heading's ink. */
  headingInk?: InkBand[];
  /**
   * The second reading of each row's NAME: the name column cut out from one row's edge to the next (rowEdges) and
   * read on its own, at another size. Absent: names are read once, and only the recognizer's confidence can doubt one.
   */
  nameRows?: NumericRow[];
}
/** A band of rows holding ink, and the stretches of columns [from, to) that hold it. */
export interface InkBand { y0: number; y1: number; runs: [number, number][] }

export type TableField = "day" | "name" | "sets" | "reps";
export type TableFlagKind =
  | "unread" // nothing readable in the cell
  | "disagree" // the two readings differ: the cell is left empty
  | "not-a-number" // both readings agree on text that isn't a count ("AMRAP")
  | "time" // a time, kept as written, never repetitions
  | "low-confidence" // kept, but the recognizer itself was unsure: to be confirmed
  | "unchecked" // kept from one reading only: there was no second reading to compare with
  | "unclear"; // a name or heading read with low confidence, or a line close to a row's edge
export interface TableFlag { field: TableField; kind: TableFlagKind; seen: string[]; message: string }

export interface TableExercise {
  /** The name as printed, without its trailing bracketed note. */
  name: string;
  /** The trailing bracketed note ("Upper Chest"), without its brackets; null when the name has none. */
  note: string | null;
  sets: number | null;
  /** Repetitions as printed: a count ("10") or a range ("8-12"). Null when not read, or when the cell is a time. */
  reps: string | null;
  /** A time printed where the repetitions go ("30s"), exactly as written. Never converted. */
  duration: string | null;
  flags: TableFlag[];
  /** What each cell read, before any rule: the first reading, then the second where it differs. */
  sourceCells: { name: string; sets: string; reps: string };
  /** The recognizer's own confidence in each number cell, 0-100: the lower of its two readings (0 for an empty cell). */
  confidence: { sets: number; reps: number };
}
export interface TableDay { name: string; flags: TableFlag[]; exercises: TableExercise[]; unassigned: string[] }
export interface TableReadResult { days: TableDay[]; declined?: string }

// --- Small helpers ------------------------------------------------------------------------------------------------

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const cx = (w: TableWord) => (w.x0 + w.x1) / 2;
const cy = (w: TableWord) => (w.y0 + w.y1) / 2;
/** A drawn rule as the recognizer reads it ("|", "_", "—", "[", "]"): never part of a cell's text. */
const isRuleMark = (text: string) => /^[|_\-—–=\[\]{}!~'"`.,:;]+$/.test(text) && !/^-$/.test(text);

export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/**
 * A header cell that says "sets" or "repetitions", allowing a misspelling or a misread letter: one edit for the short
 * words, two for the long one. By distance, not by a list of misspellings ("Raps" is one edit from "reps").
 */
export function headerKind(text: string): "sets" | "reps" | null {
  const t = text.toLowerCase().replace(/[^a-z]/g, "");
  if (t.length < 3) return null;
  if (editDistance(t, "sets") <= 1) return "sets";
  if (editDistance(t, "reps") <= 1 || editDistance(t, "repetitions") <= 2) return "reps";
  return null;
}

/** Words on one baseline, top to bottom; each line's words left to right. */
export function linesOf(words: TableWord[], textHeight: number): TableWord[][] {
  const lines: { y: number; words: TableWord[] }[] = [];
  for (const w of [...words].sort((a, b) => cy(a) - cy(b))) {
    const last = lines[lines.length - 1];
    // Half a text height: a word on the next printed line is at least a whole text height lower.
    if (last && Math.abs(cy(w) - last.y) <= textHeight * 0.5) { last.words.push(w); last.y = last.words.reduce((s, x) => s + cy(x), 0) / last.words.length; }
    else lines.push({ y: cy(w), words: [w] });
  }
  return lines.map((l) => l.words.sort((a, b) => a.x0 - b.x0));
}

// --- The header row and its columns -------------------------------------------------------------------------------

export interface TableHeader {
  /** The header row's words span these rows of the image. */
  y0: number; y1: number;
  /** The number columns start here (x): to its left is the name column. */
  numericLeft: number;
  /** The boundary between the two number columns (x). */
  split: number;
  /** Which of the two is the left-hand column. */
  left: "sets" | "reps";
  /** The median height of a word's box: the unit every distance here is measured in. */
  textHeight: number;
}

/**
 * The header row, or the reason there isn't one this understands. Declined: no line with both words; more than one
 * such line (tables stacked in one image); something written between the two words ("Sets & Reps", "Sets x Reps": one
 * combined column); a further column to their right (rest, weight: not read here); two separate text columns on the
 * left (a day column beside the names).
 */
export function findHeader(words: TableWord[]): TableHeader | { declined: string } {
  const content = words.filter((w) => /[A-Za-z0-9]/.test(w.text) && w.x1 > w.x0 && w.y1 > w.y0);
  if (content.length < 4) return { declined: "too little text" };
  const textHeight = median(content.map((w) => w.y1 - w.y0)) || 1;
  // A header row names its columns and holds no number: a row whose note says "(8-12 reps last set)" is not one. (A
  // number: digits with no letter. A header word misread with a digit in it, "5ets", is still a word.)
  const found = linesOf(content, textHeight).filter((l) => l.some((w) => headerKind(w.text) === "sets") && l.some((w) => headerKind(w.text) === "reps") && !l.some((w) => /\d/.test(w.text) && !/[A-Za-z]/.test(w.text)));
  if (found.length === 0) return { declined: "no header row with sets and repetitions" };
  if (found.length > 1) return { declined: "more than one header row in one table" };
  const line = found[0];
  const sets = line.filter((w) => headerKind(w.text) === "sets"), reps = line.filter((w) => headerKind(w.text) === "reps");
  if (sets.length !== 1 || reps.length !== 1) return { declined: "the header row names sets or repetitions twice" };
  const [a, b] = sets[0].x0 < reps[0].x0 ? [sets[0], reps[0]] : [reps[0], sets[0]];
  const gap = b.x0 - a.x1;
  // Two columns are at least a space apart; a combined "Sets/Reps" cell is one word, or has "&", "x", "and" between.
  if (gap <= 0) return { declined: "sets and repetitions share a cell" };
  const top = Math.min(...line.map((w) => w.y0)), bottom = Math.max(...line.map((w) => w.y1));
  // Anything written between the two, a sign included ("&", "/", "+"): only a drawn rule read as a mark may stand there.
  if (words.some((w) => w !== a && w !== b && w.text.trim() && !isRuleMark(w.text) && cy(w) > top && cy(w) < bottom && cx(w) > a.x1 && cx(w) < b.x0)) return { declined: "sets and repetitions are one combined column" };
  if (line.some((w) => w.x0 > b.x1 && /[A-Za-z]{2}/.test(w.text))) return { declined: "a column after sets and repetitions isn't read here" };
  const nameHead = line.filter((w) => w.x1 < a.x0);
  // Words of one header cell stand a space apart (about a third of the text height); cells stand a cell padding apart.
  for (let i = 1; i < nameHead.length; i++) if (nameHead[i].x0 - nameHead[i - 1].x1 > textHeight * 1.2) return { declined: "more than one text column before the numbers" };
  // The name column ends half a column gap before the first number heading: numbers are printed under their heading
  // (left-aligned, centred or right-aligned), names end before the column's own padding.
  const numericLeft = Math.max(a.x0 - gap / 2, nameHead.length ? nameHead[nameHead.length - 1].x1 + 1 : 0);
  return { y0: top, y1: bottom, numericLeft, split: (a.x1 + b.x0) / 2, left: a === sets[0] ? "sets" : "reps", textHeight };
}

// --- Cells --------------------------------------------------------------------------------------------------------

const cellText = (words: TableWord[]) => words.filter((w) => !isRuleMark(w.text)).sort((a, b) => a.x0 - b.x0).map((w) => w.text.trim()).join(" ").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();
const cellConf = (words: TableWord[]) => { const kept = words.filter((w) => !isRuleMark(w.text)); return kept.length ? Math.min(...kept.map((w) => w.conf)) : 0; };
/** Two readings of a cell are the same when they agree character for character, spaces aside. */
const same = (a: string, b: string) => a.replace(/\s/g, "").toLowerCase() === b.replace(/\s/g, "").toLowerCase();

const COUNT = /^\d{1,3}$/;
const RANGE = /^(\d{1,3})\s*-\s*(\d{1,3})$/;
/** A time: a number or a range of numbers with a unit, or minutes:seconds. Kept as written. */
const TIME = /^\d{1,3}(?:\s*-\s*\d{1,3})?\s*(?:s|sec|secs|seconds?|m|min|mins|minutes?)\.?$|^\d{1,2}:[0-5]\d$/i;

/**
 * Below this, a number both readings agree on is kept but must be confirmed. Measured on the owner's image and its
 * renditions (docs/qa-evidence/CR-0023/after/): see the report for the confidences of right and wrong numbers.
 */
export const NUMBER_CONFIDENCE_MIN = 60;
/** Below this, a name's or heading's word is reported as unclear (the name is still shown, as read). */
export const WORD_CONFIDENCE_MIN = 50;

interface Cell { first: string; second: string | null; conf: number; /** The print is wider than the characters read (see printWiderThanRead). */ wide?: boolean }
/**
 * CR-0023 (final; independent check: a printed 11 shown as 1, 6-8 as 68, 20 as 2, both readings agreeing): whether the
 * words of a number cell stand wider than the characters read from them could. A digit's ink is about 0.7 of its height
 * wide and digits stand about 0.8 of their height apart, so n characters span at most about 0.8 n heights; a quarter of
 * a height is allowed on top for a loose box. Wider than that, something printed was not read.
 */
export function printWiderThanRead(words: TableWord[]): boolean {
  const ws = words.filter((w) => w.text.trim());
  if (ws.length === 0) return false;
  const chars = ws.reduce((n, w) => n + w.text.replace(/\s/g, "").length, 0);
  const tall = Math.max(...ws.map((w) => w.y1 - w.y0));
  const span = Math.max(...ws.map((w) => w.x1)) - Math.min(...ws.map((w) => w.x0));
  return tall > 0 && span > (0.8 * chars + 0.25) * tall;
}
type Kept = { value: string | null; duration: string | null; flags: TableFlag[] };

function decide(field: "sets" | "reps", cell: Cell): Kept {
  const { first, second, conf } = cell;
  const seen = second === null || same(first, second) ? [first] : [first, second];
  const flag = (kind: TableFlagKind, message: string): TableFlag => ({ field, kind, seen, message });
  if (second !== null && !same(first, second)) return { value: null, duration: null, flags: [flag("disagree", `read as ${first ? `"${first}"` : "nothing"} and as ${second ? `"${second}"` : "nothing"}`)] };
  if (!first) return { value: null, duration: null, flags: [flag("unread", "nothing readable in this cell")] };
  const flags: TableFlag[] = [];
  if (second === null) flags.push(flag("unchecked", `read once as "${first}", with nothing to compare it with`));
  else if (conf < NUMBER_CONFIDENCE_MIN) flags.push(flag("low-confidence", `read as "${first}" both times, but not clearly`));
  else if (cell.wide) flags.push(flag("low-confidence", `read as "${first}", but the print is wider than that: check it against the image`));
  if (field === "reps" && TIME.test(first)) return { value: null, duration: first, flags: [...flags, flag("time", `"${first}" is a time, not repetitions`)] };
  if (!isCount(field, first)) return { value: null, duration: null, flags: [flag("not-a-number", `"${first}" isn't a number of ${field === "sets" ? "sets" : "repetitions"}`)] };
  return { value: first.replace(/\s/g, ""), duration: null, flags };
}

/** A count of sets (1 to 20, the app's own limit in parse.ts), or of repetitions (1 to 100, or a rising range within that). */
function isCount(field: "sets" | "reps", text: string): boolean {
  const range = RANGE.exec(text);
  return field === "sets"
    ? COUNT.test(text) && Number(text) >= 1 && Number(text) <= 20
    : (COUNT.test(text) && Number(text) >= 1 && Number(text) <= 100) || (!!range && Number(range[1]) >= 1 && Number(range[2]) >= Number(range[1]) && Number(range[2]) <= 100);
}

/**
 * "Name (note)" as its name and its trailing bracketed note. A bracket inside the name stays in the name. A round
 * bracket read as a curly or a square one ("{Core Stability)") is a round bracket: a change of shape, not of content.
 */
export function splitNote(printed: string): { name: string; note: string | null } {
  const text = printed.replace(/[{[]/g, "(").replace(/[}\]]/g, ")");
  const m = /^(.*\S)\s*\(([^()]+)\)?$/.exec(text.trim());
  if (!m || !/\([^()]*\)?$/.test(text.trim()) || !/[A-Za-z]{2}/.test(m[1])) return { name: text.trim(), note: null };
  return { name: m[1].replace(/[\s,;:-]+$/, ""), note: m[2].trim() || null };
}

/**
 * Where each row starts and ends, from the bands of its numbers (top to bottom) and the header row's bottom: a row
 * reaches halfway to its neighbours, and the last as far below its numbers as it reaches above them. One more edge
 * than rows. Numbers are printed beside their name (centred, or level with one of its lines), so a name's lines stand
 * nearer to their own row's numbers than to the next row's.
 */
export function rowEdges(bands: { y0: number; y1: number }[], headerBottom: number): number[] {
  const centre = bands.map((b) => (b.y0 + b.y1) / 2);
  const edges = centre.map((c, i) => (i === 0 ? headerBottom : (centre[i - 1] + c) / 2));
  const last = centre.length - 1;
  if (last >= 0) edges.push(centre[last] + (centre[last] - edges[last]));
  return edges;
}

// --- Ink the recognizer didn't account for -------------------------------------------------------------------------

/**
 * The widest stretch of a band's ink that no recognized word stands on, and how many lines the band holds against how
 * many were read in it. A word's box is taken a quarter of a text height wider each side (boxes are tight, and the
 * space between two words is about that). A band under two text heights is one line (one line with its tails is about
 * 1.3); a taller one is lines that touch: at least two, and one more for each further line and a half of height.
 */
function unreadInk(band: InkBand, words: TableWord[], h: number): { widest: number; printed: number; read: number } {
  const inBand = words.filter((w) => cy(w) >= band.y0 - h * 0.25 && cy(w) <= band.y1 + h * 0.25);
  const spans = inBand.map((w) => [w.x0 - h * 0.25, w.x1 + h * 0.25]).sort((a, b) => a[0] - b[0]);
  let widest = 0;
  for (const [from, to] of band.runs) {
    let at = from;
    for (const [a, b] of spans) {
      if (b <= at || a >= to) continue;
      if (a > at) widest = Math.max(widest, a - at);
      at = Math.max(at, b);
    }
    if (to > at) widest = Math.max(widest, to - at);
  }
  const height = band.y1 - band.y0;
  const printed = height < 2 * h ? 1 : Math.max(2, 1 + Math.floor((height - 1.2 * h) / (1.5 * h)));
  return { widest, printed, read: linesOf(inBand.filter((w) => !isRuleMark(w.text) && /[A-Za-z0-9]/.test(w.text)), h).length };
}
/**
 * Ink wider than this with no word on it is text that was printed and not read: one and a half text heights is a word
 * of about three letters (a letter is about half as wide as it is tall). Narrower can be a bracket, a bullet or a speck.
 */
const UNREAD_INK_HEIGHTS = 1.5;

// --- One table ----------------------------------------------------------------------------------------------------

/** One table as a day, or the reason it isn't read as one. */
export function readTable(table: RecordedTable): TableDay | { declined: string } {
  const header = findHeader(table.words);
  if ("declined" in header) return header;
  const h = header.textHeight;
  const words = table.words.filter((w) => w.text.trim() && w.x1 > w.x0 && w.y1 > w.y0);
  const below = words.filter((w) => cy(w) > header.y1);
  const numeric = below.filter((w) => cx(w) >= header.numericLeft && !isRuleMark(w.text));
  const names = below.filter((w) => cx(w) < header.numericLeft && !isRuleMark(w.text));

  // The rows: the bands of ink found in the number columns. Without them (no pixels given), the first reading's own
  // number words, grouped by their height on the page. A number word outside every band is a row of its own: more
  // evidence of a row never removes one.
  const bands: NumericRow[] = (table.numericRows ?? []).filter((b) => (b.y0 + b.y1) / 2 > header.y1).map((b) => ({ ...b })).sort((a, b) => a.y0 - b.y0);
  const firstReading: TableWord[][] = bands.map(() => []);
  for (const w of numeric) {
    let at = bands.findIndex((b) => cy(w) >= b.y0 - h * 0.25 && cy(w) <= b.y1 + h * 0.25);
    if (at < 0) {
      at = bands.findIndex((b) => b.y0 > cy(w));
      if (at < 0) at = bands.length;
      bands.splice(at, 0, { y0: w.y0, y1: w.y1, words: [] });
      firstReading.splice(at, 0, []);
    }
    firstReading[at].push(w);
    bands[at].y0 = Math.min(bands[at].y0, w.y0); bands[at].y1 = Math.max(bands[at].y1, w.y1);
  }
  if (bands.length === 0) return { declined: "no rows under the header" };
  const checked = table.numericRows !== undefined;

  // Each row reaches halfway to its neighbours (rowEdges).
  const centre = bands.map((b) => (b.y0 + b.y1) / 2);
  const edges = rowEdges(bands, header.y1);
  const nameLines = linesOf(names, h);
  const rowLines: TableWord[][][] = bands.map(() => []);
  const edgy = new Set<number>();
  const unassigned: string[] = [];
  for (const line of nameLines) {
    const y = line.reduce((s, w) => s + cy(w), 0) / line.length;
    const row = edges.findIndex((e, i) => i < bands.length && y >= e && y < edges[i + 1]);
    if (row < 0) { unassigned.push(line.map((w) => w.text).join(" ")); continue; }
    rowLines[row].push(line);
    // Lines of different cells are at least a text height apart, so a line whose middle is within a third of a text
    // height of the edge between two rows could belong to either: both rows are flagged.
    for (const [edge, other] of [[edges[row], row - 1], [edges[row + 1], row + 1]] as const) {
      if (other < 0 || other >= bands.length) continue;
      if (Math.abs(y - edge) < h * 0.3) { edgy.add(row); edgy.add(other); }
    }
  }

  // What the pixels show in the name column that the recognizer didn't give: a line it dropped, a word it left out.
  // (A drawn rule read as a mark accounts for its own ink.) Per row: whether it has name ink at all, and what is missing.
  const leftOfNumbers = below.filter((w) => cx(w) < header.numericLeft);
  const inked = new Set<number>(), missing = new Map<number, string>();
  for (const band of table.nameInk ?? []) {
    const y = (band.y0 + band.y1) / 2;
    const row = edges.findIndex((e, i) => i < bands.length && y >= e && y < edges[i + 1]);
    if (y <= header.y1 || row < 0) continue;
    if (band.runs.some(([a, b]) => b - a > h * UNREAD_INK_HEIGHTS)) inked.add(row);
    const { widest, printed, read } = unreadInk(band, leftOfNumbers, h);
    if (read < printed) missing.set(row, `${printed === 1 ? "a line" : `${printed} lines`} of this name ${printed === 1 ? "is" : "are"} printed, ${read} read`);
    else if (widest > h * UNREAD_INK_HEIGHTS) missing.set(row, "part of this name is printed but wasn't read");
  }

  const exercises: TableExercise[] = [];
  let unnamed = 0, misread = 0, lost = 0;
  bands.forEach((band, i) => {
    const inColumn = (ws: TableWord[], column: "sets" | "reps") => ws.filter((w) => !isRuleMark(w.text) && ((cx(w) < header.split) === (header.left === column)));
    const cell = (column: "sets" | "reps"): Cell => {
      const one = inColumn(firstReading[i], column), two = inColumn(band.words, column);
      return { first: cellText(one), second: checked ? cellText(two) : null, conf: Math.min(cellConf(one), checked ? cellConf(two) : 100), wide: printWiderThanRead(one) || (checked && printWiderThanRead(two)) };
    };
    const setsCell = cell("sets"), repsCell = cell("reps");
    const nameWords = rowLines[i].flat();
    const printed = rowLines[i].map((l) => l.map((w) => w.text.trim()).join(" ")).join(" ").replace(/\s+/g, " ").trim();
    if (!/[A-Za-z]{2}/.test(printed)) {
      // Ink stands where this row's name is, and no name was read: a row of the plan would be missing.
      if (inked.has(i)) lost++;
      unnamed++;
      const seen = [printed, setsCell.first, repsCell.first].filter(Boolean).join(" ");
      if (seen) unassigned.push(seen);
      return;
    }
    const sets = decide("sets", setsCell), reps = decide("reps", repsCell);
    if (sets.flags.some((f) => f.kind === "not-a-number")) misread++;
    const { name, note } = splitNote(printed);
    const flags = [...sets.flags, ...reps.flags];
    const unsure = nameWords.filter((w) => w.conf < WORD_CONFIDENCE_MIN).map((w) => w.text);
    if (unsure.length) flags.push({ field: "name", kind: "unclear", seen: unsure, message: `not read clearly: ${unsure.join(" ")}` });
    // A doubt about the whole name is "seen" as the name itself (words of the name, no bracket), so that a reader of
    // these flags that sets apart doubts about the bracketed note alone (table-plan.ts) keeps it as the name's.
    if (edgy.has(i)) flags.push({ field: "name", kind: "unclear", seen: [name], message: "a line of this name stands close to the next row: check it against the image" });
    if (missing.has(i)) flags.push({ field: "name", kind: "unclear", seen: [name], message: `${missing.get(i)}: check it against the image` });
    // The name's own second reading: the name is shown as first read, and flagged when the two differ in a letter or
    // a digit. When only the bracketed note differs, the doubt is the note's (seen with its brackets), not the name's.
    const again = (table.nameRows ?? []).find((r) => centre[i] >= r.y0 && centre[i] < r.y1);
    if (again) {
      const second = linesOf(again.words.filter((w) => !isRuleMark(w.text)), h).map((l) => l.map((w) => w.text.trim()).join(" ")).join(" ").replace(/\s+/g, " ").trim();
      const letters = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
      const other = splitNote(second);
      if (letters(other.name) !== letters(name)) flags.push({ field: "name", kind: "disagree", seen: [printed, second], message: `read as "${printed}" and as "${second}"` });
      else if (letters(other.note ?? "") !== letters(note ?? "")) flags.push({ field: "name", kind: "unclear", seen: [`(${note ?? ""})`, `(${other.note ?? ""})`], message: `its note was read as "${note ?? ""}" and as "${other.note ?? ""}"` });
    }
    const both = (c: Cell) => (c.second === null || same(c.first, c.second) ? c.first : `${c.first} | ${c.second}`);
    exercises.push({
      name, note, sets: sets.value === null ? null : Number(sets.value), reps: reps.value, duration: reps.duration, flags,
      sourceCells: { name: printed, sets: both(setsCell), reps: both(repsCell) }, confidence: { sets: Math.round(setsCell.conf), reps: Math.round(repsCell.conf) },
    });
  });
  if (lost > 0) return { declined: `the name of ${lost === 1 ? "a row" : `${lost} rows`} is printed but wasn't read` };
  if (exercises.length === 0) return { declined: "no row has a name" };
  // A layout this misreads, rather than a number it couldn't read: names missing from most rows (the names aren't
  // left of the numbers), or most "sets" cells agreeing on something that isn't a count ("3x10" in one cell).
  if (unnamed > exercises.length) return { declined: "most rows have numbers but no name" };
  if (misread * 2 > exercises.length) return { declined: "the sets column doesn't hold counts" };

  // The heading is the text NEAREST above the header row: its last line, and the lines right above it that belong with
  // it (less than a line's own height between two lines of one heading). Text further up, past a wider gap, is the
  // page's own (a title over the first table), not this table's name.
  const everyLine = linesOf(words.filter((w) => w.y1 <= header.y0 && cy(w) < header.y0 - h * 0.25 && !isRuleMark(w.text)), h);
  // Marks the recognizer itself doesn't believe, standing between a heading it read well and the header row (the edge
  // of a fill, a decoration), are passed over. The day is flagged all the same, as that text may have been its name.
  let passedOver: string[] = [];
  let aboveLines = everyLine;
  while (aboveLines.length > 1 && aboveLines[aboveLines.length - 1].every((w) => w.conf < WORD_CONFIDENCE_MIN) && aboveLines.slice(0, -1).some((l) => l.some((w) => w.conf >= WORD_CONFIDENCE_MIN))) {
    passedOver = [...aboveLines[aboveLines.length - 1].map((w) => w.text), ...passedOver];
    aboveLines = aboveLines.slice(0, -1);
  }
  const headingLines: TableWord[][] = [];
  for (const line of [...aboveLines].reverse()) {
    const lower = headingLines[0];
    if (lower) {
      const top = Math.min(...lower.map((w) => w.y0)), height = Math.max(...lower.map((w) => w.y1)) - top;
      if (top - Math.max(...line.map((w) => w.y1)) >= height) break;
    }
    headingLines.unshift(line);
  }
  const headingWords = headingLines.flat();
  const headingTop = headingWords.length ? Math.min(...headingWords.map((w) => w.y0)) : header.y0;
  const heading = headingLines.map((l) => l.map((w) => w.text.trim()).join(" ")).join(" ").replace(/\s+/g, " ").trim();
  const dayFlags: TableFlag[] = [];
  if (!/[A-Za-z0-9]{2}/.test(heading)) dayFlags.push({ field: "day", kind: "unread", seen: heading ? [heading] : [], message: "no heading was read above this table" });
  else {
    const unsure = headingWords.filter((w) => w.conf < WORD_CONFIDENCE_MIN).map((w) => w.text);
    if (unsure.length) dayFlags.push({ field: "day", kind: "unclear", seen: unsure, message: `heading not read clearly: ${unsure.join(" ")}` });
    // A heading read in part ("Full" of "Full Body") is a wrong name: the ink above the header that no word stands on says so.
    const above = words.filter((w) => w.y1 <= header.y0);
    const part = (table.headingInk ?? []).filter((b) => b.y1 <= header.y0 && b.y1 > headingTop).some((b) => unreadInk(b, above, h).widest > h * UNREAD_INK_HEIGHTS);
    if (part) dayFlags.push({ field: "day", kind: "unclear", seen: [heading], message: "part of the heading is printed but wasn't read: check it against the image" });
    // CR-0023 (final; independent check: one band "Full Body" over two tables became the days "Ful" and "ody").
    const clipped = (table.headingInk ?? []).filter((b) => b.y1 <= header.y0 && b.y1 > headingTop).some((b) => b.runs.some(([from, to]) => from <= 1 || to >= table.width - 1));
    if (clipped) dayFlags.push({ field: "day", kind: "unclear", seen: [heading], message: "the heading runs to the edge of its table, so part of it may be cut off or belong to the next table: check it against the image" });
    if (passedOver.length) dayFlags.push({ field: "day", kind: "unclear", seen: passedOver, message: `text between this heading and the table wasn't read clearly (${passedOver.join(" ")}): check the heading against the image` });
  }
  return { name: /[A-Za-z0-9]{2}/.test(heading) ? heading : "", flags: dayFlags, exercises, unassigned };
}

// --- The page -----------------------------------------------------------------------------------------------------

/**
 * The tables of one page as days, in reading order (left to right; a second row of tables after the first).
 *
 * Declined unless at least two regions read as tables: one table is read line by line just as well by the usual
 * reading. Also declined when a region the same size as a table, standing beside it, has no header of its own: that
 * is a table this couldn't read, and returning the others would silently drop a day.
 */
export function readPlanTables(tables: RecordedTable[]): TableReadResult {
  const read = tables.map((t) => ({ table: t, day: readTable(t) }));
  const good = read.filter((r): r is { table: RecordedTable; day: TableDay } => !("declined" in r.day));
  const bad = read.filter((r) => "declined" in r.day) as { table: RecordedTable; day: { declined: string } }[];
  if (good.length < 2) return { days: [], declined: bad.length ? `fewer than two tables (${bad.map((b) => b.day.declined).join("; ")})` : "fewer than two tables" };
  const overlap = (a: RecordedTable, b: RecordedTable) => Math.min(a.region.y1, b.region.y1) - Math.max(a.region.y0, b.region.y0);
  const height = (t: RecordedTable) => t.region.y1 - t.region.y0;
  for (const b of bad) {
    // "Beside it": sharing more than half of the shorter one's height. CR-0023 (final; independent check: a screenshot
    // cut off at the right gave Push and Pull and silently left out Full Body, whose table was narrower by the cut):
    // whatever its width.
    const sibling = good.find((g) => overlap(g.table, b.table) > 0.5 * Math.min(height(g.table), height(b.table)));
    if (sibling) return { days: [], declined: `a table beside the others wasn't understood (${b.day.declined})` };
  }
  // Reading order: tables that share most of their height are one row of tables, left to right; rows top to bottom.
  const rows: (typeof good)[] = [];
  for (const g of [...good].sort((a, b) => a.table.region.y0 - b.table.region.y0)) {
    const row = rows.find((r) => overlap(r[0].table, g.table) > 0.5 * Math.min(height(r[0].table), height(g.table)));
    if (row) row.push(g); else rows.push([g]);
  }
  return { days: rows.flatMap((r) => r.sort((a, b) => a.table.region.x0 - b.table.region.x0)).map((g) => g.day) };
}

// --- As text, for the parser --------------------------------------------------------------------------------------

/** A doubt about one line of the text: which line (0-based), which field, and why. */
export interface TextDoubt { line: number; field: TableField; kind: TableFlagKind; seen: string[]; message: string }

/**
 * The times parse.ts itself keeps as written after "N x" ("3 x 30s" gives "Reps as written: 30s", repetitions empty).
 * Any other time ("1:30", "2 m", "1 minute") it would take for repetitions (measured: "2 x 1:30" became 1 to 30 reps),
 * so those are written beside the sets, in brackets, and never after an "x".
 */
const PARSER_TIME = /^\d{1,3}(?:\s*(?:-|to)\s*\d{1,3})?\s*(?:s|sec|secs|seconds|min|mins|minutes)$/i;
/** A name parse.ts would take the numbers from ("5x5 Squat", "3 Sets Wonder"): its own phrase stands before the row's. */
const NAME_READS_AS_SETS = /\d\s*(?:x|sets?\b)/i;
/**
 * A name parse.ts would split into a day and an exercise ("Day 1 - Squat", "Mon - Fri Walk": measured on 2026-11-11,
 * each opened a day). Nothing written here can stop that, so the row is flagged for the person to see.
 */
const NAME_READS_AS_DAY = /^(?:week\s*\d+\s*[,-]?\s*)?(?:(?:day|session|workout)\s*(?:\d{1,2}|[a-h])\b|(?:mon|tues?|wed|thur?s?|fri|sat|sun)(?:day|nesday|rsday|urday)?)\s*[:-]/i;
const inBrackets = (text: string) => text.replace(/[()[\]]/g, " ").replace(/\s+/g, " ").trim();

/**
 * The result as the lines parse.ts reads from an image today (parseWorkoutText with { ocr: true }). Each form below
 * was tried against that parser on 2026-11-11 (docs/qa-evidence/CR-0023/scripts/table-reader-parser-forms.cr23.test.ts)
 * and is pinned by table-read.parser.test.ts:
 *
 *   [[day]] Push                                       a day, whatever its words (the column reading's own marker)
 *   Day 2:   [?day]                                    a table whose heading wasn't read: the parser leaves the name empty
 *   Dumbbell Incline Press   3 x 10   (Upper Chest)    name, sets x reps, then the note in brackets (kept as a note)
 *   Plank   3 x 30s   (Core Stability)                 a time: the parser keeps "Reps as written: 30s", reps empty
 *   Wall Sit   2 sets   (time as written: 1:30)        a time the parser would misread after an "x"
 *   Leg Curls   3 sets   (Hamstrings)   [?reps]        repetitions not read, and nothing like a number seen
 *   Leg Curls   3 x 12   (Hamstrings)   [?reps]        repetitions the two readings disagree on: what one of them saw
 *                                                      stays on the line to compare, and the mark leaves the field empty
 *   Leg Curls   3 x 15   (Hamstrings)   [?sets]        the same for sets
 *   Leg Curls   ? x 15   (Hamstrings)   [?sets]        sets not read and nothing like a number seen. Today's parser has
 *                                                      NO form for this: it lists the line with the text it couldn't
 *                                                      read (visible, nothing wrong). See the report.
 *
 * Cells are three spaces apart, as the parser's row splitter expects from an image. The doubts name the line each
 * belongs to (the index in this text; add the offset if lines are put before it).
 */
export function renderPlanText(result: TableReadResult): { text: string; doubts: TextDoubt[] } {
  const lines: string[] = [];
  const doubts: TextDoubt[] = [];
  result.days.forEach((day, d) => {
    if (lines.length) lines.push("");
    for (const f of day.flags) doubts.push({ line: lines.length, field: f.field, kind: f.kind, seen: f.seen, message: f.message });
    const heading = day.name.replace(/\s+/g, " ").trim();
    lines.push(heading ? `[[day]] ${heading}` : `Day ${d + 1}:   [?day]`);
    for (const e of day.exercises) {
      const line = lines.length;
      for (const f of e.flags) doubts.push({ line, field: f.field, kind: f.kind, seen: f.seen, message: f.message });
      const marks = new Set<"sets" | "reps">();
      const extra: string[] = [];
      /** What one of the readings saw in an unkept cell, when it is a count: shown on the line, never put in the field. */
      const seen = (field: "sets" | "reps") => e.flags.filter((f) => f.field === field).flatMap((f) => f.seen).map((t) => t.replace(/\s/g, "")).find((t) => isCount(field, t)) ?? null;
      let sets = e.sets === null ? null : String(e.sets);
      if (sets === null) { marks.add("sets"); sets = seen("sets"); }
      let amount: string | null = e.reps;
      if (amount === null && e.duration !== null) {
        if (PARSER_TIME.test(e.duration.trim())) amount = e.duration.trim();
        else extra.push(`time as written: ${inBrackets(e.duration)}`);
      } else if (amount === null) {
        marks.add("reps");
        amount = seen("reps");
        const written = e.flags.find((f) => f.field === "reps" && f.kind === "not-a-number")?.seen[0];
        if (written) extra.push(`as written: ${inBrackets(written)}`);
      }
      if (NAME_READS_AS_SETS.test(e.name)) {
        // The parser would take this name's own numbers for the sets and repetitions: both fields are left empty.
        const printed = `${e.sets ?? "?"} x ${e.reps ?? e.duration ?? "?"}`;
        for (const field of ["sets", "reps"] as const) {
          if (!marks.has(field)) doubts.push({ line, field, kind: "unread", seen: [printed], message: `left empty, as the name itself holds numbers the import would take for sets (the table says ${printed})` });
          marks.add(field);
        }
      }
      // parse.ts drops what stands before a name's first letter (a bullet, a logo's marks): a name printed with a number first loses it.
      const lead = /^[^A-Za-z]+/.exec(e.name)?.[0].trim();
      if (lead) doubts.push({ line, field: "name", kind: "unclear", seen: [e.name], message: `the name is printed as "${e.name}": check it, as the import leaves out what a name starts with before its first letter` });
      if (NAME_READS_AS_DAY.test(e.name)) doubts.push({ line, field: "name", kind: "unclear", seen: [e.name], message: `the name is printed as "${e.name}": the import may take its start for a day's heading, so check where this day starts` });
      const phrase = sets !== null ? (amount !== null ? `${sets} x ${amount}` : `${sets} sets`) : `? x ${amount ?? "?"}`;
      const brackets = [...(e.note ? [inBrackets(e.note)] : []), ...extra].filter(Boolean).map((t) => `(${t})`);
      lines.push([e.name, phrase, ...brackets, ...[...marks].map((m) => `[?${m}]`)].join("   "));
    }
  });
  return { text: lines.join("\n"), doubts };
}

/** A doubt as the import's review takes it (the shape of cross-read.ts `PlanDoubt`, which this file doesn't import). */
export interface ReviewDoubt { line: number; field: "sets" | "reps" | "name" | "day"; state: "empty" | "confirm"; reason: string; /** For a name: what the other reading saw. */ other?: string }

/**
 * The text's doubts as the review's: one per line and field. `empty` for a value that isn't in the draft (not read,
 * the two readings disagree, not a number: the line carries the parser's mark for it); `confirm` for one that is shown
 * and must be confirmed (read unclearly, read once, a name or heading in doubt). A time is not a doubt: the parser
 * keeps it as written by itself.
 */
export function toReviewDoubts(doubts: TextDoubt[]): ReviewDoubt[] {
  const out: ReviewDoubt[] = [];
  for (const d of doubts) {
    if (d.kind === "time") continue;
    // A name is always shown as read (never emptied), so a doubt about it is one to confirm.
    const state = d.field !== "name" && (d.kind === "unread" || d.kind === "disagree" || d.kind === "not-a-number") ? "empty" : "confirm";
    const other = d.field === "name" && d.kind === "disagree" && d.seen[1] ? { other: d.seen[1] } : {};
    const prior = out.find((o) => o.line === d.line && o.field === d.field);
    if (!prior) out.push({ line: d.line, field: d.field, state, reason: d.message, ...other });
    else { if (state === "empty") prior.state = "empty"; if (!prior.reason.includes(d.message)) prior.reason = `${prior.reason}; ${d.message}`; Object.assign(prior, other); }
  }
  return out;
}
