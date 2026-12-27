/**
 * Phase 3: turns the text of a workout plan into an editable draft, deterministically, with no AI. What it can't read
 * for certain stays empty and is listed, never filled in: sets, repetitions, weights, rest and weekdays are taken only
 * as written. A weight without a unit, a rest without one, "AMRAP", timed sets, percentages and RPE are kept, word for
 * word, in the exercise's notes, for the person to turn into values. Pure: the same text always gives the same draft.
 */

export type WeightUnit = "kg" | "lb";
/**
 * CR-0023 (W-c6, W-c7): a value the reading of an image isn't sure of. `empty`: it wasn't read as a number (or two
 * readings of the image disagreed), so the field is left empty; `confirm`: it was read and is kept, but the person
 * confirms it before it can be saved. `reason` says what was read, in a few words. Only text read from an image has these.
 */
export interface FieldDoubt { state: "empty" | "confirm"; reason: string }
export interface ExerciseDoubt {
  sets?: FieldDoubt; reps?: FieldDoubt; weight?: FieldDoubt; rest?: FieldDoubt;
  /** Another reading of the same printed line names it differently (`other`): the name is never matched for the person. */
  name?: { reason: string; other?: string };
  /** The line was found by one reading only, and not the one the rest of the text came from: never chosen for the person. */
  otherReading?: string;
  /**
   * The image has room for a heading just above this line, and no heading was read there: a day may start here. The
   * person says so ("Start a new day here"), or that it is the same day, before the plan can be saved. No day is made up.
   */
  boundary?: string;
}
export interface DraftExercise {
  /** The plan's own words for the exercise, as written. */
  name: string;
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  weight: { value: number; unit: WeightUnit } | null;
  restSeconds: number | null;
  notes: string[];
  /** A superset or circuit label, such as "A" for A1 and A2. */
  group: string | null;
  /** The line it came from, so the person can compare. */
  source: string;
  /** CR-0023, text read from an image only: the index of the text's line it came from (what the server's doubts are keyed by). */
  line?: number;
  /** CR-0023, text read from an image only: what the reading isn't sure of. Absent when it has no doubt. */
  doubt?: ExerciseDoubt;
}
export interface DraftDay {
  name: string; weekday: number | null; notes: string[]; exercises: DraftExercise[];
  /** CR-0023, text read from an image only: the index of the heading's line in the text. */
  line?: number;
  /** CR-0023: two readings named the day differently (its name is then empty), or only one reading has its heading. */
  doubt?: { name?: string; boundary?: string };
}
export interface Draft {
  programName: string | null; days: DraftDay[]; unparsed: string[]; warnings: string[];
  /** CR-0023 (U-c1): the program's name is a title really read from the file (never the file name's fallback), and its line. */
  programNameRead?: boolean;
  programNameLine?: number;
  /** CR-0023 (W-c3): the page was read as this many columns that weren't taken as separate days. */
  columns?: number;
}

/**
 * CR-0023 (U-c2): the server's mark for a value that two readings of an image disagreed on, put at the end of the
 * text's line: "SQUAT   8   6-8   [?sets]". The parser leaves that field empty (for `day`, the day's name), so the
 * review can't be saved with a number nobody is sure of, even when the reason can't be placed on its row. What was
 * read stays on the line, for the person to compare. Only text read from an image is searched for it.
 */
export const UNREAD_FIELDS = ["sets", "reps", "weight", "rest", "day"] as const;
export type UnreadField = (typeof UNREAD_FIELDS)[number];
const UNREAD_MARK = /\s*\[\?(sets|reps|weight|rest|day)\]/g;
export const markUnread = (line: string, fields: readonly UnreadField[]): string => `${line.replace(/\s+$/, "")}${[...new Set(fields)].map((f) => `   [?${f}]`).join("")}`;
export function unreadMarks(line: string): { text: string; fields: UnreadField[] } {
  const fields = [...line.matchAll(UNREAD_MARK)].map((m) => m[1] as UnreadField);
  return fields.length ? { text: line.replace(UNREAD_MARK, ""), fields } : { text: line, fields };
}
/** What the review says for a value the readings disagreed on, when the server's own reason didn't reach the row. */
export const READINGS_DISAGREE = "two readings of the image disagree";

/**
 * CR-0023 (W-c3): the line the column reading (columns.ts) puts before each column that is a day of its own, with the
 * column's heading as printed, whatever its words ("[[day]] PUSH (Chest, Shoulders, Triceps)"). And the line it puts
 * first when a page was read as columns that weren't taken as days ("[[columns 2]]"), so the review can say so.
 */
export const COLUMN_DAY = "[[day]]";
const COLUMN_DAY_LINE = /^\[\[day\]\]\s*(.*)$/;
const COLUMNS_NOTE_LINE = /^\[\[columns (\d{1,2})\]\]$/;
export const columnsNote = (n: number) => `[[columns ${n}]]`;

export const IMPORT_LIMITS = { maxLines: 3000, maxDays: 14, maxExercisesPerDay: 40, maxNameChars: 120 } as const;

const WEEKDAYS: [RegExp, number][] = [
  [/\bmon(?:day)?\b/i, 0], [/\btue(?:s|sday)?\b/i, 1], [/\bwed(?:nesday)?\b/i, 2], [/\bthu(?:r|rs|rsday)?\b/i, 3],
  [/\bfri(?:day)?\b/i, 4], [/\bsat(?:urday)?\b/i, 5], [/\bsun(?:day)?\b/i, 6],
];
/** Only a full weekday name, or a three-letter one standing alone, names a day of the week. */
export function weekdayOf(header: string): number | null {
  const found = WEEKDAYS.filter(([re]) => re.test(header)).map(([, d]) => d);
  return found.length === 1 ? found[0] : null; // "Mon/Thu" is two days: not guessed
}

const clean = (line: string) => line
  .normalize("NFKC")
  .replace(/[‐-―−]/g, "-")
  .replace(/[×✕✖]/g, "x")
  .replace(/((?:x|\bof)\s*\d{1,3}(?:\s*-\s*\d{1,3})?),(?=\d)/gi, "$1, ") // "3x8,60kg": that comma ends the repetitions
  .replace(/\b(\d),(\d{3})(?=(?:\.\d+)?\s*(?:kgs?|kilo|lbs?|pound))/gi, "$1$2") // "1,200 lb" is 1200 lb
  .replace(/^\s*(?:[-*•·▪◦>]+|\(?\d{1,2}[.)]\s)\s*/, "")
  .replace(/\s+/g, " ")
  .trim();

