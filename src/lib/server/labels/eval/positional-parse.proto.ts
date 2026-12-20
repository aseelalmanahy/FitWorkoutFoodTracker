// NUT-SCAN-3 PROTOTYPE (architect decision, 2026-12-18): the position-aware nutrition table parser of
// docs/NUT_SCAN_3_PARSER_DESIGN.md, for benchmarking only. Nothing in the app imports this file; the app's parser
// (text-parse.ts) is unchanged. It reads words WITH their positions, as an OCR engine returns them, and places each
// number on a row and in a column by geometry. Whenever the row, the column, the unit or the basis could be more than
// one thing, the field is unreadable (null) with a reason. Nothing is computed, converted, corrected or inferred: the
// cross-check at the end only removes values. The app's own guards (a "g" read as 9, a lost decimal point, a 0 kcal the
// macros don't support, voting across readings) run on the result through voteReadings, exported by text-parse.ts.
import type { LabelExtraction } from "@/lib/label-extraction";
import type { NutrientKey } from "@/lib/nutrition";
import { labelNumber, repairNutrientName, repairServingName, splitAbove, voteReadings } from "../text-parse";

export interface PWord { text: string; x0: number; y0: number; x1: number; y1: number; conf?: number }
type Column = LabelExtraction["columns"][number];
type Basis = Column["basis"];
type NField = Column[NutrientKey];
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;

const absent = (): NField => ({ status: "absent", value: null, unit: null, printed: null, reason: null });
const unreadable = (printed: string | null, reason: string): NField => ({ status: "unreadable", value: null, unit: null, printed: printed?.slice(0, 200) ?? null, reason });
const read = (value: number, unit: string, printed: string): NField => ({ status: "read", value, unit, printed: printed.slice(0, 200), reason: null });

// Thresholds (design 3.2 and 3.4). Fixed on the development set (the 21 benchmark photos) before the held-out run.
export const T = {
  /** A word joins a row when its height overlaps the row's by at least this share (of the smaller height). */
  rowJoin: 0.5,
  /** A number belongs to a row when it overlaps that row by at least this share (of the smaller height)... */
  rowOwn: 0.6,
  /** ...and no other row by more than this share. */
  rowOther: 0.2,
  /** A number crossing into another column by more than this share of its width is in neither. */
  straddle: 0.25,
  /** A number this close to the word before it (in text heights) follows it in the text: "Total Fat 16g". */
  inlineGap: 1.5,
  /** Words of one amount ("85 g", "0,9 kJ/0,2 kcal") are at most this far apart (in text heights). */
  cellGap: 0.6,
  /** How far above the first table row the column headings are looked for (in row heights). */
  headingReach: 7,
  /** A line of numbers whose centre is further than this from its name's (in row spacings) isn't level with it... */
  offset: 0.3,
  /** ...and it must be nearer to its name than to the next one by at least this (in row spacings). */
  margin: 0.4,
  /** A table whose lines are, by their median, further than this off level in one direction (in row spacings) is misaligned. */
  tableOffset: 0.2,
  /** When at least this share of a table's lines (and two or more) can't be placed, none of them is. */
  tableDoubt: 0.25,
  /** The most a table may drift from top to bottom (in row spacings) for the drift to be allowed for. */
  maxDrift: 1.0,
};

// ─── Names (copied from text-parse.ts at c2ac637; spaces between words made optional for glued words, design 3.2.3) ──
const NAMES: Record<NutrientKey, RegExp> = {
  kcal: /^(calories|energy|energie|énergie|energi\b|valeur\s*[ée]nerg[ée]tique|brennwert|energ[íi]a|valor\s*energ[ée]tico|valore\s*energetico|cal\b)/i,
  fat: /^((total\s*)?fat\b|mati[èe]res\s*grasses|lipides|fett\b|vet\b|grasas|grassi|gordura)/i,
  carbs: /^((total\s*)?carbohydrates?\b|glucides|kohlenhydrate|koolhydraten|hidratos\s*de\s*carbono|carbohidratos|carboidrati)/i,
  fiber: /^((dietary\s*)?fib(er|re)\b|fibres|ballaststoffe|vezels|voedingsvezel|fibra)/i,
  protein: /^(proteins?\b|prot[ée]ines|eiwei(ß|ss)|eiwitten|prote[íi]nas|proteine)/i,
};
const SUB = /^(saturated|saturates|trans|poly|mono|of\s*which|sugars?|total\s*sugars|added|incl|dont|davon|waarvan|de\s*las\s*cuales|di\s*cui|acides\s*gras|sucres|zucker|suikers|az[úu]cares|zuccheri|ges[äa]ttigte|verzadigde)/i;
/** Rows that head the panel or a column, never a nutrient's row: they don't compete for numbers. */
const HEADING_ROW = /nutrition|amount\s*per|serving\s*size|servings?\s*(per|size)|daily\s*value|typical\s*values?|valeurs|(per|pour|pro|je|por|para|quantity)\s*:?\s*100|n[äa]hrwert|voedingswaarde|informa[cç]|d[ée]clara|valori|hranjive|reference\s*intake|%\s*(ri|dv|ar|vd)\b|^per\b|^pour\b|^par\b|^pro\b/i;
const PANEL_HEADING = /nutrition\s*(facts|information|declaration)|amount per serving|serving size|typical values|valeurs nutritionnelles|n[äa]hrwert|voedingswaarde|informaci[óo]n nutricional|valori nutrizionali|\bper\s*100\s*(g|ml)\b/i;

const plain = (s: string) => s.replace(/^[^\p{L}]+/u, "").trim();
type NameKey = NutrientKey | "sub" | null;
function keyOf(name: string): { key: NameKey; repaired: boolean } {
  const t = plain(name);
  if (!t) return { key: null, repaired: false };
  if (SUB.test(t)) return { key: "sub", repaired: false };
  for (const k of KEYS) if (NAMES[k].test(t)) return { key: k, repaired: false };
  const r = repairNutrientName(t);
  if (r !== t) {
    if (SUB.test(r)) return { key: "sub", repaired: true };
    for (const k of KEYS) if (NAMES[k].test(r)) return { key: k, repaired: true };
  }
  return { key: null, repaired: false };
}

