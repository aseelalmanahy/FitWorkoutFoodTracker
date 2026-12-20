/**
 * CR-0023 (W5, U-c3, U-c5, U-c9, U-c11): what the import review works out from its days and rows before it draws
 * anything. ONE list of blockers decides whether the plan can be saved, what the status line and the bar say, each
 * day's "to check" mark and where "Next" goes, so the screen can never say "everything is filled in" while Save is
 * held back. Also here, so they are tested: which day is shown, what "More" holds and when it opens by itself, the
 * compact "3 × 8–12" a row is summed up as, the list every day is shown as before saving, and the body that is saved.
 * Pure: no React, no DOM. Nothing here fills in a value: what is missing is said as missing ("?").
 */
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/lib/labels";
import type { LibraryExercise } from "./match";
import { SKIP, statusOf, toConfirm, type Row } from "./review-row";
import { poundsToKg, type EQUIPMENT, type ImportSave, type MUSCLE_GROUPS } from "./save-schema";

/** A library exercise as the review holds it (the exercise picker's own shape). */
export type PickableExercise = LibraryExercise & { primaryMuscle: string; equipment: string };
/** A day of the review, as far as these rules need it. `weekday` is "" when the day isn't on the schedule, else "0" to "6". */
export interface ReviewDay { key: string; name: string; weekday?: string; notes?: string; rows: Row[]; doubt?: { name?: string; boundary?: string } }

export const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const int = (v: string, min: number, max: number) => (/^\d+$/.test(v.trim()) && Number(v) >= min && Number(v) <= max ? Number(v) : null);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * CR-0022 (review F3): a new exercise named like one the person can already see, with another muscle or equipment.
 * Saving would otherwise refuse (or, before, quietly use the existing one), so it's said here first. The person's own
 * exercise is the one the save would use, as on the server.
 */
export function nameTaken(r: Pick<Row, "choice" | "name" | "newMuscle" | "newEquipment">, library: readonly PickableExercise[] | null): PickableExercise | null {
  if (r.choice !== "new" || !library || !r.newMuscle || !r.newEquipment) return null;
  const name = r.name.trim().toLowerCase();
  if (!name) return null;
  const same = library.filter((x) => x.name.toLowerCase() === name).sort((a, b) => Number(b.userId !== null) - Number(a.userId !== null))[0];
  return same && (same.primaryMuscle !== r.newMuscle || same.equipment !== r.newEquipment) ? same : null;
}

/** The longest note a save accepts (save-schema.ts). Text from a file can be longer than the box lets anyone type. */
const NOTE_MAX = 1000;
/** A weight as the review accepts one, so an unreadable one is never shown as a number of kilograms. */
export const isWeightText = (s: string) => /^\d{1,4}([.,]\d{1,2})?$/.test(s.trim());

/** One thing a row still needs, and whether the control that answers it is inside the row's "More". */
export interface RowProblem { text: string; inMore: boolean }

/**
 * What a row needs before it can be saved (moved here from plan-import.tsx, the rules unchanged). A skipped row is
 * left out of what's saved, so it needs nothing, except to say where its day starts when the image left that open.
 */
export function rowProblems(r: Row, library: readonly PickableExercise[] | null = null): RowProblem[] {
  const p: RowProblem[] = [];
  const add = (text: string, inMore = false) => p.push({ text, inMore });
  // CR-0023 (W-c6): the image has room for a heading above this row and none was read. Where a day starts concerns the
  // rows after it too, so it is asked even of a row that is left out. Both answers are on the row itself, not in "More".
  if (r.doubt?.boundary) add("say whether a new day starts here");
  if (r.choice === SKIP) return p; // left out: nothing of it is saved
  if (!r.choice) add("choose an exercise, or skip it");
  if (r.choice === "new" && !r.name.trim()) add("the new exercise's name");
  if (r.choice === "new" && (!r.newMuscle || !r.newEquipment)) add("choose its muscle and equipment");
  const taken = nameTaken(r, library);
  if (taken) add(`“${taken.name}” is already ${taken.userId ? "one of your exercises" : "in the library"} as ${MUSCLE_LABELS[taken.primaryMuscle]} · ${EQUIPMENT_LABELS[taken.equipment]}: choose it, or give the new one another name`);
  if (int(r.sets, 1, 20) === null) add("sets (1 to 20)");
  const lo = int(r.repsMin, 1, 100), hi = int(r.repsMax, 1, 100);
  if (lo === null || hi === null) add("reps (1 to 100)");
  else if (hi < lo) add("max reps below min");
  if (r.weight.trim() && !(/^\d{1,4}([.,]\d{1,2})?$/.test(r.weight.trim()) && (r.unit === "kg" ? Number(r.weight.replace(",", ".")) : poundsToKg(Number(r.weight.replace(",", ".")))) <= 1000)) add("a weight up to 1000 kg", true);
  if (r.rest.trim() && int(r.rest, 0, 1800) === null) add("rest in seconds, up to 1800", true);
  if (r.notes.trim().length > NOTE_MAX) add(`shorter notes (${r.notes.trim().length} characters; up to ${NOTE_MAX})`, true);
  // CR-0023 (W-c7): a number the reading of the image wasn't sure of is kept, but it isn't the person's until they
  // confirm it (one tap) or type over it. A value the readings disagreed on is empty, so the rules above ask for it.
  const unsure = toConfirm(r);
  if (unsure.length) add(`confirm the ${unsure.map((c) => c.field).join(" and ")} read from the image`, unsure.some((c) => c.field === "weight" || c.field === "rest"));
  return p;
}
/** The same, as the words the row shows after "Needs:". */
export const problemsOf = (r: Row, library: readonly PickableExercise[] | null = null): string[] => rowProblems(r, library).map((x) => x.text);

