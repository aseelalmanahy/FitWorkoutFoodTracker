/**
 * CR-0023 (W-c4 to W-c7, U-c2): several readings of one plan image, compared, so that a number or a day the
 * recognizer got wrong in one of them isn't shown as if it were certain. Pure: the readings come from the server's
 * recognizer (local-ocr.ts, `readPlanImage`), each with where its lines stood on the image.
 *
 * - Readings are paired by position: two lines at the same height (and in the same column) are the same printed
 *   line, whatever each reading made of its name, and the pairs keep the page's order (two never cross). A line
 *   garbled in one reading ("SREB A BESS DOWN") is therefore never added a second time from another ("TRICEP PRESS
 *   DOWN"): the two are one row, with a doubt about its name. A reading that only got a letter or two of a name wrong
 *   ("TRIGCEP PRESS DOWN") throws no doubt on a reading whose every word is an exercise's.
 * - The text comes from the reading with the most rows that another reading also has at the same place, then the most
 *   day boundaries another reading also has, then the fewest unclear names. Never the one with more rows or more days:
 *   a misread makes rows and days too.
 * - A number is kept only when some reading has it as digits and none has other digits. Where two readings have
 *   different digits, the line is marked (`markUnread`), the parser leaves that value empty, and the reason is a doubt.
 *   A digit put right from a letter ("B-12") counts as read only when another reading has the digit itself.
 * - A number the recognizer itself was unsure of (word confidence under `LOW_CONFIDENCE` in every reading that has
 *   it) is kept, to be confirmed.
 * - A row only another reading has is added only between two rows both readings have (or right beside the table's
 *   first or last one), and is never chosen for the person. Or where the text's own reading has that row's name at
 *   the same place with its numbers lost: then only the numbers are the other reading's, and are confirmed.
 * - A day heading only one reading has is to be confirmed. A heading another reading read together with the row
 *   under it ("PULL Deadlift 345") is the same heading, not another name.
 * - Where the image leaves room for a heading between two rows of one day and no reading found one, the row below is
 *   marked: a day may start there. No day is made up for it: the person says whether one starts there (W-c6, W-c9).
 *
 * Nothing here is certainty: the readings come from one recognizer and one image, so they can share a mistake. What
 * couldn't be cross-checked is said (`doubts`), never hidden.
 */
import { normalizeExerciseName, repairOcrName, unclearWords, unknownWords, type LibraryExercise } from "./match";
import { fixOcrConfusions, markUnread, parseWorkoutText, repairedDigits, type Draft, type DraftDay, type DraftExercise, type ExerciseDoubt, type UnreadField } from "./parse";

/** One line of a reading: its text, where it stood (0 to 1 down the image; null for a line the reading added), and its column when read by columns. */
export interface ReadLine {
  text: string;
  y: number | null;
  column: number | null;
  /** The recognizer's confidence (0 to 100) in each word with a digit that ends the line, left to right: the sets, then the reps. */
  tail?: number[];
}
export interface PlanReading { id: string; lines: ReadLine[] }

export type PlanDoubtField = "sets" | "reps" | "weight" | "rest" | "name" | "row" | "day" | "boundary" | "title" | "reading" | "note";
/**
 * What the readings leave in doubt, keyed by the index of the text's line (-1: about the whole reading).
 * `empty`: the value is marked unread in the text. `confirm`: it is in the text, and the person confirms it.
 * `note`: something the person should know that belongs to no row or day (text a table reading couldn't place):
 * shown as a warning, word for word.
 */
export interface PlanDoubt { line: number; field: PlanDoubtField; state: "empty" | "confirm"; reason: string; other?: string }
export interface CrossRead {
  text: string;
  doubts: PlanDoubt[];
  /** The reading the text came from, and whether another reading could be compared with it at all. */
  best: string;
  checked: boolean;
  scores: { id: string; rows: number; pairedRows: number; pairedBoundaries: number; unclear: number }[];
}

/**
 * A number read with less confidence than this by every reading that has it is kept but must be confirmed. Measured
 * on the 34 renditions of the owner's two images (docs/qa-evidence/CR-0023/after/workout-confidence.txt): in single
 * readings, the numbers read wrongly from image A had 44, 46 and 56; of the right ones, 7% were under 60 and 2.7% under
 * 40. Most wrong numbers of image B were read surely (62 to 93): only comparing readings catches those. See
 * `impl-workout-reading.md`.
 */
