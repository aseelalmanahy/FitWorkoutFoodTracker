import "server-only";
import path from "node:path";
import { findHeader, readPlanTables, rowEdges, type NumericRow, type RecordedTable, type TableReadResult, type TableWord } from "@/lib/workout-import/table-read";

/**
 * CR-0023 (W-4): a workout plan printed as tables side by side, read table by table.
 *
 * The usual reading (local-ocr.ts, recognizePlanText) hands the recognizer the whole picture, and the recognizer reads
 * straight across it: on the owner's screenshot (three tables side by side, text about 9 px tall, inside a phone's
 * dark document viewer) every line joined the cells of three tables and the small digits were misread. This finds the
 * tables in the PIXELS first, and gives the recognizer one table at a time, enlarged:
 *
 *   1. The page: a bright region inside a dark surround (a screenshot of a document viewer). No surround: the whole
 *      image is the page.
 *   2. The tables: a table is drawn, with a filled header row or ruled lines. Long unbroken stretches of
 *      "not the page's background" on a row of pixels are those fills and rules; stretches that stand above each
 *      other with the same left and right ends are one table. A stretch that covers two or more tables (a heading
 *      band running across them) is not a table. No words are read for this.
 *   3. Each table is cut out with the heading above it, its fills flattened to white (text is whatever differs from
 *      the colour around it), enlarged to a text size the recognizer reads well, and read on its own.
 *   4. The rows: bands of ink in the pixels of the two number columns, each then cut out and read a second time, at
 *      another size. A row exists even where neither reading gives a number. Each row's name is read a second time too.
 *   5. table-read.ts (pure) rebuilds the days from the words and keeps a number only when both readings agree.
 *
 * It returns null ("not a table layout") for anything else, so the usual reading is used. Nothing is stored or
 * logged; no network request; the same tesseract.js worker options as local-ocr.ts. One recognition at a time.
 *
 * No size, position, colour or word of any particular image is used: every threshold below is a share of the image,
 * of the page or of the text's own height, with its reason.
 */

const LANG_PATH = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");

export interface Box { x0: number; y0: number; x1: number; y1: number }
/** Pixels as red, green, blue bytes, row by row. */
export interface Raster { rgb: Uint8Array; width: number; height: number }

// --- 1. The page inside its surround ------------------------------------------------------------------------------

/** The darkest share of a row or column that still counts as the page (not the surround): half. */
const SURROUND_MAJORITY = 0.5;
/** A page smaller than this share of the image (either way) isn't taken: the whole image is read instead. */
const PAGE_MIN_SHARE = 0.2;
/** Rows outside the page that are bright all the same: above this share, it isn't one page in a dark surround. */
const SURROUND_BRIGHT_MAX = 0.1;

/** Otsu's threshold between the dark and the bright pixels. */
function otsu(hist: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, threshold = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) { best = between; threshold = i; }
  }
  return threshold;
}

/** The longest run of true values, as [start, end). */
function longestRun(flags: boolean[]): [number, number] {
  let best: [number, number] = [0, 0], start = -1;
  for (let i = 0; i <= flags.length; i++) {
    if (i < flags.length && flags[i]) { if (start < 0) start = i; continue; }
    if (start >= 0 && i - start > best[1] - best[0]) best = [start, i];
    start = -1;
  }
  return best;
}

/**
 * The surround: the dark pixels joined to the picture's edge through dark pixels. A dark band printed ON the page (a
 * heading band, a dark header row) has the page's own margin around it, so it is not the surround; judged by darkness
 * alone, rows crossing such bands were taken for the viewer's chrome and the top of the page was cut off with its
 * headings. Passes down and back up until nothing changes (a plain surround settles in two or three).
 */
function surroundOf(lum: Uint8Array, width: number, height: number, dark: number): Uint8Array {
  const s = new Uint8Array(width * height);
  const isDark = (i: number) => lum[i] <= dark;
  for (let x = 0; x < width; x++) { if (isDark(x)) s[x] = 1; const i = (height - 1) * width + x; if (isDark(i)) s[i] = 1; }
  for (let y = 0; y < height; y++) { if (isDark(y * width)) s[y * width] = 1; const i = y * width + width - 1; if (isDark(i)) s[i] = 1; }
  // Sixteen passes bound the work; a surround that needs more (a maze) is left partly unmarked, which only makes the page larger.
  for (let pass = 0, changed = true; changed && pass < 16; pass++) {
    changed = false;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!s[i] && isDark(i) && ((x > 0 && s[i - 1]) || (y > 0 && s[i - width]))) { s[i] = 1; changed = true; }
    }
    for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!s[i] && isDark(i) && ((x < width - 1 && s[i + 1]) || (y < height - 1 && s[i + width]))) { s[i] = 1; changed = true; }
    }
  }
  return s;
}

/**
 * The page: the bright region of a screenshot whose surround is dark (a document viewer's chrome). Rows, then columns
 * within those rows. Taken only when what is left outside is dark; otherwise the whole image is the page.
 */
export function pageRegion(raster: Raster): Box {
  return pageOf(raster).box;
}

/**
 * The page (see pageRegion), with the surround's own pixels: inside the page's box they are the corners left by a
 * page that isn't quite upright, and are not the page (taken for ink, they were fills and text beside the tables).
 */
export function pageOf({ rgb, width, height }: Raster): { box: Box; surround: Uint8Array } {
  const lum = new Uint8Array(width * height);
  const hist = new Uint32Array(256);
  for (let i = 0; i < lum.length; i++) { lum[i] = Math.round(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]); hist[lum[i]]++; }
  const dark = otsu(hist, lum.length);
  const whole: Box = { x0: 0, y0: 0, x1: width, y1: height };
  const surround = surroundOf(lum, width, height, dark);
  const share = (along: "row" | "column", at: number, from: number, to: number) => {
    let n = 0;
    for (let k = from; k < to; k++) if (surround[along === "row" ? at * width + k : k * width + at]) n++;
    return n / Math.max(1, to - from);
  };
  /** The bright stretch along one axis, when everything outside it is dark; else the whole axis. */
  const stretch = (along: "row" | "column", length: number, from: number, to: number): [number, number] => {
    const darkShare = Array.from({ length }, (_, i) => share(along, i, from, to));
    let [a, b] = longestRun(darkShare.map((s) => s < SURROUND_MAJORITY));
    const outside = length - (b - a);
    if (outside === 0 || b - a < length * PAGE_MIN_SHARE) return [0, length];
    const brightOutside = darkShare.filter((s, i) => (i < a || i >= b) && s < SURROUND_MAJORITY).length;
    if (brightOutside > outside * SURROUND_BRIGHT_MAX) return [0, length];
    // The page's own edge is often a soft or slightly tilted line: step inside it, by 3% of the page at most.
    const limit = Math.ceil((b - a) * 0.03);
    for (let k = 0; k < limit && b - a > 2 && darkShare[a] > 0.02; k++) a++;
    for (let k = 0; k < limit && b - a > 2 && darkShare[b - 1] > 0.02; k++) b--;
    return [a, b];
  };
  const [y0, y1] = stretch("row", height, 0, width);
  const [x0, x1] = stretch("column", width, y0, y1);
  // No page inside a surround: the whole image is the page, and nothing in it is surround (a dark page is a page).
  if (x0 === 0 && x1 === width && y0 === 0 && y1 === height) return { box: whole, surround: new Uint8Array(0) };
  return { box: { x0, y0, x1, y1 }, surround };
}

