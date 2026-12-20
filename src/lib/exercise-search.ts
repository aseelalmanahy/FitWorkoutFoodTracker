/**
 * CR-0020 (exercise library addendum, owner-approved scope): one way of comparing exercise names, shared by the
 * exercise picker's search and plan import's matching (`workout-import/match.ts`), so the two can't disagree.
 *
 * - Two names are the same when they're equal after normalizing (case, accents, punctuation, plurals), with their
 *   words in another order, or with the spaces taken out ("Lat Pull Down" is "Lat Pulldown").
 * - Abbreviations ("DB", "RDL") help search find an exercise, and rank import suggestions; on their own they never
 *   choose one for the person (only an `exact` alias does: `exercise-aliases.ts`).
 * - Search matches every word typed, in any order, against the name, then against the exercise's aliases and its
 *   muscle and equipment labels, saying which matched when it wasn't the name.
 * Pure: used in the browser and in tests.
 */
import { EXERCISE_ALIASES, type ExerciseAlias } from "./exercise-aliases";
import { targetsOf } from "./exercise-targets";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "./labels";
import { MUSCLES, muscleOf, targetName, type Target } from "./muscles";

/** Abbreviations in plan and gym shorthand, each word to what it stands for. */
export const ABBREVIATIONS: Record<string, string> = {
  db: "dumbbell", dbs: "dumbbell", bb: "barbell", kb: "kettlebell", ohp: "overhead press", rdl: "romanian deadlift", sldl: "stiff leg deadlift",
  bp: "bench press", lat: "lat", ez: "ez", bw: "bodyweight", ext: "extension", alt: "alternating",
};