// ─── "More": weight, unit, rest, notes, remove, move, "Start a new day here" ───────────────────────────────────────

/** What "More" holds of a row's own values, in a few words, so nothing in a closed "More" is saved unseen. Empty when it holds none. */
export function extrasOf(r: Pick<Row, "weight" | "unit" | "rest" | "notes">): string[] {
  const note = r.notes.replace(/\s+/g, " ").trim();
  return [
    // A weight in pounds is saved in kilograms: both are said, as the open row says them.
    ...(r.weight.trim() ? [`${r.weight.trim()} ${r.unit}${r.unit === "lb" && isWeightText(r.weight) ? ` (saved as ${poundsToKg(Number(r.weight.replace(",", ".")))} kg)` : ""}`] : []),
    ...(r.rest.trim() ? [`rest ${r.rest.trim()} s`] : []),
    ...(note ? [`note: ${note.length > 60 ? `${note.slice(0, 59)}…` : note}`] : []),
  ];
}
/**
 * "More" starts open only for a row added by hand (nothing read: it is all to type). CR-0023 (owner W-2, final): a row
 * read from a plan starts closed whatever was read into weight, rest or notes; the closed row says what they hold.
 */
export const moreOpenByDefault = (r: Pick<Row, "source" | "weight" | "unit" | "rest" | "notes">): boolean => r.source === "";
/** A problem whose answer is inside "More" (a weight, a rest, a doubt about either) keeps it open. */
export const moreForcedOpen = (r: Row, library: readonly PickableExercise[] | null = null): boolean =>
  Boolean(r.doubt?.weight || r.doubt?.rest) || rowProblems(r, library).some((x) => x.inMore);
/** Whether a row's "More" is open: forced by a problem inside it, else as the person left it, else its default. */
export const moreOpen = (r: Row, stored: boolean | undefined, library: readonly PickableExercise[] | null = null): boolean =>
  moreForcedOpen(r, library) || (stored ?? moreOpenByDefault(r));

// ─── The blockers: one list for `ready`, the status line, the day marks and the bar ────────────────────────────────

export type BlockerKind = "program" | "days" | "day" | "row";
export interface Blocker {
  /** Where it is, as the review marks the place: "program", "days", "day:<key>" or "row:<key>". */
  id: string;
  kind: BlockerKind;
  dayKey: string | null;
  rowKey: string | null;
  /** What it needs, in the review's own words. */
  needs: string[];
}

/** A day that will be saved: one with an exercise that isn't skipped. */
const isKept = (d: ReviewDay) => d.rows.some((r) => r.choice !== SKIP);
/** What's saved: skipped exercises left out, and a day with nothing left in it left out too. */
export const keptDays = <D extends ReviewDay>(days: readonly D[]): D[] => days.map((d) => ({ ...d, rows: d.rows.filter((r) => r.choice !== SKIP) })).filter((d) => d.rows.length > 0);

/**
 * Everything that holds Save back, in the order the review shows it: the program's name; having a day to save at
 * all; then each day (its name and, from an image, its heading: only for a day that will be saved) and each of its
 * rows. The plan can be saved exactly when this list is empty.
 */
