// Turns the text an OCR engine read from a nutrition label into a LabelExtraction (AI-01), conservatively.
//
// OCR on a photo makes characteristic mistakes. Measured on rendered labels, tesseract read "55g" as "559", "12 g" as
// "129", "3,6 g" as "3649" and, worst, "9,0 g" as "90g". So:
//  - a gram amount is read only with its unit printed and recognized; a bare number where a unit belongs is unreadable,
//    as its last digit may be the unit;
//  - nothing is ever filled in, rounded, converted or inferred: a field not found is absent (null), never 0;
//  - every read field keeps the exact text it came from, and checkLabelExtraction then flags what doesn't add up
//    (energy against macros, per-serving against per-100, impossible amounts), for the person to correct;
//  - product name and brand aren't guessed from text: the person types them on the review screen.
// The result is a draft for the review screen, never a record.
import { unsupportedZeroEnergy, type LabelExtraction } from "@/lib/label-extraction";
import type { NutrientKey } from "@/lib/nutrition";

type Column = LabelExtraction["columns"][number];
type Basis = Column["basis"];
type NField = Column[NutrientKey];

const absent = (): NField => ({ status: "absent", value: null, unit: null, printed: null, reason: null });
const unreadable = (printed: string | null, reason: string): NField => ({ status: "unreadable", value: null, unit: null, printed: printed?.slice(0, 200) ?? null, reason });
const read = (value: number, unit: string, printed: string): NField => ({ status: "read", value, unit, printed: printed.slice(0, 200), reason: null });

/**
 * OCR noise that lands between a number and its unit, or around the table. GR-0011: also what a photo's table edge or
 * shadow puts before a row's name ("{ } Kohlenhydrate 18g", "1 © J Eiweiß 25g"): leading marks that are neither a letter
 * nor a digit, then one stray letter before a word. A leading digit stays, as a row can start with its amount.
 */
const clean = (line: string) => line.replace(/[|¢©®«»_]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^[^\p{L}\p{N}]+/u, "").replace(/^\d\s+[^\p{L}\p{N}]+\s*/u, "").replace(/^\p{L}\s+(?=\p{L}{3})/u, "");

/**
 * GR-0011: US labels printed side by side or in one paragraph put several nutrients on a line: "Total Fat 16g 21% Total
 * Carb. 8g 3%", "Calories 50, Total Fat 2g (3% DV), Sodium 20mg". Such a line is split before each nutrient's name,
 * so each part is read as a line of its own. A line naming one nutrient, as on European tables, is left whole.
 * Found on the held-out photos (fixed after that run, so not counted in it): "Serving size Cholest. 0mg 0% Incl. 4g
 * Added Sugars 7%" wasn't split (a name ending in "." wasn't matched), and the serving size became the added sugars' 4 g.
 */
