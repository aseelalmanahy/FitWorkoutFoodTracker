/**
 * Phase 3: matching a plan's exercise names to the library. Only an exact match, after normalizing case, accents,
 * punctuation and plurals ("Flyes" is "Fly"), or the very same words in another order, is chosen automatically.
 * Anything else (abbreviations such as "RDL", other wordings, typos and OCR misreads) gets ranked suggestions, and
 * the person chooses one, or makes their own exercise. Never a silent guess.
 *
 * CR-0020 (owner-approved scope): the name comparison is shared with the exercise picker's search
 * (`src/lib/exercise-search.ts`), and also counts a name spaced differently ("Lat Pull Down") as the same. A reviewed
 * `exact` alias ("Seated Hamstring Curl" for Seated Leg Curl) chooses its built-in exercise, and the review shows what
 * the plan said; a `suggest` alias ("RDL", "Leg Raises") only puts its exercises first among the suggestions.
 */
import { ABBREVIATIONS, aliasesMatching, compactName, exactAliasTarget, expansionOf, normalizeExerciseName, wordsKey } from "../exercise-search";
import { EXERCISE_ALIASES } from "../exercise-aliases";

export { normalizeExerciseName };
export type LibraryExercise = { id: string; name: string; userId: string | null };
/**
 * `via`: the alias the plan's text was, when an exact alias chose the exercise.
 * CR-0023 (W-c15): `chips` are the one-tap choices of a name that could be more than one exercise: the targets of a
 * `suggest` alias in the alias's own order, or the exercises whose names hold every word of the plan's name ("Incline
 * Curl" is in "Incline Dumbbell Curl"), or what each side of an "A / B" row names. Empty when nothing is that close:
 * `suggestions` (ranked by likeness, for the picker) can then be far from the plan's words, and are never one-tap.
 * A name of one word ("Crunches", "Shrugs", "Curls") is an exercise of its own, or a whole family of them: the
 * exercises that merely have the word in their names ("Cable Crunch", "Reverse Crunch") are other exercises, so they
 * are never one-tap choices for it. Only a reviewed `suggest` alias ("Squat", "Lunge") offers any.
 */
export type Match = { kind: "exact"; exercise: LibraryExercise; via?: string } | { kind: "choose"; suggestions: LibraryExercise[]; chips: LibraryExercise[] };
/** CR-0023 (W4): how a plan's name stands against the library. Only `exact` and `alias` choose an exercise by themselves. */
export type MatchClass = "exact" | "alias" | "ambiguous" | "unrecognized";
export const matchClassOf = (m: Match): MatchClass => (m.kind === "exact" ? (m.via ? "alias" : "exact") : m.chips.length > 0 ? "ambiguous" : "unrecognized");
/** "Barbell or Goblet Squat", "Pull-Ups / Lat Pulldowns": the plan offers a choice, so nothing is chosen for the person. */
export const ALTERNATIVES = /\s(?:or|\/)\s/i;
export const MAX_CHIPS = 5;

const tokens = (name: string) => new Set(normalizeExerciseName(name).split(" ").flatMap((w) => (expansionOf(w) ?? w).split(" ")).filter(Boolean));

/** One letter added, dropped or changed, for words long enough that this is a misreading and not another word. */
function nearlySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * How alike two names are, from shared words, abbreviations expanded: 0 to 1. A word misread by one letter
 * ("Dumbbel") still counts, so the right exercise is suggested. For ranking suggestions only: never chosen by itself.
 */
export function similarity(a: string, b: string): number {
  const x = tokens(a), y = tokens(b);
  const shared = [...x].filter((t) => y.has(t) || [...y].some((u) => nearlySame(t, u))).length;
  return shared === 0 ? 0 : shared / new Set([...x, ...y]).size;
}