export const LOW_CONFIDENCE = 60;

const NO_LIBRARY: LibraryExercise[] = [];
export const NOT_CROSS_CHECKED = "This image could be read only once, so its numbers and headings weren't checked against a second reading. Check each one against your image.";
const ONE_READING = "only one reading of the image has this line";
const ONE_READING_NUMBERS = "only one reading of the image has this line's numbers";
const ONE_HEADING = "only one reading of the image found this heading";
/** Between two rows of one day, this many rows' height or more is room for a heading; and when more of a reading's rows than this share stand that far apart, it is how the plan is spaced, not a heading's place. */
const HEADING_ROOM = 1.5, HEADING_ROOM_MAX_SHARE = 1 / 3;
export const ROOM_FOR_HEADING = "the image has room for a heading just above this line, and none was read there";
const LOW = "read with low confidence";

interface RowView { at: number; y: number | null; column: number | null; e: DraftExercise; day: DraftDay; key: string; unclear: boolean; line: ReadLine }
interface DayView { at: number; name: string; first: number; d: DraftDay; y: number | null; column: number | null }
interface View { id: string; reading: PlanReading; draft: Draft; rows: RowView[]; days: DayView[]; pitch: number }

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const nameKey = (name: string) => normalizeExerciseName(repairOcrName(name, NO_LIBRARY));
const dayKey = (name: string) => name.split(" · ")[0].toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function view(reading: PlanReading): View {
  const draft = parseWorkoutText(reading.lines.map((l) => l.text).join("\n"), { ocr: true });
  const rows: RowView[] = [];
  const days: DayView[] = [];
  for (const d of draft.days) {
    if (d.line !== undefined) days.push({ at: d.line, name: d.name, first: rows.length, d, y: reading.lines[d.line]?.y ?? null, column: reading.lines[d.line]?.column ?? null });
    for (const e of d.exercises) {
      const line = reading.lines[e.line ?? -1];
      if (!line) continue;
      rows.push({ at: e.line!, y: line.y, column: line.column, e, day: d, key: nameKey(e.name), unclear: unclearWords(repairOcrName(e.name, NO_LIBRARY), NO_LIBRARY).length > 0, line });
    }
  }
  const gaps: number[] = [];
  const placed = rows.filter((r) => r.y !== null).sort((a, b) => (a.column ?? -1) - (b.column ?? -1) || a.y! - b.y!);
  for (let i = 1; i < placed.length; i++) if (placed[i].column === placed[i - 1].column && placed[i].y! > placed[i - 1].y!) gaps.push(placed[i].y! - placed[i - 1].y!);
  return { id: reading.id, reading, draft, rows, days, pitch: median(gaps) || 0.02 };
}

/** A row may stand this share of a row's height off in another reading and still be the same line; under the same name, this many rows. */
const SAME_PLACE = 0.45, SAME_NAME_REACH = 1.1;

/**
 * Rows of `a` and `b` that are the same printed line: each row of one with at most one of the other, in the same
 * column, and in the same order down the page in both readings (two pairs never cross). Two rows are the same line
 * when they stand at the same height; or, under the same name, when one reading has the row up to a row's height off
 * (a mark read into a line moves where the line seems to stand: W-c4, "or order between equal names"). Among the ways
 * to pair them, the one with the most rows at the same place is taken, then the nearest.
 */