// --- 2. The tables, from pixels -----------------------------------------------------------------------------------

/** How far each pixel of the page is from the page's background colour (the largest of its three channel differences). */
export interface Distance {
  d: Uint8Array; width: number; height: number; contrast: number;
  /** Whether the page's text is lighter than the page (a dark page): its ink's mean brightness against the background's. */
  lightText: boolean;
}

/**
 * The page's background is its most common colour (16 levels per channel). "Contrast" is the distance of its text
 * ink: the 99.9th percentile, so a few stray pixels don't set it.
 */
export function distanceFromBackground({ rgb, width }: Raster, page: Box, surround?: Uint8Array): Distance | null {
  const w = page.x1 - page.x0, h = page.y1 - page.y0;
  const bins = new Uint32Array(4096);
  const at = (x: number, y: number) => ((page.y0 + y) * width + page.x0 + x) * 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y); bins[((rgb[i] >> 4) << 8) | ((rgb[i + 1] >> 4) << 4) | (rgb[i + 2] >> 4)]++; }
  let mode = 0;
  for (let b = 1; b < 4096; b++) if (bins[b] > bins[mode]) mode = b;
  const sum = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y);
    if ((((rgb[i] >> 4) << 8) | ((rgb[i + 1] >> 4) << 4) | (rgb[i + 2] >> 4)) === mode) { sum[0] += rgb[i]; sum[1] += rgb[i + 1]; sum[2] += rgb[i + 2]; }
  }
  const bg = sum.map((s) => s / bins[mode]);
  const d = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y);
    const v = Math.round(Math.max(Math.abs(rgb[i] - bg[0]), Math.abs(rgb[i + 1] - bg[1]), Math.abs(rgb[i + 2] - bg[2])));
    d[y * w + x] = v; hist[v]++;
  }
  // The surround's pixels inside the page's box are not the page: no distance, so nothing later takes them for ink.
  if (surround?.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (surround[(page.y0 + y) * width + page.x0 + x]) { hist[d[y * w + x]]--; hist[0]++; d[y * w + x] = 0; }
  let seen = 0, contrast = 0;
  for (let v = 255; v >= 0; v--) { seen += hist[v]; if (seen >= w * h * 0.001) { contrast = v; break; } }
  // A page with no ink at least a sixth of the way from white to black has nothing to read.
  if (contrast < 40) return null;
  const brightness = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
  let ink = 0, inkSum = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x] >= contrast * INK_SHARE) { const i = at(x, y); ink++; inkSum += brightness(rgb[i], rgb[i + 1], rgb[i + 2]); }
  return { d, width: w, height: h, contrast, lightText: ink > 0 && inkSum / ink > brightness(bg[0], bg[1], bg[2]) };
}

/** A pixel is text ink at half the page's contrast or more; a fill or a rule at 15%: paler than that is the page (soft shadows, compression noise, a rule too faint to rely on). */
const INK_SHARE = 0.5, FILL_SHARE = 0.15;

/**
 * The height of the text's upright strokes ("l", "d", the stems of capitals), in pixels. Upright runs of ink that are
 * taller than they are wide are strokes (a filled band is wider than tall, and is left out); runs more than four times
 * the tallest strokes of the text are rules or a large title, and are left out too; of the rest, the length below
 * which three quarters of the ink lies is taken. Small text dominates a plan, so this is about the capital height of
 * its body text. Measured on the owner's image (docs/qa-evidence/CR-0023/after/table-reader-stem*.txt): 10 px for the
 * page and 8 px inside each table; at half size 8 and 3; at 1.5x 17 and 12. The page's figure includes the title and
 * the headings, so it is the larger: it sizes what is DRAWN (fills, rules); each table's own figure sizes its text.
 */
export function stemHeight({ d, width, height, contrast }: Distance, area: Box = { x0: 0, y0: 0, x1: width, y1: height }): number {
  const ink = contrast * INK_SHARE;
  const mass = new Float64Array(Math.max(3, area.y1 - area.y0 + 1)), count = new Uint32Array(mass.length);
  /** Whether the ink across this row, through column x, is no wider than `limit`. */
  const within = (x: number, row: number, limit: number) => {
    let a = x, b = x;
    while (a > area.x0 && x - a <= limit && d[row * width + a - 1] >= ink) a--;
    while (b < area.x1 - 1 && b - x <= limit && d[row * width + b + 1] >= ink) b++;
    return b - a + 1 <= limit;
  };
  for (let x = area.x0; x < area.x1; x++) {
    let run = 0;
    for (let y = area.y0; y <= area.y1; y++) {
      if (y < area.y1 && d[y * width + x] >= ink) { run++; continue; }
      if (run >= 2) {
        // A stroke is no wider across its middle than it is tall (a filled band is, and is left out). And at its two
        // ends it is no wider than a letter: twice its height covers the bar of a T or the arches of an m. The dark
        // fill left between two light letters of a dark header row is narrow across its middle, where the letters
        // are, but at its ends it is the whole band: taken for strokes, those set the "text height" to the band's.
        const top = y - run, mid = y - 1 - (run >> 1);
        if (within(x, mid, run) && within(x, top, run * 2) && within(x, y - 1, run * 2)) { mass[run] += run; count[run]++; }
      }
      run = 0;
    }
  }
  const quantile = (of: Float64Array | Uint32Array, share: number, limit: number) => {
    let total = 0, below = 0;
    for (let len = 2; len < of.length && len <= limit; len++) total += of[len];
    for (let len = 2; len < of.length && len <= limit; len++) { below += of[len]; if (total > 0 && below >= total * share) return len; }
    return 0;
  };
  // A table's upright rules are strokes too, few but very long: by ink they outweigh the text, by NUMBER they are
  // nothing (a rule is two or three runs, a line of text hundreds). So the tallest strokes of text are found by
  // number (the length 95 strokes in 100 don't exceed), and anything over four times that is a rule or a large title.
  const tallest = quantile(count, 0.95, Infinity) * 4;
  const typical = quantile(mass, 0.5, tallest);
  return typical ? quantile(mass, 0.75, Math.min(tallest, typical * 4)) : 0;
}