/** The one exercise a name is for certain: the library's own name for it (the person's own first), or a reviewed exact alias. */
function certain(name: string, library: LibraryExercise[]): Extract<Match, { kind: "exact" }> | null {
  const key = normalizeExerciseName(name);
  const sameWords = wordsKey(name);
  const exact = library.filter((e) => normalizeExerciseName(e.name) === key);
  if (!exact.length) exact.push(...library.filter((e) => wordsKey(e.name) === sameWords));
  // CR-0020: spaced differently is the same name ("Lat Pull Down", "Benchpress").
  if (!exact.length && key) exact.push(...library.filter((e) => compactName(e.name) === compactName(name)));
  if (exact.length) return { kind: "exact", exercise: exact.find((e) => e.userId !== null) ?? exact[0] };
  // CR-0020: a reviewed exact alias names one built-in exercise; ambiguous text (several aliases) never chooses.
  const alias = exactAliasTarget(name);
  const target = alias ? library.find((e) => e.userId === null && e.name === alias.target) : undefined;
  return alias && target ? { kind: "exact", exercise: target, via: alias.alias } : null;
}

/** CR-0023 (W-c15): the built-in exercises a `suggest` alias names, in the alias's own order (the likeliest first). */
function aliasTargets(name: string, library: LibraryExercise[]): LibraryExercise[] {
  const names = [...new Set(aliasesMatching(name).flatMap((a) => a.targets))];
  return names.flatMap((n) => library.filter((e) => e.userId === null && e.name === n).slice(0, 1));
}

/** The person's own exercise wins over a built-in one with the same name, as it's the one they've been using. */
export function matchExercise(name: string, library: LibraryExercise[], limit = 5): Match {
  const sure = certain(name, library);
  if (sure) return sure;
  const ranked = library.map((e) => ({ e, s: similarity(name, e.name) })).filter((r) => r.s > 0).sort((p, q) => q.s - p.s || p.e.name.localeCompare(q.e.name));
  // CR-0023 (W-c15): a suggest alias's exercises come first, in the alias's own order ("Squat": Back Squat first), then
  // the rest by likeness, then name.
  const aliased = aliasTargets(name, library);
  const rest = ranked.map((r) => r.e).filter((e) => !aliased.includes(e));
  // One-tap choices, only when the library is that close to the plan's words (see `Match`).
  let chips = aliased;
  if (!chips.length && ALTERNATIVES.test(name)) {
    // Each side of "A / B" on its own: the exercise it names for certain, or its own suggest alias. Never a likeness.
    chips = name.split(ALTERNATIVES).map((part) => part.replace(/\([^)]*\)/g, " ").trim()).filter(Boolean)
      .flatMap((part) => { const one = certain(part, library); return one ? [one.exercise] : aliasTargets(part, library); });
  }
  if (!chips.length) {
    const want = [...tokens(name)];
    // Two words or more: one word alone doesn't say which of the exercises that have it is meant (see `Match`).
    chips = want.length >= 2 ? ranked.filter((r) => { const have = tokens(r.e.name); return want.every((t) => have.has(t)); }).map((r) => r.e) : [];
  }
  chips = [...new Set(chips)].slice(0, MAX_CHIPS);
  return { kind: "choose", suggestions: [...new Set([...aliased, ...chips, ...rest])].slice(0, limit), chips };
}

/**
 * Image import (2026-11-10, round 2): the words exercise names are made of, beyond the library's own. Text recognition misreads
 * a line into words that aren't any of these ("SREB A BESS DOWN" for "Tricep Press Down" under a coloured heading,
 * "Lying Log Curls"); such a name isn't shown as if it were an exercise. Not a spelling check: a plan's own unusual
 * name typed in a document is never questioned, only text read from an image.
 */