function pairRows(a: View, b: View): Map<number, number> {
  const pitch = Math.min(a.pitch, b.pitch), tolerance = SAME_PLACE * pitch;
  const inOrder = (v: View) => v.rows.map((r, i) => ({ r, i })).filter((x) => x.r.y !== null).sort((p, q) => (p.r.column ?? -1) - (q.r.column ?? -1) || p.r.y! - q.r.y!);
  const A = inOrder(a), B = inOrder(b);
  const worth = (x: RowView, y: RowView): number => {
    if (x.column !== y.column) return 0;
    const d = Math.abs(x.y! - y.y!), same = x.key !== "" && x.key === y.key;
    if (d <= tolerance) return 2 - d / tolerance + (same ? 1 : 0);
    return same && d <= SAME_NAME_REACH * pitch ? 1 : 0;
  };
  // most[i][j]: the most that pairing the first i rows of A with the first j of B can be worth.
  const most = Array.from({ length: A.length + 1 }, () => new Float64Array(B.length + 1));
  for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) {
    const w = worth(A[i - 1].r, B[j - 1].r);
    most[i][j] = Math.max(most[i - 1][j], most[i][j - 1], w > 0 ? most[i - 1][j - 1] + w : 0);
  }
  const pairs = new Map<number, number>();
  for (let i = A.length, j = B.length; i > 0 && j > 0; ) {
    const w = worth(A[i - 1].r, B[j - 1].r);
    if (w > 0 && most[i][j] === most[i - 1][j - 1] + w) { pairs.set(A[i - 1].i, B[j - 1].i); i--; j--; }
    else if (most[i][j] === most[i - 1][j]) i--;
    else j--;
  }
  return pairs;
}
const inverse = (pairs: Map<number, number>) => new Map([...pairs].map(([x, y]) => [y, x]));

/** How many letters two names are apart (insertions, deletions, substitutions). */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** Every word of the name is a word of exercise names, as spelled (no misreading allowed for). */
const wellRead = (r: RowView) => r.key !== "" && unknownWords(r.key, NO_LIBRARY).length === 0;
/**
 * The reading names something there: its name isn't unclear, and at least half of its words, short ones too, are words
 * of exercise names. "LS a DOWN" (what one reading made of "TRICEP PRESS DOWN" under a coloured heading) names nothing.
 */
const namesSomething = (r: RowView) => !r.unclear && r.key !== "" && unknownWords(r.key, NO_LIBRARY, 1).length * 2 <= r.key.split(" ").length;
/**
 * `other` is only `row`'s name with a letter or two read wrongly into something that isn't a word ("TRIGCEP PRESS
 * DOWN" beside "TRICEP PRESS DOWN"): noise, not another name for the line.
 */
function misreadingOf(other: RowView, row: RowView): boolean {
  const apart = lettersApart(other.key, row.key);
  return wellRead(row) && !wellRead(other) && apart <= 2 && apart <= 0.2 * Math.max(other.key.length, row.key.length);
}

type Value = { kind: "strong" | "weak" | "none"; v: string };
const NONE: Value = { kind: "none", v: "" };
const FIELDS = ["sets", "reps", "weight", "rest"] as const;
type Field = (typeof FIELDS)[number];
/** A row's value as this reading has it: digits it read (`strong`), a value from a repair or a damaged phrase (`weak`), or nothing. */
function valueOf(e: DraftExercise, f: Field): Value {
  const kind = (d: ExerciseDoubt[Field]) => (d ? "weak" : "strong") as "weak" | "strong";
  if (f === "sets") return e.sets === null ? NONE : { kind: kind(e.doubt?.sets), v: String(e.sets) };
  if (f === "reps") return e.repsMin === null || e.repsMax === null ? NONE : { kind: kind(e.doubt?.reps), v: e.repsMin === e.repsMax ? String(e.repsMin) : `${e.repsMin}-${e.repsMax}` };
  if (f === "weight") return e.weight ? { kind: "strong", v: `${e.weight.value} ${e.weight.unit}` } : NONE;
  return e.restSeconds === null ? NONE : { kind: "strong", v: `${e.restSeconds} s` };
}
const strongFields = (e: DraftExercise) => FIELDS.filter((f) => valueOf(e, f).kind === "strong").length;

/** What several readings of one value come to: agreed digits, different digits, a repaired value alone, or nothing. */
function resolve(values: Value[]): { state: "agree" | "disagree" | "weak" | "none"; v: string; seen: string[] } {
  const strong = [...new Set(values.filter((x) => x.kind === "strong").map((x) => x.v))];
  const weak = [...new Set(values.filter((x) => x.kind === "weak").map((x) => x.v))];
  if (strong.length > 1) return { state: "disagree", v: "", seen: strong };
  if (strong.length === 1) return weak.some((w) => w !== strong[0]) ? { state: "disagree", v: "", seen: [strong[0], ...weak.filter((w) => w !== strong[0])] } : { state: "agree", v: strong[0], seen: strong };
  if (weak.length > 1) return { state: "disagree", v: "", seen: weak };
  return weak.length === 1 ? { state: "weak", v: weak[0], seen: weak } : { state: "none", v: "", seen: [] };
}