export interface TableRegion {
  /** The table's own left and right ends on the page, and from the top of its heading zone to its last ink. */
  box: Box;
  /** The first row of the table itself (its header fill or top rule): above it, inside the box, is the heading zone. */
  top: number;
  /** How far the table is turned, in degrees clockwise, measured along the top edge of its tallest fill; 0 when it has none. */
  tilt: number;
  /** The filled areas inside the box that are tall enough to hold text (a heading band, a header row), on the page. */
  fills: Box[];
}

interface Block { x0: number; x1: number; y0: number; y1: number; rows: number; lx0: number; lx1: number }

/**
 * A stretch of fill or rule is "long" from this many text heights: the longest words are about 8 (a 16-letter word),
 * and a table holding a name and two numbers is wider than 12.
 */
const LONG_RUN_STEMS = 12;
/** Stretches on consecutive rows belong together when their ends differ by no more than this share of the text height (a soft or slightly tilted edge). */
const EDGE_TOLERANCE_STEMS = 0.5;
/** The heading stands within this many text heights above its table (a band, or a line of text). */
const HEADING_REACH_STEMS = 4;
/** A gap in a stretch of fill up to this share of the text height is a hairline drawn across it (see the row scan). */
const HAIRLINE_STEMS = 0.15;
/** More candidate tables than this on one page isn't a plan this understands (and bounds the work). */
const MAX_TABLES = 8;

/**
 * Text ink beside the tables (in their rows, in columns of no table) above this share of the ink inside them is a
 * table this didn't see, or a layout it doesn't understand. One table missed among MAX_TABLES alike holds a ninth of
 * the ink (11%); 5% still catches one half that size, and passes a page number, a speck, the end of a rule.
 */
const INK_BESIDE_MAX = 0.05;
/** A shape as wide as a table found beside it, within this share of its width, is a table too (the same share as in table-read.ts). */
const SAME_WIDTH = 0.15;

/**
 * The tables on the page, left to right, or null when fewer than two stand side by side (or the page isn't understood:
 * findTables gives the reason). See the file's comment for the method. `stem` is the text's height (stemHeight).
 */
export function tableRegions(dist: Distance, stem: number, debug?: (line: string) => void): TableRegion[] | null {
  const found = findTables(dist, stem, debug);
  return Array.isArray(found) ? found : null;
}