const NAME_IN_LINE = /\b(calories|total fat|sat(?:urated|\.)? fat|trans fat|cholest(?:erol|\.)|sodium|total carb(?:ohydrates?|\.)?|dietary fib(?:er|re)|total sugars|incl(?:udes|\.)?\s*\d+(?:[.,]\d+)?\s*g\s+added sugars|sugars|protein|vitamin [a-z]|calcium|iron|potas(?:sium|\.))(?![a-z])/gi;
export function splitNutrients(line: string): string[] {
  const starts = [...line.matchAll(NAME_IN_LINE)].map((m) => m.index).filter((i, n, all) => n === 0 || i > all[n - 1]);
  if (starts.length < 2) return [line];
  const parts = starts.map((s, n) => line.slice(s, starts[n + 1] ?? line.length).replace(/[,;(]\s*$/, "").trim());
  if (starts[0] > 0) parts.unshift(line.slice(0, starts[0]).trim());
  return parts.filter(Boolean);
}

/** A decimal written either way: "6,5" and "6.5" are 6.5. A thousands group ("1,580") is read as thousands. */
export function labelNumber(token: string): number | null {
  if (/^\d{1,3}[.,]\d{3}$/.test(token) && !/^0[.,]/.test(token)) return Number(token.replace(/[.,]/, ""));
  if (/^\d+([.,]\d+)?$/.test(token)) return Number(token.replace(",", "."));
  return null;
}

interface Token { text: string; value: number | null; unit: string | null }
/** Amounts on a line, in order, without percentages of daily value. */
export function amounts(line: string): Token[] {
  const out: Token[] = [];
  // Image-import accuracy (2026-11-10), measured on real Open Food Facts photos:
  //  - a number glued to letters before it isn't an amount: "401K)/ g5kcal" (95 kcal) gave "5 kcal" (fail-closed);
  //  - "keal" is how OCR reads "kcal" on many photos; no unit is spelled "keal", so it's taken as kcal. Only the unit's
  //    spelling is normalized: the number is never changed.
  for (const m of line.matchAll(/(?<![A-Za-z0-9.,])(<\s*)?(\d+(?:[.,]\d+)?)\s*(kcal|keal|kj|cal|mg|g|ml)?(?![a-z0-9]|\s*%)/gi)) {
    if (m[1]) { out.push({ text: m[0].trim(), value: null, unit: null }); continue; } // "<0.5 g": not an exact amount
    out.push({ text: m[0].trim(), value: labelNumber(m[2]), unit: m[3] ? m[3].toLowerCase().replace(/^kj$/, "kJ").replace(/^keal$/, "kcal") : null });
  }
  return out;
}

// The nutrient's name at the start of a line, in English and in the languages most often beside it on European
// labels (French, German, Dutch, Spanish, Italian). A multilingual line ("Fat / Matières grasses / Vet 22.5g") is
// found by whichever name comes first; its amounts follow the names, which hold no digits.
const NUTRIENT_LINES: Record<NutrientKey, RegExp> = {
  kcal: /^(calories|energy|energie|énergie|energi\b|valeur [ée]nerg[ée]tique|brennwert|energ[íi]a|valor energ[ée]tico|valore energetico|cal\b)/i,
  fat: /^((total\s+)?fat\b|mati[èe]res grasses|lipides|fett\b|vet\b|grasas|grassi|gordura)/i,
  carbs: /^((total\s+)?carbohydrates?\b|glucides|kohlenhydrate|koolhydraten|hidratos de carbono|carbohidratos|carboidrati)/i,
  fiber: /^((dietary\s+)?fib(er|re)\b|fibres|ballaststoffe|vezels|voedingsvezel|fibra)/i,
  protein: /^(proteins?\b|prot[ée]ines|eiwei(ß|ss)|eiwitten|prote[íi]nas|proteine)/i,
};
/** Lines about a part of another nutrient, which must never be taken for the nutrient itself. */
const SUB_NUTRIENT = /^(saturated|saturates|trans|poly|mono|of which|sugars?|total sugars|added|incl|dont|davon|waarvan|de las cuales|di cui|acides gras|sucres|zucker|suikers|az[úu]cares|zuccheri|ges[äa]ttigte|verzadigde)/i;

function findLine(lines: string[], k: NutrientKey): string | null {
  return lines.find((l) => NUTRIENT_LINES[k].test(l) && !SUB_NUTRIENT.test(l)) ?? null;
}

/** Edit distance, for a nutrient's name OCR has damaged by a letter or two. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}
/** The five nutrients' names as printed: a US panel's, then the European ones NUTRIENT_LINES knows. */
const US_NAMES: [string, string][] = [
  ["calories", "Calories"], ["total fat", "Total Fat"], ["total carbohydrate", "Total Carbohydrate"], ["total carbohydrates", "Total Carbohydrate"],
  // "Total Carb." on side-by-side panels is the same row.
  ["total carb", "Total Carbohydrate"], ["dietary fiber", "Dietary Fiber"], ["dietary fibre", "Dietary Fibre"], ["protein", "Protein"],
  ["energie", "Energie"], ["kohlenhydrate", "Kohlenhydrate"], ["ballaststoffe", "Ballaststoffe"], ["eiweiß", "Eiweiß"], ["eiweiss", "Eiweiss"],
  ["carbohydrate", "Carbohydrate"], ["glucides", "Glucides"], ["lipides", "Lipides"], ["protéines", "Protéines"], ["proteines", "Proteines"],
  ["koolhydraten", "Koolhydraten"], ["eiwitten", "Eiwitten"], ["voedingsvezel", "Voedingsvezel"], ["carboidrati", "Carboidrati"],
];
/**
 * GR-0011: on real photos OCR damages the names more often than the amounts: "Dietary Fier 1g", "Dietary Fiver 1g",
 * "Proteln 3g", "Calones 170". A line no name matches, whose words before its first digit are within a letter or two of
 * one of these names (one per five letters), gets the printed name back, so its amount can be found. Only the name is
 * repaired, never a digit or a unit, and lines about part of a nutrient (saturated, trans, sugars) are never touched.
 */
export function repairNutrientName(line: string): string {
  if (SUB_NUTRIENT.test(line) || (Object.values(NUTRIENT_LINES) as RegExp[]).some((r) => r.test(line))) return line;
  const head = /^[^\d<]*/.exec(line)![0];
  const words = head.toLowerCase().replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean);
  for (const [name, printed] of US_NAMES) {
    const n = name.split(" ").length;
    if (words.length < n) continue;
    const candidate = words.slice(0, n).join(" ");
    if (distance(candidate, name) > Math.max(1, Math.floor(name.length / 5))) continue;
    // Cut the line after the n-th word of the damaged name, keeping everything from there on exactly.
    const cut = head.match(new RegExp(`^\\W*(?:\\S+\\s+){${n - 1}}\\S+`))?.[0] ?? head;
    const repaired = `${printed}${line.slice(cut.length)}`;
    if (SUB_NUTRIENT.test(repaired)) return line;
    return repaired;
  }
  return line;
}

/**
 * CR-0023 (F7.3): the same repair for the words "Serving size", which the serving line is found by. On the owner's
 * photo the readings that held "(112g)" had damaged the name: "Sevingsize doz (112g)", "Servingsize ~~ 4oz(112g)". A
 * line whose first word, or first two words, are within two letters of "servingsize" (letters only, spaces aside)
 * gets the printed words back. Everything after the name is kept exactly: never a digit or a unit, so "Senvingsize doz
 * (1129)" still gives no amount. "Servings per container" and "Serving" alone are too far from the name to be touched.
 */