const EXERCISE_WORDS = `
  ab abs abdominal abductor adductor alternating anchored arm arnold around assisted back band banded bar barbell bear
  behind bench bent biceps bicep bird block board body bodyweight box bridge bulgarian burpee butterfly cable calf
  carry chest chin clean climber close concentration cossack crossover crunch crusher curl cycle cycling dead deadlift
  deck decline deficit delt deltoid dip dog donkey double down drag dragon dumbbell elevated elliptical extension ez
  face farmer fire flag flat floor flutter fly flye foot forward french front full glute goblet good grip guillotine
  hack half hammer hamstring hand handle hanging heel high hip hold hollow hydrant hyper hyperextension incline inverted
  iso jack jefferson jerk jog jump kettlebell kick kickback knee kneeling landmine lat lateral leg lever low lunge lying
  machine march medicine military morning mountain narrow neck negative neutral nordic oblique one overhead overhand
  pallof paused pec pendlay pike pin pistol plank plate plyo power preacher press prone pull pullover pulldown pullup
  push pushdown pushup quad raise rack rear renegade reverse ring rope rotation row rower rowing run running russian
  safety scaption scapular seated shoulder shrug side single sissy sit skater skull sled smith snatch speed spider
  split sprint squat stability standing step stiff straight sumo superman supinated supine swing swiss tbar tempo
  thruster tibialis toe touch trap treadmill triceps tricep twist two underhand up upright vertical walk walking wall
  weighted wheel wide windmill wiper wood woodchop wrist yate zercher zottman
  and or with on to the of per each in over off from into at for
`.split(/\s+/).filter(Boolean);
const vocabularies = new WeakMap<LibraryExercise[], Set<string>>();
function vocabulary(library: LibraryExercise[]): Set<string> {
  let v = vocabularies.get(library);
  if (!v) {
    v = new Set([...EXERCISE_WORDS, ...Object.keys(ABBREVIATIONS), ...EXERCISE_ALIASES.map((a) => a.text), ...library.map((e) => e.name)].flatMap((n) => normalizeExerciseName(n).split(" ")).filter(Boolean));
    vocabularies.set(library, v);
  }
  return v;
}

/**
 * The words of a name read from an image that aren't words of exercise names, after allowing a one-letter misreading
 * of a longer word ("Dumbbel"). Words of one or two letters and numbers aren't judged. Empty means the name reads as
 * an exercise's; anything else is shown as unclear text for the person to check against their image.
 */
export function unclearWords(name: string, library: LibraryExercise[]): string[] {
  const v = vocabulary(library);
  const words = normalizeExerciseName(name).split(" ").filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  return words.filter((w) => !v.has(w) && !(w.length >= 5 && [...v].some((u) => nearlySame(w, u))));
}

/**
 * CR-0023: the words of a name that aren't words of exercise names as spelled, with no misreading allowed for (unlike
 * `unclearWords`, which lets "Dumbbel" pass). For telling a reading that got every word right from one that didn't.
 */
export function unknownWords(name: string, library: LibraryExercise[], minLetters = 3): string[] {
  const v = vocabulary(library);
  return normalizeExerciseName(name).split(" ").filter((w) => w.length >= minLetters && !/^\d+$/.test(w) && !v.has(w));
}

/** The recognizer's letter confusions in a printed name: one letter or pair read as another ("TRIGEP", "GURL"). */
const CONFUSIONS: [string, string][] = [["g", "c"], ["c", "g"], ["0", "o"], ["1", "l"], ["1", "i"], ["5", "s"], ["8", "b"], ["rn", "m"], ["vv", "w"], ["cl", "d"]];
const withCase = (from: string, to: string) => (from === from.toUpperCase() ? to.toUpperCase() : to);

/**
 * A name read from an image with its unclear words repaired, when exactly one known confusion of a word gives a word of
 * exercise names ("TRIGEP PRESS DOWN" is "TRICEP PRESS DOWN"); otherwise the name as read. Never auto-matched by the
 * review on the strength of a repair: the person still confirms it, with what was read shown beside it.
 */
export function repairOcrName(name: string, library: LibraryExercise[]): string {
  const v = vocabulary(library);
  const known = (w: string) => normalizeExerciseName(w).split(" ").every((x) => !x || v.has(x));
  return name.replace(/[A-Za-z0-9]{3,}/g, (word) => {
    if (known(word) || /^\d+$/.test(word)) return word;
    const candidates = new Set<string>();
    for (const [a, b] of CONFUSIONS) {
      const lower = word.toLowerCase();
      for (let i = lower.indexOf(a); i >= 0; i = lower.indexOf(a, i + 1)) {
        const one = word.slice(0, i) + withCase(word.slice(i, i + a.length), b) + word.slice(i + a.length);
        if (known(one)) candidates.add(one.toLowerCase());
      }
      const all = word.replace(new RegExp(a, "gi"), (m) => withCase(m, b));
      if (all !== word && known(all)) candidates.add(all.toLowerCase());
    }
    if (candidates.size !== 1) return word;
    const [fixed] = candidates;
    return word === word.toUpperCase() ? fixed.toUpperCase() : /^[A-Z]/.test(word) ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
  });
}