/** The tables on the page, left to right, or why they aren't taken. */
export function findTables(dist: Distance, stem: number, debug?: (line: string) => void): TableRegion[] | { declined: string } {
  const { d, width, height, contrast } = dist;
  const fill = contrast * FILL_SHARE, ink = contrast * INK_SHARE;
  const minRun = Math.round(stem * LONG_RUN_STEMS), tolerance = Math.max(2, Math.round(stem * EDGE_TOLERANCE_STEMS));
  if (stem < 3 || minRun >= width) return { declined: "the text is too small to measure, or the page too narrow for a table" };

  // Long stretches per row, joined down the page into blocks with the same ends.
  const blocks: Block[] = [];
  let open: Block[] = [];
  // A hairline across a fill, paler than a fill itself (a pale cell border drawn over a coloured header row), doesn't
  // end the stretch: cut by those, the header row was three short pieces and the table was found without its number
  // columns. Narrower than the space between two words (about a third of a text height), so a line of text stays words.
  const hair = Math.max(1, Math.round(stem * HAIRLINE_STEMS));
  for (let y = 0; y < height; y++) {
    const next: Block[] = [];
    let start = -1, end = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && d[y * width + x] >= fill) { if (start < 0) start = x; end = x + 1; continue; }
      if (start >= 0 && x < width && x - end < hair) continue;
      if (start >= 0 && end - start >= minRun) {
        const at = open.findIndex((b) => Math.abs(b.lx0 - start) <= tolerance && Math.abs(b.lx1 - end) <= tolerance);
        if (at >= 0) {
          const b = open.splice(at, 1)[0];
          b.x0 = Math.min(b.x0, start); b.x1 = Math.max(b.x1, end); b.y1 = y + 1; b.rows++; b.lx0 = start; b.lx1 = end;
          next.push(b);
        } else {
          const b = { x0: start, x1: end, y0: y, y1: y + 1, rows: 1, lx0: start, lx1: end };
          blocks.push(b); next.push(b);
        }
      }
      start = -1;
    }
    // A block may skip one row (a row of text through a rule's anti-aliasing) and still continue.
    open = [...next, ...open.filter((b) => b.y1 >= y)];
  }
  if (blocks.length === 0) return { declined: "nothing is drawn on the page (no fill, no rule)" };
  // A dark band or header row with LIGHT text on it is cut in two by its own text: where the text is the colour of the
  // page, the rows crossing the letters have no long stretch (or only the stretches beside the text), so the band was
  // seen as a strip above the text and a strip below it, the text between them belonged to no fill, and was never read
  // as light on dark. Two blocks with the same ends, no further apart than a heading is tall, whose rows in between are
  // filled for the most part (the band shows between and beside the letters: over half; a row of dark text on the page
  // is mostly page) are one fill, and the pieces inside it are its own.
  const meanFill = (y0: number, y1: number, x0: number, x1: number) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[y * width + x] >= fill) n++;
    return n / Math.max(1, (y1 - y0) * (x1 - x0));
  };
  for (let merged = true; merged;) {
    merged = false;
    search: for (const a of blocks) for (const c of blocks) {
      const gap = c.y0 - a.y1;
      // Each of the two is seen on two rows of pixels at least, like every shape kept below: the ragged pieces of a
      // soft or tilted edge, or of a blurred line of text, are single rows, and joining those made fills out of nothing.
      if (a === c || a.rows < 2 || c.rows < 2 || gap <= 0 || gap > stem * HEADING_REACH_STEMS) continue;
      if (Math.abs(a.x0 - c.x0) > tolerance || Math.abs(a.x1 - c.x1) > tolerance) continue;
      if (meanFill(a.y1, c.y0, Math.max(a.x0, c.x0), Math.min(a.x1, c.x1)) < 0.5) continue;
      a.rows += gap + c.rows; a.y1 = c.y1; a.x0 = Math.min(a.x0, c.x0); a.x1 = Math.max(a.x1, c.x1); a.lx0 = c.lx0; a.lx1 = c.lx1;
      for (let i = blocks.length - 1; i >= 0; i--) {
        const b = blocks[i];
        if (b !== a && (b === c || (b.y0 >= a.y0 && b.y1 <= a.y1 && b.x0 >= a.x0 - tolerance && b.x1 <= a.x1 + tolerance))) blocks.splice(i, 1);
      }
      merged = true;
      break search;
    }
  }
  // The soft, blurred or compressed edge of a fill breaks into thin pieces just above and below it: a piece lying
  // within a fill at least four times its height, and touching it (two rows at most between them), is that fill's edge.
  const solid = blocks.filter((b) => !blocks.some((f) => f !== b && f.rows >= 4 * b.rows && f.x0 - tolerance <= b.x0 && b.x1 <= f.x1 + tolerance && b.y1 >= f.y0 - 2 && b.y0 <= f.y1 + 2));

  // Blocks with the same ends are one shape drawn several times (a table's rules, its header fill and its borders).
  // A shape seen on a single row of pixels only is dropped: the ragged ends of a tilted edge, a word of a large title.
  type Shape = { x0: number; x1: number; blocks: Block[]; rows: number };
  const shapes: Shape[] = [];
  for (const b of solid) {
    const s = shapes.find((s) => Math.abs(s.x0 - b.x0) <= tolerance && Math.abs(s.x1 - b.x1) <= tolerance);
    if (s) { s.blocks.push(b); s.rows += b.rows; } else shapes.push({ x0: b.x0, x1: b.x1, blocks: [b], rows: b.rows });
  }
  // Narrowest first: a shape lying over two or more tables spans them (a heading band across the page); over one, it
  // belongs to that table (its own heading band, its outer border).
  type Group = { x0: number; x1: number; blocks: Block[] };
  const groups: Group[] = [], spanning: Block[] = [];
  const overlaps = (g: Group, s: Shape) => Math.min(g.x1, s.x1) - Math.max(g.x0, s.x0) > 0.5 * Math.min(g.x1 - g.x0, s.x1 - s.x0);
  for (const s of shapes.filter((s) => s.rows >= 2).sort((p, q) => (p.x1 - p.x0) - (q.x1 - q.x0))) {
    const over = groups.filter((g) => overlaps(g, s));
    if (over.length === 0) groups.push({ x0: s.x0, x1: s.x1, blocks: [...s.blocks] });
    else if (over.length === 1) { over[0].blocks.push(...s.blocks); over[0].x0 = Math.min(over[0].x0, s.x0); over[0].x1 = Math.max(over[0].x1, s.x1); }
    else spanning.push(...s.blocks);
  }
  // A table is drawn with more than a hairline: a fill at least a text height tall, or two or more separate rules.
  // And a shape as wide as such a table is one too, however little of it was seen: of three tables turned by 3
  // degrees, one showed a fill a pixel short of the text height, and the plan came back with two days of three.
  const sure = groups.filter((g) => g.blocks.some((b) => b.rows >= stem) || g.blocks.length >= 2);
  const drawn = groups.filter((g) => sure.includes(g) || sure.some((t) => Math.abs((g.x1 - g.x0) - (t.x1 - t.x0)) <= SAME_WIDTH * (t.x1 - t.x0))).sort((a, b) => a.x0 - b.x0);
  debug?.(`groups: ${groups.map((g) => `x ${g.x0}-${g.x1} [${g.blocks.map((b) => `y ${b.y0}-${b.y1} rows ${b.rows}`).join("; ")}]`).join(" | ")}; spanning: ${spanning.map((b) => `x ${b.x0}-${b.x1} y ${b.y0}-${b.y1}`).join("; ")}`);
  if (drawn.length < 2) return { declined: "no two drawn tables side by side" };
  if (drawn.length > MAX_TABLES) return { declined: "more tables on the page than a plan holds" };

  const inkOnRow = (y: number, x0: number, x1: number) => { for (let x = x0; x < x1; x++) if (d[y * width + x] >= ink) return true; return false; };
  const fillShare = (y: number, x0: number, x1: number) => { let n = 0; for (let x = x0; x < x1; x++) if (d[y * width + x] >= fill) n++; return n / Math.max(1, x1 - x0); };
  const regions: TableRegion[] = [];
  for (const [i, g] of drawn.entries()) {
    // Keep clear of the neighbours: a block that joined this group may reach further than the table itself.
    const x0 = Math.max(g.x0, i > 0 ? Math.ceil((drawn[i - 1].x1 + g.x0) / 2) : 0), x1 = Math.min(g.x1, i < drawn.length - 1 ? Math.floor((g.x1 + drawn[i + 1].x0) / 2) : width);
    const top = Math.min(...g.blocks.map((b) => b.y0));
    // Down: to the last ink under the table, stopping at a band that spans several tables (the next section).
    const stop = Math.min(height, ...spanning.filter((s) => s.y0 > top && s.x0 < x1 && s.x1 > x0).map((s) => s.y0));
    let bottom = Math.max(...g.blocks.map((b) => b.y1));
    for (let y = bottom; y < stop; y++) if (inkOnRow(y, x0, x1)) bottom = y + 1;
    // Up. First out of the table's own top edge (soft or tilted: a text height at most); then across the gap, HEADING_REACH
    // text heights at most; then through what stands there: a filled band (to its top), or one line of text.
    const reach = Math.round(stem * HEADING_REACH_STEMS);
    const filled = (y: number) => fillShare(y, x0, x1) >= 0.9;
    let y = top - 1, zone = top;
    while (y >= 0 && top - y <= stem && (inkOnRow(y, x0, x1) || fillShare(y, x0, x1) >= 0.1)) y--;
    while (y >= 0 && top - y <= reach && !inkOnRow(y, x0, x1) && !filled(y)) y--;
    if (y >= 0 && top - y <= reach) {
      const band = filled(y);
      while (y >= 0 && (band ? filled(y) : inkOnRow(y, x0, x1))) y--;
      // CR-0023 (final; independent check: a greyscale copy named a day "Full Boay"): a pale band whose fill comes and
      // goes row by row ended this walk in mid-letter. On, up to the first row without ink, so no letter is cut.
      while (y >= 0 && top - y <= 2 * reach && inkOnRow(y, x0, x1)) y--;
      zone = y + 1;
      // And a heading that is plain text (no filled band found) is given one text height of room above: the thin tops
      // of tall letters on a pale band stand below the ink level, and were cut ("d" read as "a").
      if (!band) zone = Math.max(0, zone - stem);
    }
    const box = { x0, y0: zone, x1, y1: Math.min(height, bottom + Math.round(stem)) };
    const fills = blocks.filter((b) => b.rows >= stem && b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0)
      .map((b) => ({ x0: Math.max(b.x0, box.x0), y0: Math.max(b.y0, box.y0), x1: Math.min(b.x1, box.x1), y1: Math.min(b.y1, box.y1) }));
    regions.push({ box, top, tilt: tiltOf(g.blocks), fills });
  }
  // What stands BESIDE the tables and is none of them. A plan read with a table left out is the one result that must
  // not happen, so anything there declines the page: a drawn shape that isn't a table's, or text in no table's columns.
  const first = Math.min(...regions.map((r) => r.top)), last = Math.max(...regions.map((r) => r.box.y1));
  const stray = groups.filter((g) => !drawn.includes(g) && g.blocks.some((b) => b.y1 > first && b.y0 < last) && !regions.some((r) => g.x0 >= r.box.x0 - tolerance && g.x1 <= r.box.x1 + tolerance));
  if (stray.length) return { declined: "something drawn beside the tables isn't a table this understands" };
  // A table's own text may stand a little outside its box (a table not quite upright): two text heights each side.
  const owned = new Uint8Array(width);
  for (const r of regions) owned.fill(1, Math.max(0, r.box.x0 - 2 * stem), Math.min(width, r.box.x1 + 2 * stem));
  let inside = 0, beside = 0;
  for (let y = first; y < last; y++) for (let x = 0; x < width; x++) if (d[y * width + x] >= ink) { if (owned[x]) inside++; else beside++; }
  debug?.(`ink beside the tables: ${beside} against ${inside} inside (${inside ? ((100 * beside) / inside).toFixed(1) : "-"}%)`);
  if (beside > inside * INK_BESIDE_MAX) return { declined: "text beside the tables belongs to none of them" };
  // The tables of one page are turned by the same angle: one whose own edge was too short to measure takes the others'.
  // And a table that is turned leans out of its upright box, by its height times the slope: the box is widened by that
  // much each side (never past halfway to a neighbour), or the first letters of its lower names were cut off
  // ("lank" for "Plank" at 3 degrees).
  const measured = regions.map((r) => r.tilt).filter((t) => t !== 0).sort((a, b) => a - b);
  const pageTilt = measured.length ? measured[measured.length >> 1] : 0;
  const upright = regions.map((r) => ({ ...r.box }));
  regions.forEach((r, i) => {
    if (r.tilt === 0) r.tilt = pageTilt;
    if (Math.abs(r.tilt) < TILT_MIN) return;
    const lean = Math.ceil(Math.tan((Math.abs(r.tilt) * Math.PI) / 180) * (r.box.y1 - r.box.y0));
    r.box.x0 = Math.max(i > 0 ? Math.ceil((upright[i - 1].x1 + upright[i].x0) / 2) : 0, upright[i].x0 - lean);
    r.box.x1 = Math.min(i < regions.length - 1 ? Math.floor((upright[i].x1 + upright[i + 1].x0) / 2) : width, upright[i].x1 + lean);
  });
  return regions;

  /**
   * The slope of the top edge of the group's tallest fill, read at five places along it, as an angle. A fill shorter
   * than the text, or an edge that isn't a line (the five places disagree by more than a pixel or two), gives 0.
   */
  function tiltOf(members: Block[]): number {
    const b = [...members].sort((p, q) => q.rows - p.rows)[0];
    if (!b || b.rows < stem) return 0;
    const xs = [0.15, 0.325, 0.5, 0.675, 0.85].map((t) => Math.round(b.x0 + (b.x1 - b.x0) * t));
    const ys = xs.map((x) => { let y = Math.floor((b.y0 + b.y1) / 2); while (y > 0 && d[(y - 1) * width + x] >= fill) y--; return y; });
    const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
    const slope = xs.reduce((s, x, k) => s + (x - mx) * (ys[k] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const worst = Math.max(...xs.map((x, k) => Math.abs(ys[k] - (my + slope * (x - mx)))));
    return worst > 1.5 ? 0 : (Math.atan(slope) * 180) / Math.PI;
  }
}

// --- 3. One table as an image the recognizer reads well -----------------------------------------------------------

/**
 * The text's upright strokes are brought to this height before reading. Measured on the owner's image and nine
 * renditions of it (docs/qa-evidence/CR-0023/after/table-reader-sizes*.txt; 230 names, 460 numbers; the latest file is
 * this version's): from 16 to 28 px the results are the same within noise and no wrong number is shown at any size;
 * at 12 px more numbers are left empty; at 32 and 40 px a few more, for more time. 20 is the middle of the flat range.
 */
export const READ_STEM_PX = 20;
/** The second reading of each row's numbers, at another size (9/7), so the two readings don't share their resampling. */
export const REREAD_STEM_PX = 26;
/** More rows than this in one table isn't a day (the app reads 40 exercises into a day at most), and each row is one more recognition. */
const MAX_ROWS = 60;
/** A table turned by less than this many degrees is read as it is. */
const TILT_MIN = 0.5;
/** An enlarged table is never wider than this (bounds the time; a table is one of several across a page). */
const TABLE_MAX_WIDTH = 2400;
/** The largest (or smallest) value within `size` pixels around each pixel, rows then columns; each line in one pass. */
function extreme(src: Uint8Array, width: number, height: number, size: number, largest: boolean): Uint8Array {
  const r = size >> 1;
  const pass = (from: Uint8Array, along: number, across: number, step: number, stride: number) => {
    const to = new Uint8Array(from.length), line = new Uint8Array(along), queue = new Int32Array(along);
    for (let a = 0; a < across; a++) {
      const base = a * stride;
      for (let i = 0; i < along; i++) line[i] = from[base + i * step];
      // The indexes still able to be the extreme of a window, best first.
      let head = 0, tail = 0;
      for (let i = 0; i < along + r; i++) {
        if (i < along) {
          const v = line[i];
          while (tail > head && (largest ? line[queue[tail - 1]] <= v : line[queue[tail - 1]] >= v)) tail--;
          queue[tail++] = i;
        }
        const c = i - r;
        if (c < 0) continue;
        while (queue[head] < c - r) head++;
        to[base + c * step] = line[queue[head]];
      }
    }
    return to;
  };
  return pass(pass(src, width, height, 1, width), height, width, width, 1);
}

/**
 * A region of the page as dark text on white, whatever its fills. Read as plain luminance, the owner's purple heading
 * band and green header row were taken for pictures, and their words were never read.
 *
 * The background at each pixel is what is left when strokes are removed: features narrower than two text heights (a
 * stroke of the boldest heading is about half of one; a filled row is taller than two) are closed over, while a fill
 * keeps its edges where they are. Each pixel is then how near it is to that background: any fill is 1, text is near
 * 0, so black on green and black on purple both come out black on white.
 * Dark strokes are removed where the text is the darker one, light strokes where it is the lighter one (white on a
 * dark header). Which it is, is decided once per filled area (`fills`: is the fill's less common tone darker or
 * lighter than the fill?) and once for the rest of the page (`lightText`), never pixel by pixel: decided by
 * neighbourhood, a bold heading's own strokes were taken for a dark fill. `fills` are in the region's own pixels.
 * It is done on the ENLARGED region (text already at the size it will be read at), so the soft edges of small text are
 * interpolated first and judged afterwards; done at the picture's own size, thin strokes of a reduced picture faded.
 * The result is stretched so that 85% and over is white (compression noise, a faint rule) and 25% and under is black.
 */
function flatten({ rgb, width: w, height: h }: Raster, stem: number, fills: Box[], lightText: boolean): { grey: Uint8Array; width: number; height: number } {
  const lum = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0; i < w * h; i++) hist[lum[i] = Math.round(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2])]++;
  const level = (counts: Uint32Array, total: number, share: number) => { let n = 0; for (let v = 0; v < 256; v++) { n += counts[v]; if (n >= total * share) return v; } return 255; };
  // The region's range, between its darkest and lightest hundredth: a tone a quarter of it away from a fill is text.
  const apart = (level(hist, w * h, 0.99) - level(hist, w * h, 0.01)) * 0.25;
  const light = new Uint8Array(w * h).fill(lightText ? 1 : 0);
  for (const f of fills) {
    const x0 = Math.max(0, Math.round(f.x0)), x1 = Math.min(w, Math.round(f.x1)), y0 = Math.max(0, Math.round(f.y0)), y1 = Math.min(h, Math.round(f.y1));
    if (x1 <= x0 || y1 <= y0) continue;
    const counts = new Uint32Array(256);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) counts[lum[y * w + x]]++;
    const tone = level(counts, (x1 - x0) * (y1 - y0), 0.5);
    let darker = 0, lighter = 0;
    for (let v = 0; v < 256; v++) { if (v < tone - apart) darker += counts[v]; else if (v > tone + apart) lighter += counts[v]; }
    if (darker === lighter) continue; // no text on it: left as the page around it
    for (let y = y0; y < y1; y++) light.fill(lighter > darker ? 1 : 0, y * w + x0, y * w + x1);
    if (lighter <= darker) continue;
    // A fill is boxed upright, and a table a little askew leaves slivers of its dark fill outside the box: read as
    // dark text on the page, those came out as marks right above the header row and were taken for the heading. Within
    // a text height of the box, what has the fill's own tone is the fill.
    const m = Math.max(1, Math.round(stem));
    for (let y = Math.max(0, y0 - m); y < Math.min(h, y1 + m); y++) for (let x = Math.max(0, x0 - m); x < Math.min(w, x1 + m); x++) {
      if (y >= y0 && y < y1 && x >= x0 && x < x1) { x = x1 - 1; continue; }
      if (Math.abs(lum[y * w + x] - tone) <= apart) light[y * w + x] = 1;
    }
  }
  const size = Math.max(3, Math.round(stem * 2) | 1);
  const withoutDark = extreme(extreme(lum, w, h, size, true), w, h, size, false);
  const withoutLight = light.includes(1) ? extreme(extreme(lum, w, h, size, false), w, h, size, true) : withoutDark;
  const grey = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const ground = light[i] ? withoutLight[i] : withoutDark[i];
    // How far the pixel is from its background, as a share of the room on its side of it (to black, or to white;
    // never less than a quarter of the scale, so the noise of a nearly white or nearly black fill isn't blown up).
    const room = Math.max(64, lum[i] <= ground ? ground : 255 - ground);
    const share = 1 - Math.abs(lum[i] - ground) / room;
    grey[i] = Math.round(255 * Math.min(1, Math.max(0, (share - 0.25) / 0.6)));
  }
  return { grey, width: w, height: h };
}