export function repairServingName(line: string): string {
  if (/serving size/i.test(line)) return line;
  const head = /^[^\d(]*/.exec(line)![0];
  const words = head.toLowerCase().replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean);
  for (const n of [2, 1]) {
    if (words.length < n || distance(words.slice(0, n).join(""), "servingsize") > 2) continue;
    const cut = head.match(new RegExp(`^\\W*(?:\\S+\\s+){${n - 1}}\\S+`))?.[0] ?? head;
    return `Serving size${line.slice(cut.length)}`;
  }
  return line;
}

type Heading = { basis: Basis | "ignore"; heading: string | null; serving: { amount: number; unit: string; printed: string } | null };
/** A heading's own portion amount: "per 2 cakes 25g", "Per portion (15g)", "pour 30 g". */
const portionAmount = (segment: string) => {
  const m = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(segment);
  const amount = m ? labelNumber(m[1]) : null;
  return amount !== null && m ? { amount, unit: m[2].toLowerCase(), printed: segment.trim().slice(0, 200) } : null;
};
const HUNDRED = /\b(?:per|pour|pro|je|por|para)[:.]?\s*100\s*(g|ml)\b/i; // also "Per: 100ml"
const BARE_HUNDRED = /^[^\d]*?(?<![\d.,])100\s*(g|ml)\b\s+(\d+(?:[.,]\d+)?\s*(?:g|ml)\b)/i;
const PORTION_WORD = /\b(?:per|pour|par|pro|je|por)\s*(?:(\d+(?:[.,]\d+)?)\s*(g|ml)\s*)?(portion|serving|porci[óo]n|porzione)/i;
const OTHER_PER = /\b(?:per|pour|par|pro|je|por|para)\b[:.]?(?!\s*100\s*(?:g|ml)\b)([^%]*?)(?=\b(?:per|pour|par|pro|je|por|para)\b|%|\*?\s*reference|$)/gi;
/**
 * The columns a heading line names, in order (GR-0011). European tables print, for example:
 *   "Typical values per 100g per 2 cakes 25g %RI*"   per 100 g, then a portion of 25 g, then percentages
 *   "Per bar (40g)  Per 100g"                         a portion, then per 100 g
 *   "100g 30g *Reference Intakes"                     per 100 g, a portion of 30 g, then the reference intakes
 * A percentage column prints no amounts, so it isn't a column here; a reference-intake column prints amounts ("70g"),
 * so it's kept as a column to ignore, for each row's amounts to line up with the headings.
 */
function headingsOf(line: string): Heading[] | null {
  const namesNutrient = SUB_NUTRIENT.test(line) || (Object.values(NUTRIENT_LINES) as RegExp[]).some((r) => r.test(line));
  const hundred = HUNDRED.exec(line);
  const bare = hundred || namesNutrient ? null : BARE_HUNDRED.exec(line);
  const portionWord = PORTION_WORD.exec(line);
  if (!hundred && !bare && !portionWord) return null;
  const out: (Heading & { at: number })[] = [];
  if (hundred) out.push({ at: hundred.index, basis: hundred[1].toLowerCase() === "ml" ? "per_100ml" : "per_100g", heading: hundred[0], serving: null });
  if (bare) {
    out.push({ at: line.indexOf("100", bare.index), basis: bare[1].toLowerCase() === "ml" ? "per_100ml" : "per_100g", heading: bare[1].toLowerCase() === "ml" ? "100 ml" : "100 g", serving: null });
    out.push({ at: bare.index + bare[0].length - bare[2].length, basis: "per_serving", heading: bare[2], serving: portionAmount(bare[2]) });
  }
  // Other "per …" headings: each is a portion, from its word to the next heading, a percentage or the end of the line.
  for (const m of line.matchAll(OTHER_PER)) {
    if (out.some((c) => Math.abs(c.at - m.index) < 3)) continue;
    if (!m[1].trim()) continue;
    out.push({ at: m.index, basis: "per_serving", heading: m[0].trim(), serving: portionAmount(m[1]) });
  }
  // GR-0011: "perserving 50g" (OCR glues the words): still a portion column. Missing it left one column, and a row
  // whose per-100 g amount was unreadable gave its per-serving amount as the per-100 g one (protein 5.6 g as "56g").
  if (portionWord && !out.some((c) => c.basis === "per_serving")) {
    const segment = line.slice(portionWord.index).split(/%|\*?\s*reference/i)[0];
    out.push({ at: portionWord.index, basis: "per_serving", heading: segment.trim().slice(0, 200), serving: portionAmount(segment) });
  }
  const intake = /\*?\s*reference intakes?/i.exec(line);
  if (intake && !/%\s*$/.test(line.slice(0, intake.index))) out.push({ at: intake.index, basis: "ignore", heading: intake[0].trim(), serving: null });
  const columns = out.sort((a, b) => a.at - b.at);
  // Two portion columns can't be told apart: then no structure is assumed.
  if (columns.filter((c) => c.basis === "per_serving").length > 1) return null;
  return columns.map(({ basis, heading, serving }) => ({ basis, heading, serving }));
}

/** The columns a label prints, in order, from its heading line; or one per-serving column for a US-style label. */
function columnsOf(lines: string[]): Heading[] {
  for (const line of lines) {
    const headings = headingsOf(line);
    if (headings?.length) return headings;
  }
  if (lines.some((l) => /amount per serving|nutrition facts|serving size|servings? per container/i.test(l))) return [{ basis: "per_serving", heading: null, serving: null }];
  return [{ basis: "other", heading: null, serving: null }];
}