// ─── Words, cells and rows ──────────────────────────────────────────────────────────────────────────────────────────
const clean = (s: string) => s.replace(/[|¢©®«»_]/g, " ").replace(/[.·•…]{2,}/g, " ").replace(/\s+/g, " ").trim();
const UNIT_WORD = /^\(?(g|gr|mg|mcg|µg|kcal|keal|kj|cal|ml)\)?[.,;:)*]*$/i;
const isCellWord = (t: string) => /^[<(\[~]?\s*\d/.test(t) || UNIT_WORD.test(t) || /^(kcal|keal|kj|cal|g|mg|ml)\/[\d<(]/i.test(t) || /^[<%]/.test(t);
const isTextWord = (t: string) => /\p{L}{2,}/u.test(t) && !isCellWord(t);
const h = (b: { y0: number; y1: number }) => Math.max(1, b.y1 - b.y0);
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const vOverlap = (a: { y0: number; y1: number }, b: { y0: number; y1: number }) => overlap(a.y0, a.y1, b.y0, b.y1) / Math.min(h(a), h(b));
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

interface Amount { text: string; value: number | null; unit: string | null; inexact: boolean }
interface Cell { words: PWord[]; text: string; x0: number; y0: number; x1: number; y1: number; amounts: Amount[] }
interface Row { words: PWord[]; y0: number; y1: number; heading: boolean; inBand: boolean; cells: Cell[]; entries: Entry[] }
interface Entry { row: Row; name: string; nameWords: PWord[]; key: NameKey; repaired: boolean; inline: Cell[]; tabular: Cell[]; unit: string | null; mixed?: boolean }

/**
 * A name that holds two rows' names, as when two printed rows are read as one ("Koolhydraten/ … Glucides dont
 * saturés"): after a nutrient's name, a part of another nutrient, or a different nutrient. A row that starts with a
 * part ("Saturated Fat") names its parent after it, which is how it's printed, so that's not mixed.
 */
function mixedName(words: PWord[]): boolean {
  let first: NameKey = null;
  for (let i = 0; i < words.length; i++) {
    const t = plain(words.slice(i, i + 3).map((w) => w.text).join(" ").replace(/\//g, " "));
    const k: NameKey = SUB.test(t) ? "sub" : KEYS.find((x) => NAMES[x].test(t)) ?? null;
    if (!k) continue;
    if (!first) { first = k; if (k === "sub") return false; continue; }
    if (k !== first) return true;
  }
  return false;
}

/** Amounts in a cell's text, as text-parse.ts finds them (same pattern), percentages left out. */
function amountsIn(text: string, lessThan: boolean): Amount[] {
  const out: Amount[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z0-9.,])(<\s*)?(\d+(?:[.,]\d+)?)\s*(kcal|keal|kj|cal|mg|g|ml)?(?![a-z0-9]|\s*%)/gi)) {
    const unit = m[3] ? m[3].toLowerCase().replace(/^kj$/, "kJ").replace(/^keal$/, "kcal") : null;
    out.push({ text: m[0].trim(), value: m[1] ? null : labelNumber(m[2]), unit, inexact: !!m[1] || lessThan });
  }
  return out;
}

function box(words: PWord[]) {
  return { x0: Math.min(...words.map((w) => w.x0)), y0: Math.min(...words.map((w) => w.y0)), x1: Math.max(...words.map((w) => w.x1)), y1: Math.max(...words.map((w) => w.y1)) };
}

/** Text words into rows by vertical overlap (design 3.2.1). */
function rowsOf(words: PWord[]): Row[] {
  const rows: Row[] = [];
  for (const w of [...words].sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1))) {
    let best: Row | null = null, bestOv = 0;
    for (const r of rows) { const ov = vOverlap(w, r); if (ov > bestOv) { bestOv = ov; best = r; } }
    if (best && bestOv >= T.rowJoin) {
      best.words.push(w);
      best.y0 = median(best.words.map((x) => x.y0));
      best.y1 = median(best.words.map((x) => x.y1));
    } else rows.push({ words: [w], y0: w.y0, y1: w.y1, heading: false, inBand: false, cells: [], entries: [] });
  }
  for (const r of rows) r.words.sort((a, b) => a.x0 - b.x0);
  return rows.sort((a, b) => a.y0 - b.y0);
}

/** Cell words into cells: the words of one amount, close together on one line. */
function cellsOf(words: PWord[], textWords: PWord[]): Cell[] {
  const sorted = [...words].sort((a, b) => a.x0 - b.x0);
  const groups: PWord[][] = [];
  for (const w of sorted) {
    const g = groups.find((gr) => { const last = gr[gr.length - 1]; return vOverlap(last, w) >= 0.5 && w.x0 - last.x1 < T.cellGap * Math.max(h(last), h(w)) && w.x0 >= last.x0; });
    if (g) g.push(w); else groups.push([w]);
  }
  return groups.map((ws) => {
    const b = box(ws);
    const text = ws.map((w) => w.text).join(" ");
    // "Less than 1 g": the words right before the amount say it isn't exact.
    const before = textWords.filter((t) => t.x1 <= b.x0 + 2 && b.x0 - t.x1 < T.inlineGap * h(t) && vOverlap(t, b) >= 0.5).sort((a, c) => c.x1 - a.x1);
    const lessThan = before.length >= 1 && /^than$/i.test(before[0].text) || before.length >= 1 && /^less$/i.test(before[0].text);
    return { words: ws, text, ...b, amounts: amountsIn(text, lessThan) };
  }).filter((c) => c.amounts.length > 0);
}

// ─── Headings (design 3.3) ──────────────────────────────────────────────────────────────────────────────────────────
type Heading = { basis: Basis | "ignore" | "unknown"; text: string; serving: { amount: number; unit: string; printed: string } | null };
/** A portion's own word. "Per", "pour" or "pro" alone says nothing about the basis ("Pro/Pour" over "100g"). */
const PORTION = /portion|serving|portie|porci|porzione|biscuit|slice|piece|\bbar\b|\bcan\b|\bcup\b|\bpot\b|becher|tranche|stuk|st[üu]ck|sachet|bottle|glass|tbsp|tsp|cake|pack|bag|pouch|container/i;
export function classifyHeading(raw: string): Heading {
  const text = raw.replace(/\s+/g, " ").trim();
  if (/%|\bri\b|ri\*|reference|intake|\bar\b|ar\*|\bdv\b|\bvd\b|apport|\bvnr\b|\bnrv\b|\bgda\b|\brda\b/i.test(text)) return { basis: "ignore", text, serving: null };
  const hundred = /(?<![\d.,])100\s*(g|ml|gr)\b/i.exec(text) ?? /(?<![\d.,])100\s*(ml)l\b/i.exec(text);
  const metric = [...text.matchAll(/(?<![\d.,/])(\d+(?:[.,]\d+)?)\s*(g|ml)\b/gi)].map((m) => ({ amount: labelNumber(m[1]), unit: m[2].toLowerCase(), printed: m[0] })).filter((m) => m.amount !== null && m.amount !== 100);
  if (hundred && (metric.length || /portion|serving|portie|porci|porzione/i.test(text))) return { basis: "unknown", text, serving: null };
  if (hundred) return { basis: hundred[1].toLowerCase().startsWith("ml") ? "per_100ml" : "per_100g", text, serving: null };
  if (metric.length > 1 && metric.some((m) => m.amount !== metric[0].amount)) return { basis: "unknown", text, serving: null };
  if (metric.length) {
    // The portion's own size: bracketed ("Per bar (40g)"), or last, after "per" or a portion word ("per 2 cakes 25g").
    // Any other amount (a pack weight printed above the column) says nothing certain about the portion (review L2).
    const m = metric[0];
    const bracketed = new RegExp(`\\(\\s*${m.printed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\)`).test(text);
    const lastAfterPer = text.endsWith(m.printed) && /\b(per|pour|pro|je|par|por)\b/i.test(text.slice(0, text.length - m.printed.length));
    const alone = text.replace(/^(per|pour|pro|je|par|por)\b\s*/i, "") === m.printed;
    if (bracketed || lastAfterPer || alone) return { basis: "per_serving", text, serving: { amount: m.amount!, unit: m.unit, printed: text.slice(0, 200) } };
    return PORTION.test(text) ? { basis: "per_serving", text, serving: null } : { basis: "unknown", text, serving: null };
  }
  if (PORTION.test(text)) return { basis: "per_serving", text, serving: null };
  return { basis: "unknown", text, serving: null };
}