/** In a flattened image (white 255, text towards 0), a pixel darker than this is ink: a quarter of the way down, as thin digits of a soft or compressed picture never get much darker. */
const INK_GREY = 192;

/**
 * A stretch of ink this many text heights long, along a row or along a column, is a drawn rule and not a letter: a
 * letter's longest stroke is its own height or about its width (the bar of a T, a dash), and a heading twice the size
 * of the text still stays under four. The same multiple as in stemHeight.
 */
const RULE_STEMS = 4;

/**
 * The rules out of a flattened table (white 255, text towards 0): painted white. Beside a ruled cell the recognizer
 * dropped whole lines of text, or read the rule into the number ("[810" for "8-10"): on tables drawn here with dark
 * rules it gave back a plan with a row missing.
 *
 * A rule is LONG (RULE_STEMS text heights of unbroken ink along a row or a column) and THIN (across it, half a text
 * height at most, at most places along it: a heavy border is a third; the letters of small, soft text that run into
 * each other make long stretches too, but those are as thick as the letters are tall, and are left alone). Marked
 * first, then painted, so a crossing counts for both directions. Returns how many pixels were painted.
 */
export function eraseRules(grey: Uint8Array, width: number, height: number, stem: number): number {
  const min = Math.max(8, Math.round(stem * RULE_STEMS)), thin = Math.max(2, Math.round(stem * 0.5));
  const ink = (x: number, y: number) => grey[y * width + x] < INK_GREY;
  /** How thick the ink is across a stretch at (x, y): counted up to just over `thin`. */
  const across = (x: number, y: number, dx: number, dy: number) => {
    let n = 1;
    for (let k = 1; n <= thin && x + dx * k < width && y + dy * k < height && ink(x + dx * k, y + dy * k); k++) n++;
    for (let k = 1; n <= thin && x - dx * k >= 0 && y - dy * k >= 0 && ink(x - dx * k, y - dy * k); k++) n++;
    return n;
  };
  const rule = new Uint8Array(width * height);
  /** A stretch of `length` pixels from (x, y) along (dx, dy): a rule when over half of it is thin across. */
  const mark = (x: number, y: number, dx: number, dy: number, length: number) => {
    let thinAt = 0;
    for (let k = 0; k < length; k++) if (across(x + dx * k, y + dy * k, dy, dx) <= thin) thinAt++;
    if (thinAt * 2 > length) for (let k = 0; k < length; k++) rule[(y + dy * k) * width + x + dx * k] = 1;
  };
  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      if (x < width && ink(x, y)) { if (start < 0) start = x; continue; }
      if (start >= 0 && x - start >= min) mark(start, y, 1, 0, x - start);
      start = -1;
    }
  }
  for (let x = 0; x < width; x++) {
    let start = -1;
    for (let y = 0; y <= height; y++) {
      if (y < height && ink(x, y)) { if (start < 0) start = y; continue; }
      if (start >= 0 && y - start >= min) mark(x, start, 0, 1, y - start);
      start = -1;
    }
  }
  let painted = 0;
  for (let i = 0; i < rule.length; i++) if (rule[i]) { grey[i] = 255; painted++; }
  return painted;
}