function nutrientFor(k: NutrientKey, line: string | null, columnIndex: number, columnCount: number): NField {
  if (!line) return absent();
  const label = line.match(NUTRIENT_LINES[k])?.[0] ?? "";
  let tokens = amounts(line.slice(label.length));
  if (k === "kcal") {
    // Energy is often "1580 kJ / 375 kcal" per column: take kcal when printed, else kJ, which the checks flag, unconverted.
    const kcal = tokens.filter((t) => t.unit === "kcal" || t.unit === "cal");
    const kj = tokens.filter((t) => t.unit === "kJ");
    tokens = kcal.length ? kcal : kj.length ? kj : tokens;
  }
  // L1 (audit, 2026-11-10): a heading this parser doesn't know ("Per bar (40g)  Per 100g") leaves one column, while
  // each row prints two amounts; the first, the bar's, was taken as the per-100 g one. With more amounts than columns,
  // which amount belongs to the column isn't known, so none is taken (as the PDF reader already does).
  if (columnCount === 1 && tokens.length > 1) return unreadable(line, "This line has more values than the columns found (the label may have another column, such as \"per bar\"), so it isn't known which one belongs here.");
  // GR-0011: with several columns, a row whose amounts don't match them in number has lost or gained one, so which amount
  // belongs to which column isn't known (taking them in order would give a portion's value as the per-100 g one).
  if (columnCount > 1 && tokens.length !== columnCount) return unreadable(line, "This line's amounts don't match the label's columns in number, so it isn't known which belongs where.");
  const t = tokens[columnCount > 1 ? columnIndex : 0];
  if (!t) return unreadable(line, "No amount was found for this column.");
  if (t.value === null) return unreadable(t.text, "This isn't an exact amount, so nothing was assumed.");
  if (k === "kcal") {
    if (t.unit === "kJ") return read(t.value, "kJ", t.text);
    // "Calories 230" carries its unit in the word itself; an "Energy" figure needs its unit printed.
    if (t.unit === "kcal" || t.unit === "cal") return read(t.value, "kcal", t.text);
    if (/^calories|^cal\b/i.test(label)) return read(t.value, "kcal", `${label} ${t.text}`);
    return unreadable(t.text, "The energy unit couldn't be read, so it isn't known whether this is kcal or kJ.");
  }
  if (t.unit === "g" || t.unit === "mg") return read(t.value, t.unit, t.text);
  return unreadable(t.text, "The unit wasn't recognized, and a unit misread as a digit would change the amount. Please check the label.");
}

/** A gram amount whose last digit may be a misread "g": "37g" read as "379g". */
const MAYBE_DOUBLED_G = /\d9\s*g$/i;
const withoutTrailing9 = (f: NField) => Number(String(f.printed).replace(/9\s*g$/i, "").replace(",", "."));
const MACRO_KCAL = { protein: 4, carbs: 4, fat: 9 } as const;
const energyAgrees = (kcal: number, g: Record<keyof typeof MACRO_KCAL, number>) => {
  const fromMacros = g.protein * 4 + g.carbs * 4 + g.fat * 9;
  return Math.abs(kcal - fromMacros) <= Math.max(15, kcal * 0.2);
};

/**
 * OCR reads "g" as "9" even when the unit then looks present ("37g" → "379g"). When a column's amounts contradict
 * each other and dropping such a trailing 9 would resolve it, that amount is made unreadable, never corrected: the
 * person reads the real figure off the label. Two contradictions are checked: energy against protein, carbohydrate
 * and fat (4/4/9 kcal per gram), and fibre above carbohydrate (fibre is part of it on a US label).
 */
function distrustDoubledG(c: Column): Column {
  const out = { ...c };
  const suspect = (k: NutrientKey) => out[k].status === "read" && out[k].unit === "g" && MAYBE_DOUBLED_G.test(out[k].printed ?? "");
  const reason = "The last digit may be a misread \"g\" (\"37g\" read as \"379g\"): this amount doesn't agree with the others. Please check the label.";
  const macros = Object.keys(MACRO_KCAL) as (keyof typeof MACRO_KCAL)[];
  if (out.kcal.status === "read" && out.kcal.unit === "kcal" && macros.every((k) => out[k].status === "read" && out[k].unit === "g")) {
    const g = Object.fromEntries(macros.map((k) => [k, out[k].value!])) as Record<keyof typeof MACRO_KCAL, number>;
    const kcal = out.kcal.value!;
    if (!energyAgrees(kcal, g)) {
      const candidates = macros.filter(suspect);
      // Smallest set of suspects whose trailing 9 explains the disagreement: one at a time, then all of them.
      const sets = [...candidates.map((k) => [k]), ...(candidates.length > 1 ? [candidates] : [])];
      const fix = sets.find((set) => energyAgrees(kcal, { ...g, ...Object.fromEntries(set.map((k) => [k, withoutTrailing9(out[k])])) }));
      for (const k of fix ?? []) out[k] = unreadable(out[k].printed, reason);
    }
  }
  if (c.basis === "per_serving" && out.carbs.status === "read" && out.fiber.status === "read" && out.fiber.value! > out.carbs.value! && suspect("fiber")
      && withoutTrailing9(out.fiber) <= out.carbs.value!) {
    out.fiber = unreadable(out.fiber.printed, reason);
  }
  // Once this image is shown to turn "g" into "9", every other amount in the column ending "9g" is in doubt too.
  if ((Object.keys(out) as (keyof Column)[]).some((k) => k !== "basis" && k !== "printedHeading" && (out[k] as NField).reason === reason)) {
    for (const k of ["protein", "carbs", "fat", "fiber"] as const) if (suspect(k)) out[k] = unreadable(out[k].printed, reason);
  }
  return out;
}