// A number of sets, or a range of them ("3-4", "2 to 3"): a range is never reduced to one number.
const SN = String.raw`(\d{1,2})(?:\s*(?:-|to)\s*(\d{1,2}))?`;
// Sets x reps, optionally a range: "3x8", "3 x 8-10", "4 sets of 12", "3 sets x 10 reps", "3x 8 to 12", "3-4 x 8-10".
// Groups: 1 sets, 2 sets (upper end of a range), 3 reps, 4 reps (upper end).
// Not the upper end when it's a weight set off by spaces: "3x8 - 60 kg" is 8 reps at 60 kg. "3 x 8-10 kg" stays 8 to 10.
const UNITS = "kg|kgs|kilos?|kilograms?|lb|lbs|pounds?";
const SETS_REPS = new RegExp(String.raw`\b${SN}\s*(?:x|sets?\s*(?:of|x)?)\s*(\d{1,3})(?:(?!\s+-\s*\d+(?:[.,]\d+)?\s*(?:${UNITS})\b)\s*(?:-|to)\s*(\d{1,3}))?(?:\s*reps?)?\b`, "i");
const SETS_ONLY = new RegExp(String.raw`\b${SN}\s*sets?\b`, "i");
// IM-02: a time, or a range of times ("3 sets x 30-60 seconds"), is a timed set, never a number of repetitions.
const SETS_SPECIAL = new RegExp(String.raw`\b${SN}\s*(?:x|sets?\s*(?:of|x)?)\s*(amrap|max|failure|to failure|\d+(?:\s*(?:-|to)\s*\d+)?\s*(?:s|sec|secs|seconds|min|mins|minutes)\b)`, "i");
const WEIGHT = /(?:@\s*)?(?<!\d,|\.)\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(kg|kgs|kilos?|kilograms?|lb|lbs|pounds?)\b/i;
// A range of weights ("60-70kg") is two weights, so neither is taken. Not after an "x": "3 x 8-10 kg" is reps.
const WEIGHT_RANGE = new RegExp(String.raw`(?<![xX]\s*)(?:@\s*)?\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:(?:${UNITS})\s*)?(?:-|to)\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*(${UNITS})\b`, "i");
// Several weights ("60kg/65kg/70kg", "135/155/175 lb", "60 kg, 65 kg") are one per set or a choice: none is taken. Not the
// repetitions before a weight ("3x8/60kg").
const LOAD = String.raw`\d{1,4}(?:[.,]\d{1,2})?`;
const WEIGHT_LIST = new RegExp(String.raw`(?<!x\s*|\bof\s*)(?<![\d.,])${LOAD}(?:(?:\s*(?:${UNITS}))?(?:\s*/\s*${LOAD}(?:\s*(?:${UNITS}))?)*\s*/\s*${LOAD}\s*(?:${UNITS})\b|(?:\s*(?:${UNITS})\s*,\s*${LOAD})+\s*(?:${UNITS})\b)`, "i");
// A number of weights ("2x20kg"): whether that's one load of 20 or of 40 isn't said.
const WEIGHT_TIMES = new RegExp(String.raw`\b\d{1,2}\s*x\s*${LOAD}\s*(?:${UNITS})\b`, "gi");
// A weight, a range of weights or a percentage that ends the name part of a line: "Squat 100kg 5x5", "Squat @ 75% 5x5".
const TRAILING_LOAD = new RegExp(String.raw`\s*(?:@\s*)?\d{1,4}(?:[.,]\d{1,2})?(?:\s*(?:-|to)\s*\d{1,4}(?:[.,]\d{1,2})?)?\s*(?:${UNITS}|%)\s*$|\s*@\s*\d{1,4}(?:[.,]\d{1,2})?\s*$`, "i");
// The whole number, then not a unit or percent: without the first lookahead, "@ 70%" would backtrack to read "7".
const BARE_AT = /@\s*(\d{1,4}(?:[.,]\d{1,2})?)(?![\d.,])(?!\s*(?:%|kg|kgs|kilo|lb|lbs|pound|rpe))/i;
const REST = /\brest(?:\s*period)?\s*[:=]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(s|sec|secs|seconds|m|min|mins|minutes)?\b|\b(\d{1,2}):([0-5]\d)\s*(?:min\s*)?rest\b|(?<!\d[.,]|\d)(\d{1,3}(?:[.,]\d{1,2})?)\s*(s|sec|secs|seconds|min|mins|minutes)\s*rest\b/i;
const RT = String.raw`(\d{1,3}(?:[.,]\d{1,2})?)`;
const RU = "(s|sec|secs|seconds|m|min|mins|minutes)";
const REST_RANGE_A = new RegExp(String.raw`\brest(?:\s*period)?\s*[:=]?\s*${RT}\s*(?:-|to)\s*${RT}\s*${RU}?\b`, "i");
const REST_RANGE_B = new RegExp(String.raw`\b${RT}\s*(?:-|to)\s*${RT}\s*${RU}\s*rest\b`, "i");
const REST_TIME = /\brest(?:\s*period)?\s*[:=]?\s*(\d{1,2}):([0-5]\d)\b/i;
const GROUP = /^([A-H])\s*([1-9])\s*[.):-]?\s+/i;
// A percentage is kept even with nothing after it ("@ 75%"): the \b only belongs to the word forms.
const NOTE_WORTHY = /\b(?:rpe\s*\d+(?:\.\d)?|rir\s*\d|tempo\s*[\dx]{3,4}|amrap|to failure|each (?:side|leg|arm)|per (?:side|leg|arm)|superset|circuit|drop ?set|warm[- ]?up)\b|\b\d{1,3}\s*%(?:\s*(?:of\s*)?1\s*rm\b)?/gi;
const NUMWORD = "one|two|three|four|five|six|seven|eight";
const DAY_HEADER = new RegExp(String.raw`^(?:(?:week\s*\d+\s*[,-]?\s*)?(?:day|session|workout)\s*(?:\d{1,2}|[a-h]|${NUMWORD})\b|(?:mon|tues?|wed|thur?s?|fri|sat|sun)(?:day|nesday|rsday|urday)?\b|(?:push|pull|legs?|upper|lower|full[- ]body|arms?|chest|back|shoulders?|core|cardio)\b(?:\s*(?:day|body|session|workout|[a-h]|\d))*\s*:?$)`, "i");
// "Day 1: Bench Press 3x8" on one line: the day, then what follows it.
const DAY_PREFIX = new RegExp(String.raw`^((?:week\s*\d+\s*[,-]?\s*)?(?:(?:day|session|workout)\s*(?:\d{1,2}|[a-h]|${NUMWORD})|(?:mon|tues?|wed|thur?s?|fri|sat|sun)(?:day|nesday|rsday|urday)?))\s*[:-]\s*(.+)$`, "i");
const REST_DAY = /^(?:.*\b(?:rest|off|recovery)\s*day\b.*|rest|off)$/i;
const NOTE_LINE = /^(?:notes?|tips?|comments?|warm[- ]?up|cool[- ]?down|instructions?)\b\s*[:-]?/i;
// A line that tells the person what to do is an instruction, never an exercise: "Do 3 sets of each", "Rest 60s between sets".
const INSTRUCTION = /^(?:do|perform|repeat|take|aim|use|try|keep|finish|follow|begin|stop|then|rest|remember|ensure|make sure)\b(?!-)/i;

/** An exercise name must read as words: not a note, an instruction, a week or day label, or a few stray letters. */
function plausibleName(name: string): boolean {
  if (/@/.test(name) || NOTE_LINE.test(name) || INSTRUCTION.test(name)) return false;
  if (/^(?:week|day|session|workout|phase|round)\s*\d/i.test(name) || /\b(?:between|sets?)\b|\bof (?:each|every)\b/i.test(name)) return false;
  if (!/(?:^|[^A-Za-z])[A-Za-z]{3,}(?![A-Za-z])/.test(name)) return false;
  const words = name.match(/[A-Za-z]+/g) ?? [];
  return words.filter((w) => w.length <= 2).length * 3 <= words.length * 2;
}

const num = (s: string) => Number(s.replace(",", "."));

/** A rest, as seconds when it states one; a range or a time without a unit stays a note, word for word. */
function readRest(text: string): { seconds: number | null; note: string | null } | null {
  const range = REST_RANGE_A.exec(text) ?? REST_RANGE_B.exec(text);
  if (range) return { seconds: null, note: `Rest as written: ${range[1]}-${range[2]}${range[3] ? ` ${range[3]}` : ""}` };
  const t = REST_TIME.exec(text);
  if (t) return { seconds: Number(t[1]) * 60 + Number(t[2]), note: null };
  const r = REST.exec(text);
  if (!r) return null;
  if (r[3] !== undefined) return { seconds: Number(r[3]) * 60 + Number(r[4]), note: null };
  if (r[5] !== undefined) return { seconds: Math.round(num(r[5]) * (/^m/i.test(r[6]) ? 60 : 1)), note: null };
  if (r[2]) return { seconds: Math.round(num(r[1]) * (/^m/i.test(r[2]) ? 60 : 1)), note: null };
  return { seconds: null, note: `Rest as written, with no unit: ${r[1]}` };
}

const asWritten = (s: string) => s.replace(/(\d)\s*x\s*(?=\S)/i, "$1 x ").replace(/\s+/g, " ").trim();
const unitOf = (u: string): WeightUnit => (/^k/i.test(u) ? "kg" : "lb");

/**
 * One line as an exercise, or null if it doesn't read as one (no sets and reps, or sets alone).
 * CR-0023 (W-c7, W-c10), `ocr` only: repetitions over 100 are never a number ("3 sets of 812 reps" is a misread
 * "8-12"), and repetitions that were printed but not read ("of B12 reps") are said to be so. Both leave the field empty.
 */