interface Col { cells: Cell[]; x0: number; x1: number; heading: Heading }
function columnsOf(cells: Cell[]): Col[] {
  const cols: Col[] = [];
  const core = (c: Col) => { c.x0 = median(c.cells.map((x) => x.x0)); c.x1 = median(c.cells.map((x) => x.x1)); };
  for (const cell of [...cells].sort((a, b) => a.x0 + a.x1 - (b.x0 + b.x1))) {
    let best: Col | null = null, bestOv = 0;
    for (const c of cols) { const ov = overlap(cell.x0, cell.x1, c.x0, c.x1) / Math.max(1, Math.min(cell.x1 - cell.x0, c.x1 - c.x0)); if (ov > bestOv) { bestOv = ov; best = c; } }
    if (best && bestOv >= 0.5) { best.cells.push(cell); core(best); } else cols.push({ cells: [cell], x0: cell.x0, x1: cell.x1, heading: { basis: "unknown", text: "", serving: null } });
  }
  return cols.sort((a, b) => a.x0 - b.x0);
}
const colOf = (cols: Col[], cell: Cell) => cols.find((c) => c.cells.includes(cell))!;
/** A cell that reaches into another column by more than T.straddle of its width belongs to neither. */
const straddles = (cols: Col[], cell: Cell) => {
  const own = colOf(cols, cell);
  return cols.some((c) => c !== own && overlap(cell.x0, cell.x1, c.x0, c.x1) > T.straddle * Math.max(1, cell.x1 - cell.x0));
};

// Copied from text-parse.ts at c2ac637 (not exported there).
const SPLIT_FIGURE = "The calorie figure was split over two lines in reading, so part of it may be missing. Please check the label.";
const STROKE = "[|¦!\\[\\](Il]";
const STROKE_BEFORE_COUNT = new RegExp(`${STROKE}\\d+(?:[.,]\\d+)?[\\s|_]+servings?[\\s|_]+per[\\s|_]+container|servings?[\\s|_]+per[\\s|_]+container[\\s:|_]*(?:about[\\s|_]*)?${STROKE}\\d`, "i");
const STROKE_COUNT = "A mark stands right before this count, and it may be a misread 1 (14 read as 4), so it isn't certain. Please check the label.";

// ─── The parser ─────────────────────────────────────────────────────────────────────────────────────────────────────
export interface PositionalResult { extraction: LabelExtraction; lines: string[] }