/**
 * BUG-01 review (2026-11-10): OCR on small print drops decimal points while keeping the unit: "4.5 g" was read as
 * "45g", "0.9 g" as "09g", "20.5 g" as "205g" and "6.0 g" as "60g" (synthetic package scenes; every size from 1,500
 * to 3,000 px, so both readings agree and can't catch it). A reading shows that it lost points when:
 *  - a gram amount is written with a leading zero and no point ("09g"): labels print "0.9 g" or "0 g";
 *  - in a per-100 g (or ml) column, an amount is over 100 g, or protein, carbohydrate, fat and fibre add up to over 100 g;
 *  - the calories of the macros read exceed the printed calories (missing macros could only add more, so this is a
 *    contradiction, not an estimate), with the same tolerance as the energy check.
 * Then, as with a misread "g" (distrustDoubledG), every amount in that reading that could have lost a point (two or
 * more digits, none after a separator), in every column, is made unreadable; and if a column still contradicts
 * itself, every amount involved is. Nothing is ever corrected or filled in: the arithmetic only removes values, and
 * some genuine values are removed with the misread ones, for the person to type.
 */
const LOST_POINT = "The decimal point may have been lost in reading (\"4.5 g\" read as \"45g\"), as elsewhere on this label. Please check the label.";
const GRAM_KEYS = ["protein", "carbs", "fat", "fiber"] as const;
const ENERGY_KEYS = ["protein", "carbs", "fat"] as const;
const digitsOf = (f: NField) => (f.printed ?? "").match(/\d+(?:[.,]\d+)?/)?.[0] ?? "";
const readGrams = (c: Column) => GRAM_KEYS.filter((k) => c[k].status === "read" && c[k].unit === "g");
const isPer100 = (c: Column) => c.basis === "per_100g" || c.basis === "per_100ml";
const over100 = (c: Column) => isPer100(c) && (readGrams(c).some((k) => c[k].value! > 100) || readGrams(c).reduce((n, k) => n + c[k].value!, 0) > 100);
const overEnergy = (c: Column) => {
  if (c.kcal.status !== "read" || c.kcal.unit !== "kcal") return false;
  const fromMacros = ENERGY_KEYS.filter((k) => c[k].status === "read" && c[k].unit === "g").reduce((n, k) => n + c[k].value! * MACRO_KCAL[k], 0);
  return fromMacros > Math.max(c.kcal.value! * 1.2, c.kcal.value! + 15);
};

function distrustLostDecimal(columns: Column[]): Column[] {
  const evidence = columns.some((c) => readGrams(c).some((k) => /^0\d/.test(digitsOf(c[k]))) || over100(c) || overEnergy(c));
  if (!evidence) return columns;
  return columns.map((c) => {
    const out = { ...c };
    const distrust = (keys: readonly NutrientKey[]) => { for (const k of keys) out[k] = unreadable(out[k].printed, LOST_POINT); };
    distrust(readGrams(out).filter((k) => /^\d{2,}$/.test(digitsOf(out[k])) || (isPer100(out) && out[k].value! > 100)));
    if (over100(out)) distrust(readGrams(out));
    if (overEnergy(out)) distrust(ENERGY_KEYS.filter((k) => out[k].status === "read"));
    return out;
  });
}

/**
 * CR-0023 (F-c8): text recognition splits a tall calorie figure over two lines of text. On the owner's photo, cut to
 * its panel and enlarged, "170" was read as "Amount Per Serving 1 7" then "Calories 0" (three preparations of thirteen
 * agreed on that 0), and as "Amount Per Serving 1" then "Calories 70". Both are well-formed amounts, so:
 *  - an energy of 0 is kept only when the column's own macros support it (unsupportedZeroEnergy: at least one of
 *    protein, carbohydrate and fat read as 0, and no gram amount read above 0); otherwise it is unreadable, with this
 *    reason. It is judged before the other column checks, which would otherwise take the 0 as proof that the gram
 *    amounts beside it lost their decimal points, and again after them;
 *  - a "Calories" figure of one or two digits, directly under a line that ends in a bare number, may be the tail of
 *    a figure whose first digits went to that line, so it is unreadable in this reading (splitAbove). The line above
 *    the calories is the small "Amount per serving", which prints no number. Read enlarged, the same crop also gave
 *    "Fmontpeseving 170" then "Calories 70", and "e170" then "Calories ~~ 1": the heading's own words can't be relied
 *    on, only the number left at its end. A figure of three digits is whole, whatever stands above it ("Amount Per
 *    Serving 17" then "Calories 170"; on a development photo "Bo 0 |" then "Calories 210"), and is read as before.
 *    A line that counts servings ("Servings per container 8") ends in its own number, and a bracketed amount
 *    ("(55g)") isn't a bare one: neither is a split.
 * The value is only ever removed, never rebuilt from the pieces: other readings, or the person, supply it.
 */
