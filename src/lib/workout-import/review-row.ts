/**
 * One exercise of an import's review, as the review screen holds it (moved here from plan-import.tsx, unchanged, so
 * it can be tested on its own: 2026-11-10, round 2). Pure, apart from the counter that keys rows.
 */
import { matchClassOf, matchExercise, MAX_CHIPS, repairOcrName, unclearWords, type LibraryExercise, type Match, type MatchClass } from "./match";
import type { DraftExercise, ExerciseDoubt, FieldDoubt } from "./parse";

/** CR-0023: the values of a row the reading of an image can doubt, each on its own. */
export const DOUBT_FIELDS = ["sets", "reps", "weight", "rest"] as const;
export type DoubtField = (typeof DOUBT_FIELDS)[number];
export type RowDoubt = ExerciseDoubt;

export type Row = {
  key: string; source: string; name: string; matched: string | null; matchedId: string | null; suggestions: LibraryExercise[]; choice: string;
  /** CR-0020: the alias the plan's text was, when a reviewed exact alias matched it ("Rope Pushdown" for Triceps Pushdown). */
  matchedVia?: string | null;
  newMuscle: string; newEquipment: string; sets: string; repsMin: string; repsMax: string; weight: string; unit: "kg" | "lb"; rest: string; notes: string;
  /** Read from an image into words that aren't an exercise's (2026-11-10, round 2): shown as unclear text, never as a name. */
  unclear: boolean;
  /** The name as read from an image, when a known misreading was repaired ("TRIGEP" for "TRICEP"); shown beside it. */
  readAs: string | null;
  /**
   * CR-0023 (W4): how the plan's name stands against the library, before the person acts. `exact`: the library's own
   * name for it; `alias`: a reviewed other name for one exercise; `ambiguous`: it could be more than one exercise, and
   * `chips` are the one-tap choices; `unrecognized`: nothing is close enough to offer in one tap. Only `exact` and
   * `alias` choose for the person.
   */
  matchClass: MatchClass;
  /** CR-0023 (W-c15): the one-tap choices of an ambiguous name, in the alias's own order. Empty for every other class. */
  chips: LibraryExercise[];
  /**
   * CR-0023 (W-c6, W-c7, U-c2): what the reading of an image isn't sure of in this row. A value with an `empty` doubt
   * is "" here, so the usual rules ask for it; one with a `confirm` doubt keeps what was read, and the row can't be
   * saved until the person confirms or edits it. A `name` or `otherReading` doubt leaves the exercise unchosen. A
   * `boundary` doubt asks whether a new day starts at this row. No status of its own: the row's problems say what it needs.
   */
  doubt?: RowDoubt;
};
/** The choice that leaves an exercise out of what's saved (IM-02): the plan names something the person won't do or track. */
export const SKIP = "skip";

/**
 * IM-02: where each exercise stands. Matched: the plan's name is a library exercise's, and it's still the choice.
 * Chosen: the person picked it (it shows what the plan said beside it). Needs confirmation: nothing chosen yet.
 */
export type RowStatus = "matched" | "chosen" | "skipped" | "needs" | "unclear";
export const statusOf = (r: Row): RowStatus => (r.choice === SKIP ? "skipped" : !r.choice ? (r.unclear ? "unclear" : "needs") : r.matchedId && r.choice === r.matchedId ? "matched" : "chosen");
export const STATUS_LABEL: Record<RowStatus, string> = { matched: "Matched", chosen: "Chosen by you", skipped: "Skipped by you", needs: "Needs confirmation", unclear: "Unclear text" };
let seq = 0;
/** A key for a row or a day of the review, unique within the page. */
export const key = () => `k${++seq}`;
const s = (v: number | null) => (v === null ? "" : String(v));

/**
 * A row for the review, matched against the library; nothing missing is filled in. From an image, a name with words
 * that aren't an exercise's is unclear: what was read stays visible as such, but it isn't offered as the exercise's
 * name, so a new exercise from it gets the name the person types.
 */