export function parsePositioned(input: PWord[], trace?: (line: string) => void): PositionalResult {
  const words = input.map((w) => ({ ...w, text: clean(w.text) })).filter((w) => w.text && w.x1 > w.x0 && w.y1 > w.y0);
  let text = words.filter((w) => isTextWord(w.text));
  let cellWords = words.filter((w) => !isTextWord(w.text) && /[\dgkKlm<%]/.test(w.text));

  // The panel's name column (design 3.2.4): text left of it (another panel, a list of ingredients) is not the table's.
  const first = rowsOf(text);
  const nameStarts: number[] = [];
  for (const r of first) {
    r.words.forEach((w, i) => {
      const k = keyOf(r.words.slice(i, i + 3).map((x) => x.text).join(" ")).key;
      if (k && k !== "sub" && (i === 0 || r.words[i - 1].x1 < w.x0 - 2 * h(w))) nameStarts.push(w.x0);
    });
  }
  const textH = median(text.map(h));
  const sortedStarts = [...nameStarts].sort((a, b) => a - b);
  const nameLeft = sortedStarts.length >= 2 ? sortedStarts[Math.floor(sortedStarts.length / 4)] - textH : -Infinity;
  text = text.filter((w) => w.x1 >= nameLeft);
  cellWords = cellWords.filter((w) => w.x1 >= nameLeft);

  const rows = rowsOf(text);
  for (const r of rows) {
    const t = r.words.map((w) => w.text).join(" ");
    r.heading = HEADING_ROW.test(t) && !KEYS.some((k) => NAMES[k].test(plain(t)));
    r.inBand = r.words.some((w) => w.x0 >= nameLeft - textH && w.x0 <= (Number.isFinite(nameLeft) ? nameLeft + 8 * textH : Infinity));
  }
  const cells = cellsOf(cellWords, text);

  // Each cell to a row: next to the word before it ("Total Fat 16g"), or by vertical overlap, unambiguously (3.4).
  const inline = new Map<Cell, { row: Row; after: PWord }>();
  const tabular = new Map<Cell, Row>();
  const ambiguous: { cell: Cell; rows: Row[] }[] = [];
  const orphans: Cell[] = [];
  const loose: Cell[] = [];
  for (const c of cells) {
    const left = text.filter((w) => w.x1 <= c.x0 + 2 && vOverlap(w, c) >= 0.5).sort((a, b) => b.x1 - a.x1)[0];
    if (left && c.x0 - left.x1 < T.inlineGap * h(left)) {
      const row = rows.find((r) => r.words.includes(left))!;
      inline.set(c, { row, after: left });
      continue;
    }
    loose.push(c);
  }
  // The numbers of one printed row, across its columns, are placed together, as a line (they share one row or none).
  const valueLines: Cell[][] = [];
  for (const c of [...loose].sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1))) {
    const line = valueLines.find((l) => vOverlap(c, { y0: median(l.map((x) => x.y0)), y1: median(l.map((x) => x.y1)) }) >= 0.5);
    if (line) line.push(c); else valueLines.push([c]);
  }
  type Block = { y0: number; y1: number; first: { y0: number; y1: number } };
  const extOf = (line: Cell[]) => ({ y0: median(line.map((x) => x.y0)), y1: median(line.map((x) => x.y1)) });
  const mid = (b: { y0: number; y1: number }) => (b.y0 + b.y1) / 2;
  // Where a line of numbers sits on a name: level with the name's centre, or with its first line (a name over two
  // lines), whichever is nearer. Signed: negative is above.
  const offsetOf = (c: number, b: Block) => { const a = c - mid(b), f = c - mid(b.first); return Math.abs(a) <= Math.abs(f) ? a : f; };
  const candidatesFor = (line: Cell[], c: number, blocks: Map<Row, Block>) => {
    const x0 = Math.min(...line.map((x) => x.x0));
    return [...blocks].filter(([r]) => !r.heading && r.inBand && r.words.some((w) => w.x1 <= x0)).map(([r, b]) => ({ r, b, d: offsetOf(c, b) })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  };
  // A name printed over two or three lines is one block: a line below a row, close to it, naming nothing itself, not
  // a part ("- of which …") and nearest to no line of numbers itself (design 3.2.2).
  const blocks = new Map<Row, Block>(rows.map((r) => [r, { y0: r.y0, y1: r.y1, first: { y0: r.y0, y1: r.y1 } }]));
  // Spacing of the named rows, before any merging: a continuation line is nearer to its name than rows are to each other.
  const namedMids = rows.filter((r) => !r.heading && r.inBand && keyOf(r.words.map((w) => w.text).join(" ")).key).map(mid);
  const pitch0 = median(namedMids.slice(1).map((y, i) => y - namedMids[i]).filter((g) => g > 0)) || 3 * textH;
  const anchored = new Set(valueLines.map((l) => { const e = extOf(l); const best = candidatesFor(l, mid(e), blocks)[0]; return best && vOverlap(e, best.b) > 0 ? best.r : null; }).filter(Boolean));
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!blocks.has(r) || r.heading) continue;
    for (let j = i + 1; j < rows.length; j++) {
      const n = rows[j], b = blocks.get(r)!;
      const t = n.words.map((w) => w.text).join(" ");
      if (n.heading || anchored.has(n) || mid(n) - mid({ y0: b.y1 - h(r), y1: b.y1 }) > 0.75 * pitch0 || keyOf(t).key !== null || /^[-–—]/.test(t) || n.words[0].x0 < r.words[0].x0 - h(r)) break;
      b.y1 = n.y1;
      blocks.delete(n);
    }
  }
  // Distances are measured in the table's own row spacing (pitch), not in box heights, which differ between engines.
  const named = [...blocks].filter(([r]) => !r.heading && r.inBand).map(([, b]) => mid(b)).sort((a, b) => a - b);
  const gaps = named.slice(1).map((y, i) => y - named[i]).filter((g) => g > 0);
  const pitch = median(gaps) || 2 * textH;
  const pitchAt = (b: Block) => {
    const c = mid(b);
    const near = named.filter((y) => Math.abs(y - c) > 1).map((y) => Math.abs(y - c));
    return near.length ? Math.min(...near) : pitch;
  };
  // A table photographed in perspective or on a curve drifts: its lines sit a little higher at the top and lower at the
  // bottom. That drift (a slope, Theil-Sen) is allowed for; a shift of the whole table (Marmite) never is.
  const pairs = valueLines.map((l) => { const c = mid(extOf(l)); const best = candidatesFor(l, c, blocks)[0]; return best && Math.abs(best.d) <= 0.5 * pitchAt(best.b) ? { y: c, o: best.d } : null; }).filter((p): p is { y: number; o: number } => !!p);
  const slopes: number[] = [];
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) if (Math.abs(pairs[j].y - pairs[i].y) > 1) slopes.push((pairs[j].o - pairs[i].o) / (pairs[j].y - pairs[i].y));
  const slope = pairs.length >= 3 ? median(slopes) : 0;
  const yMid = median(pairs.map((p) => p.y));
  const shift = pairs.length ? median(pairs.map((p) => p.o - slope * (p.y - yMid))) : 0;
  const span = pairs.length ? Math.max(...pairs.map((p) => p.y)) - Math.min(...pairs.map((p) => p.y)) : 0;
  const tooMuchDrift = Math.abs(slope) * span > T.maxDrift * pitch;

  const energyUnits = (line: Cell[]) => new Set(line.flatMap((c) => c.amounts.map((a) => (a.unit === "cal" ? "kcal" : a.unit))));
  const energyOnly = (line: Cell[]) => { const u = energyUnits(line); return u.size === 1 && (u.has("kcal") || u.has("kJ")); };
  const placed: { line: Cell[]; row: Row; offset: number }[] = [];
  let doubtful = 0;
  for (const line of valueLines) {
    const raw = extOf(line);
    const drift = slope * (mid(raw) - yMid);
    const ext = { y0: raw.y0 - drift, y1: raw.y1 - drift };
    // Numbers on a heading row ("100g   30g") are part of the headings, not values.
    if (rows.some((r) => r.heading && vOverlap(raw, r) >= 0.5)) { orphans.push(...line); continue; }
    const candidates = candidatesFor(line, mid(ext), blocks);
    const best = candidates[0];
    const rawBest = candidatesFor(line, mid(raw), blocks)[0];
    if (best && rawBest && rawBest.r !== best.r) { doubtful++; for (const c of line) ambiguous.push({ cell: c, rows: [best.r, rawBest.r] }); continue; }
    if (!best || Math.abs(best.d) > pitchAt(best.b)) { orphans.push(...line); continue; }
    const p = pitchAt(best.b);
    // Level with one name (within T.offset of the row spacing), clearly nearer to it than to the next (T.margin).
    const clear = !candidates[1] || Math.abs(candidates[1].d) - Math.abs(best.d) >= T.margin * p;
    if (Math.abs(best.d) <= T.offset * p && clear && vOverlap(ext, best.b) > 0) placed.push({ line, row: best.r, offset: best.d / p });
    // Energy's second line ("1839kJ" then "438kcal" below it, design 3.5): its units name its row, when one energy
    // row is near and the line sits below it, nearer to it than the following row is.
    else if (energyOnly(line) && (() => {
      const near = candidates.filter((x) => Math.abs(x.d) <= pitchAt(x.b));
      const en = near.filter((x) => keyOf(x.r.words.map((w) => w.text).join(" ")).key === "kcal");
      return en.length === 1 && en[0].d > 0 && en[0].d < pitchAt(en[0].b);
    })()) {
      const en = candidates.find((x) => keyOf(x.r.words.map((w) => w.text).join(" ")).key === "kcal")!;
      placed.push({ line, row: en.r, offset: 0 });
    }
    else { doubtful++; for (const c of line) ambiguous.push({ cell: c, rows: candidates.filter((x) => Math.abs(x.d) <= 0.7 * pitchAt(x.b)).map((x) => x.r) }); }
  }
  // Two lines on one name, or a table whose lines all sit off level the same way (values printed between the names,
  // as on Marmite), or drift too far to allow for: then no line's row is certain. Also when many lines can't be
  // placed: the geometry that placed the others isn't trustworthy either.
  const skewed = Math.abs(shift) > T.tableOffset * pitch || tooMuchDrift || (doubtful >= 2 && doubtful >= T.tableDoubt * (doubtful + placed.length));
  for (const p of placed) {
    // Lines that share a row are in doubt, except energy's kJ and kcal lines, whose units tell them apart.
    const same = placed.filter((q) => q.row === p.row);
    const shared = same.length > 1 && !(same.length === 2 && same.every((q) => energyOnly(q.line)) && [...energyUnits(same[0].line)][0] !== [...energyUnits(same[1].line)][0]);
    if (skewed || shared) for (const c of p.line) ambiguous.push({ cell: c, rows: [p.row] });
    else for (const c of p.line) tabular.set(c, p.row);
  }

  // Entries: a row's name, and a new one after each amount in running text ("…(46 kcal), Protein 0 g").
  for (const r of rows) {
    const tokens: ({ w: PWord } | { c: Cell })[] = [...r.words.map((w) => ({ w })), ...[...inline].filter(([, v]) => v.row === r).map(([c]) => ({ c }))]
      .sort((a, b) => ("w" in a ? a.w.x0 : a.c.x0) - ("w" in b ? b.w.x0 : b.c.x0));
    let cur: Entry | null = null;
    let afterCell = true;
    for (const t of tokens) {
      if ("w" in t) {
        if (afterCell || !cur) { cur = { row: r, name: "", nameWords: [], key: null, repaired: false, inline: [], tabular: [], unit: null }; r.entries.push(cur); }
        cur.nameWords.push(t.w);
        afterCell = false;
      } else if (cur) { cur.inline.push(t.c); afterCell = true; }
    }
    for (const e of r.entries) {
      e.name = e.nameWords.map((w) => w.text).join(" ");
      Object.assign(e, keyOf(e.name));
      if (e.key && e.key !== "sub" && mixedName(e.nameWords)) e.mixed = true;
    }
  }
  for (const [c, r] of tabular) {
    const e = [...r.entries].reverse().find((x) => x.nameWords[0].x0 < c.x0) ?? r.entries[0];
    e?.tabular.push(c);
  }

  // Units printed in the row (design 3.5): in the name ("Fat (g)", "Energy kcal"), or a lone unit word in the row,
  // or in a continuation line of the name directly below it that holds no number ("Grasse/Vetten (g)").
  const unitIn = (s: string) => {
    const units = [...s.matchAll(/(?:^|[\s(/])(kcal|kj|mg|g|ml)(?=$|[\s)/,.:])/gi)].map((m) => m[1].toLowerCase());
    const set = new Set(units);
    return set.size === 1 ? units[0].replace("kj", "kJ") : set.size > 1 ? "mixed" : null;
  };
  const rowIndex = (r: Row) => rows.indexOf(r);
  for (const r of rows) {
    for (const e of r.entries) {
      const lone = cellWords.filter((w) => UNIT_WORD.test(w.text) && vOverlap(w, r) >= T.rowOwn && w.x0 > e.nameWords[0].x0 && (!e.tabular.length || w.x1 <= Math.min(...e.tabular.map((c) => c.x0))) && !cells.some((c) => c.words.includes(w))).map((w) => w.text).join(" ");
      let unit = unitIn(`${e.name} ${lone}`);
      if (!unit && e.tabular.length) {
        for (const next of rows.slice(rowIndex(r) + 1, rowIndex(r) + 3)) {
          if (next.y0 - r.y1 > 1.2 * h(r) || next.entries.some((x) => x.inline.length || x.tabular.length || (x.key && x.key !== null))) break;
          unit = unitIn(next.words.map((w) => w.text).join(" "));
          if (unit) break;
        }
      }
      e.unit = unit;
    }
  }

  const entries = rows.flatMap((r) => r.entries);
  const tableRows = entries.filter((e) => e.tabular.length && e.key).map((e) => e.row);
  // The table starts at its first named nutrient row (with numbers or not): headings are the words above it.
  const namedRows = entries.filter((e) => e.key && e.key !== "sub" && e.row.inBand !== false && !e.row.heading).map((e) => e.row);
  const firstTable = tableRows.length && namedRows.length ? namedRows.reduce((a, b) => (a.y0 < b.y0 ? a : b)) : null;

  // Columns of the table, and their headings above the first table row, stacked over several lines (3.3).
  const tabularCells = entries.filter((e) => e.key || e.row.inBand).flatMap((e) => e.tabular);
  const ambiguousCells = ambiguous.map((a) => a.cell);
  const cols = columnsOf([...tabularCells, ...ambiguousCells]);
  // Two neighbouring columns that never both hold a number on one row, and touch, are one column whose numbers'
  // positions were placed only roughly (PaddleOCR places words inside a region by their share of its characters).
  const rowsOfCell = (c: Cell): Row[] => { const t = tabular.get(c); return t ? [t] : ambiguous.filter((a) => a.cell === c).flatMap((a) => a.rows); };
  for (let i = 0; i + 1 < cols.length;) {
    const a = cols[i], b = cols[i + 1];
    const w = Math.max(a.x1 - a.x0, b.x1 - b.x0, textH);
    const together = a.cells.some((c) => rowsOfCell(c).some((r) => b.cells.some((d) => rowsOfCell(d).includes(r))))
      || a.cells.concat(b.cells).some((c) => !rowsOfCell(c).length);
    if (!together && b.x0 - a.x1 < 0.25 * w) {
      a.cells.push(...b.cells);
      a.x0 = median(a.cells.map((x) => x.x0)); a.x1 = median(a.cells.map((x) => x.x1));
      cols.splice(i + 1, 1);
    } else i++;
  }
  if (firstTable) {
    const rowH = h(firstTable);
    const inReach = (w: { y0: number; y1: number }) => (w.y0 + w.y1) / 2 < firstTable.y0 && (w.y0 + w.y1) / 2 > firstTable.y0 - T.headingReach * rowH;
    // Words above the table, numbers among them ("per 100g", "(40g)").
    // Not a number already placed on a row (values may sit a little above their names).
    const placedCells = [...[...tabular].filter(([, r]) => !r.heading).map(([c]) => c), ...[...inline].filter(([, v]) => !v.row.heading).map(([c]) => c), ...ambiguous.map((a) => a.cell)];
    const inPlaced = (w: PWord) => placedCells.some((c) => overlap(w.x0, w.x1, c.x0, c.x1) > 0 && overlap(w.y0, w.y1, c.y0, c.y1) > 0);
    const above: PWord[] = words.filter((w) => inReach(w) && !inPlaced(w));
    // Each word on its own: word spacing and the gap between two headings are often the same.
    const phrases: PWord[][] = above.map((w) => [w]);
    // Each column owns the band from halfway to its left neighbour to halfway to its right one; a word belongs to
    // the column whose band holds its centre (headings are centred over, or a little beside, their numbers).
    // A column of percentages (%RI, %DV) holds no values, but owns its own heading: it is a band too, its phrases dropped.
    const pct = words.filter((w) => /^\d+(?:[.,]\d+)?%\*?$/.test(w.text) && w.y1 > firstTable.y0 && w.x0 > nameLeft).sort((a, b) => a.x0 - b.x0);
    const ghosts: { c: Col | null; x0: number; x1: number }[] = [];
    for (const w of pct) {
      const g = ghosts.find((x) => overlap(w.x0, w.x1, x.x0, x.x1) > 0);
      if (g) { g.x0 = Math.min(g.x0, w.x0); g.x1 = Math.max(g.x1, w.x1); } else ghosts.push({ c: null, x0: w.x0, x1: w.x1 });
    }
    const valueSpans = cols.map((c) => ({ c: c as Col | null, x0: Math.min(...c.cells.map((x) => x.x0)), x1: Math.max(...c.cells.map((x) => x.x1)) }));
    const span = [...valueSpans, ...ghosts.filter((g) => valueSpans.every((v) => overlap(g.x0, g.x1, v.x0, v.x1) <= 0))].sort((a, b) => a.x0 - b.x0);
    const bands = span.map((s, i) => {
      const reach = 1.5 * Math.max(s.x1 - s.x0, 2 * rowH);
      return { c: s.c, lo: i ? (span[i - 1].x1 + s.x0) / 2 : s.x0 - reach, hi: i + 1 < span.length ? (s.x1 + span[i + 1].x0) / 2 : s.x1 + reach };
    });
    const mine = new Map<Col | null, PWord[]>([[null, []], ...cols.map((c) => [c, []] as [Col, PWord[]])]);
    for (const p of phrases) {
      const cx = (Math.min(...p.map((w) => w.x0)) + Math.max(...p.map((w) => w.x1))) / 2;
      const b = bands.find((x) => cx >= x.lo && cx < x.hi);
      if (b) mine.get(b.c)!.push(...p);
    }
    for (const c of cols) c.heading = classifyHeading(mine.get(c)!.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map((w) => w.text).join(" "));
  }
  // Two portion columns, or two per-100 columns, can't be told apart: then none of them is used (3.3.5).
  for (const basis of ["per_serving", "per_100g", "per_100ml"] as const) {
    const same = cols.filter((c) => c.heading.basis === basis);
    if (same.length > 1) for (const c of same) c.heading = { ...c.heading, basis: "unknown" };
  }
  // Panel-wide basis, for a label whose amounts follow their names (US panels, running text, dotted leaders).
  const allText = rowsOf(words).map((r) => r.words.map((w) => w.text).join(" ")).join("\n");
  const hasPer100 = /(per|pour|pro|je|por|para)\s*:?\s*100\s*(g|ml)\b/i.exec(allText);
  const hasServing = /serving\s*size|amount\s*per\s*serving|per\s*serving|por\s*porci[óo]n|servings?\s*per/i.test(allText);
  const otherBasis = PORTION.test(allText) || /\b(per|pour|pro|je|par|por)\b\s*:?\s*(?!100\s*(g|ml)\b)[^\s:]/i.test(allText.replace(/(per|pour|pro|je|por|para)\s*:?\s*100\s*(g|ml)\b/gi, ""));
  const inlineBasis: Basis = hasPer100 && !hasServing && !otherBasis ? (hasPer100[2].toLowerCase() === "ml" ? "per_100ml" : "per_100g") : hasServing && !hasPer100 ? "per_serving" : "other";
  // One value column, its heading not over it ("per 100 ml:" printed over the names): the panel's one basis.
  const notIgnored = cols.filter((c) => c.heading.basis !== "ignore");
  if (notIgnored.length === 1 && notIgnored[0].heading.basis === "unknown" && inlineBasis !== "other") notIgnored[0].heading = { ...notIgnored[0].heading, basis: inlineBasis };
  const valueCols = cols.filter((c) => c.heading.basis !== "ignore" && c.heading.basis !== "unknown");

  // Energy on two lines: "Energy 1839kJ 184kJ" then, with no name of its own, "438kcal 44kcal" (3.5).
  const energy = entries.filter((e) => e.key === "kcal");
  for (const e of energy) {
    const below = orphans.filter((c) => c.y0 >= e.row.y1 - 0.3 * h(e.row) && c.y0 - e.row.y1 < 1.0 * h(e.row) && c.amounts.every((a) => a.unit === "kcal" || a.unit === "cal"));
    const nextRow = rows[rowIndex(e.row) + 1];
    for (const c of below) if (!nextRow || c.y1 <= nextRow.y0 + 0.3 * h(nextRow)) { e.tabular.push(c); orphans.splice(orphans.indexOf(c), 1); }
  }
  // Re-cluster with those cells, as they belong to the energy row's columns.
  for (const e of energy) for (const c of e.tabular) if (!cols.some((col) => col.cells.includes(c))) {
    const col = cols.map((x) => ({ x, ov: overlap(c.x0, c.x1, x.x0, x.x1) / Math.max(1, Math.min(c.x1 - c.x0, x.x1 - x.x0)) })).sort((a, b) => b.ov - a.ov)[0];
    if (col && col.ov >= 0.5) col.x.cells.push(c);
  }

  const inlineEntries = entries.filter((e) => e.key && e.key !== "sub" && e.inline.length);
  const tableMode = valueCols.length > 0;

  const keyEntries = (k: NutrientKey) => entries.filter((e) => e.key === k && e.row.inBand !== false);
  const field = (k: NutrientKey, cellsFor: (e: Entry) => Cell[] | null, rowTouched: (e: Entry) => boolean): NField => {
    const found = keyEntries(k);
    if (!found.length) return absent();
    if (found.some((e) => e.mixed)) return unreadable(found[0].name, "This row's name holds two rows' names, so which amounts belong to it isn't known.");
    const withCells = found.map((e) => ({ e, cells: cellsFor(e) })).filter((x) => x.cells && x.cells.length);
    if (found.some((e) => rowTouched(e))) return unreadable(found[0].name, "A number here isn't clearly on this row or in this column, so which value belongs here isn't known.");
    if (!withCells.length) return unreadable(found[0].name, "No amount was found for this column.");
    let pick = withCells;
    if (k === "kcal" && withCells.length > 1) {
      const kcalRows = withCells.filter((x) => x.e.unit === "kcal" || x.cells!.some((c) => c.amounts.some((a) => a.unit === "kcal" || a.unit === "cal")));
      if (kcalRows.length === 1) pick = kcalRows;
    }
    if (pick.length > 1) return unreadable(found[0].name, "This nutrient is named on more than one row with amounts, so which one is meant isn't known.");
    const { e, cells: cs } = pick[0];
    const amts = cs!.flatMap((c) => c.amounts.map((a) => ({ a, c })));
    const printed = (x: { a: Amount; c: Cell }) => x.a.text;
    if (k === "kcal") {
      const unitOf = (a: Amount) => a.unit ?? (e.unit === "kcal" || e.unit === "kJ" ? e.unit : null);
      const kcal = amts.filter((x) => unitOf(x.a) === "kcal" || unitOf(x.a) === "cal");
      const kj = amts.filter((x) => unitOf(x.a) === "kJ");
      const bare = amts.filter((x) => !unitOf(x.a));
      if (kcal.length > 1 || kj.length > 1) return unreadable(e.name, "More than one energy figure here, so which belongs here isn't known.");
      const t = kcal[0] ?? kj[0];
      if (t) {
        if (t.a.inexact || t.a.value === null) return unreadable(printed(t), "This isn't an exact amount, so nothing was assumed.");
        return read(t.a.value, kcal[0] ? "kcal" : "kJ", printed(t));
      }
      if (bare.length === 1 && /^(calories|cal\b)/i.test(plain(e.name))) {
        if (bare[0].a.inexact || bare[0].a.value === null) return unreadable(printed(bare[0]), "This isn't an exact amount, so nothing was assumed.");
        return read(bare[0].a.value, "kcal", `${plain(e.name).split(/\s/)[0]} ${printed(bare[0])}`);
      }
      return unreadable(e.name, "The energy unit couldn't be read, so it isn't known whether this is kcal or kJ.");
    }
    if (amts.length !== 1) return unreadable(e.name, "More than one amount here, so which belongs here isn't known.");
    const { a, c } = amts[0];
    if (a.inexact || a.value === null) return unreadable(c.text, "This isn't an exact amount, so nothing was assumed.");
    const unit = a.unit ?? (e.unit === "g" || e.unit === "mg" ? e.unit : null);
    if (a.unit && e.unit && e.unit !== "mixed" && a.unit !== e.unit && !(a.unit === "g" && e.unit === "g")) return unreadable(c.text, "Two different units are printed for this amount.");
    if (unit === "g" || unit === "mg") return read(a.value, unit, a.text);
    if (!unit) return unreadable(c.text, "The unit wasn't printed with this amount, and isn't printed for its row, so it isn't known.");
    return unreadable(c.text, "The unit isn't one this nutrient is measured in.");
  };

  if (trace) {
    const r0 = (n: number) => Math.round(n);
    trace(`nameLeft ${r0(nameLeft)} textH ${r0(textH)} tableMode ${tableMode} inlineBasis ${inlineBasis}`);
    for (const r of rows) trace(`ROW y${r0(r.y0)}-${r0(r.y1)}${r.heading ? " H" : ""}${r.inBand ? "" : " out"} | ${r.entries.map((e) => `[${e.key ?? "-"}${e.unit ? " u=" + e.unit : ""}] ${e.name} :: inline ${e.inline.map((c) => c.text).join(" ; ")} :: tab ${e.tabular.map((c) => `${c.text}@${r0(c.x0)}-${r0(c.x1)}`).join(" ; ")}`).join(" || ")}`);
    for (const a of ambiguous) trace(`AMBIG ${a.cell.text} y${r0(a.cell.y0)}-${r0(a.cell.y1)} rows ${a.rows.map((r) => r.words.map((w) => w.text).join(" ").slice(0, 20)).join(" / ")}`);
    for (const c of orphans) trace(`ORPHAN ${c.text} y${r0(c.y0)}-${r0(c.y1)} x${r0(c.x0)}`);
    for (const c of cols) trace(`COL x${r0(c.x0)}-${r0(c.x1)} n=${c.cells.length} ${c.heading.basis} "${c.heading.text}"`);
  }
  let columns: (Column & { _serving?: Heading["serving"] })[] = [];
  if (tableMode) {
    columns = valueCols.map((col) => {
      const touched = (e: Entry) => ambiguous.some((a) => a.rows.includes(e.row) && overlap(a.cell.x0, a.cell.x1, col.x0, col.x1) > 0)
        || e.tabular.some((c) => col.cells.includes(c) && straddles(cols, c))
        || e.tabular.some((c) => !col.cells.includes(c) && cols.every((x) => !x.cells.includes(c)) && overlap(c.x0, c.x1, col.x0, col.x1) > 0);
      // A one-column panel may print some amounts after their names and others in the column (a US panel's
      // "Calories      190", then "Total Fat 16g"): a row with nothing in any column, and the panel's basis the
      // column's, takes the amount following its name.
      const single = valueCols.length === 1 && cols.length === 1 && col.heading.basis === inlineBasis;
      const cellsFor = (e: Entry) => {
        const own = e.tabular.filter((c) => col.cells.includes(c) && !straddles(cols, c));
        return own.length || e.tabular.length || !single || !e.inline.length ? own : [e.inline[0]];
      };
      return {
        basis: col.heading.basis as Basis, printedHeading: col.heading.text.slice(0, 200) || null, _serving: col.heading.serving,
        kcal: field("kcal", cellsFor, touched), protein: field("protein", cellsFor, touched), carbs: field("carbs", cellsFor, touched), fat: field("fat", cellsFor, touched), fiber: field("fiber", cellsFor, touched),
      };
    });
  } else if (inlineEntries.length || entries.some((e) => e.key === "kcal" && e.tabular.length)) {
    // One column. An amount following its name; or, with none, the row's only amount ("Calories      160").
    const cellsFor = (e: Entry) => (e.inline.length && e.tabular.length ? [...e.inline, ...e.tabular] : e.inline.length ? e.inline : e.tabular);
    const touched = (e: Entry) => cols.length > 1 || ambiguous.some((a) => a.rows.includes(e.row));
    columns = [{
      basis: inlineBasis, printedHeading: null,
      kcal: field("kcal", cellsFor, touched), protein: field("protein", cellsFor, touched), carbs: field("carbs", cellsFor, touched), fat: field("fat", cellsFor, touched), fiber: field("fiber", cellsFor, touched),
    }];
  }

  // Production's guards that live in parseLabelText, not in voteReadings (review H3), copied:
  //  - CR-0023: a "Calories" figure of one or two digits under a line ending in a bare number may be the tail of a
  //    figure split over two lines ("Amount Per Serving 1" / "Calories 70"): unreadable, never rebuilt.
  const allRows = rowsOf(words);
  const kcalEntry = entries.find((e) => e.key === "kcal" && /^(calories|cal\b)/i.test(plain(e.name)));
  if (kcalEntry) {
    const c = mid(kcalEntry.row);
    const above = allRows.filter((r) => mid(r) < c - 0.5 * h(kcalEntry.row)).sort((a, b) => mid(b) - mid(a))[0];
    if (splitAbove(above?.words.map((w) => w.text).join(" "))) {
      columns = columns.map((col) => (col.kcal.status === "read" && col.kcal.value !== null && col.kcal.value < 100 ? { ...col, kcal: unreadable(col.kcal.printed ?? kcalEntry.name, SPLIT_FIGURE) } : col));
    }
  }

  // Lines of text, rows in order, for the serving size and for the record.
  const lines = rows.map((r) => [...r.words, ...cells.filter((c) => inline.get(c)?.row === r || tabular.get(c) === r)].sort((a, b) => a.x0 - b.x0).map((x) => ("words" in x ? x.text : x.text)).join(" "));

  // Serving size: a "serving size" line, as text-parse.ts reads it; or the portion column's own amount (3.6.1).
  let servingSize: LabelExtraction["servingSize"] = { status: "absent", amount: null, unit: null, printed: null, reason: null };
  const printedServingLine = lines.find((l) => /serving size/i.test(l));
  const servingLine = printedServingLine ?? lines.map(repairServingName).find((l) => /serving size/i.test(l));
  const headingServing = columns.find((c) => c.basis === "per_serving" && c._serving)?._serving ?? null;
  if (servingLine) {
    const rest = servingLine.replace(/.*serving size/i, "").trim();
    const metric = /\((\d+(?:[.,]\d+)?)\s*(g|ml)\)/i.exec(rest) ?? (printedServingLine ? /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(rest) : null);
    const amount = metric ? labelNumber(metric[1]) : null;
    servingSize = amount !== null && amount > 0 && metric
      ? { status: "read", amount, unit: metric[2].toLowerCase(), printed: rest.slice(0, 200), reason: null }
      : { status: "unreadable", amount: null, unit: null, printed: rest.slice(0, 200) || servingLine.slice(0, 200), reason: "The amount and unit of a serving couldn't be read with certainty." };
    if (servingSize.status === "read" && headingServing && (headingServing.amount !== servingSize.amount || headingServing.unit !== servingSize.unit)) {
      servingSize = { status: "unreadable", amount: null, unit: null, printed: servingSize.printed, reason: "The serving size and the portion column's heading don't agree." };
    }
  } else if (headingServing) {
    servingSize = { status: "read", amount: headingServing.amount, unit: headingServing.unit, printed: headingServing.printed, reason: null };
  }

  let servingsPerContainer: LabelExtraction["servingsPerContainer"] = { status: "absent", value: null, printed: null, reason: null };
  for (const l of lines) {
    const m = /((?:about\s+)?(\d+(?:[.,]\d+)?)\s+servings?\s+per\s+container)/i.exec(l) ?? /(servings?\s+per\s+container\s*(?:about\s*)?(\d+(?:[.,]\d+)?))/i.exec(l);
    const value = m ? labelNumber(m[2]) : null;
    if (m && value !== null) { servingsPerContainer = { status: "read", value, printed: m[1].slice(0, 200), reason: null }; break; }
  }
  //  - "About |4 servings per container": a mark glued to the count may be a misread 1 (14 read as 4). Judged on the
  //    words as the engine gave them, before clean() took the marks out.
  if (servingsPerContainer.status === "read" && rowsOf(input.filter((w) => w.text)).some((r) => STROKE_BEFORE_COUNT.test(r.words.map((w) => w.text).join(" ")))) {
    servingsPerContainer = { status: "unreadable", value: null, printed: servingsPerContainer.printed, reason: STROKE_COUNT };
  }

  // A label: two of the five nutrients named as printed, or (names repaired) beside a panel's heading, as text-parse.ts.
  const asPrinted = new Set(entries.filter((e) => e.key && e.key !== "sub" && !e.repaired).map((e) => e.key));
  const anyName = new Set(entries.filter((e) => e.key && e.key !== "sub").map((e) => e.key));
  const hasHeading = lines.some((l) => PANEL_HEADING.test(l));
  const found = asPrinted.size >= 2 || hasHeading ? anyName.size : asPrinted.size;
  const isLabel = found >= 2;
  return {
    lines,
    extraction: {
      isNutritionLabel: isLabel,
      productName: { status: "absent", value: null, printed: null, reason: null },
      brand: { status: "absent", value: null, printed: null, reason: null },
      servingSize: isLabel ? servingSize : { status: "absent", amount: null, unit: null, printed: null, reason: null },
      servingsPerContainer: isLabel ? servingsPerContainer : { status: "absent", value: null, printed: null, reason: null },
      columns: isLabel ? columns.map(({ _serving, ...c }) => c) : [],
    },
  };
}