interface OutLine { text: string; marks: Set<UnreadField>; doubts: Omit<PlanDoubt, "line">[] }

export function crossRead(readings: PlanReading[], { lowConfidence = LOW_CONFIDENCE }: { lowConfidence?: number } = {}): CrossRead {
  const views = readings.map(view);
  if (views.length === 0) return { text: "", doubts: [], best: "", checked: false, scores: [] };

  // 1. Which reading the text comes from (W-c5).
  // pairings[i][j]: the rows of reading i with the same line's row in reading j (and [j][i] the same pairs, the other way round).
  const pairings = views.map(() => views.map(() => new Map<number, number>()));
  for (let i = 0; i < views.length; i++) for (let j = i + 1; j < views.length; j++) { pairings[i][j] = pairRows(views[i], views[j]); pairings[j][i] = inverse(pairings[i][j]); }
  /**
   * The day of reading `o` that is the same heading as `d` of reading `v`: it stands at the same height (and in the
   * same column), or it opens at the row paired with the one `d` opens at. By its own place first: a reading that
   * lost a day's first row still has the day's heading where it is printed (image A at JPEG quality 50).
   */
  const twin = (v: number, d: DayView, o: number): DayView | undefined => {
    const reach = SAME_PLACE * Math.min(views[v].pitch, views[o].pitch);
    const at = pairings[v][o].get(d.first);
    return views[o].days.find((x) => x.y !== null && d.y !== null && x.column === d.column && Math.abs(x.y - d.y) <= reach) ?? (at === undefined ? undefined : views[o].days.find((x) => x.first === at));
  };
  const scores = views.map((v, i) => {
    const paired = new Set<number>();
    pairings[i].forEach((p) => p.forEach((_, row) => paired.add(row)));
    let boundaries = 0;
    for (const d of v.days) {
      if (views.some((_, j) => j !== i && twin(i, d, j) !== undefined)) boundaries++;
    }
    return { id: v.id, rows: v.rows.length, pairedRows: paired.size, pairedBoundaries: boundaries, unclear: v.rows.filter((r) => r.unclear).length };
  });
  let b = 0;
  for (let i = 1; i < views.length; i++) {
    const x = scores[i], y = scores[b];
    if (x.pairedRows > y.pairedRows || (x.pairedRows === y.pairedRows && (x.pairedBoundaries > y.pairedBoundaries || (x.pairedBoundaries === y.pairedBoundaries && x.unclear < y.unclear)))) b = i;
  }
  const best = views[b];
  const others = views.map((v, i) => ({ v, pairs: pairings[b][i], back: pairings[i][b], i })).filter((o) => o.i !== b);
  const checked = others.some((o) => o.pairs.size > 0);

  const out: OutLine[] = best.reading.lines.map((l) => ({ text: l.text, marks: new Set<UnreadField>(), doubts: [] }));
  const refs = [...out]; // the best reading's own lines, by their index there, whatever is put between them below

  // 2. Each row of the best reading against the same row in the others (W-c4, W-c6, W-c7, W-c13).
  best.rows.forEach((row, ri) => {
    const same = others.flatMap((o) => { const j = o.pairs.get(ri); return j === undefined ? [] : [o.v.rows[j]]; });
    const target = refs[row.at];
    let chosen = row;
    // The best reading's line stays, unless it lost a number another reading has on the same line under the same
    // name (or under a name that reads as an exercise's where this one doesn't), and no day's heading rides on it.
    const dayOnLine = (v: View, r: RowView) => v.days.some((d) => d.at === r.at);
    if (strongFields(row.e) < 2 && !dayOnLine(best, row)) {
      const better = same.filter((o) => strongFields(o.e) > strongFields(row.e) && (o.key === row.key || (row.unclear && !o.unclear)) && !views.some((v) => v.rows.includes(o) && dayOnLine(v, o)))
        .sort((x, y) => strongFields(y.e) - strongFields(x.e))[0];
      if (better) { chosen = better; target.text = better.line.text; }
    }
    // Where this reading only got a letter or two of the name wrong and another has its every word right, with the
    // same numbers, the line is that one's: its name was read, not put right.
    if (!dayOnLine(best, chosen)) {
      const agrees = (o: RowView) => FIELDS.every((f) => { const x = valueOf(o.e, f), y = valueOf(chosen.e, f); return x.kind === y.kind && x.v === y.v; });
      const cleaner = same.find((o) => misreadingOf(chosen, o) && agrees(o) && !views.some((v) => v.rows.includes(o) && dayOnLine(v, o)));
      if (cleaner) { chosen = cleaner; target.text = cleaner.line.text; }
    }
    const all = [row, ...same];
    for (const f of FIELDS) {
      const mine = valueOf(chosen.e, f);
      const r = resolve(all.map((x) => valueOf(x.e, f)));
      if (r.state === "disagree") {
        target.marks.add(f);
        target.doubts.push({ field: f, state: "empty", reason: `read as ${r.seen.map((x) => (/^\d/.test(x) ? x : `“${x}”`)).join(" and as ")}` });
        continue;
      }
      if (r.state === "agree" && mine.kind === "weak" && f === "reps" && repairedDigits(target.text)) target.text = fixOcrConfusions(target.text); // W-c13: another reading has the digit itself
      else if (r.state === "agree" && mine.kind === "none") target.doubts.push({ field: f, state: "empty", reason: `not read on this line; another reading has ${r.v}` });
      // W-c7 (2): the recognizer's own doubt about the word. Of the readings that have this same number, the one that
      // read it most surely counts: a digit that is faint at one size and plain at another, and read the same at both,
      // was read. Where every reading that has it was unsure, or there is only one reading, it is to be confirmed.
      const sure = all.filter((x) => { const v = valueOf(x.e, f); return v.kind === "strong" && v.v === mine.v; }).map((x) => confidenceOf(x.line, f)).filter((c): c is number => c !== null);
      const conf = sure.length ? Math.max(...sure) : confidenceOf(chosen.line, f);
      if (mine.kind === "strong" && conf !== null && conf < lowConfidence) target.doubts.push({ field: f, state: "confirm", reason: LOW });
      else if (mine.kind === "strong" && checked && same.length === 0) target.doubts.push({ field: f, state: "confirm", reason: ONE_READING });
    }
    // The name: a line two readings name differently is one row, with a doubt (W-c4). A reading that made noise of
    // the line throws no doubt on a name that reads as an exercise's.
    const named = all.filter((x) => x !== chosen && x.key !== chosen.key && namesSomething(x) && !misreadingOf(x, chosen));
    if (named.length) target.doubts.push({ field: "name", state: "confirm", reason: chosen.unclear ? `another reading has “${named[0].e.name}”` : `read as “${chosen.e.name}” and as “${named[0].e.name}”`, other: named[0].e.name });
  });

  // 3. Day headings (W-c6): the same heading in another reading under another name, or in one reading only.
  const called = (ds: DayView[]) => [...new Set(ds.map((x) => `“${x.name.split(" · ")[0]}”`))].join(" and as ");
  /**
   * The other reading lost the row printed right under this heading and read it into the heading's own line ("PULL
   * Deadlift 345" for "PULL", then "Deadlift 3 x 5"): its longer name is this heading and that row, not another name.
   */
  const absorbed = (d: DayView, theirs: DayView, pairs: Map<number, number>): boolean => {
    const row = best.rows[d.first], mine = dayKey(d.name), longer = dayKey(theirs.name);
    if (!row || !row.key || pairs.has(d.first) || !mine || !longer.startsWith(`${mine} `)) return false;
    return longer.slice(mine.length + 1).split(" ")[0] === row.key.split(" ")[0];
  };
  for (const d of best.days) {
    const target = refs[d.at];
    const twins = others.flatMap((o) => { const day = twin(b, d, o.i); return day ? [{ day, same: absorbed(d, day, o.pairs) }] : []; });
    const there = twins.filter((t) => !t.same).map((t) => t.day);
    const covered = others.some((o) => o.pairs.has(d.first));
    if (new Set([d, ...there].map((x) => dayKey(x.name))).size > 1) {
      target.marks.add("day");
      target.doubts.push({ field: "day", state: "empty", reason: `read as ${called([d, ...there])}` });
    } else if (twins.length === 0 && covered) target.doubts.push({ field: "boundary", state: "confirm", reason: `${ONE_HEADING} (${called([d])})` });
  }
  // A heading only other readings have: put before the row it opens at there (or, when the best reading has no such
  // row, before the day's next row that it does have), to be confirmed unless a second other reading has it too.
  const headed = new Set<number>();
  for (const o of others) {
    const days = o.v.days;
    for (const [k, day] of days.entries()) {
      if (twin(o.i, day, b) !== undefined) continue;
      const until = days[k + 1]?.first ?? o.v.rows.length;
      let mine: number | undefined;
      for (let r = day.first; r < until && mine === undefined; r++) mine = o.back.get(r);
      // Not where the best reading already opens a day, and not twice.
      if (mine === undefined || best.days.some((d) => d.first === mine) || headed.has(mine)) continue;
      headed.add(mine);
      // The other readings that have this heading too, and what each calls it.
      const also = others.filter((x) => x.i !== o.i).flatMap((x) => { const d2 = twin(o.i, day, x.i); return d2 ? [d2] : []; });
      const line: OutLine = { text: day.name.split(" · ")[0], marks: new Set(), doubts: [] };
      if (new Set([day, ...also].map((x) => dayKey(x.name))).size > 1) { line.marks.add("day"); line.doubts.push({ field: "day", state: "empty", reason: `read as ${called([day, ...also])}` }); }
      if (also.length === 0) line.doubts.push({ field: "boundary", state: "confirm", reason: `${ONE_HEADING} (${called([day])})` });
      out.splice(out.indexOf(refs[best.rows[mine].at]), 0, line);
    }
  }

  // 4. Rows only another reading has, between two rows both have (W-c4).
  const added: { y: number; column: number | null }[] = [];
  for (const o of others) {
    const anchors = [...o.pairs.entries()].map(([mine, theirs]) => ({ mine, theirs })).sort((x, y) => x.theirs - y.theirs);
    o.v.rows.forEach((extra, j) => {
      if (o.back.has(j) || extra.y === null) return;
      const before = [...anchors].reverse().find((a) => a.theirs < j), after = anchors.find((a) => a.theirs > j);
      const edge = (a: { theirs: number } | undefined) => a !== undefined && Math.abs(o.v.rows[a.theirs].y! - extra.y!) <= 1.5 * o.v.pitch && o.v.rows[a.theirs].column === extra.column;
      // Between two rows both readings have, where this reading has more rows than the best one; or right beside the first or last such row.
      const between = anchors.length >= 2 && (before && after ? (after.theirs - before.theirs) > (after.mine - before.mine) : before ? edge(before) : edge(after));
      // A line the best reading has at that place and couldn't read as a row.
      const garbled = best.reading.lines.findIndex((l, at) => l.y !== null && l.column === extra.column && Math.abs(l.y - extra.y!) <= SAME_PLACE * best.pitch && !best.rows.some((r) => r.at === at) && !best.days.some((d) => d.at === at));
      // Or anywhere, when that line is this row's own name with its numbers lost (a column whose names and numbers the
      // best reading took for separate lines): two readings then have the name at the same place, and one the numbers.
      const sameName = garbled >= 0 && extra.key !== "" && nameKey(best.reading.lines[garbled].text.replace(/^[^A-Za-z]+/, "")) === extra.key;
      if (!(between || sameName) || added.some((a) => a.column === extra.column && Math.abs(a.y - extra.y!) <= SAME_PLACE * o.v.pitch)) return;
      added.push({ y: extra.y, column: extra.column });
      // The name two readings have is no doubt: only its numbers were read once, and are confirmed.
      if (sameName) {
        refs[garbled].text = extra.line.text;
        for (const f of FIELDS) if (valueOf(extra.e, f).kind !== "none") refs[garbled].doubts.push({ field: f, state: "confirm", reason: ONE_READING_NUMBERS });
        return;
      }
      const line: OutLine = { text: extra.line.text, marks: new Set(), doubts: [{ field: "row", state: "confirm", reason: ONE_READING }] };
      // Where the best reading has a line it couldn't read as a row at that place, the row stands in for it.
      if (garbled >= 0) { refs[garbled].text = line.text; refs[garbled].doubts.push(...line.doubts); return; }
      const next = after ? refs[best.rows[after.mine].at] : undefined;
      // After the last row both have: straight after that row's line.
      const at = next ? out.indexOf(next) : out.indexOf(refs[best.rows[before!.mine].at]) + 1;
      out.splice(at, 0, line);
    });
  }

  // 5. Room for a heading that no reading found (W-c6, W-c9): two rows of one day standing further apart than the
  // plan's rows do. The lower one is marked; the day isn't split for the person.
  const opens = new Set([...best.days.map((d) => d.first), ...headed]);
  const down = best.rows.map((r, i) => ({ r, i })).filter((x) => x.r.y !== null).sort((p, q) => (p.r.column ?? -1) - (q.r.column ?? -1) || p.r.y! - q.r.y!);
  const wide = down.filter((x, k) => k > 0 && down[k - 1].r.column === x.r.column && x.r.y! - down[k - 1].r.y! >= HEADING_ROOM * best.pitch);
  if (wide.length <= HEADING_ROOM_MAX_SHARE * Math.max(1, down.length - 1)) {
    for (const x of wide) if (!opens.has(x.i)) refs[x.r.at].doubts.push({ field: "boundary", state: "confirm", reason: ROOM_FOR_HEADING });
  }

  // 6. The title (U-c1): offered as the program's name only when another reading has the same line.
  const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (best.draft.programNameRead && best.draft.programNameLine !== undefined) {
    const title = squash(best.reading.lines[best.draft.programNameLine]?.text ?? "");
    if (!others.some((o) => o.v.reading.lines.some((l) => squash(l.text) === title))) refs[best.draft.programNameLine].doubts.push({ field: "title", state: "confirm", reason: ONE_READING });
  }

  const text = out.map((l) => (l.marks.size ? markUnread(l.text, [...l.marks]) : l.text)).join("\n");
  const doubts: PlanDoubt[] = out.flatMap((l, line) => l.doubts.map((d) => ({ line, ...d })));
  if (!checked) doubts.push({ line: -1, field: "reading", state: "confirm", reason: NOT_CROSS_CHECKED });
  doubts.push(...missingHeadings(parseWorkoutText(text, { ocr: true })).map((reason): PlanDoubt => ({ line: -1, field: "boundary", state: "confirm", reason })));
  return { text, doubts, best: best.id, checked, scores };
}