export function blockersOf(program: string, days: readonly ReviewDay[], library: readonly PickableExercise[] | null = null): Blocker[] {
  const out: Blocker[] = [];
  if (!days.some(isKept)) out.push({ id: "days", kind: "days", dayKey: null, rowKey: null, needs: [days.length === 0 ? "a day with an exercise" : "an exercise that isn't skipped"] });
  for (const d of days) {
    // CR-0023 (W-c6): a day whose heading only one reading found is confirmed (or renamed, or removed) before saving.
    const needs = isKept(d) ? [...(d.name.trim() ? [] : ["a name for this day"]), ...(d.doubt?.boundary ? ["confirm that this day starts here"] : []), ...((d.notes ?? "").trim().length > NOTE_MAX ? [`shorter notes for this day (${(d.notes ?? "").trim().length} characters; up to ${NOTE_MAX})`] : [])] : [];
    if (needs.length) out.push({ id: `day:${d.key}`, kind: "day", dayKey: d.key, rowKey: null, needs });
    for (const r of d.rows) {
      const p = problemsOf(r, library);
      if (p.length) out.push({ id: `row:${r.key}`, kind: "row", dayKey: d.key, rowKey: r.key, needs: p });
    }
  }
  // CR-0023 (owner W-2, final): the program's name is asked for last, beside Save, so the first day's exercises are the
  // first thing on a phone.
  if (!program.trim()) out.push({ id: "program", kind: "program", dayKey: null, rowKey: null, needs: ["a name for the program"] });
  return out;
}

/** How many things each day needs from the person (its heading and its rows): the number beside the day's tab. */
export function needsByDay(blockers: readonly Blocker[]): Map<string, number> {
  const by = new Map<string, number>();
  for (const b of blockers) if (b.dayKey) by.set(b.dayKey, (by.get(b.dayKey) ?? 0) + 1);
  return by;
}

/** Every place a blocker can be, in the page's order: the program's name, the days as a whole, then each day's heading and rows. */
// CR-0023 (owner W-2, final): the program's name is the last stop, beside Save.
export const stopsOf = (days: readonly ReviewDay[]): string[] => ["days", ...days.flatMap((d) => [`day:${d.key}`, ...d.rows.map((r) => `row:${r.key}`)]), "program"];

/**
 * Where "Next" goes: the first thing to check after the place last gone to, in the page's order, and round to the
 * first again after the last. A place that no longer needs anything (it was answered, or removed) is passed over; when
 * the last place gone to is the only one left, it is gone to again. Null when nothing is left.
 */
export function nextBlocker(blockers: readonly Blocker[], days: readonly ReviewDay[], last: string | null): Blocker | null {
  if (blockers.length === 0) return null;
  const order = stopsOf(days);
  const at = last === null ? -1 : order.indexOf(last);
  return blockers.find((b) => order.indexOf(b.id) > at) ?? blockers[0];
}

/** What the bar says beside its button. */
export const barLabel = (blockers: readonly Blocker[]): string => (blockers.length ? `${plural(blockers.length, "thing")} to check` : "Everything is filled in");

/** The status line above Save: what is still to check, by kind, or that everything is filled in. Never the latter with a blocker left. */
export function statusLine(blockers: readonly Blocker[]): string {
  if (blockers.length === 0) return "Everything is filled in. Check it, then save.";
  const n = (k: BlockerKind) => blockers.filter((b) => b.kind === k).length;
  const days = blockers.find((b) => b.kind === "days");
  const parts = [
    ...(n("program") ? ["the program's name"] : []),
    ...(days ? days.needs : []),
    ...(n("day") ? [plural(n("day"), "day's heading", "days' headings")] : []),
    ...(n("row") ? [plural(n("row"), "exercise")] : []),
  ];
  return `${plural(blockers.length, "thing")} to check before saving: ${parts.join(", ")}.`;
}

// ─── Which day is shown ─────────────────────────────────────────────────────────────────────────────────────────────

/** What the review remembers of the day last selected: its key, and where it stood. */
export interface DaySelection { key: string | null; index: number }
/**
 * U-c9: the day shown is derived, never trusted as stored: the selected one while it exists; when it has gone (removed,
 * another file, another sheet), the day now standing where it stood, else the last one. Null only with no days.
 */
export function selectedDay<D extends { key: string }>(days: readonly D[], sel: DaySelection): D | null {
  return days.find((d) => d.key === sel.key) ?? days[Math.max(0, Math.min(sel.index, days.length - 1))] ?? null;
}

// ─── The compact words for a row ────────────────────────────────────────────────────────────────────────────────────