// ─── Cross-check between a label's two columns (design 3.6.2 and 3.6.3): removal only ──────────────────────────────
const halfUlp = (printed: string | null) => {
  const m = /(\d+)(?:[.,](\d+))?/.exec(printed ?? "");
  return m ? 0.5 * Math.pow(10, -(m[2]?.length ?? 0)) : 0.5;
};
/** The serving/100 ratios a pair of printed figures allows, given each is rounded to its last printed digit. */
function ratioRange(per100: NField, serving: NField): [number, number] | null {
  if (per100.status !== "read" || serving.status !== "read" || per100.value === null || serving.value === null) return null;
  const u1 = halfUlp(per100.printed), u2 = halfUlp(serving.printed);
  const lo = Math.max(0, serving.value - u2) / (per100.value + u1);
  const hi = per100.value - u1 <= 0 ? Infinity : (serving.value + u2) / (per100.value - u1);
  return [lo, hi];
}
const SLACK = 0.03;
const meets = (a: [number, number], b: [number, number]) => a[0] <= b[1] * (1 + SLACK) && b[0] <= a[1] * (1 + SLACK);
const CROSS = "This amount doesn't agree with the label's other column, so one of the two may have been misread. Please check the label.";
const CROSS_SERVING = "The serving size doesn't agree with the label's two columns, so it may have been misread. Please check the label.";