export function parseExerciseLine(raw: string, { ocr = false }: { ocr?: boolean } = {}): DraftExercise | null {
  let line = clean(raw);
  if (!line) return null;
  const notes: string[] = [];
  let group: string | null = null;
  const g = GROUP.exec(line);
  if (g) { group = g[1].toUpperCase(); line = line.slice(g[0].length); }

  // The earliest sets phrase is the exercise's own; one after it ("+ 1xAMRAP") is only kept as written.
  const found = [SETS_SPECIAL.exec(line) ?? (ocr ? SETS_CLOCK.exec(line) : null), SETS_REPS.exec(line), SETS_ONLY.exec(line)];
  let kind = -1;
  found.forEach((m, i) => { if (m && (kind < 0 || m.index < found[kind]!.index)) kind = i; });
  if (kind < 0) return null;
  const first = found[kind]!;
  const special = kind === 0, sr = kind === 1, so = kind === 2;

  let nameRaw = line.slice(0, first.index);
  for (let k = 0; k < 3; k++) nameRaw = nameRaw.replace(/[\s:,;|(–-]+$/, "").replace(TRAILING_LOAD, "");
  const name = nameRaw.replace(/^[\s:,;|-]+/, "").trim();
  if (!/[A-Za-z]{2}/.test(name) || name.length > IMPORT_LIMITS.maxNameChars || !plausibleName(name)) return null;

  const lo = Number(first[1]);
  const hi = first[2] ? Number(first[2]) : null;
  let sets: number | null = lo;
  if (hi !== null) {
    if (lo < 1 || hi <= lo || hi > 20) return null;
    sets = null; // "3-4 sets": which one isn't known, so neither is taken
    notes.push(`Sets as written: ${lo}-${hi}`);
  } else if (lo < 1 || lo > 20) return null;

  let after = line.slice(first.index + first[0].length);
  let repsMin: number | null = null, repsMax: number | null = null;
  const doubt: ExerciseDoubt = {};
  const setReps = (min: number, max: number, text: string) => {
    if (ocr && (max > 100 || max < min || min < 1)) doubt.reps = { state: "empty", reason: `read as “${text.replace(/^\s*\d{1,2}\s*(?:x|sets?\s*(?:of|x)?)\s*/i, "").replace(/^\s*of\s*/i, "").replace(/\s*reps?\s*$/i, "").trim() || text.trim()}”` };
    else if (max < min || min < 1) notes.push(`Reps as written: ${text}`);
    else { repsMin = min; repsMax = max; }
  };
  const consumed: string[] = [];
  if (sr) {
    // A pyramid ("3x8, 10, 12") has a different number of repetitions per set: not one range.
    const pyramid = /^(?:\s*[,/]\s*\d{1,3}(?![\d:.])(?!\s*(?:kg|kgs|kilo|lb|lbs|pound|%|s\b|sec|min)))+/i.exec(after);
    if (pyramid) {
      notes.push(`As written: ${asWritten(first[0] + pyramid[0])}`);
      consumed.push(pyramid[0]);
      after = after.slice(pyramid[0].length);
    } else setReps(Number(first[3]), first[4] ? Number(first[4]) : Number(first[3]), first[0]);
  } else if (special) {
    notes.push(`Reps as written: ${first[3]}`);
  } else if (so) {
    const r = /^\s*[,;/]?\s*(?:of\s*)?(\d{1,3})(?:\s*(?:-|to)\s*(\d{1,3}))?\s*reps?\b/i.exec(after);
    if (r) { setReps(Number(r[1]), r[2] ? Number(r[2]) : Number(r[1]), r[0].replace(/^[\s,;/]+/, "")); consumed.push(r[0]); }
    else if (ocr) {
      // "3 sets of B12 reps", "3 sets of 8412 reps": something was printed where the repetitions are, and it wasn't read.
      const lost = /^\s*(?:of\s*)?(\S{1,8})\s*reps?\b/i.exec(after) ?? /^\s*of\s+(\S{1,8})\s*$/i.exec(after);
      if (lost) doubt.reps = { state: "empty", reason: `read as “${lost[1]}”` };
    }
  }
  const plus = /^\s*\+\s*(\d{1,2}\s*x\s*\S+)/i.exec(after);
  if (plus) { notes.push(`As written: + ${asWritten(plus[1])}`); consumed.push(plus[0]); }

  let weight: DraftExercise["weight"] = null;
  // A range starting inside the sets phrase is its repetitions and then a weight ("3 sets of 8 - 60 kg").
  const range = WEIGHT_RANGE.exec(line);
  const rangeAt = range ? range.index + range[0].search(/\d/) : -1;
  // So is one starting at the last number of a range of repetitions ("3x8-10 - 60 kg"): 8 to 10 reps, at 60 kg.
  const repsEndAt = sr && first[4] ? first.index + first[0].lastIndexOf(first[4]) : -1;
  const wr = sr && (first[4] ? rangeAt === repsEndAt : rangeAt >= first.index && rangeAt < first.index + first[0].length) ? null : range;
  if (wr) notes.push(`Weight as written: ${wr[1]}-${wr[2]} ${unitOf(wr[3])}`);
  const list = wr ? null : WEIGHT_LIST.exec(line);
  if (list) notes.push(`Weight as written: ${list[0].trim()}`);
  const scan = wr ? line.replace(wr[0], " ") : list ? "" : line;
  const w = WEIGHT.exec(scan);
  if (w) {
    weight = { value: num(w[1]), unit: unitOf(w[2]) };
  } else if (!wr && !list) {
    const times = [...line.matchAll(WEIGHT_TIMES)].find((m) => !first || m.index >= first.index + first[0].length);
    const bare = BARE_AT.exec(line);
    if (times) notes.push(`Weight as written: ${asWritten(times[0])}`);
    else if (bare) notes.push(`Weight as written, with no unit: ${bare[1]}`);
  }

  let restSeconds: number | null = null;
  const rest = readRest(line);
  if (rest) { restSeconds = rest.seconds; if (rest.note) notes.push(rest.note); }

  let tail = line.slice(nameRaw.length);
  for (const c of consumed) tail = tail.replace(c, " ");
  for (const m of tail.matchAll(NOTE_WORTHY)) notes.push(m[0]);
  const paren = [...line.matchAll(/\(([^)]{2,120})\)/g)].map((m) => m[1].trim()).filter((t) => !SETS_REPS.test(t) && !WEIGHT.test(t));
  notes.push(...paren);
  return { name, sets, repsMin, repsMax, weight, restSeconds, notes: [...new Set(notes.map((n) => n.trim()).filter(Boolean))], group, source: raw.trim().slice(0, 300), ...(Object.keys(doubt).length ? { doubt } : {}) };
}

function isDayHeader(line: string): boolean {
  if (SETS_REPS.test(line) || SETS_SPECIAL.test(line) || line.length > 60) return false;
  return DAY_HEADER.test(line) || (/:$/.test(line) && /[A-Za-z]{3}/.test(line) && !NOTE_LINE.test(line) && line.split(" ").length <= 6);
}

/**
 * A short title that isn't a day by the lists above ("Chest & Triceps", "Upper Body Strength", "Week 2"): letters only,
 * each word capitalized, no sentence. It only counts as a day when exercises follow it directly.
 */