/**
 * Bands of ink between the columns `x0` and `x1`, below the row `y0`, from pixels: each with the stretches of columns
 * that hold ink in it (stretches less than half a text height apart are one: the letters and words of a line).
 * Columns that are ink for most of their height are rules, and are left out; a band shorter than half the text height
 * is a rule or a speck. Coordinates are the flattened table's own.
 */
export function inkBands(grey: Uint8Array, width: number, fullHeight: number, x0: number, x1: number, y0: number, stem: number, y1 = fullHeight): { y0: number; y1: number; runs: [number, number][] }[] {
  const from = Math.max(0, Math.floor(x0)), to = Math.min(width, Math.ceil(x1)), top = Math.max(0, Math.ceil(y0)), height = Math.min(fullHeight, Math.floor(y1));
  if (from >= to || top >= height) return [];
  const isInk = (x: number, y: number) => grey[y * width + x] < INK_GREY;
  const rule = new Uint8Array(width);
  for (let x = from; x < to; x++) { let n = 0; for (let y = top; y < height; y++) if (isInk(x, y)) n++; if (n > (height - top) * 0.5) rule[x] = 1; }
  const bands: { y0: number; y1: number; runs: [number, number][] }[] = [];
  let start = -1;
  for (let y = top; y <= height; y++) {
    let ink = false;
    if (y < height) for (let x = from; x < to && !ink; x++) if (!rule[x] && isInk(x, y)) ink = true;
    if (ink) { if (start < 0) start = y; continue; }
    if (start >= 0 && y - start >= stem * 0.5) {
      const runs: [number, number][] = [];
      for (let x = from; x < to; x++) {
        if (rule[x]) continue;
        let has = false;
        for (let k = start; k < y && !has; k++) if (isInk(x, k)) has = true;
        if (!has) continue;
        const last = runs[runs.length - 1];
        if (last && x - last[1] < stem * 0.5) last[1] = x + 1; else runs.push([x, x + 1]);
      }
      bands.push({ y0: start, y1: y, runs });
    }
    start = -1;
  }
  return bands;
}