/** "3 × 8–12", "3 × 10", "3 × ?": a row's sets and repetitions as they stand, "?" for one that is still empty. Never a guess. */
export function setsReps(r: Pick<Row, "sets" | "repsMin" | "repsMax">): string {
  const v = (s: string) => s.trim() || "?";
  const lo = v(r.repsMin), hi = v(r.repsMax);
  return `${v(r.sets)} × ${lo === hi ? lo : `${lo}–${hi}`}`;
}

/** The chosen exercise's name as the review says it: the library's name, or the new one's with "(new)". "" when nothing is chosen, or it is skipped. */
export function chosenName(r: Pick<Row, "choice" | "name">, library: readonly LibraryExercise[] | null): string {
  if (!r.choice || r.choice === SKIP) return "";
  return r.choice === "new" ? `${titleCase(r.name.trim()) || "A new exercise"} (new)` : library?.find((x) => x.id === r.choice)?.name ?? "";
}
/** The plan's own words for a row, quoted; an unclear line has none that can be relied on. */
export const planSaid = (r: Pick<Row, "unclear" | "name">): string => (r.unclear ? "an unclear line" : `“${r.name}”`);

/** One exercise in the list every day is shown as before saving. */
export interface ReviewLine {
  key: string;
  /** `ready`: saved as shown. `check`: it still needs the person, so it can't be saved yet. `skipped`: left out. */
  state: "ready" | "check" | "skipped";
  /** The exercise that would be saved. With none chosen: the plan's own words, in quotes so they aren't taken for a choice. Skipped: the plan's words. */
  name: string;
  /** Sets × reps as they stand. Empty for a skipped row. */
  amount: string;
  /** Weight, rest and notes, when the row has them. */
  extras: string[];
  /** The plan's words, when what would be saved is another name (the person chose it, or a reviewed other name matched). */
  planSaid: string | null;
}
/** A day as the "Before you save" card lists it: every row once, in order, with what would be saved of it. */
export function reviewLines(d: ReviewDay, library: readonly PickableExercise[] | null): ReviewLine[] {
  return d.rows.map((r): ReviewLine => {
    const st = statusOf(r);
    const fromPlan = r.source !== "";
    const said = r.unclear ? "an unclear line" : r.name.trim();
    if (st === "skipped") return { key: r.key, state: "skipped", name: said || "An exercise added by you", amount: "", extras: [], planSaid: null };
    const name = chosenName(r, library);
    return {
      key: r.key, state: problemsOf(r, library).length ? "check" : "ready",
      name: name || (fromPlan && said ? planSaid(r) : "No exercise chosen"), amount: setsReps(r), extras: extrasOf(r),
      planSaid: fromPlan && name && (st === "chosen" || Boolean(r.matchedVia)) ? planSaid(r) : null,
    };
  });
}

// ─── What is saved ──────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The body of POST /api/workouts/import for a review that has no blocker left (moved here from plan-import.tsx, word
 * for word, so it can be tested: the same choices give the same body as before). Skipped exercises and emptied days
 * are left out; a weight in pounds is converted only because the plan (or the person) said pounds; nothing is filled in.
 */
export function saveBody(program: string, schedule: boolean, days: readonly ReviewDay[]): ImportSave {
  return {
    programName: program.trim(),
    schedule,
    // CR-0020 (owner-approved): nothing from a file in it, so it's the person's own program, not "Imported".
    source: days.flatMap((d) => d.rows).some((r) => r.source !== "") ? "file" : "hand",
    days: keptDays(days).map((d) => ({
      name: d.name.trim(), weekday: !d.weekday ? null : Number(d.weekday), notes: (d.notes ?? "").trim() || null,
      exercises: d.rows.map((r) => {
        const w = r.weight.trim() ? Number(r.weight.replace(",", ".")) : null;
        return {
          ...(r.choice === "new" ? { newExercise: { name: r.name.trim().slice(0, 80), primaryMuscle: r.newMuscle as (typeof MUSCLE_GROUPS)[number], equipment: r.newEquipment as (typeof EQUIPMENT)[number] } } : { exerciseId: r.choice }),
          targetSets: Number(r.sets), targetRepsMin: Number(r.repsMin), targetRepsMax: Number(r.repsMax),
          targetWeightKg: w === null ? null : r.unit === "kg" ? w : poundsToKg(w),
          restSeconds: r.rest.trim() ? Number(r.rest) : null, notes: r.notes.trim().slice(0, 1000) || null,
        };
      }),
    })),
  };
}