/** Lower case, no accents or punctuation, single spaces, and plural words made singular ("presses" stays "press"). */
export function normalizeExerciseName(name: string): string {
  return name
    .normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()
    .split(" ").map((w) => (w.length > 4 && w.endsWith("yes") ? w.slice(0, -2) // "flyes" is "fly"
      : w.length > 3 && w.endsWith("es") && /(ss|sh|ch|x)es$/.test(w) ? w.slice(0, -2) : w.length >= 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .join(" ");
}

/** The same words in any order: "Incline Dumbbell Press" is "Dumbbell Incline Press". */
export const wordsKey = (name: string) => normalizeExerciseName(name).split(" ").sort().join(" ");
/** Without spaces: "Lat Pull Down" is "Lat Pulldown", "Pushup" is "Push-Up". */
export const compactName = (name: string) => normalizeExerciseName(name).replace(/ /g, "");

/** Two names of the same exercise, as far as spelling goes: normalized, in another word order, or spaced differently. */
export function sameExerciseName(a: string, b: string): boolean {
  const x = normalizeExerciseName(a), y = normalizeExerciseName(b);
  return x !== "" && (x === y || wordsKey(a) === wordsKey(b) || x.replace(/ /g, "") === y.replace(/ /g, ""));
}

/** The aliases a text is, as spelled (none, one, or several when it's ambiguous). */
export const aliasesMatching = (text: string, aliases: readonly ExerciseAlias[] = EXERCISE_ALIASES) => aliases.filter((a) => sameExerciseName(a.text, text));

/** The aliases of one built-in exercise. */
export const aliasesOf = (name: string, aliases: readonly ExerciseAlias[] = EXERCISE_ALIASES) => aliases.filter((a) => a.targets.includes(name));

/**
 * The one built-in exercise a text names through an `exact` alias, or null: when it matches no alias, a `suggest` one,
 * or more than one alias (ambiguous text never chooses).
 */
export function exactAliasTarget(text: string, aliases: readonly ExerciseAlias[] = EXERCISE_ALIASES): { target: string; alias: string } | null {
  const hits = aliasesMatching(text, aliases);
  return hits.length === 1 && hits[0].kind === "exact" && hits[0].targets.length === 1 ? { target: hits[0].targets[0], alias: hits[0].text } : null;
}

/**
 * A word typed is in a text: at the start of one of its words ("bul" in "Bulgarian"), or, `inside`, anywhere with the
 * spaces taken out when it has 3 or more letters ("down" in "Pulldown"). Inside matches rank last: "back" is inside
 * "Kickback", which isn't a back exercise.
 */
function wordIn(word: string, text: string, inside = false): boolean {
  const n = normalizeExerciseName(text);
  return n.split(" ").some((t) => t.startsWith(word)) || (inside && word.length >= 3 && n.replace(/ /g, "").includes(word));
}
/** A word typed matches a text as itself, or as the words its abbreviation stands for. */
/** What an abbreviation stands for, or undefined. Own keys only: a plan word like "constructor" isn't an abbreviation. */
export const expansionOf = (word: string): string | undefined => (Object.hasOwn(ABBREVIATIONS, word) ? ABBREVIATIONS[word] : undefined);
// CR-0022: an abbreviation, or what it stands for, is never found inside another word ("rdl" is inside "Forward Lunge").
const termIn = (word: string, text: string, inside = false) => {
  const full = expansionOf(word);
  return wordIn(word, text, inside && full === undefined) || (full !== undefined && full.split(" ").every((x) => wordIn(x, text)));
};

/**
 * Exercise Explorer: the words typed that name one of these muscles ("rear delts", "pecs", "shins"), each with the
 * muscle's name. Every word of a muscle's name must be typed, or begun with 3 letters, so "middle" or "back" alone never
 * finds "Middle traps" or "Lower back".
 */
function muscleWords(words: readonly string[], targets: readonly Target[]): Map<string, string> {
  const out = new Map<string, string>(), begins = (w: string, t: string) => w === t || (w.length >= 3 && t.startsWith(w));
  for (const target of targets) {
    const { label, terms = [] } = MUSCLES[muscleOf(target)];
    for (const name of [targetName(target), label, ...terms]) {
      const parts = normalizeExerciseName(name).split(" ");
      if (parts.every((p) => words.some((w) => begins(w, p)))) for (const w of words) if (!out.has(w) && parts.some((p) => begins(w, p))) out.set(w, targetName(target));
    }
  }
  return out;
}

export type Searchable = { name: string; userId: string | null; primaryMuscle?: string; equipment?: string };
export type SearchHit<T> = { exercise: T; why: string | null };

/**
 * The exercises a search finds, best first:
 *   1. the same name (the person's own exercise before a built-in one);
 *   2. one of a built-in exercise's aliases, said as "matches “RDL”";
 *   3. every word starting a word of the name;
 *   4. every word starting a word of the name, its aliases or its muscle and equipment labels, saying which;
 *      A built-in exercise's main muscles count here too ("rear delts"), by the names of muscles.ts;
 *   5. the same, with words found inside the name too ("pull down" for "Lat Pulldown");
 *   6. the same as 4, with the other muscles it works, said as "also works Biceps".
 * Muscle and equipment filters narrow the list first. An empty search lists everything, in the order given.
 */
export function searchExercises<T extends Searchable>(query: string, list: readonly T[], filters: { muscle?: string; equipment?: string } = {}, aliases: readonly ExerciseAlias[] = EXERCISE_ALIASES): SearchHit<T>[] {
  const pool = list.filter((e) => (!filters.muscle || filters.muscle === "ALL" || e.primaryMuscle === filters.muscle) && (!filters.equipment || filters.equipment === "ALL" || e.equipment === filters.equipment));
  const words = normalizeExerciseName(query).split(" ").filter(Boolean);
  if (!words.length) return pool.map((exercise) => ({ exercise, why: null }));
  // CR-0022: `order` keeps an alias's own target order among the exercises it names ("RDL": Romanian Deadlift first).
  const ranked: { exercise: T; why: string | null; rank: number; order?: number }[] = [];
  for (const e of pool) {
    if (sameExerciseName(query, e.name)) { ranked.push({ exercise: e, why: null, rank: 0 }); continue; }
    const own = e.userId === null ? aliasesOf(e.name, aliases) : [];
    const alias = own.find((a) => sameExerciseName(a.text, query));
    if (alias) { ranked.push({ exercise: e, why: `matches “${alias.text}”`, rank: 1, order: alias.targets.indexOf(e.name) }); continue; }
    if (words.every((w) => termIn(w, e.name))) { ranked.push({ exercise: e, why: null, rank: 2 }); continue; }
    const labels = [...own.map((a) => a.text), ...(e.primaryMuscle ? [MUSCLE_LABELS[e.primaryMuscle] ?? ""] : []), ...(e.equipment ? [EQUIPMENT_LABELS[e.equipment] ?? ""] : [])].filter(Boolean);
    const muscles = targetsOf(e), main = muscleWords(words, muscles?.primary ?? []), other = muscleWords(words, muscles?.secondary ?? []);
    for (const [inside, also] of [[false, false], [true, false], [false, true]]) {
      const via = new Set<string>(), works = new Set<string>();
      const all = words.every((w) => {
        if (termIn(w, e.name, inside)) return true;
        const by = labels.find((l) => termIn(w, l));
        if (by) { via.add(by); return true; }
        if (main.has(w)) { works.add(`mainly works ${main.get(w)}`); return true; }
        if (also && other.has(w)) { works.add(`also works ${other.get(w)}`); return true; }
        return false;
      });
      if (all) { ranked.push({ exercise: e, why: [...(via.size ? [`matches ${[...via].map((v) => `“${v}”`).join(", ")}`] : []), ...works].join(", ") || null, rank: also ? 5 : inside ? 4 : 3 }); break; }
    }
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || (a.rank === 0 ? Number(b.exercise.userId !== null) - Number(a.exercise.userId !== null) : 0) || (a.order ?? 0) - (b.order ?? 0) || a.exercise.name.localeCompare(b.exercise.name))
    .map(({ exercise, why }) => ({ exercise, why }));
}