export function toRow(e: Pick<DraftExercise, "name" | "source" | "sets" | "repsMin" | "repsMax" | "weight" | "restSeconds" | "notes" | "group"> & Pick<Partial<DraftExercise>, "doubt">, library: LibraryExercise[], fromImage = false, defaultUnit: "kg" | "lb" = "kg"): Row {
  const repaired = fromImage ? repairOcrName(e.name, library) : e.name;
  const readAs = repaired !== e.name ? e.name : null;
  // CR-0023: doubts only ever come with text read from an image.
  const doubt = fromImage && e.doubt && Object.keys(e.doubt).length ? e.doubt : undefined;
  let m = matchExercise(repaired, library);
  /** Offered first, never chosen: the exercise the name is, then what else the name could be. */
  const offer = (first: LibraryExercise[], from: Match): Match => {
    const rest = from.kind === "choose" ? from.suggestions : [from.exercise];
    const chips = [...new Set([...first, ...(from.kind === "choose" ? from.chips : [])])].slice(0, MAX_CHIPS);
    return { kind: "choose", suggestions: [...new Set([...chips, ...rest])].slice(0, 5), chips };
  };
  // A repaired name is never matched on its own strength: the library's exercise is suggested first, for the person.
  if (readAs && m.kind === "exact") {
    const first = m.exercise;
    m = offer([first], matchExercise(repaired, library.filter((x) => x.id !== first.id)));
  }
  // CR-0023 (W-c4, W-c6): a line two readings named differently, or that only another reading has, is never chosen
  // for the person either. What each reading's name is for certain is offered in one tap, this reading's first.
  if (doubt?.name || doubt?.otherReading) {
    const other = doubt.name?.other ? matchExercise(repairOcrName(doubt.name.other, library), library) : null;
    const sure = [m, other].flatMap((x) => (x && x.kind === "exact" ? [x.exercise] : []));
    if (m.kind === "exact" || sure.length) m = offer(sure, m.kind === "exact" ? matchExercise(repaired, library.filter((x) => !sure.includes(x))) : m);
  }
  const unclear = fromImage && m.kind !== "exact" && unclearWords(repaired, library).length > 0;
  // Unclear text offers nothing by likeness (U-c6): only what another reading of the same line named for certain.
  const chips = m.kind === "choose" ? (unclear && !doubt?.name?.other ? [] : m.chips) : [];
  const empty = (f: DoubtField) => doubt?.[f]?.state === "empty";
  return {
    key: key(), source: e.source, name: unclear ? "" : repaired, unclear, readAs: unclear ? null : readAs, matched: m.kind === "exact" ? m.exercise.name : null, matchedId: m.kind === "exact" ? m.exercise.id : null, matchedVia: m.kind === "exact" ? m.via ?? null : null,
    suggestions: m.kind === "choose" ? m.suggestions : [], choice: m.kind === "exact" ? m.exercise.id : "",
    matchClass: m.kind === "exact" ? matchClassOf(m) : chips.length ? "ambiguous" : "unrecognized", chips,
    // A doubted value is never shown as read: whatever the text gave, the field stays empty for the person (U-c2).
    newMuscle: "", newEquipment: "", sets: empty("sets") ? "" : s(e.sets), repsMin: empty("reps") ? "" : s(e.repsMin), repsMax: empty("reps") ? "" : s(e.repsMax),
    weight: e.weight && !empty("weight") ? String(e.weight.value) : "", unit: e.weight?.unit ?? defaultUnit, rest: empty("rest") ? "" : s(e.restSeconds),
    notes: [...(e.group ? [`Superset ${e.group}`] : []), ...e.notes].join("; "),
    ...(doubt ? { doubt } : {}),
  };
}

/** CR-0023: the values of a row that were read but must be confirmed before saving, with why. */
export const toConfirm = (r: Pick<Row, "doubt">): { field: DoubtField; reason: string }[] =>
  DOUBT_FIELDS.flatMap((field) => { const d: FieldDoubt | undefined = r.doubt?.[field]; return d?.state === "confirm" ? [{ field, reason: d.reason }] : []; });

/** CR-0023: the row's doubts without the given values' (the person typed them, or confirmed what was read). Undefined when none is left. */
export function withoutDoubt(doubt: RowDoubt | undefined, fields: readonly DoubtField[]): RowDoubt | undefined {
  if (!doubt) return undefined;
  const rest: RowDoubt = { ...doubt };
  for (const f of fields) delete rest[f];
  return Object.keys(rest).length ? rest : undefined;
}
/**
 * CR-0023 (W-c6): the row without its "a day may start here" doubt: the person said it is the same day, or started a
 * new day at it. Undefined when no doubt is left.
 */
export function withoutBoundary(doubt: RowDoubt | undefined): RowDoubt | undefined {
  if (!doubt) return undefined;
  const rest: RowDoubt = { ...doubt };
  delete rest.boundary;
  return Object.keys(rest).length ? rest : undefined;
}
/** CR-0023: one tap on "Confirm": every value that was read and kept is the person's now; values left empty still need typing. */
export const confirmed = (r: Pick<Row, "doubt">): { doubt: RowDoubt | undefined } => ({ doubt: withoutDoubt(r.doubt, toConfirm(r).map((c) => c.field)) });