/** The rows of the number columns, from pixels: the bands of ink between `x0` and the right edge, below `y0` (see inkBands). */
export function numberRows(grey: Uint8Array, width: number, height: number, x0: number, y0: number, stem: number): { y0: number; y1: number }[] {
  return inkBands(grey, width, height, x0, width, y0, stem).map(({ y0, y1 }) => ({ y0, y1 }));
}

// --- 4. Recognition -----------------------------------------------------------------------------------------------

type OcrData = { blocks?: { paragraphs: { lines: { words: { text: string; confidence: number; bbox: Box }[] }[] }[] }[] | null };
type Worker = { recognize(image: Buffer, options?: object, output?: { text?: boolean; blocks?: boolean }): Promise<{ data: OcrData }>; setParameters(p: Record<string, string>): Promise<unknown> };
/** A recognizer: an image (PNG) in, its words with boxes and confidences out. */
export type RecognizeWords = (png: Buffer) => Promise<TableWord[]>;

let workerPromise: Promise<Worker> | null = null;
/** One worker for this module, made on first use, with the options local-ocr.ts uses. It handles one image at a time, in order. */
function worker(): Promise<Worker> {
  workerPromise ??= (async () => {
    const { createWorker } = await import("tesseract.js");
    const w = await createWorker("eng", 1, { langPath: LANG_PATH, gzip: true, cacheMethod: "none", logger: () => {}, errorHandler: () => {} });
    await w.setParameters({ tessedit_pageseg_mode: "6" as never, preserve_interword_spaces: "1" });
    return w as unknown as Worker;
  })().catch((err) => {
    workerPromise = null;
    throw err;
  });
  return workerPromise;
}
const ownRecognizer: RecognizeWords = async (png) => {
  const w = await worker();
  const { data } = await w.recognize(png, {}, { text: false, blocks: true });
  return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.filter((x) => x.text.trim()).map((x) => ({ text: x.text, conf: x.confidence, ...x.bbox })))));
};

export interface PlanLayoutOptions {
  /** Another recognizer (the caller's own worker), with page segmentation mode 6 and word boxes. Default: this module's worker. */
  recognize?: RecognizeWords;
  /** What each stage found, for measurement only. The app passes nothing. */
  trace?: (event: { stage: "page" | "tables" | "table" | "result"; detail: string }) => void;
  /** The recorded words of each table, for fixtures and measurement only. */
  record?: (tables: RecordedTable[]) => void;
  /** Each image handed to the recognizer, for measurement only. */
  inspect?: (png: Buffer, what: string) => void;
  /** Text sizes to read at, for measurement only. */
  stemPx?: number;
  rereadStemPx?: number;
}

/** Thrown when the request was aborted between two recognitions. */
export class PlanLayoutAborted extends Error {}
/** Text whose strokes stand lower than this in the upload is read, but none of its numbers is shown as certain. */
export const SMALL_TEXT_PX = 5;

/**
 * The plan in the image as days of exercises, when it is printed as tables side by side; null when it isn't (or isn't
 * understood), so the caller uses its usual reading. `bytes` is the upload's sanitized copy.
 */