const ZERO_ENERGY = "Calories were read as 0, which the other amounts read don't support (a tall figure can be split in two in reading). Please check the label.";
const SPLIT_FIGURE = "The calorie figure was split over two lines in reading, so part of it may be missing. Please check the label.";
const holdZeroEnergy = (c: Column): Column => (unsupportedZeroEnergy(c) ? { ...c, kcal: unreadable(c.kcal.printed, ZERO_ENERGY) } : c);
/** "Amount Per Serving 1 7", "Fmontpeseving 170", "e170": a line ending in a bare number, marks and spaces after it aside. */
const ENDS_IN_NUMBER = /\d[\s|_.,:;~*'"‘’“”—–-]*$/;
const COUNTS_SERVINGS = /servings\b|serv\.|per\s*container/i;
export const splitAbove = (lineAbove: string | undefined) =>
  !!lineAbove && ENDS_IN_NUMBER.test(lineAbove) && !(COUNTS_SERVINGS.test(lineAbove) && !/amount/i.test(lineAbove));
/** "About |4 servings per container", "Servings per container [4": a mark that may be a misread 1, glued to the count. */
const STROKE = "[|¦!\\[\\](Il]";
const STROKE_BEFORE_COUNT = new RegExp(`${STROKE}\\d+(?:[.,]\\d+)?[\\s|_]+servings?[\\s|_]+per[\\s|_]+container|servings?[\\s|_]+per[\\s|_]+container[\\s:|_]*(?:about[\\s|_]*)?${STROKE}\\d`, "i");
const STROKE_COUNT = "A mark stands right before this count, and it may be a misread 1 (14 read as 4), so it isn't certain. Please check the label.";

const NUTRIENT_KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
const sameReading = (a: { value: number | null; unit: string | null }, b: { value: number | null; unit: string | null }) => a.value === b.value && a.unit === b.unit;

/**
 * Two readings of the same label, made differently (AI-01, RC-03): a value counts as read only when both agree on its
 * number and unit. OCR's misreads depend on how the image is prepared ("55g" read as "559g" one way and "55g" the
 * other), so a value seen differently, or clearly only once, is left for the person, with both texts in its reason.
 * Nothing is chosen between the two, averaged or corrected. The first reading supplies the structure and the text.
 */
export function mergeReadings(a: LabelExtraction, b: LabelExtraction): LabelExtraction {
  if (!a.isNutritionLabel) return a;
  const columns = a.columns.map((col, i) => {
    const other = b.columns[i]?.basis === col.basis ? b.columns[i] : b.columns.find((c) => c.basis === col.basis);
    const out = { ...col };
    for (const k of NUTRIENT_KEYS) {
      const first = col[k];
      if (first.status !== "read") continue; // absent or unreadable stays as it is
      const second = other?.[k];
      if (second?.status === "read" && sameReading(first, second)) continue;
      // Image import (2026-11-10): the reason never quotes the two readings, which are raw OCR text.
      out[k] = unreadable(first.printed, "Read two different ways, so it isn't certain. Please check the label.");
    }
    return out;
  });
  let servingSize = a.servingSize;
  if (servingSize.status === "read") {
    const s = b.servingSize;
    if (!(s.status === "read" && s.amount === servingSize.amount && s.unit === servingSize.unit)) {
      servingSize = { status: "unreadable", amount: null, unit: null, printed: servingSize.printed, reason: "Read two different ways, so the serving isn't certain. Please check the label." };
    }
  }
  let servingsPerContainer = a.servingsPerContainer;
  if (servingsPerContainer.status === "read" && !(b.servingsPerContainer.status === "read" && b.servingsPerContainer.value === servingsPerContainer.value)) {
    servingsPerContainer = { status: "unreadable", value: null, printed: servingsPerContainer.printed, reason: "Read two different ways, so it isn't certain. Please check the label." };
  }
  return { ...a, servingSize, servingsPerContainer, columns };
}

const UNCERTAIN = "Read differently in different attempts, or only once, so it isn't certain. Please check the label.";
const MISREAD_G = "Another reading saw this amount without its last \"9\", which may be a misread \"g\" (\"55g\" read as \"559g\"). Please check the label.";
/**
 * GR-0011 (found by the synthetic Verdana label): two readings can share a misread: "(55g)" read as "(559g)" twice.
 * When another reading saw the same amount without that last 9, the amount is in doubt and left for the person.
 */
export function misreadG(value: number, all: number[]): boolean {
  const text = String(value);
  if (!/\d9$/.test(text)) return false;
  const shorter = Number(text.slice(0, -1).replace(/\.$/, ""));
  return all.some((v) => v === shorter);
}
/** A nutrition panel's heading or column heading, in the languages the parser reads. */
const PANEL_HEADING = /nutrition\s*(facts|information|declaration)|amount per serving|serving size|typical values|valeurs nutritionnelles|n[äa]hrwert|voedingswaarde|informaci[óo]n nutricional|valori nutrizionali|\bper\s*100\s*(g|ml)\b/i;
type Vote<T> = { key: string; value: T; count: number };
/** The value most readings agree on, if at least two do and no other value is read as often. */
function winner<T>(values: { key: string; value: T }[]): T | null {
  const tally = new Map<string, Vote<T>>();
  for (const v of values) {
    const t = tally.get(v.key);
    if (t) t.count++;
    else tally.set(v.key, { ...v, count: 1 });
  }
  const ranked = [...tally.values()].sort((a, b) => b.count - a.count);
  if (!ranked[0] || ranked[0].count < 2 || ranked[0].count === ranked[1]?.count) return null;
  return ranked[0].value;
}

/**
 * GR-0011: several readings of the same label, each prepared differently (size, deskewing, table rules removed,
 * black and white). A value counts as read only when at least two readings give the same number and unit, and no
 * other value is read as often; otherwise it's left for the person. This generalizes mergeReadings, whose two fixed
 * readings agreed on almost nothing on real photos (3 values on 21 photos): one preparation reads a row that another
 * loses, so more readings give each value more chances to be confirmed, while a value seen once is still never kept.
 * Nothing is averaged, rounded or corrected: a kept value is exactly what two readings printed. The columns come from
 * the reading that found the most, and the column checks (a misread "g", a lost decimal point) run again on the result.
 */
export function voteReadings(readings: LabelExtraction[]): LabelExtraction {
  const labels = readings.filter((r) => r.isNutritionLabel);
  if (labels.length === 0) return readings[0];
  const found = (r: LabelExtraction) => r.columns.length * 10 + r.columns.flatMap((c) => NUTRIENT_KEYS.map((k) => c[k])).filter((f) => f.status !== "absent").length;
  const base = [...labels].sort((a, b) => found(b) - found(a))[0];
  const columnIn = (r: LabelExtraction, basis: Column["basis"], i: number) => (r.columns[i]?.basis === basis ? r.columns[i] : r.columns.find((c) => c.basis === basis));
  const columns = base.columns.map((col, i) => {
    const out = { ...col };
    for (const k of NUTRIENT_KEYS) {
      const fields = labels.map((r) => columnIn(r, col.basis, i)?.[k]).filter((f): f is NField => !!f);
      const reads = fields.filter((f) => f.status === "read" && f.value !== null);
      const won = winner(reads.map((f) => ({ key: `${f.value}|${f.unit}`, value: f })));
      if (won && won.unit === "g" && misreadG(won.value!, reads.map((f) => f.value!))) out[k] = unreadable(won.printed, MISREAD_G);
      else if (won) out[k] = won;
      else if (reads.length) out[k] = unreadable(reads[0].printed, UNCERTAIN);
      else out[k] = fields.find((f) => f.status === "unreadable") ?? col[k];
    }
    return distrustDoubledG(holdZeroEnergy(out)); // CR-0023 (F-c8): a 0 kcal the voted macros don't support is never kept
  });
  const sizes = labels.map((r) => r.servingSize).filter((s) => s.status === "read");
  const voted = winner(sizes.map((s) => ({ key: `${s.amount}|${s.unit}`, value: s })));
  const size = voted && voted.unit === "g" && misreadG(voted.amount!, sizes.map((s) => s.amount!))
    ? { status: "unreadable" as const, amount: null, unit: null, printed: voted.printed, reason: MISREAD_G } : voted;
  const servingSize: LabelExtraction["servingSize"] = size
    ?? (sizes.length ? { status: "unreadable", amount: null, unit: null, printed: sizes[0].printed, reason: UNCERTAIN } : labels.map((r) => r.servingSize).find((s) => s.status === "unreadable") ?? base.servingSize);
  const counts = labels.map((r) => r.servingsPerContainer).filter((s) => s.status === "read");
  const count = winner(counts.map((s) => ({ key: String(s.value), value: s })));
  const servingsPerContainer: LabelExtraction["servingsPerContainer"] = count
    ?? (counts.length ? { status: "unreadable", value: null, printed: counts[0].printed, reason: UNCERTAIN } : base.servingsPerContainer);
  return { ...base, servingSize, servingsPerContainer, columns: distrustLostDecimal(columns).map(holdZeroEnergy) };
}

export function parseLabelText(raw: string): LabelExtraction {
  const lines = raw.split(/\r?\n/).map(clean).filter(Boolean).flatMap(splitNutrients).map(repairNutrientName);
  const cols = columnsOf(lines);
  const nutrientLines = Object.fromEntries((Object.keys(NUTRIENT_LINES) as NutrientKey[]).map((k) => [k, findLine(lines, k)])) as Record<NutrientKey, string | null>;
  // CR-0023 (F-c8): whether the calorie figure's first digits were left on the "Amount per serving" line above it.
  let energySplit = false;
  // Energy in kJ on its line and in kcal on the next ("Energy: 180kJ/ 594kJ/" then "42kcal 139kcal"), as on many UK
  // labels: the next line is joined to it, only when it holds kcal amounts and names no nutrient of its own.
  if (nutrientLines.kcal) {
    const at = lines.indexOf(nutrientLines.kcal);
    energySplit = /^(calories|cal\b)/i.test(nutrientLines.kcal) && splitAbove(lines[at - 1]);
    const next = lines[at + 1];
    const hasKcal = (l: string) => amounts(l).some((t) => t.unit === "kcal");
    const namesNutrient = (l: string) => SUB_NUTRIENT.test(l) || (Object.values(NUTRIENT_LINES) as RegExp[]).some((r) => r.test(l));
    if (next && !hasKcal(nutrientLines.kcal) && hasKcal(next) && !namesNutrient(next)) nutrientLines.kcal = `${nutrientLines.kcal} ${next}`;
  }
  // GR-0011: names repaired by edit distance count towards "this is a label" only beside a panel's heading. Without
  // that rule, a package back's "TOTAL CARBS 5g - TOTAL FIBER 1g = NET CARBS 4g" and "Fiber should be subtracted…"
  // (repaired to "Total Carbohydrate…") were taken for a label.
  const asPrinted = raw.split(/\r?\n/).map(clean).filter(Boolean).flatMap(splitNutrients);
  const foundAsPrinted = (Object.keys(NUTRIENT_LINES) as NutrientKey[]).filter((k) => findLine(asPrinted, k)).length;
  const hasHeading = lines.some((l) => PANEL_HEADING.test(l));
  const found = foundAsPrinted >= 2 || hasHeading ? Object.values(nutrientLines).filter(Boolean).length : foundAsPrinted;

  // Serving size: a US "Serving size 2/3 cup (55g)" line, preferring the metric amount; or a "per 30 g portion" heading.
  let servingSize: LabelExtraction["servingSize"] = { status: "absent", amount: null, unit: null, printed: null, reason: null };
  // CR-0023 (F7.3): a line with the name as printed first, as before; only without one, a line whose name was damaged.
  // On a repaired line only the bracketed metric amount, "(112g)", is taken, never a loose amount further along it: a
  // development photo's side-by-side panel read ">erving size … includes 0g of Added Sugars", and the repaired name
  // would have made the added sugars' "0g" the serving. And a serving of 0 is never an amount, whichever line it's on.
  const printedServingLine = lines.find((l) => /serving size/i.test(l));
  const servingLine = printedServingLine ?? lines.map(repairServingName).find((l) => /serving size/i.test(l));
  if (servingLine) {
    const rest = servingLine.replace(/.*serving size/i, "").trim();
    const metric = /\((\d+(?:[.,]\d+)?)\s*(g|ml)\)/i.exec(rest) ?? (printedServingLine ? /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(rest) : null);
    const amount = metric ? labelNumber(metric[1]) : null;
    servingSize = amount !== null && amount > 0 && metric
      ? { status: "read", amount, unit: metric[2].toLowerCase(), printed: rest.slice(0, 200), reason: null }
      : { status: "unreadable", amount: null, unit: null, printed: rest.slice(0, 200) || servingLine.slice(0, 200), reason: "The amount and unit of a serving couldn't be read with certainty." };
  } else {
    const heading = cols.find((c) => c.serving)?.serving;
    if (heading) servingSize = { status: "read", amount: heading.amount, unit: heading.unit, printed: heading.printed, reason: null };
  }

  let servingsPerContainer: LabelExtraction["servingsPerContainer"] = { status: "absent", value: null, printed: null, reason: null };
  for (const l of lines) {
    const m = /((?:about\s+)?(\d+(?:[.,]\d+)?)\s+servings?\s+per\s+container)/i.exec(l) ?? /(servings?\s+per\s+container\s*(?:about\s*)?(\d+(?:[.,]\d+)?))/i.exec(l);
    const value = m ? labelNumber(m[2]) : null;
    if (m && value !== null) { servingsPerContainer = { status: "read", value, printed: m[1].slice(0, 200), reason: null }; break; }
  }
  // CR-0023 (found measuring F7 on the development photos, checked by eye): "About 14 servings per container" was
  // read "About |4 servings per container", and the app gave 4, as cleaning a line turns the bar into a space. A count
  // with a bar, a bracket or a lone stroke glued to its left in the text as recognized may have lost a leading 1 to
  // it, so it is left for the person. The count is never rebuilt from the mark.
  if (servingsPerContainer.status === "read" && raw.split(/\r?\n/).some((l) => STROKE_BEFORE_COUNT.test(l))) {
    servingsPerContainer = { status: "unreadable", value: null, printed: servingsPerContainer.printed, reason: STROKE_COUNT };
  }

  const heldIfSplit = (f: NField): NField => (energySplit && f.status === "read" && f.value !== null && f.value < 100 ? unreadable(f.printed, SPLIT_FIGURE) : f);
  const columns: Column[] = cols.map((c, i) => ({ c, i })).filter(({ c }) => c.basis !== "ignore").map(({ c, i }) => ({
    basis: c.basis as Basis,
    printedHeading: c.heading,
    kcal: heldIfSplit(nutrientFor("kcal", nutrientLines.kcal, i, cols.length)),
    protein: nutrientFor("protein", nutrientLines.protein, i, cols.length),
    carbs: nutrientFor("carbs", nutrientLines.carbs, i, cols.length),
    fat: nutrientFor("fat", nutrientLines.fat, i, cols.length),
    fiber: nutrientFor("fiber", nutrientLines.fiber, i, cols.length),
  })).map(holdZeroEnergy).map(distrustDoubledG);

  return {
    isNutritionLabel: found >= 2,
    productName: { status: "absent", value: null, printed: null, reason: null },
    brand: { status: "absent", value: null, printed: null, reason: null },
    servingSize,
    servingsPerContainer,
    columns: found >= 2 ? distrustLostDecimal(columns).map(holdZeroEnergy) : [],
  };
}