/** The confidence in the word a value was read from: the first word with a digit that ends the line is the sets, the rest the reps. */
function confidenceOf(line: ReadLine, f: Field): number | null {
  const tail = line.tail ?? [];
  if (tail.length === 0 || (f !== "sets" && f !== "reps")) return null;
  if (tail.length === 1) return tail[0];
  return f === "sets" ? tail[0] : Math.min(...tail.slice(1));
}

/**
 * W-c9: headings that no reading has can't be known, except where the ones that were read say so: numbered days with
 * a number missing ("SESSION 1", then "SESSION 3"), or rows read with no heading at all on a page that has a table.
 */
export function missingHeadings(draft: Draft): string[] {
  const out: string[] = [];
  // Only headings that were read count: a day the parser named itself ("Day 1", for rows before any heading) has no line.
  const numbered = draft.days.filter((d) => d.line !== undefined).map((d) => /^(session|day|workout)\s*(\d{1,2})\b/i.exec(d.name)).filter((m): m is RegExpExecArray => m !== null);
  if (numbered.length >= 1 && numbered.length === draft.days.filter((d) => d.name).length) {
    const word = numbered[0][1].toUpperCase(), have = numbered.map((m) => Number(m[2]));
    const missing = Array.from({ length: Math.max(...have) }, (_, i) => i + 1).filter((n) => !have.includes(n));
    if (missing.length && missing.length <= 6) out.push(`No reading of this image found the heading${missing.length === 1 ? "" : "s"} ${missing.map((n) => `${word} ${n}`).join(", ")}: ${missing.length === 1 ? "its" : "their"} exercises may be under another day. Check where each day starts, and use “Start a new day here”.`);
  }
  const rows = draft.days.reduce((n, d) => n + d.exercises.length, 0);
  // One numbered heading alone ("SESSION 1") over a long list: a plan that numbers its days has more than one.
  if (numbered.length === 1 && draft.days.length === 1 && Number(numbered[0][2]) === 1 && rows >= 8) out.push(`Only the heading ${numbered[0][1].toUpperCase()} 1 was read in this image, with all ${rows} exercises under it. If the plan has more days, their headings weren't read: use “Start a new day here” where each one starts.`);
  if (draft.days.length === 1 && draft.days[0].line === undefined && rows >= 8) out.push(`No day heading was read in this image, so its ${rows} exercises are in one day. If the plan has several days, use “Start a new day here” where each one starts.`);
  return out;
}