export async function readPlanLayout(bytes: Uint8Array, signal?: AbortSignal, options: PlanLayoutOptions = {}): Promise<TableReadResult | null> {
  const trace = options.trace ?? (() => {});
  const recognize = options.recognize ?? ownRecognizer;
  const sharp = (await import("sharp")).default;
  const decline = (why: string) => { trace({ stage: "result", detail: `declined: ${why}` }); return null; };

  const { data, info } = await sharp(bytes).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) return decline("not a colour image");
  const raster: Raster = { rgb: data, width: info.width, height: info.height };
  const { box: page, surround } = pageOf(raster);
  trace({ stage: "page", detail: `${page.x0},${page.y0} to ${page.x1},${page.y1} of ${raster.width}x${raster.height}` });
  const dist = distanceFromBackground(raster, page, surround);
  if (!dist) return decline("no text ink on the page");
  const stem = stemHeight(dist);
  const regions = findTables(dist, stem, options.trace ? (line) => trace({ stage: "tables", detail: line }) : undefined);
  trace({ stage: "tables", detail: `text ${stem} px; ${Array.isArray(regions) ? regions.map((r) => `x ${r.box.x0}-${r.box.x1}, y ${r.box.y0}-${r.box.y1}`).join(" | ") : "none"}` });
  if (!Array.isArray(regions)) return decline(regions.declined);

  const recorded: RecordedTable[] = [];
  let smallest = Infinity;
  for (const region of regions) {
    const tilt = region.tilt;
    if (signal?.aborted) throw new PlanLayoutAborted();
    const box: Box = { x0: page.x0 + region.box.x0, y0: page.y0 + region.box.y0, x1: page.x0 + region.box.x1, y1: page.y0 + region.box.y1 };
    // The text height of this table's own body (below its top), so a large heading doesn't set the size.
    const own = stemHeight(dist, { x0: region.box.x0, y0: region.top, x1: region.box.x1, y1: region.box.y1 }) || stem;
    smallest = Math.min(smallest, own);
    const w = box.x1 - box.x0, h = box.y1 - box.y0;
    const crop = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) crop.set(raster.rgb.subarray(((box.y0 + y) * raster.width + box.x0) * 3, ((box.y0 + y) * raster.width + box.x1) * 3), y * w * 3);
    // Enlarged so the text's strokes are READ_STEM_PX tall, then flattened at that size.
    const scale = Math.min((options.stemPx ?? READ_STEM_PX) / own, TABLE_MAX_WIDTH / w);
    const size = { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
    const big = await sharp(crop, { raw: { width: w, height: h, channels: 3 } }).resize({ ...size, kernel: "lanczos3", fit: "fill" }).raw().toBuffer();
    const fills = region.fills.map((f) => ({ x0: (f.x0 - region.box.x0) * scale, y0: (f.y0 - region.box.y0) * scale, x1: (f.x1 - region.box.x0) * scale, y1: (f.y1 - region.box.y0) * scale }));
    let flat = flatten({ rgb: big, ...size }, own * scale, fills, dist.lightText);
    // A table turned by half a degree or more is turned back (less than that, resampling costs more than it gains).
    if (Math.abs(tilt) >= TILT_MIN) {
      const turned = await sharp(Buffer.from(flat.grey), { raw: { width: flat.width, height: flat.height, channels: 1 } }).rotate(-tilt, { background: "#ffffff" }).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true });
      if (turned.info.channels === 1) flat = { grey: turned.data, width: turned.info.width, height: turned.info.height };
    }
    // The table's rules go, so the recognizer is given text alone.
    const stemNow = own * scale;
    eraseRules(flat.grey, flat.width, flat.height, stemNow);
    const image = () => sharp(Buffer.from(flat.grey), { raw: { width: flat.width, height: flat.height, channels: 1 } });
    const enlarged = await image().png().toBuffer();
    options.inspect?.(enlarged, `table at x ${box.x0}`);
    const words = await recognize(enlarged);
    const table: RecordedTable = { region: box, width: flat.width, height: flat.height, words };
    const header = findHeader(words);
    if ("declined" in header) {
      trace({ stage: "table", detail: `x ${box.x0}-${box.x1}: ${header.declined}` });
      recorded.push(table);
      continue;
    }
    // Where ink stands in the name column, line by line: what was printed there, whether or not it was read.
    table.nameInk = inkBands(flat.grey, flat.width, flat.height, 0, header.numericLeft, header.y1, stemNow);
    table.headingInk = inkBands(flat.grey, flat.width, flat.height, 0, flat.width, 0, stemNow, header.y0);
    // The rows of the number columns, found in the flattened table's own pixels, then read again one by one, at another size.
    const bands = numberRows(flat.grey, flat.width, flat.height, header.numericLeft, header.y1, stemNow);
    if (bands.length > MAX_ROWS) return decline("more rows in a table than a day holds");
    const left = Math.max(0, Math.floor(header.numericLeft)), pad = Math.max(2, Math.round(stemNow * 0.6));
    const again = (options.rereadStemPx ?? REREAD_STEM_PX) / stemNow;
    const numericRows: NumericRow[] = [];
    for (const band of bands) {
      if (signal?.aborted) throw new PlanLayoutAborted();
      const top = Math.max(0, band.y0 - pad), bottom = Math.min(flat.height, band.y1 + pad);
      const strip = await image().extract({ left, top, width: flat.width - left, height: bottom - top })
        .resize({ width: Math.max(1, Math.round((flat.width - left) * again)), height: Math.max(1, Math.round((bottom - top) * again)), kernel: "lanczos3", fit: "fill" })
        // White around the strip: the recognizer needs room around a line that fills its image.
        .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 255, g: 255, b: 255 } }).png().toBuffer();
      const read = await recognize(strip);
      // Back into the table image's coordinates, so the same column boundary applies to both readings.
      const back = (v: number, origin: number) => (v - pad) / again + origin;
      numericRows.push({ y0: band.y0, y1: band.y1, words: read.map((x) => ({ text: x.text, conf: x.conf, x0: back(x.x0, left), x1: back(x.x1, left), y0: back(x.y0, top), y1: back(x.y1, top) })) });
    }
    table.numericRows = numericRows;
    // Each row's name a second time: the name column from one row's edge to the next, at the second size.
    const edges = rowEdges(bands, header.y1), nameRows: NumericRow[] = [];
    for (let i = 0; i < bands.length && left >= 2; i++) {
      if (signal?.aborted) throw new PlanLayoutAborted();
      const top = Math.max(0, Math.floor(edges[i])), bottom = Math.min(flat.height, Math.ceil(edges[i + 1]));
      if (bottom - top < 2) continue;
      const strip = await image().extract({ left: 0, top, width: left, height: bottom - top })
        .resize({ width: Math.max(1, Math.round(left * again)), height: Math.max(1, Math.round((bottom - top) * again)), kernel: "lanczos3", fit: "fill" })
        .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 255, g: 255, b: 255 } }).png().toBuffer();
      const read = await recognize(strip);
      const back = (v: number, origin: number) => (v - pad) / again + origin;
      nameRows.push({ y0: top, y1: bottom, words: read.map((x) => ({ text: x.text, conf: x.conf, x0: back(x.x0, 0), x1: back(x.x1, 0), y0: back(x.y0, top), y1: back(x.y1, top) })) });
    }
    table.nameRows = nameRows;
    trace({ stage: "table", detail: `x ${box.x0}-${box.x1}: text ${own} px read at x${scale.toFixed(2)}, tilt ${tilt.toFixed(2)}, ${numericRows.length} rows` });
    recorded.push(table);
  }
  options.record?.(recorded);
  const result = readPlanTables(recorded);
  if (result.declined) return decline(result.declined);
  // CR-0023 (final; independent check: at 50 to 55% size the owner's own image showed 2 for 20 and 5 for 15, both
  // readings agreeing, from text 3 to 4 px tall): below SMALL_TEXT_PX no number is shown as certain. Each one read is
  // kept, and must be confirmed against the image before the plan can be saved.
  if (smallest < SMALL_TEXT_PX) {
    for (const day of result.days) for (const e of day.exercises) for (const field of ["sets", "reps"] as const) {
      if ((field === "sets" ? e.sets : e.reps) === null || e.flags.some((f) => f.field === field)) continue;
      e.flags.push({ field, kind: "low-confidence", seen: [String(field === "sets" ? e.sets : e.reps)], message: `small print (about ${Math.round(smallest)} px tall): check this number against your image` });
    }
  }
  trace({ stage: "result", detail: result.days.map((d) => `${d.name || "(no heading)"}: ${d.exercises.length}`).join(", ") });
  return result;
}