export function crossCheck(e: LabelExtraction): LabelExtraction {
  const p = e.columns.filter((c) => c.basis === "per_100g" || c.basis === "per_100ml");
  const s = e.columns.filter((c) => c.basis === "per_serving");
  if (p.length !== 1 || s.length !== 1) return e;
  const per100 = { ...p[0] }, serving = { ...s[0] };
  let servingSize = e.servingSize;
  const kcalPair = per100.kcal.unit === serving.kcal.unit ? ratioRange(per100.kcal, serving.kcal) : null;
  let reference: [number, number] | null = kcalPair;
  if (servingSize.status === "read" && servingSize.amount) {
    const a = servingSize.amount, u = halfUlp(String(a));
    const fromServing: [number, number] = [(a - u) / 100, (a + u) / 100];
    if (kcalPair && !meets(kcalPair, fromServing)) servingSize = { status: "unreadable", amount: null, unit: null, printed: servingSize.printed, reason: CROSS_SERVING };
    else reference = kcalPair ?? fromServing;
  }
  if (reference) {
    for (const k of ["protein", "carbs", "fat", "fiber"] as const) {
      const r = ratioRange(per100[k], serving[k]);
      if (r && !meets(r, reference)) { per100[k] = unreadable(per100[k].printed, CROSS); serving[k] = unreadable(serving[k].printed, CROSS); }
    }
  }
  return { ...e, servingSize, columns: e.columns.map((c) => (c === p[0] ? per100 : c === s[0] ? serving : c)) };
}

/** One reading, with the app's own column guards applied (voteReadings on the reading twice agrees with itself). */
export const guarded = (e: LabelExtraction) => (e.isNutritionLabel ? voteReadings([e, e]) : e);