/**
 * In the browser: the server's doubts put on the draft's rows and days, by the line each came from. A doubt that
 * finds no row or day (the text was cut, another draft was chosen) is returned, to be shown as a warning: the mark in
 * the text has already left its value empty, so nothing uncertain can be saved for want of a place to say why.
 */
export function applyDoubts(draft: Draft, doubts: readonly PlanDoubt[]): { unplaced: string[]; titleDoubted: boolean; crossChecked: boolean } {
  const unplaced: string[] = [];
  let titleDoubted = false, crossChecked = true;
  const rows = new Map<number, DraftExercise>(), days = new Map<number, DraftDay>();
  for (const d of draft.days) {
    if (d.line !== undefined) days.set(d.line, d);
    for (const e of d.exercises) if (e.line !== undefined) rows.set(e.line, e);
  }
  for (const doubt of doubts) {
    if (doubt.field === "reading") { crossChecked = false; unplaced.push(doubt.reason); continue; }
    if (doubt.field === "note") { unplaced.push(doubt.reason); continue; }
    if (doubt.field === "title") { if (doubt.line === draft.programNameLine) titleDoubted = true; continue; }
    const row = rows.get(doubt.line), day = days.get(doubt.line);
    // Room for a heading above a row, with no heading read: said on that row (a line that carries its day too has the heading).
    if (doubt.field === "boundary" && row && !day) { row.doubt = { ...row.doubt, boundary: doubt.reason }; continue; }
    if (doubt.field === "day" || doubt.field === "boundary") {
      if (!day) { unplaced.push(doubt.field === "day" ? `A day's name was ${doubt.reason}: check the days' names against your image.` : doubt.line < 0 ? doubt.reason : `A day heading: ${doubt.reason}. Check where each day starts.`); continue; }
      // A name the readings disagree on, or that wasn't read, is empty (the text is marked): `name` says why. A heading
      // kept but in doubt (found by one reading only, or read unclearly) is to be confirmed, place and name: `boundary`.
      day.doubt = { ...day.doubt, ...(doubt.field === "day" && doubt.state === "empty" ? { name: doubt.reason } : { boundary: doubt.reason }) };
      continue;
    }
    if (!row) { unplaced.push(`A line of the image (${doubt.field === "row" ? "an exercise" : doubt.field}): ${doubt.reason}. Check every number against your image.`); continue; }
    const next: ExerciseDoubt = { ...row.doubt };
    if (doubt.field === "row") next.otherReading = doubt.reason;
    else if (doubt.field === "name") next.name = { reason: doubt.reason, ...(doubt.other ? { other: doubt.other } : {}) };
    // An `empty` doubt outranks a `confirm` one; the server's reason says more than the parser's own.
    else if (doubt.state === "empty" || next[doubt.field]?.state !== "empty") next[doubt.field] = { state: doubt.state, reason: doubt.reason };
    row.doubt = next;
    // A row another reading alone has: its numbers were read once, so they are confirmed too.
    if (doubt.field === "row") for (const f of ["sets", "reps"] as const) {
      const has = f === "sets" ? row.sets !== null : row.repsMin !== null;
      if (has && !next[f]) next[f] = { state: "confirm", reason: doubt.reason };
    }
  }
  return { unplaced: [...new Set(unplaced)], titleDoubted, crossChecked };
}
