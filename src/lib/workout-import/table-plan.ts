/**
 * CR-0023 (W1, U-c2): a plan read table by table (table-read.ts: the owner's PUSH | PULL | FULL BODY screenshot), as
 * the import's answer for an image: the text the parser reads, and what the reader isn't sure of as doubts keyed by
 * the text's line, exactly as a cross-read's are (cross-read.ts), so the review treats both the same way.
 *
 * The text and its doubts are the table reader's own (`renderPlanText`, `toReviewDoubts`): a cell it left empty is
 * marked in the text itself, so the review can't show a number for it whatever becomes of the doubts; a number kept
 * but read unsurely is to be confirmed; a time ("30s") is kept as written and is never repetitions. This adds what
 * belongs to the import's side of it:
 *
 * - A trailing bracket that only names equipment or a choice ("Bench Press (Dumbbell)") is part of the name, not a
 *   note: left out, "Bench Press" would be matched to the barbell one, silently.
 * - A name is in doubt (and then never chosen for the person) only for words of the name itself: an unsure word of the
 *   bracketed muscle note ("(Upper Calf)") isn't part of the name that is matched.
 * - A time read unsurely has no number to confirm: it is said beside the empty repetitions instead.
 * - Text inside a table that stands on no row is said, as a warning: it may be an exercise that wasn't read as one.
 *
 * Pure: nothing is read, invented or repaired here.
 */
import type { PlanDoubt } from "./cross-read";
import { renderPlanText, toReviewDoubts, type TableDay, type TableExercise, type TableReadResult, type TextDoubt } from "./table-read";

/** A bracket that says only what the exercise is done with, or gives a choice of that: it belongs to the name. */
const EQUIPMENT_WORD = /^(?:barbells?|bb|dumbbells?|db|kettlebells?|kb|machine|smith|cables?|rope|bands?|banded|ez|bar|trx|rings?|bodyweight|bw|weighted|plates?|landmine|or|and)$/i;
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
const namesEquipment = (note: string) => { const w = words(note); return w.length > 0 && w.every((x) => EQUIPMENT_WORD.test(x)) && w.some((x) => !/^(?:or|and|bar)$/.test(x)); };

export function tablePlan(result: TableReadResult): { text: string; doubts: PlanDoubt[] } {
  const days: TableDay[] = result.days.map((d) => ({
    ...d, exercises: d.exercises.map((e): TableExercise => (e.note && namesEquipment(e.note) ? { ...e, name: `${e.name} (${e.note})`, note: null } : e)),
  }));
  const rendered = renderPlanText({ ...result, days });
  const lines = rendered.text.split("\n");
  // Which exercise each line is: the rendering writes a day's line, then one line an exercise, days a blank line apart.
  const at = new Map<number, TableExercise>();
  let n = 0;
  for (const day of days) {
    if (n > 0) n++;
    n++;
    for (const exercise of day.exercises) at.set(n++, exercise);
  }
  // Should the rendering ever be laid out otherwise, no line is taken for an exercise it isn't: every doubt is then kept as it comes.
  const laidOut = n === lines.length && [...at].every(([i, e]) => lines[i].startsWith(e.name));
  const exerciseAt = (line: number) => (laidOut ? at.get(line) : undefined);

  /** Unsure words that are all in the bracketed note, and none in the name itself: the name stands. */
  const noteOnly = (f: TextDoubt): boolean => {
    const e = exerciseAt(f.line);
    if (!e || f.field !== "name" || f.kind !== "unclear" || f.seen.length === 0) return false;
    const name = words(e.name), bracketed = /[()]/.test(e.name);
    // A word with a bracket on it is the note's (unless the name has a bracket of its own); any other counts when the name has it.
    return !f.seen.some((word) => (bracketed || !/[()]/.test(word)) && words(word).some((w) => name.includes(w)));
  };
  const doubts: PlanDoubt[] = toReviewDoubts(rendered.doubts.filter((f) => !noteOnly(f))).map((d): PlanDoubt => {
    const e = exerciseAt(d.line);
    // A time read unsurely: there is no number to confirm, and the repetitions are empty anyway. It is said, not hidden.
    if (d.field === "reps" && d.state === "confirm" && e && e.reps === null) return { ...d, state: "empty", reason: `a time, not repetitions; ${d.reason}` };
    return d;
  });
  for (const day of days) {
    const loose = day.unassigned.map((u) => u.replace(/\s+/g, " ").trim()).filter((u) => /[A-Za-z]{3}/.test(u));
    if (loose.length) doubts.push({ line: -1, field: "note", state: "confirm", reason: `Some text in the table “${day.name || "with no heading"}” wasn't placed on a row: ${loose.slice(0, 5).map((u) => `“${u.slice(0, 80)}”`).join(", ")}. Check that no exercise is missing from that day.` });
  }
  return { text: rendered.text, doubts };
}