function titleShaped(line: string): boolean {
  if (line.length > 40 || line.split(" ").length > 5) return false;
  if (!/^[A-Za-z][A-Za-z &/+'-]*(?:\s\d{1,2})?:?$/.test(line) || !/[A-Za-z]{3}/.test(line)) return false;
  if (NOTE_LINE.test(line) || INSTRUCTION.test(line) || REST_DAY.test(line)) return false;
  return line.replace(/[:\d]/g, "").split(" ").every((w) => !/^[A-Za-z]{3,}$/.test(w) || /^[A-Z]/.test(w) || /^(?:and|of|the|with)$/.test(w));
}

// --- Text read from an image (OCR) -------------------------------------------------------------------------------
// A photo or screenshot of a plan is usually a table: a day column, an exercise column and a sets-and-reps column.
// The recognizer keeps wide gaps between columns (3 or more spaces), so a row can be split into its cells before the
// usual line rules run. Its usual confusions are corrected only where they sit next to the numbers they belong to
// ("3 sots of B-12 reps" is "3 sets of 8-12 reps"); anything else it reads stays as written, for the person to check.
// None of this applies to typed text or documents, which aren't misread.

const SPLIT_WEEKDAY = new RegExp(`\\b(?:${["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => d.split("").join(" ?")).join("|")})\\b`, "gi");
const REPS_CELL = /^\d{1,3}(?:\s*-\s*\d{1,3})?$/;
/** The one letter read for a digit that is put right: the "B" of "of B-12" is an 8. */
const B_FOR_8 = /\b(sets?\s*of|x)\s*[Bb](?=\s*(?:-|to)\s*\d)/gi;

/** The recognizer's misreads that change no digit: a weekday split in two, "|ncline", "225 Ibs", dashes, "3 sots", "3setsof", "8:12". */
function fixOcrStructure(raw: string): string {
  return raw
    .replace(SPLIT_WEEKDAY, (m) => m.replace(/ /g, "")) // "MON DAY", "FRID AY"
    .replace(/\|(?=[a-z])/g, "I") // "|ncline"
    // "225 Ibs", "100 |b": pounds, read with a capital I. Only straight after a number, and no digit is changed. Before,
    // the unit wasn't known and the printed weight was dropped.
    .replace(/(\d\s*)I(bs?)\b/g, "$1l$2")
    .replace(/[‐-―−]/g, "-")
    .replace(/\b(\d{1,2})\s*s[aeo0]ts?(?=\s|$|\s*of)/gi, "$1 sets") // "3 sots", "3sets"
    // CR-0023: "3setsof 8-12 reps", the phrase read without its spaces. The row's cells then split as usual, so its
    // day cell is no longer lost (image A: MONDAY, in 6 of 17 renditions).
    .replace(/\b(\d{1,2} sets)of(?=\s|$)/gi, "$1 of")
    // "of 8:12 reps" is "8-12". CR-0023: but minutes and seconds are written the same way ("3 x 1:30" was read as 1
    // to 30 repetitions). The colon is taken for a misread dash only when "reps" follows, or the two numbers read as a
    // range of repetitions (the second above the first, and not out of all proportion to it); otherwise it stays, and
    // the line rules keep the time as written (`SETS_CLOCK`).
    .replace(/\b((?:sets?\s*of|x)\s*)(\d{1,3})\s*[:;]\s*(\d{1,3})\b(?=(\s*reps?\b)?)/gi, (all: string, lead: string, lo: string, hi: string, reps: string | undefined) =>
      (reps !== undefined || (Number(lo) >= 3 && Number(hi) > Number(lo) && Number(hi) <= 2.5 * Number(lo)) ? `${lead}${lo}-${hi}` : all));
}
/** CR-0023, text read from an image: "3 x 1:30", minutes and seconds where the repetitions go. A time, kept as written. */
const SETS_CLOCK = new RegExp(String.raw`\b${SN}\s*(?:x|sets?\s*(?:of|x)?)\s*(\d{1,2}:[0-5]\d)(?![\d:])`, "i");

/** The recognizer's common misreads, fixed only inside a sets-and-reps phrase or a weekday name. */
export function fixOcrConfusions(raw: string): string {
  return fixOcrStructure(raw).replace(B_FOR_8, "$1 8"); // "of B-12"
}

/**
 * CR-0023 (W-c13): what was read where a digit was put right ("B-12" for 8-12), or null when the line needed no such
 * repair. One reading alone can't tell a misread 8 from another character, so a repaired digit is shown but must be
 * confirmed, unless another reading of the image has the digit itself (cross-read.ts).
 */
export function repairedDigits(raw: string): string | null {
  const fixed = fixOcrStructure(raw);
  const m = new RegExp(B_FOR_8.source, "i").exec(fixed);
  return m ? (/^[Bb]\s*(?:-|to)\s*\d{1,3}/.exec(fixed.slice(m.index + m[1].length).trimStart())?.[0].replace(/\s+/g, "") ?? "B") : null;
}

/** A recognized exercise name without the marks around it: bullets, a logo's letters, a watermark before a "|". */
function cleanOcrName(name: string): string {
  const afterBar = name.includes("|") ? name.slice(name.lastIndexOf("|") + 1) : name;
  return afterBar.replace(/^[^A-Za-z]+/, "").replace(/^(?:[a-z]\s+)+(?=[A-Z])/, "").trim();
}

/** CR-0023: a weekday or numbered day read before a table's rule ("WEDNESDAY | + Pull-Ups"): the day cell, not a watermark. */
function dayBeforeBar(cell: string): string | null {
  if (!cell.includes("|")) return null;
  const lead = cell.slice(0, cell.indexOf("|")).trim();
  return lead && isDayHeader(clean(lead)) && weekdayOrNumbered(lead) ? lead : null;
}

/** What a damaged row keeps says why: its numbers came from a phrase or a layout that wasn't read cleanly. */
const UNCLEAR_LINE = "the line was read unclearly";
/** A repetitions cell the recognizer damaged: "G-8", "10-1S", "B12". Never a number. */
const DAMAGED_REPS_CELL = /^(?=.*\d)[0-9A-Za-z]{1,3}(?:\s*[-:;]\s*[0-9A-Za-z]{1,3})?$/;
const repsOf = (lo: string, hi: string | undefined): [number, number] | null => {
  const min = Number(lo), max = Number(hi ?? lo);
  return min >= 1 && max >= min && max <= 100 ? [min, max] : null;
};

/**
 * CR-0023 (W-c10): a row whose sets-and-reps the recognizer damaged, so that no sets phrase is found on it. Read from
 * an image only, and only when the name beside it reads as a name:
 *   - the last cell holds "sets" or "reps" and a digit: "J sets of 8-12 reps", "3 vets of 5-12 reps", "Jets of 812 reps";
 *   - separate columns with a damaged repetitions cell: "BENCH PRESS   3   G-8";
 *   - a name, its sets and a range of repetitions with no column gap between them: "BENCH PRESS  3  6-8";
 *   - inside a table of separate columns (`table`), a row that lost a cell: "BENCH PRESS   3", "BENCH PRESS   6-8".
 * Nothing is made up: a number that wasn't read is left empty and says what was read; a number taken from a damaged
 * phrase or layout is kept, to be confirmed.
 */
function damagedRow(cells: string[], table: boolean): { nameCell: string; lead: string[]; exercise: DraftExercise } | null {
  const last = cells.at(-1) ?? "";
  let nameCell: string | undefined, lead: string[] = [], phrase = last;
  let sets: number | null = null, reps: [number, number] | null = null;
  const doubt: ExerciseDoubt = {};
  const confirm: FieldDoubt = { state: "confirm", reason: UNCLEAR_LINE };
  // A name, its sets and a range of repetitions, with no column gap before one or both of the numbers.
  const one = /^(.*[A-Za-z].*?)\s+(\d{1,2})\s+(\d{1,3})\s*-\s*(\d{1,3})$/.exec(last);
  const two = cells.length >= 2 ? /^(\d{1,2})\s+(\d{1,3})\s*-\s*(\d{1,3})$/.exec(last) : null;
  if (one || two) {
    // No column gap was read: the numbers are there, but which column each stood in isn't.
    const [s, lo, hi] = one ? [one[2], one[3], one[4]] : [two![1], two![2], two![3]];
    nameCell = one ? one[1] : cells.at(-2); lead = cells.slice(0, one ? -1 : -2); phrase = `${s} ${lo}-${hi}`;
    sets = Number(s) >= 1 && Number(s) <= 20 ? Number(s) : null;
    reps = repsOf(lo, hi);
    if (sets === null || reps === null) return null;
    doubt.sets = confirm; doubt.reps = confirm;
  } else if (cells.length >= 2 && last.length <= 40 && /\d/.test(last) && /\b(?:sets?|reps?)\b/i.test(last) && last.split(/\s+/).length <= 6 && !/[A-Za-z]{6,}/.test(last)) {
    nameCell = cells.at(-2); lead = cells.slice(0, -2);
    const n = /^(\d{1,2})\s+(?:[A-Za-z]{2,5}\b|\S{1,5}\s+(?:of|x)\b)/i.exec(last);
    const before = /^(.*?)\s*\bof\b/i.exec(last)?.[1].trim() ?? "";
    if (n && Number(n[1]) >= 1 && Number(n[1]) <= 20) { sets = Number(n[1]); doubt.sets = confirm; }
    else doubt.sets = { state: "empty", reason: before && !/^sets?$/i.test(before) ? `read as “${before.slice(0, 16)}”` : "not read" };
    const r = /(\d{1,3})(?:\s*(?:-|to)\s*(\d{1,3}))?\s*reps?\.?$/i.exec(last) ?? /\b(?:of|x)\s*(\d{1,3})(?:\s*(?:-|to)\s*(\d{1,3}))?\.?$/i.exec(last);
    reps = r ? repsOf(r[1], r[2]) : null;
    const lost = /\bof\s+(.*?)\s*(?:reps?\.?)?$/i.exec(last)?.[1].trim() ?? "";
    if (reps) doubt.reps = confirm;
    else doubt.reps = { state: "empty", reason: r ? `read as “${r[2] ? `${r[1]}-${r[2]}` : r[1]}”` : lost ? `read as “${lost.slice(0, 16)}”` : "not read" };
  } else if (cells.length >= 3 && /^\d{1,2}$/.test(cells.at(-2)!) && DAMAGED_REPS_CELL.test(last) && !REPS_CELL.test(last)) {
    nameCell = cells.at(-3); lead = cells.slice(0, -3); phrase = `${cells.at(-2)} ${last}`;
    sets = Number(cells.at(-2)) >= 1 && Number(cells.at(-2)) <= 20 ? Number(cells.at(-2)) : null;
    if (sets === null) return null;
    doubt.reps = { state: "empty", reason: `read as “${last}”` };
  } else if (table && cells.length >= 2 && /^\d{1,2}$/.test(last)) {
    // One number where the table has two: whether it is the sets or the repetitions isn't known, so neither is filled.
    nameCell = cells.at(-2); lead = cells.slice(0, -2);
    doubt.sets = { state: "empty", reason: `only “${last}” was read on this line` };
    doubt.reps = { state: "empty", reason: `only “${last}” was read on this line` };
  } else if (table && cells.length >= 2 && /^\d{1,3}\s*-\s*\d{1,3}$/.test(last)) {
    nameCell = cells.at(-2); lead = cells.slice(0, -2);
    reps = repsOf(...(last.split("-").map((x) => x.trim()) as [string, string]));
    if (!reps) return null;
    doubt.sets = { state: "empty", reason: "not read" };
    doubt.reps = confirm;
  } else return null;
  if (!nameCell || SETS_REPS.test(nameCell) || SETS_ONLY.test(nameCell)) return null;
  const name = clean(cleanOcrName(nameCell));
  if (!/[A-Za-z]{2}/.test(name) || name.length > IMPORT_LIMITS.maxNameChars || !plausibleName(name) || isDayHeader(name)) return null;
  return { nameCell, lead, exercise: { name, sets, repsMin: reps?.[0] ?? null, repsMax: reps?.[1] ?? null, weight: null, restSeconds: null, notes: [], group: null, source: `${name} ${phrase}`.slice(0, 300), doubt } };
}

/**
 * CR-0023: a row whose sets were printed and not read, as the table reading writes it (table-read.ts): "Leg Curls   ?
 * x 15", "Plank   ? x 30s", "Leg Curls   ? x ?". The "?" stands where a number is printed: that value is empty, and
 * says so. What stands beside it is taken as it is everywhere else: a count or a range as repetitions, a time as
 * written (never repetitions), a bracket after it as a note. Text read from an image only.
 */
const UNREAD_SETS_CELL = /^\?\s*x\s*(\S.*)$/i;
const TIME_AMOUNT = /^\d{1,3}(?:\s*(?:-|to)\s*\d{1,3})?\s*(?:s|sec|secs|seconds?|m|min|mins|minutes?)\.?$|^\d{1,2}:[0-5]\d$/i;
function unreadSetsRow(cells: string[], at: number): { lead: string[]; exercise: DraftExercise } | null {
  const amount = UNREAD_SETS_CELL.exec(cells[at])?.[1].trim();
  const name = clean(cleanOcrName(cells[at - 1]));
  if (amount === undefined || !/[A-Za-z]{2}/.test(name) || name.length > IMPORT_LIMITS.maxNameChars || !plausibleName(name) || isDayHeader(name)) return null;
  const doubt: ExerciseDoubt = { sets: { state: "empty", reason: "not read" } };
  const notes: string[] = [];
  const count = /^(\d{1,3})(?:\s*(?:-|to)\s*(\d{1,3}))?$/.exec(amount);
  const reps = count ? repsOf(count[1], count[2]) : null;
  if (TIME_AMOUNT.test(amount)) notes.push(`Reps as written: ${amount}`);
  else if (!reps) doubt.reps = { state: "empty", reason: amount === "?" ? "not read" : `read as “${amount.slice(0, 16)}”` };
  for (const cell of [cells[at - 1], ...cells.slice(at + 1)]) notes.push(...[...cell.matchAll(/\(([^)]{2,120})\)/g)].map((m) => m[1].trim()));
  return { lead: cells.slice(0, at - 1), exercise: { name, sets: null, repsMin: reps?.[0] ?? null, repsMax: reps?.[1] ?? null, weight: null, restSeconds: null, notes: [...new Set(notes.filter(Boolean))], group: null, source: cells.slice(at - 1).join(" ").slice(0, 300), doubt } };
}

type OcrItem = { text: string; row?: DraftExercise };
/** What `splitOcrRow` gives, with a damaged row (CR-0023) kept as the exercise it was read as. */
function splitOcrLine(raw: string, table = false): { items: OcrItem[]; setAside: string[] } {
  // A cell of rules alone at the row's end ("…reps       |") is the table's border, never text.
  const cells = fixOcrConfusions(raw).split(/\s{3,}/).map((c) => c.trim()).filter(Boolean);
  while (cells.length > 1 && !/[A-Za-z0-9]/.test(cells.at(-1)!)) cells.pop();
  if (cells.length >= 2 && REPS_CELL.test(cells.at(-1)!)) {
    const prev = cells.at(-2)!;
    const reps = cells.at(-1)!.replace(/\s/g, "");
    if (/^\d{1,2}$/.test(prev) && cells.length >= 3) cells.splice(-2, 2, `${prev} x ${reps}`);
    else {
      const m = /^(.*[A-Za-z].*?)\s+(\d{1,2})$/.exec(prev);
      if (m) cells.splice(-2, 2, m[1], `${m[2]} x ${reps}`);
    }
  }
  const dayCells = (lead: string[], items: OcrItem[], setAside: string[]) => {
    for (const cell of lead) {
      if (isDayHeader(clean(cell)) && weekdayOrNumbered(cell)) items.push({ text: cell });
      else setAside.push(cell);
    }
  };
  const isDayCell = (cell: string) => isDayHeader(clean(cell)) && weekdayOrNumbered(cell);
  // CR-0023: "Leg Curls   ? x 15": the sets were printed and not read (the table reading's own way of saying so).
  const unreadAt = cells.findIndex((c, i) => i > 0 && UNREAD_SETS_CELL.test(c));
  const unread = unreadAt > 0 ? unreadSetsRow(cells, unreadAt) : null;
  if (unread) {
    const items: OcrItem[] = [], setAside: string[] = [];
    dayCells(unread.lead, items, setAside);
    items.push({ text: unread.exercise.source, row: unread.exercise });
    return { items, setAside };
  }
  const setsAt = cells.findIndex((c, i) => i > 0 && /^\d{1,2}\s*(?:x|sets?\b)/i.test(c));
  if (setsAt < 1) {
    // CR-0023: a day cell set apart by a gap, before a row whose name and sets came back in one cell.
    if (cells.length >= 2 && isDayCell(cells[0])) {
      const rest = splitOcrLine(cells.slice(1).join("   "), table);
      if (rest.items.some((i) => i.row || parseExerciseLine(i.text, { ocr: true }))) return { items: [{ text: cells[0] }, ...rest.items], setAside: rest.setAside };
    }
    const one = cells.join(" ");
    const ex = parseExerciseLine(one, { ocr: true });
    // A whole row in one cell: still drop a bullet or a logo's letters before the name.
    if (ex) {
      const line = clean(one);
      const at = line.indexOf(ex.name);
      const name = cleanOcrName(ex.name);
      const day = dayBeforeBar(ex.name);
      if (at >= 0 && name) return { items: [...(day ? [{ text: day }] : []), { text: `${name}${line.slice(at + ex.name.length)}` }], setAside: [] };
      return { items: [{ text: one }], setAside: [] };
    }
    const damaged = damagedRow(cells, table);
    if (damaged) {
      const items: OcrItem[] = [], setAside: string[] = [];
      dayCells(damaged.lead, items, setAside);
      const day = dayBeforeBar(damaged.nameCell);
      if (day) items.push({ text: day });
      items.push({ text: damaged.exercise.source, row: damaged.exercise });
      return { items, setAside };
    }
    // CR-0023 (W-c11): a weekday only names a day when a cell gap sets it apart. A row that starts with one and whose
    // sets weren't read ("FRIDAY   o Barbell Squats   Jets 812") used to become a day named after the whole row.
    if (cells.length >= 2 && isDayHeader(clean(cells[0])) && weekdayOrNumbered(cells[0]) && /\d|\b(?:sets?|reps?)\b/i.test(cells.slice(1).join(" "))) {
      return { items: [{ text: cells[0] }, { text: cells.slice(1).join(" ") }], setAside: [] };
    }
    return { items: [{ text: one }], setAside: [] };
  }
  const items: OcrItem[] = [];
  const setAside: string[] = [];
  dayCells(cells.slice(0, setsAt - 1), items, setAside);
  // CR-0023: the table's vertical rule read as a bar between the day and the name ("WEDNESDAY | + Pull-Ups"): the
  // day cell was thrown away with the bar, as if it were a watermark, and the day merged into the one before.
  const day = dayBeforeBar(cells[setsAt - 1]);
  if (day) items.push({ text: day });
  items.push({ text: `${cleanOcrName(cells[setsAt - 1])} ${cells.slice(setsAt).join(" ")}` });
  return { items, setAside };
}

/**
 * One recognized line as the lines the parser understands: a row's day cell becomes its own day line, the cell next
 * to the sets and reps becomes the exercise, and any other cell on the row (a logo, a watermark) is set aside.
 * Separate sets and reps columns ("BENCH PRESS   3   6-8") are read as "3 x 6-8".
 */
export function splitOcrRow(raw: string): { lines: string[]; setAside: string[] } {
  const { items, setAside } = splitOcrLine(raw);
  return { lines: items.map((i) => i.text), setAside };
}

/** A table whose sets and repetitions stand in columns of their own: two or more rows read as "NAME   3   6-8". */
const columnTable = (lines: string[]) => lines.filter((l) => { const c = l.split(/\s{3,}/).map((x) => x.trim()).filter(Boolean); return c.length >= 3 && /^\d{1,2}$/.test(c.at(-2)!) && REPS_CELL.test(c.at(-1)!); }).length >= 2;

/**
 * CR-0023 (W-c2): a group's heading with its muscles in brackets ("PUSH (CHEST, SHOULDERS, TRICEPS)"), as a table
 * prints it above the row that carries the day. The group's word, as printed, or null. Text read from an image only.
 */
function groupHeading(line: string): string | null {
  const m = /\b(push|pull|legs?|upper(?:\s+body)?|lower(?:\s+body)?|full[- ]body|arms?|chest|back|shoulders?|core|cardio)\b\s*(?:[(\[{]|[^()\[\]{}]*[)\]}]\s*\|?\s*$)/i.exec(line);
  if (!m || line.length > 80 || /[A-Za-z]{3,}/.test(line.slice(0, m.index))) return null;
  return m[1].replace(/\s+/g, " ");
}
/**
 * A line read from an image that is a day's heading by the usual words ("SESSION 2", "Monday", "Day 3", "Push"), and
 * nothing else: for headings read apart from the rest of the image (local-ocr.ts, coloured text).
 */
export function isPlanHeading(raw: string): boolean {
  const line = clean(fixOcrConfusions(raw));
  return line.length >= 3 && line.length <= 40 && DAY_HEADER.test(line) && !parseExerciseLine(line) && /^[A-Za-z][A-Za-z0-9 &:/-]*$/.test(line);
}
const weekdayOrNumbered = (s: string) => weekdayOf(s) !== null || /^(?:day|session|workout|week)\s*\d/i.test(clean(s));

export interface ParseOptions {
  fallbackName?: string | null;
  /** The text was read from an image, so it gets the corrections above. */
  ocr?: boolean;
}

/** Lines of text, as a plan's PDF, document, OCR or typed text gives them. */
export function parseWorkoutText(text: string, { fallbackName = null, ocr = false }: ParseOptions = {}): Draft {
  const draft: Draft = { programName: null, days: [], unparsed: [], warnings: [] };
  const rawLines = text.split(/\r?\n/).slice(0, IMPORT_LIMITS.maxLines);
  // One entry per line the rules below read: its text and the index of the text's line it came from. CR-0023, from an
  // image: a damaged row already read as its exercise, the values the server marked as unread on that line, and what
  // was read where a digit was put right.
  type Item = { text: string; at: number; row?: DraftExercise; unread?: UnreadField[]; repaired?: string | null };
  let items: Item[] = rawLines.map((t, at) => ({ text: t, at }));
  if (ocr) {
    const table = columnTable(rawLines);
    items = rawLines.flatMap((raw, at): Item[] => {
      // A column's day line keeps its words whole; a name two readings disagree on is marked on it like on any heading.
      if (COLUMN_DAY_LINE.test(raw.trim()) || COLUMNS_NOTE_LINE.test(raw.trim())) { const m = unreadMarks(raw); return [{ text: m.text, at, ...(m.fields.length ? { unread: m.fields } : {}) }]; }
      const marks = unreadMarks(raw);
      const { items: out, setAside } = splitOcrLine(marks.text, table);
      draft.unparsed.push(...setAside.filter((c) => /[A-Za-z]{2}/.test(c)).map((c) => c.slice(0, 300)));
      const repaired = repairedDigits(marks.text);
      return out.map((o) => ({ ...o, at, ...(marks.fields.length ? { unread: marks.fields } : {}), ...(repaired ? { repaired } : {}) }));
    });
  }
  const lines = items.map((i) => i.text);
  let day: DraftDay | null = null;
  // CR-0023: what each day's heading said, and the days a "Rest" line belongs to, for the headings left without exercises.
  const headings = new Map<DraftDay, string>();
  const resting = new Set<DraftDay>();
  const openDay = (name: string, at?: number, unnamed = false) => {
    if (draft.days.length >= IMPORT_LIMITS.maxDays) { draft.warnings.push(`Only the first ${IMPORT_LIMITS.maxDays} days are read.`); return null; }
    const d: DraftDay = unnamed
      // Two readings named this day differently ("SESSION 4" and "SESSION 3"): the name is left for the person.
      ? { name: "", weekday: null, notes: [], exercises: [], doubt: { name: READINGS_DISAGREE } }
      : { name: name.replace(/:$/, "").trim().slice(0, 80) || `Day ${draft.days.length + 1}`, weekday: weekdayOf(name), notes: [], exercises: [] };
    if (ocr && at !== undefined) d.line = at;
    headings.set(d, name);
    day = d;
    draft.days.push(d);
    return d;
  };
  /** CR-0023, from an image: where the row stands in the text, and what the reading isn't sure of. */
  const read = (e: DraftExercise, item: Item): DraftExercise => {
    if (!ocr) return e;
    const doubt: ExerciseDoubt = { ...e.doubt };
    // W-c13: "of B-12" put right as 8-12 by this reading alone is shown, and confirmed by the person.
    if (item.repaired && e.repsMin !== null && !doubt.reps) doubt.reps = { state: "confirm", reason: `read as “${item.repaired}”` };
    const out: DraftExercise = { ...e, line: item.at };
    for (const f of item.unread ?? []) {
      const empty: FieldDoubt = { state: "empty", reason: READINGS_DISAGREE };
      if (f === "sets") { out.sets = null; doubt.sets = empty; }
      if (f === "reps") { out.repsMin = null; out.repsMax = null; doubt.reps = empty; }
      if (f === "weight") { out.weight = null; doubt.weight = empty; }
      if (f === "rest") { out.restSeconds = null; doubt.rest = empty; }
    }
    if (Object.keys(doubt).length) out.doubt = doubt; else delete out.doubt;
    return out;
  };
  const nextLine = (i: number) => { for (let j = i + 1; j < lines.length; j++) { const l = clean(lines[j]); if (l) return lines[j]; } return null; };
  // CR-0023 (W-c2), from an image: a group's heading ("PUSH (CHEST, SHOULDERS, TRICEPS)") is printed above the row
  // that carries the day ("MONDAY"). It is held for the next line only, and named with the day that line opens
  // ("MONDAY · PUSH"). It never opens a day by itself; when no day follows it, it is listed with the unused text.
  // The day's label is printed beside its block, not always level with the block's first row: read from a small image
  // it can land on the second or third row ("¢ Barbell Bench Press …", then "MONDAY   * Incline Dumbbell Press …").
  // So the heading is also held across the block's first one or two rows, and when the day's label comes on the next
  // one, those rows are that day's: they are moved out of the day before (or of a day made up for them).
  type Held = { name: string; raw: string; rows: { e: DraftExercise; from: DraftDay }[] };
  const GROUP_REACH = 2;
  const pending: { group: Held | null } = { group: null };
  /** Days opened for a row that came before any heading ("Workout", "Day 2"): nothing printed named them. */
  const madeUp = new Set<DraftDay>();
  /** One line. True when the held group's heading was used (a day took its name) or is still held. */
  const step = (item: Item, i: number, held: Held | null): boolean => {
    const raw = item.text;
    const line = clean(raw);
    const dayName = (heading: string) => (held ? `${heading.replace(/:$/, "").trim()} · ${held.name}` : heading);
    /** The rows read since the held heading belong to the day that has just been opened under it. */
    const take = (d: DraftDay | null): DraftDay | null => {
      if (!d || !held || held.rows.length === 0) return d;
      for (const { e, from } of held.rows) { const k = from.exercises.indexOf(e); if (k >= 0) from.exercises.splice(k, 1); }
      d.exercises.unshift(...held.rows.map((r) => r.e));
      for (const from of new Set(held.rows.map((r) => r.from))) if (from.exercises.length === 0 && madeUp.has(from)) draft.days.splice(draft.days.indexOf(from), 1);
      return d;
    };
    if (REST_DAY.test(line)) { if (day) resting.add(day); return false; }
    const columnDay = COLUMN_DAY_LINE.exec(raw.trim());
    if (columnDay) { openDay(clean(columnDay[1]), item.at, item.unread?.includes("day")); return false; }
    const columns = COLUMNS_NOTE_LINE.exec(raw.trim());
    if (columns) { draft.columns = Number(columns[1]); return false; }
    // Audit D6 (2026-11-10): "Day 1: Bench Press 3x8" is a day, then its first exercise.
    const prefixed = item.row ? null : DAY_PREFIX.exec(line);
    const after = prefixed ? parseExerciseLine(prefixed[2], { ocr }) : null;
    if (prefixed && after) {
      const d = take(openDay(dayName(prefixed[1]), item.at, item.unread?.includes("day")));
      if (d) d.exercises.push(read({ ...after, source: raw.trim().slice(0, 300) }, item));
      return held !== null;
    }
    const exercise = item.row ?? parseExerciseLine(raw, { ocr });
    if (exercise) {
      let d: DraftDay | null = day;
      if (!d) { d = openDay(draft.programName && draft.days.length === 0 ? "Workout" : `Day ${draft.days.length + 1}`); if (d) madeUp.add(d); }
      if (!d) return false;
      if (d.exercises.length >= IMPORT_LIMITS.maxExercisesPerDay) { draft.warnings.push(`${d.name}: only the first ${IMPORT_LIMITS.maxExercisesPerDay} exercises are read.`); return false; }
      const e = read(exercise, item);
      d.exercises.push(e);
      // Still under a group's heading, a row or two in: the day's label may yet come (see `Held`).
      if (held && held.rows.length < GROUP_REACH) { held.rows.push({ e, from: d }); pending.group = held; return true; }
      return false;
    }
    if (ocr) {
      const g = groupHeading(line);
      if (g) { pending.group = { name: g, raw: line.slice(0, 300), rows: [] }; return false; }
    }
    // CR-0023 (W-c11), from an image: a line that starts with a weekday but carries a row's numbers with no gap or bar
    // to set the day apart ("FRIDAY o Barbell Squats Jets of 812 reps") is a row that wasn't read, not a day's name.
    const failedRow = ocr && /\d/.test(line) && /\b(?:sets?|reps?)\b/i.test(line);
    if (isDayHeader(line) && !failedRow) { take(openDay(dayName(line), item.at, item.unread?.includes("day"))); return held !== null; }
    // Audit D1 (2026-11-10): a title the lists above don't know ("Chest & Triceps", "Upper Body Strength") starts a day
    // when an exercise follows it directly, in typed text and documents (not in text read from an image, whose stray
    // words are often a logo or a caption). Without that, its exercises were merged into the previous day.
    const following = nextLine(i);
    if (!ocr && titleShaped(line) && following !== null && parseExerciseLine(following)) { openDay(line); return false; }
    // A recognized title must read as words: a logo's stray letters ("Eid \") aren't the program's name.
    const titleLike = !ocr || ((line.match(/[A-Za-z]/g) ?? []).length >= 0.6 * line.replace(/\s/g, "").length && /[A-Za-z]{3,}\W+[A-Za-z]{3,}/.test(line));
    if (!draft.programName && draft.days.length === 0 && line.length <= 80 && /[A-Za-z]{3}/.test(line) && titleLike) {
      draft.programName = line;
      // CR-0023 (U-c1): a title that was read, as opposed to the file name's fallback below.
      draft.programNameRead = true;
      if (ocr) draft.programNameLine = item.at;
      return false;
    }
    const current = day as DraftDay | null;
    // From an image, only a labelled note is a note: other stray text (a watermark, a caption) is listed instead.
    if (current && (NOTE_LINE.test(line) || (!ocr && current.exercises.length > 0))) { current.notes.push(line.slice(0, 300)); return false; }
    draft.unparsed.push(line.slice(0, 300));
    return false;
  };
  for (const [i, item] of items.entries()) {
    if (!clean(item.text)) continue;
    const held = pending.group;
    pending.group = null;
    if (!step(item, i, held) && held) draft.unparsed.push(held.raw);
  }
  if (pending.group) draft.unparsed.push(pending.group.raw);
  draft.programName ??= fallbackName;
  // CR-0023, from an image: a heading whose rows all failed used to vanish without a trace. It is listed with the
  // unused text, so the person can see a day was there. A day that is a rest day still goes quietly.
  if (ocr) {
    for (const d of draft.days) {
      const said = headings.get(d) ?? d.name;
      if (d.exercises.length === 0 && !resting.has(d) && !/\b(?:rest|off|recovery)\b/i.test(said)) draft.unparsed.push(said.slice(0, 300));
    }
  }
  draft.days = draft.days.filter((d) => d.exercises.length > 0);
  // True of both ways it happens: a day flowing down two columns (no heading above the second), and several days in one column.
  if (draft.columns) draft.warnings.push(`This page was read as ${draft.columns} columns, one after the other, and the columns themselves weren't taken as days (not every column has one heading of its own above it). Check each day's exercises and their order against your plan.`);
  if (draft.days.length === 0) draft.warnings.push("No exercises with sets and repetitions were found. Check the file, or type the plan in.");
  if (draft.days.length === 0 && ocr) draft.warnings.push("The image's text couldn't be read clearly. A sharper or larger image may work better. The plan can also be entered by hand below.");
  const unitless = draft.days.flatMap((d) => d.exercises).filter((e) => e.notes.some((n) => /with no unit/.test(n))).length;
  if (unitless) draft.warnings.push(`${unitless} weight or rest value${unitless === 1 ? " has" : "s have"} no unit, so ${unitless === 1 ? "it was" : "they were"} left empty and kept in the notes.`);
  return draft;
}
/** A word a plan's own title has ("3 Days Workout Routine", "Push Pull Legs Split"), and the labels of a table, which aren't a title. */
const PLAN_WORD = /\b(?:routines?|programs?|programmes?|plans?|splits?|workouts?|training|days?|weeks?|blocks?|cycles?|schedules?|sessions?)\b/i;
const TABLE_LABEL = /^(?:exercises?|workouts?|movements?|days?|sets?|reps?|repetitions|x|and)$/i;
/**
 * CR-0023 (U-c1): the title read from an image that may be offered as the program's name, or null. A name read from
 * an image is never filled in (it is usually a slogan, a logo or a misreading), and is offered only when all of this
 * holds: it was really read (the file's name, which is the fallback, never is); `agreed`, a second reading of the image
 * has the same line; it has a plan's word; and it isn't a sentence ("BUILD STRENGTH. BUILD MUSCLE.") or a table's labels.
 */
export function programNameSuggestion(draft: Pick<Draft, "programName" | "programNameRead">, agreed: boolean): string | null {
  const name = (draft.programName ?? "").replace(/\s+/g, " ").trim();
  if (!agreed || !draft.programNameRead || !name || name.length > 60) return null;
  if (/[.!?;]/.test(name) || !PLAN_WORD.test(name)) return null;
  if (name.replace(/[&/]/g, " ").split(" ").filter(Boolean).every((w) => TABLE_LABEL.test(w))) return null;
  return name;
}

/** Rows of a table (CSV, a spreadsheet, a document's table): read by its header if it has one, else as lines. */
export function parseWorkoutTable(rows: string[][], { fallbackName = null }: { fallbackName?: string | null } = {}): Draft {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  // Audit D7 (2026-11-10): "Exercise Name", "Movement", and a combined "Sets x Reps" column are headers too.
  const EX_HEAD = /^(?:(?:exercises?|movements?|lifts?)(?: names?)?|names?)$/;
  const COMBINED = /^sets? ?[x×] ?(?:reps?|repetitions)$/;
  const isHeader = (r: string[]) => r.some((cell) => EX_HEAD.test(norm(cell))) && r.some((cell) => /^(sets?|reps?|repetitions)\b/.test(norm(cell)));
  const headerAt = rows.findIndex(isHeader);
  if (headerAt < 0) return parseWorkoutText(rows.map((r) => r.filter((c) => c.trim()).join("  ")).join("\n"), { fallbackName });
  const header = rows[headerAt].map(norm);
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const c = { day: col(/^(day|session|workout)\b/), ex: col(EX_HEAD), sets: col(/^sets?$|^sets? (?!x|×)/), combined: col(COMBINED), reps: col(/^(reps?|repetitions)\b/), weight: col(/^(weight|load)\b/), unit: col(/^units?$/), rest: col(/^rest\b/), notes: col(/^(notes?|comments?)$/) };
  // Weeks aren't kept apart, so a plan with several says so rather than quietly joining them.
  const weekCol = col(/^weeks?\b/);
  const weeks = new Set<string>();
  const headerUnit: WeightUnit | null = c.weight >= 0 ? (/\bkg\b/.test(header[c.weight]) ? "kg" : /\blbs?\b/.test(header[c.weight]) ? "lb" : null) : null;
  const restFactor = c.rest >= 0 ? (/\(s\)|sec/.test(header[c.rest]) ? 1 : /\(m\)|min/.test(header[c.rest]) ? 60 : null) : null;
  const preamble = rows.slice(0, headerAt).map((r) => r.join(" ").trim()).filter(Boolean);
  // A day's title just before the table ("Monday - Push", in a document) is that table's day, not the program's name.
  const sectionLike = (s: string) => isDayHeader(clean(s)) || titleShaped(clean(s));
  let pendingDay: string | null = preamble.length && sectionLike(preamble.at(-1)!) ? preamble.pop()! : null;
  const draft: Draft = { programName: preamble[0]?.slice(0, 80) ?? fallbackName, days: [], unparsed: preamble.slice(1), warnings: [] };
  let day: DraftDay | null = null;
  let unitless = 0;
  const headerKey = header.join("|");
  for (const r of rows.slice(headerAt + 1)) {
    const get = (i: number) => (i >= 0 ? clean(r[i] ?? "") : "");
    const filled = r.map((x) => clean(x ?? "")).filter(Boolean);
    if (filled.length === 0) continue;
    if (r.map(norm).join("|") === headerKey) continue; // the header again, as each of a document's tables repeats it
    // Audit D8 (2026-11-10): a row holding only a day's title ("Day 1,,", or a document's heading between tables)
    // starts that day; it used to be read as an exercise with no sets.
    if (c.day < 0 && filled.length === 1 && sectionLike(filled[0]) && !(get(c.sets) || get(c.combined))) { pendingDay = filled[0]; day = null; continue; }
    const dayName: string = get(c.day) || (day ? "" : pendingDay ?? "");
    if (!day || (dayName && dayName !== day.name)) {
      if (draft.days.length >= IMPORT_LIMITS.maxDays) { draft.warnings.push(`Only the first ${IMPORT_LIMITS.maxDays} days are read.`); break; }
      day = { name: (dayName || "Workout").slice(0, 80), weekday: weekdayOf(dayName), notes: [], exercises: [] };
      draft.days.push(day);
    }
    const name = get(c.ex);
    if (!name || !/[A-Za-z]{2}/.test(name)) continue;
    if (get(weekCol)) weeks.add(get(weekCol).toLowerCase());
    if (day.exercises.length >= IMPORT_LIMITS.maxExercisesPerDay) continue;
    const notes: string[] = [];
    // A combined "3x8-10" cell is split into its sets and reps; anything else in it is kept as written.
    const both = /^(\d{1,2})\s*x\s*(\d{1,3}(?:\s*(?:-|to)\s*\d{1,3})?)$/i.exec(get(c.combined));
    if (get(c.combined) && !both) notes.push(`Sets and reps as written: ${get(c.combined)}`);
    const setsCell = get(c.sets) || (both ? both[1] : "");
    const sets = /^\d{1,2}$/.test(setsCell) && Number(setsCell) >= 1 && Number(setsCell) <= 20 ? Number(setsCell) : null;
    if (setsCell && sets === null) notes.push(`Sets as written: ${setsCell}`);
    const repsCell = get(c.reps) || (both ? both[2].replace(/\s+/g, "") : "");
    const range = /^(\d{1,3})\s*(?:-|to)\s*(\d{1,3})$/.exec(repsCell) ?? /^(\d{1,3})$/.exec(repsCell);
    let repsMin: number | null = range ? Number(range[1]) : null;
    let repsMax: number | null = range ? Number(range[2] ?? range[1]) : null;
    if (repsMin !== null && repsMax !== null && (repsMin < 1 || repsMax < repsMin)) { repsMin = null; repsMax = null; }
    if (repsCell && repsMin === null) notes.push(`Reps as written: ${repsCell}`);
    let weight: DraftExercise["weight"] = null;
    const weightCell = get(c.weight);
    if (weightCell) {
      // One weight only: a range, or one per set ("60-70 kg", "135/155/175 lb"), is kept as written.
      const w = (weightCell.match(/\d+(?:[.,]\d+)?/g) ?? []).length === 1 ? WEIGHT.exec(weightCell) : null;
      const unitCell = get(c.unit).toLowerCase();
      const unit: WeightUnit | null = w ? (/^k/i.test(w[2]) ? "kg" : "lb") : /^kg|^kilo/.test(unitCell) ? "kg" : /^lb|^pound/.test(unitCell) ? "lb" : headerUnit;
      const value = w ? num(w[1]) : /^\d{1,4}(?:[.,]\d{1,2})?$/.test(weightCell) ? num(weightCell) : null;
      if (value !== null && unit) weight = { value, unit };
      else {
        notes.push(`Weight as written${value !== null ? ", with no unit" : ""}: ${weightCell}`);
        if (value !== null) unitless++;
      }
    }
    let restSeconds: number | null = null;
    const restCell = get(c.rest);
    if (restCell) {
      const rr = REST.exec(`rest ${restCell}`);
      if (rr && rr[3] !== undefined) restSeconds = Number(rr[3]) * 60 + Number(rr[4]);
      else if (rr && rr[2]) restSeconds = Math.round(num(rr[1]) * (/^m/i.test(rr[2]) ? 60 : 1));
      else if (/^\d{1,4}$/.test(restCell) && restFactor) restSeconds = Number(restCell) * restFactor;
      else {
        notes.push(`Rest as written${/^\d+$/.test(restCell) ? ", with no unit" : ""}: ${restCell}`);
        if (/^\d+$/.test(restCell)) unitless++;
      }
    }
    const note = get(c.notes);
    if (note) notes.push(note.slice(0, 300));
    const g = GROUP.exec(name);
    day.exercises.push({ name: (g ? name.slice(g[0].length) : name).slice(0, IMPORT_LIMITS.maxNameChars), sets, repsMin, repsMax, weight, restSeconds, notes, group: g ? g[1].toUpperCase() : null, source: r.join(" | ").slice(0, 300) });
  }
  draft.days = draft.days.filter((d) => d.exercises.length > 0);
  if (draft.days.length === 0) draft.warnings.push("No exercises were found in the table.");
  if (weeks.size > 1) draft.warnings.push(`This table has ${weeks.size} different weeks, and weeks aren't kept apart here: days with the same name that follow each other were joined, and the others are listed one after another. Check each day, and remove the weeks you don't want.`);
  if (unitless) draft.warnings.push(`${unitless} weight or rest value${unitless === 1 ? " has" : "s have"} no unit, so ${unitless === 1 ? "it was" : "they were"} left empty and kept in the notes.`);
  return draft;
}

/** A sheet name that says nothing ("Sheet1", "Tabelle2", "Feuil3"): the days keep their own names. */
const GENERIC_SHEET = /^(?:sheet|tabelle|feuil|hoja|foglio|blad|planilha)\s*\d+$/i;
/** A day name the parser gave because the sheet didn't name one. */
const DEFAULT_DAY = /^(?:workout|day \d+)$/i;

/**
 * Audit D17 (2026-11-10): a workbook's sheets as one draft, in the workbook's order. A sheet that is one day (a table
 * with no day column or day rows) takes the sheet's name ("Push", "Monday"), and its weekday when it names one. A
 * sheet that holds several days keeps their names, after the sheet's when more than one sheet has exercises ("Week 1
 * – Day 1"), so days from different sheets aren't confused. Sheets with no exercises (notes, a log) are named in a
 * warning. Each sheet's own draft is kept, so the person can import one sheet instead.
 */
export function combineSheets(sheets: { name: string; draft: Draft }[], fallbackName: string | null = null): Draft & { sheets: { name: string; draft: Draft }[] } {
  const named = sheets.map(({ name, draft }) => {
    const generic = !name || GENERIC_SHEET.test(name);
    const days = draft.days.map((d) => (draft.days.length === 1 && !generic && DEFAULT_DAY.test(d.name) ? { ...d, name: name.slice(0, 80), weekday: weekdayOf(name) } : d));
    return { name, generic, draft: { ...draft, days } };
  });
  const used = named.filter((x) => x.draft.days.length > 0);
  const prefix = used.length > 1;
  const days = used.flatMap((x) => x.draft.days.map((d) => (prefix && !x.generic && x.draft.days.length > 1 ? { ...d, name: `${x.name} – ${d.name}`.slice(0, 80) } : d)));
  const warnings: string[] = [];
  const empty = named.filter((x) => x.draft.days.length === 0).map((x) => `“${x.name}”`);
  if (used.length > 1) warnings.push(`This workbook has ${used.length} sheets with exercises; all of them were read, in order. You can import one sheet instead, below.`);
  if (empty.length && used.length) warnings.push(`No exercises were found on ${empty.length === 1 ? "the sheet" : "the sheets"} ${empty.join(", ")}.`);
  if (days.length > IMPORT_LIMITS.maxDays) warnings.push(`Only the first ${IMPORT_LIMITS.maxDays} days are read.`);
  const first = used[0]?.draft;
  return {
    programName: first?.programName && first.programName !== fallbackName ? first.programName : fallbackName,
    days: days.slice(0, IMPORT_LIMITS.maxDays),
    unparsed: used.flatMap((x) => x.draft.unparsed),
    warnings: [...warnings, ...new Set(used.flatMap((x) => x.draft.warnings))],
    sheets: named.filter((x) => x.draft.days.length > 0).map(({ name, draft }) => ({ name, draft })),
  };
}
