"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, newIdempotencyKey, SAVE_TIMEOUT_MS, saveFailureMessage } from "@/lib/client/api";
import { extractPlan, type ImageRead } from "@/lib/client/plan-extract";
import { takePendingPlanFile } from "@/lib/client/pending-plan-file";
import { PlanFileError } from "@/lib/workout-import/documents";
import { matchExercise, type LibraryExercise } from "@/lib/workout-import/match";
import type { Draft, DraftDay } from "@/lib/workout-import/parse";
import { confirmed, key, SKIP, STATUS_LABEL, statusOf, toConfirm, toRow, withoutBoundary, withoutDoubt, type DoubtField, type Row } from "@/lib/workout-import/review-row";
import {
  barLabel, blockersOf, chosenName, extrasOf, isWeightText, keptDays, moreForcedOpen, moreOpen, moreOpenByDefault, needsByDay, nextBlocker, planSaid, problemsOf, reviewLines, saveBody,
  selectedDay, statusLine, titleCase as title, type DaySelection,
} from "@/lib/workout-import/review-state";
import { EQUIPMENT, MUSCLE_GROUPS, poundsToKg, SAVE_LIMITS, type ImportSave } from "@/lib/workout-import/save-schema";
import { Button, Card, ErrorText, Field, Input, Select, Textarea, cx } from "@/components/ui";
import { ExercisePicker, type ExerciseOption } from "./exercise-picker";

// CR-0023 (stage 2): the rule lives in review-state.ts with the review's other rules; its name is kept here.
export { nameTaken } from "@/lib/workout-import/review-state";

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const PLAN_FILE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.csv,.tsv,.txt,.docx,.xlsx,application/pdf,image/png,image/jpeg,image/webp,text/csv,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** "Barbell or Goblet Squat", "Lat Pulldown or Pull-ups": the plan offers a choice. */
const offersChoice = (name: string) => /\s(?:or|\/)\s/i.test(name);
/**
 * CR-0023 (W-c6): `doubt` is what the readings of an image leave open about the day itself. `name`: two readings
 * named it differently, so its name is empty until the person types it. `boundary`: only one reading found its
 * heading, so the person confirms the day starts there (or removes or renames it) before saving.
 */
type Day = { key: string; name: string; weekday: string; notes: string; rows: Row[]; doubt?: DraftDay["doubt"] };
/** CR-0023: how a doubted value is called in the review's own words. */
const DOUBT_LABEL: Record<DoubtField, string> = { sets: "Sets", reps: "Reps", weight: "Weight", rest: "Rest" };
/**
 * CR-0023 (U-c11): buttons whose words may be long (an exercise's name, a one-tap choice) wrap instead of running off
 * a phone's screen. The shared Button is one line by design (ui.tsx: `whitespace-nowrap`, a fixed height), and a class
 * can't undo that, so these two are spelled out here.
 */
const NAME_BUTTON = "flex min-h-11 min-w-0 flex-1 items-center rounded-xl bg-surface-2 px-4 py-2 text-left text-[15px] font-medium text-fg transition select-none hover:bg-line disabled:pointer-events-none disabled:opacity-50 [overflow-wrap:anywhere]";
const CHIP = "min-h-11 rounded-full px-3.5 py-1.5 text-left text-sm font-medium transition select-none [overflow-wrap:anywhere]";
const CHIP_CHOICE = cx(CHIP, "bg-accent-soft text-accent-ink hover:brightness-95");
const CHIP_QUIET = cx(CHIP, "bg-surface-2 text-fg hover:bg-line");
const WRAP_BUTTON = "inline-flex min-h-11 items-center justify-center rounded-xl bg-surface-2 px-4 py-2 text-center text-[15px] font-medium text-fg transition select-none hover:bg-line disabled:pointer-events-none disabled:opacity-50 [overflow-wrap:anywhere]";
/** A number box of the "Sets · Reps" line. Input is always `w-full h-11` (ui.tsx), so its width is its wrapper's. */
const NUMBER_BOX = "block w-[3.75rem] shrink-0";

/**
 * Image import (2026-11-10): a line worth showing the person, rather than a fragment of text recognition's noise
 * ("ITNESS", "Gy swvconsister | d= ..."): a word of 3 or more letters, and mostly letters, digits and spaces.
 */
export function readableLine(line: string): boolean {
  const visible = line.replace(/\s+/g, "");
  return /[A-Za-z]{3,}/.test(line) && visible.length > 0 && (visible.match(/[A-Za-z0-9]/g) ?? []).length / visible.length >= 0.75;
}

/**
 * CR-0018 P5: a line not read as an exercise that is exactly a library exercise's name ("Seated Leg Curl", with its
 * sets missing). It's shown as something to correct, and added only when the person asks. Anything else that wasn't
 * read (a logo's letters, a caption, a fragment) is kept out of the way, under technical details, and never offered
 * as an exercise.
 */
export function namesAnExercise(line: string, library: LibraryExercise[]): boolean {
  const name = line.replace(/^[^A-Za-z]+/, "").trim();
  return readableLine(name) && name.length <= 80 && matchExercise(name, library).kind === "exact";
}

/** CR-0018: a time the plan gives instead of repetitions ("3 x 30 sec" for a plank), as the parser keeps it in the notes. */
export function timedAs(notes: string): string | null {
  const m = /Reps as written: ([^;]*\b(?:s|secs?|seconds?|mins?|minutes?)\b[^;]*)/i.exec(notes);
  return m ? m[1].trim() : null;
}

/** What the save limits leave out, said plainly instead of cut silently (audit D9, 2026-11-10). */
export function limitNotes(draft: Draft): string[] {
  const notes: string[] = [];
  if (draft.days.length > SAVE_LIMITS.maxDays) notes.push(`The plan has ${draft.days.length} days; only the first ${SAVE_LIMITS.maxDays} can be imported.`);
  for (const d of draft.days.slice(0, SAVE_LIMITS.maxDays)) {
    if (d.exercises.length > SAVE_LIMITS.maxExercisesPerDay) notes.push(`"${d.name}" has ${d.exercises.length} exercises; only the first ${SAVE_LIMITS.maxExercisesPerDay} can be imported.`);
  }
  return notes;
}

function toDays(draft: Draft, library: LibraryExercise[], fromImage = false, unit: "kg" | "lb" = "kg"): Day[] {
  return draft.days.slice(0, SAVE_LIMITS.maxDays).map((d) => ({
    key: key(), name: d.name, weekday: d.weekday === null ? "" : String(d.weekday), notes: d.notes.join("\n"),
    // CR-0023: each exercise carries what the reading doubts of it (toRow puts it on the row); so does the day.
    rows: d.exercises.slice(0, SAVE_LIMITS.maxExercisesPerDay).map((e) => toRow(e, library, fromImage, unit)),
    ...(fromImage && d.doubt ? { doubt: d.doubt } : {}),
  }));
}

/**
 * CR-0020: `mode="hand"` opens the same review editor with no file, to build a program day by day (from the New program
 * start screen). It saves through the same path, as the person's own program, and schedules nothing unless ticked.
 *
 * CR-0023 (W5, owner decision W-2): the review is compact days, one at a time on a phone. A row is what the plan said,
 * the exercise's name, and "Sets · Reps" on one line; everything optional is behind "More"; what is uncertain is asked
 * where it is, in one tap where one tap can answer it; the only Save is in "Before you save", under a list of every day.
 * What can and can't be saved is one list (review-state.ts), which the status line, the day marks and the bar all read.
 */
// A weight typed without a unit is in the person's own units (Profile), as everywhere else in the app.
export function PlanImport({ mode = "file", units = "METRIC" }: { mode?: "file" | "hand"; units?: "METRIC" | "IMPERIAL" } = {}) {
  const unit: "kg" | "lb" = units === "IMPERIAL" ? "lb" : "kg";
  const [library, setLibrary] = useState<ExerciseOption[] | null>(null);
  // Entering the plan by hand: from the start screen, or after a file that couldn't be read.
  const [manual, setManual] = useState(mode === "hand");
  // CR-0020: the row whose exercise is being chosen, in the shared picker.
  const [picking, setPicking] = useState<{ day: string; row: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fromImage, setFromImage] = useState(false);
  // CR-0023: the file the review was read from, named once the chooser has folded away.
  const [fileName, setFileName] = useState<string | null>(null);
  // CR-0023 (U-c1): a title really read from an image that may be offered as the program's name. Never filled in.
  const [suggestion, setSuggestion] = useState<string | null>(null);
  // Audit D17: a workbook with exercises on several sheets. All of them are read; one can be imported instead.
  const [sheets, setSheets] = useState<{ all: Draft; each: { name: string; draft: Draft }[]; chosen: string } | null>(null);
  const [program, setProgram] = useState("");
  const [days, setDays] = useState<Day[]>([]);
  const [saved, setSaved] = useState<{ program: { id: string; name: string }; templates: { id: string; name: string }[]; scheduled: { name: string; weekday: number }[]; unscheduled: string[] } | null>(null);
  // UI-01: importing doesn't touch the weekly schedule unless this is ticked, with the proposed days shown first.
  const [schedule, setSchedule] = useState(false);
  const [current, setCurrent] = useState<{ weekday: number; template: { name: string } }[] | null>(null);
  const idem = useRef(newIdempotencyKey());
  // Audit D16 (2026-11-10): an earlier attempt was saved, and the changes made since weren't. Nothing is dropped or
  // duplicated without the person: they open what was saved, or save their changes as a separate program.
  const [conflict, setConflict] = useState<{ id: string; name: string } | null>(null);
  // CR-0023 (U-c9): the day last selected, by key and by place. The day shown is derived from it (selectedDay), so a
  // day that is removed, a new file or another sheet never leaves an empty panel.
  const [sel, setSel] = useState<DaySelection>({ key: null, index: 0 });
  // CR-0023 (U-c11): each row's "More", as it was first shown or as the person left it.
  const [more, setMore] = useState<Record<string, boolean>>({});
  // CR-0023: where "Next" (or a day's tab, or "Review and save") last went: the place is scrolled to after the day
  // it is in has been shown. `mark` rings it, so the person sees which thing "Next" means.
  const [jump, setJump] = useState<{ id: string; mark: boolean; n: number } | null>(null);
  const lastStop = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dayBar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ exercises: ExerciseOption[] }>("GET", "/api/exercises").then((r) => setLibrary(r.exercises)).catch(() => setError("The exercise library couldn't be loaded. Reload the page."));
    api<{ slots: { weekday: number; template: { name: string } }[] }>("GET", "/api/schedule").then((r) => setCurrent(r.slots)).catch(() => setCurrent([]));
  }, []);

  // CR-0023 (U-c2): the text, and what the server's readings of the image leave in doubt, by the text's line.
  async function readImage(image: Blob): Promise<ImageRead> {
    const res = await fetch("/api/workouts/import/ocr", { method: "POST", headers: { "Content-Type": image.type || "image/jpeg" }, body: image, credentials: "same-origin" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new PlanFileError(body.error ?? "The image couldn't be read.");
    return { text: String(body.text ?? ""), doubts: Array.isArray(body.doubts) ? body.doubts : [] };
  }

  /** A review starting again (a file, a sheet, by hand): the first day shown, every "More" as its row's default, "Next" from the top. */
  const startReview = () => { setSel({ key: null, index: 0 }); setMore({}); setJump(null); lastStop.current = null; };

  async function choose(file: File | undefined) {
    if (!file || !library) return;
    setError(null); setDraft(null); setDays([]); setSaved(null); setAdded(new Set()); setSchedule(false); setConflict(null); setSheets(null); setSuggestion(null); setFileName(file.name); startReview();
    setBusy(`Reading ${file.name}…`);
    try {
      const { draft: d, imagesRead, sheets: each, nameSuggestion } = await extractPlan(file, readImage);
      setDraft(d);
      if (each) setSheets({ all: d, each, chosen: "" });
      // A name read from an image is usually a slogan or a misreading (a poster's tagline), so it isn't
      // filled in: the person names the program. From a document's own text it's the first title, as before.
      setProgram(imagesRead > 0 ? "" : (d.programName ?? "").slice(0, 60));
      // CR-0023 (U-c1): only a title that was really read, the same in two readings, with a plan's word in it and
      // no sentence (parse.ts programNameSuggestion) is offered, for one tap. The file's name never is.
      setSuggestion(imagesRead > 0 ? (nameSuggestion ?? null) : null);
      setFromImage(imagesRead > 0);
      setDays(toDays(d, library, imagesRead > 0, unit));
      idem.current = newIdempotencyKey();
    } catch (e) {
      setError(e instanceof PlanFileError ? e.message : "This file couldn't be read.");
    } finally {
      setBusy(null);
    }
  }

  // CR-0029: a file already chosen on New program is read as soon as the exercise library is here, with no second pick.
  const handedOver = useRef(false);
  useEffect(() => {
    if (!library || handedOver.current) return;
    handedOver.current = true;
    const f = takePendingPlanFile();
    if (f) choose(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the library first arrives
  }, [library]);

  // Another sheet, or all of them: the review starts again from what that sheet says.
  function chooseSheet(name: string) {
    if (!sheets || !library) return;
    const d = name === "" ? sheets.all : sheets.each.find((x) => x.name === name)?.draft;
    if (!d) return;
    setSheets({ ...sheets, chosen: name });
    setDraft(d); setDays(toDays(d, library, false, unit)); setAdded(new Set()); setConflict(null); setError(null); startReview();
    idem.current = newIdempotencyKey();
  }

  // CR-0023 (U-c5): everything that holds Save back, once. `ready`, the status line, the day marks and the bar read it.
  const blockers = useMemo(() => blockersOf(program, days, library), [program, days, library]);
  const ready = blockers.length === 0;
  const needs = useMemo(() => needsByDay(blockers), [blockers]);
  // What's saved: skipped exercises left out, and a day with nothing left in it left out too.
  const kept = useMemo(() => keptDays(days), [days]);
  const shown = selectedDay(days, sel);
  const all = days.flatMap((d) => d.rows);
  const counts = { matched: all.filter((r) => statusOf(r) === "matched").length, chosen: all.filter((r) => statusOf(r) === "chosen").length, skipped: all.filter((r) => statusOf(r) === "skipped").length, needs: all.filter((r) => statusOf(r) === "needs").length, unclear: all.filter((r) => statusOf(r) === "unclear").length };
  const nameOf = (r: Row) => chosenName(r, library);
  const proposed = kept.filter((d) => d.weekday !== "").map((d) => ({ day: d.name, weekday: Number(d.weekday), already: (current ?? []).filter((c) => c.weekday === Number(d.weekday)).map((c) => c.template.name) }));
  const setDay = (k: string, patch: Partial<Day>) => setDays((ds) => ds.map((d) => (d.key === k ? { ...d, ...patch } : d)));
  const setRow = (dk: string, rk: string, patch: Partial<Row>) => setDays((ds) => ds.map((d) => (d.key === dk ? { ...d, rows: d.rows.map((r) => (r.key === rk ? { ...r, ...patch } : r)) } : d)));
  const pickDay = (k: string) => setSel({ key: k, index: Math.max(0, days.findIndex((d) => d.key === k)) });
  const go = (id: string, mark: boolean) => setJump((j) => ({ id, mark, n: (j?.n ?? 0) + 1 }));
  // Recovery when a page's day labels weren't read: start a new day at this exercise; the rest of the day moves with it.
  // CR-0023 (U-c9): the new day is the one shown.
  const splitDay = (dk: string, rk: string) => {
    const from = days.findIndex((d) => d.key === dk);
    if (from < 0 || days[from].rows.findIndex((r) => r.key === rk) <= 0 || days.length >= SAVE_LIMITS.maxDays) return;
    const made = key();
    setDays((ds) => ds.flatMap((d) => {
      const at = d.key === dk ? d.rows.findIndex((r) => r.key === rk) : -1;
      if (at <= 0 || ds.length >= SAVE_LIMITS.maxDays) return [d];
      // CR-0023: the row the new day starts at no longer asks whether a day starts there.
      return [{ ...d, rows: d.rows.slice(0, at) }, { key: made, name: `Day ${ds.length + 1}`, weekday: "", notes: "", rows: d.rows.slice(at).map((r, i) => (i === 0 && r.doubt?.boundary ? { ...r, doubt: withoutBoundary(r.doubt) } : r)) }];
    }));
    setSel({ key: made, index: from + 1 });
  };
  const blank = (name = "", source = "") => toRow({ name, source, sets: null, repsMin: null, repsMax: null, weight: null, restSeconds: null, notes: [], group: null }, library ?? [], false, unit);
  // Recovery for a line that names an exercise but wasn't read with its sets: added to the day the person picks,
  // with nothing filled in that wasn't read.
  const addLine = (line: string, dayKey: string) => {
    if (!library) return;
    const day = days.find((d) => d.key === dayKey) ?? days[days.length - 1];
    // Audit D15 (2026-11-10): a full day used to take nothing while the line was marked "Added".
    if (day && day.rows.length >= SAVE_LIMITS.maxExercisesPerDay) {
      setError(`“${day.name}” already has ${SAVE_LIMITS.maxExercisesPerDay} exercises, so this line wasn't added.`);
      return;
    }
    const row = blank(line.replace(/^[^A-Za-z]+/, "").slice(0, 120), line);
    setDays((ds) => (ds.length === 0
      ? [{ key: key(), name: "Day 1", weekday: "", notes: "", rows: [row] }]
      : ds.map((d) => (d.key === day?.key ? { ...d, rows: [...d.rows, row] } : d))));
    setAdded((a) => new Set(a).add(line));
    // CR-0023: on a phone one day shows at a time, so the day the line went to is the one shown: its sets are still to type.
    if (day) pickDay(day.key);
  };
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [addTo, setAddTo] = useState<Record<string, string>>({});
  // CR-0018 P5: correcting by hand. An empty exercise in a day, or, when nothing could be read, a first day to fill in.
  const addEmpty = (dayKey: string) => setDays((ds) => ds.map((d) => (d.key === dayKey && d.rows.length < SAVE_LIMITS.maxExercisesPerDay ? { ...d, rows: [...d.rows, blank()] } : d)));
  const startByHand = () => { setManual(true); setDays([{ key: key(), name: "Day 1", weekday: "", notes: "", rows: [blank()] }]); setError(null); startReview(); };
  useEffect(() => {
    if (mode === "hand" && library && days.length === 0 && !saved) startByHand();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, library]);
  // CR-0020 (owner-approved): a day of its own, to build Push and Pull from nothing (splitting needs one to split).
  // CR-0023 (U-c9): the new day is the one shown.
  const addDay = () => {
    if (days.length >= SAVE_LIMITS.maxDays) return;
    const made = key(), first = blank();
    setDays((ds) => (ds.length >= SAVE_LIMITS.maxDays ? ds : [...ds, { key: made, name: `Day ${ds.length + 1}`, weekday: "", notes: "", rows: [first] }]));
    setSel({ key: made, index: days.length });
  };
  const moveRow = (dk: string, i: number, by: -1 | 1) => setDays((ds) => ds.map((d) => {
    const j = i + by;
    if (d.key !== dk || j < 0 || j >= d.rows.length) return d;
    const rows = [...d.rows];
    [rows[i], rows[j]] = [rows[j], rows[i]];
    return { ...d, rows };
  }));
  const named = useMemo(() => (draft && library ? draft.unparsed.filter((u) => namesAnExercise(u, library)) : []), [draft, library]);
  const technical = draft ? draft.unparsed.filter((u) => !named.includes(u)) : [];
  const readRows = days.flatMap((d) => d.rows).filter((r) => r.source !== "");
  const draftCount = draft ? draft.days.reduce((n, d) => n + d.exercises.length, 0) : 0;
  // Too poor to rely on: nothing was found, or from an image, half or more of what was found couldn't be read clearly.
  const poor = draft !== null && (draft.days.length === 0 || (fromImage && readRows.length > 0 && readRows.filter((r) => r.unclear).length * 2 >= readRows.length));

  // CR-0023 (U-c9): what is remembered of the selection follows the day that is shown (its key, and where it stands now).
  useEffect(() => {
    const at = shown ? days.indexOf(shown) : 0;
    if ((shown?.key ?? null) !== sel.key || at !== sel.index) setSel({ key: shown?.key ?? null, index: Math.max(0, at) });
  }, [days, shown, sel]);
  // CR-0023 (U-c11): a row's "More" is remembered from when the row first shows (open if the plan gave what it holds,
  // or the row was added by hand), so typing in it can't fold it away; one held open by a problem inside stays open after.
  useEffect(() => {
    const add: Record<string, boolean> = {};
    for (const r of days.flatMap((d) => d.rows)) {
      if (moreForcedOpen(r, library)) { if (more[r.key] !== true) add[r.key] = true; }
      else if (!(r.key in more)) add[r.key] = moreOpenByDefault(r);
    }
    if (Object.keys(add).length) setMore((m) => ({ ...m, ...add }));
  }, [days, library, more]);
  // The selected day's tab is kept in sight in its own bar (14 days don't fit a phone), without moving the page.
  useEffect(() => {
    const bar = dayBar.current, tab = shown ? bar?.querySelector<HTMLElement>(`[data-day="${shown.key}"]`) : null;
    if (bar && tab && (tab.offsetLeft < bar.scrollLeft || tab.offsetLeft + tab.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = Math.max(0, tab.offsetLeft - 16);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown?.key]);
  // Going to a place: after the render that shows its day (on a phone the other days are hidden). Its top goes to
  // the top of the screen (a little below: `scroll-mt-*` on each place), so a tall row isn't left half under the bar.
  useEffect(() => {
    if (!jump) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-stop="${jump.id}"]`);
    if (!el) return;
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
  }, [jump]);
  const marked = jump?.mark ? jump.id : null;

  /** The bar's button: the next thing to check, in the page's order, in whichever day it is; with nothing left, the "Before you save" card. */
  function next() {
    const b = nextBlocker(blockers, days, lastStop.current);
    if (!b) { lastStop.current = null; go("summary", false); return; }
    lastStop.current = b.id;
    if (b.dayKey) pickDay(b.dayKey);
    go(b.id, true);
  }
  /** A day's tab: that day is shown. From the tablet width up every day is on the page, so the tab also goes to it. */
  function openDay(k: string) {
    pickDay(k);
    if (typeof window.matchMedia === "function" && window.matchMedia("(min-width: 640px)").matches) go(`day:${k}`, false);
  }

  async function save(separately = false) {
    if (!ready) return;
    if (separately) { idem.current = newIdempotencyKey(); setConflict(null); }
    // The body is built in review-state.ts (moved there word for word, and tested): the same choices, the same body.
    const body: ImportSave = saveBody(program, schedule, days);
    setBusy("Saving…"); setError(null);
    try {
      setSaved(await api("POST", "/api/workouts/import", body, { idempotencyKey: idem.current, timeoutMs: SAVE_TIMEOUT_MS }));
    } catch (e) {
      const d = e instanceof ApiError ? (e.details as { reason?: string; program?: { id: string; name: string } } | undefined) : undefined;
      if (d?.reason === "idempotency_conflict" && d.program) setConflict(d.program);
      // No answer: it may have been saved. Everything stays here, and the same save again can't save twice.
      setError(saveFailureMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (saved) {
    return (
      <Card className="space-y-3 p-5" data-testid="import-saved">
        <p className="font-semibold">Saved the program “{saved.program.name}”, with {saved.templates.length} workout day{saved.templates.length === 1 ? "" : "s"}.</p>
        <ol className="list-decimal pl-5 text-sm">{saved.templates.map((t) => <li key={t.id}>{t.name}</li>)}</ol>
        <p className="text-sm" data-testid="import-saved-schedule">
          {saved.scheduled.length === 0
            ? "Your weekly schedule wasn't changed."
            : `Added to your weekly schedule: ${saved.scheduled.map((x) => `${x.name} on ${WEEKDAY_NAMES[x.weekday]}`).join("; ")}.`}
        </p>
        {saved.unscheduled.length > 0 && <p className="text-sm text-down">Not put on the schedule, as those days already have three plans: {saved.unscheduled.join(", ")}.</p>}
        <div className="flex flex-wrap gap-4">
          <Link href={`/workouts/programs/${saved.program.id}`} className="font-medium text-accent-ink underline">View the program</Link>
          <Link href="/workouts" className="font-medium text-accent-ink underline">Go to your workouts</Link>
        </div>
      </Card>
    );
  }

  /** CR-0023 (W4): how the plan's name stands against the library, in words, under the name: one of four classes until the person acts. */
  const classWords = (r: Row) => {
    const st = statusOf(r);
    if (st === "matched") return `Matched: ${r.matched}${r.matchedVia ? `, which “${r.matchedVia}” is another name for` : ""}`;
    if (st === "skipped") return "Left out: it won't be saved.";
    // U-c6: a chosen row keeps the plan's own words beside the choice.
    if (st === "chosen") return r.source === "" ? `You chose ${nameOf(r)}.` : `The plan says ${planSaid(r)}; you chose ${nameOf(r)}.`;
    if (st === "unclear") return "This line wasn't read clearly enough to name an exercise. Compare it with your image, then choose the exercise, or skip it.";
    if (r.source === "") return "Choose the exercise, or a new one.";
    if (r.readAs) return `Read from the image as “${r.readAs}”, which looks like “${r.name}”: choose the exercise, or skip it.`;
    if (offersChoice(r.name) && r.chips.length > 0) return "The plan gives a choice: pick the one you'll do, or skip it.";
    return r.matchClass === "ambiguous"
      ? "Not matched for certain: it could be more than one exercise. Choose one, or skip it."
      : "Not matched for certain: nothing in the library has this name. Choose an exercise, make a new one, or skip it.";
  };

  /**
   * CR-0023 (W-c7, U-c2): what the readings of the image leave open about one number, said where the number is. One
   * the readings disagreed on is empty, with what each read; one read unsurely is kept, and confirmed in one tap or
   * typed over. Never shown as if it were certain.
   */
  const doubtLine = (d: Day, r: Row, f: DoubtField) => {
    const x = r.doubt?.[f];
    if (!x) return null;
    const value = f === "sets" ? r.sets : f === "reps" ? `${r.repsMin}${r.repsMax && r.repsMax !== r.repsMin ? `–${r.repsMax}` : ""}` : f === "weight" ? `${r.weight} ${r.unit}` : `${r.rest} s`;
    return (
      <p key={f} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-down" data-testid="import-row-doubt" data-field={f} data-state={x.state}>
        {x.state === "confirm" ? (
          <>
            <span>{DOUBT_LABEL[f]} {value}: {x.reason}. Check it against your image.</span>
            <Button variant="secondary" size="sm" onClick={() => setRow(d.key, r.key, { doubt: withoutDoubt(r.doubt, [f]) })} data-testid="import-confirm" data-field={f}>Confirm {value}</Button>
          </>
        ) : <span>{DOUBT_LABEL[f]} left empty: {x.reason}. Check your image and type it.</span>}
      </p>
    );
  };

  const rowView = (d: Day, r: Row, ri: number) => {
    const p = problemsOf(r, library);
    const st = statusOf(r);
    const forced = moreForcedOpen(r, library), open = moreOpen(r, more[r.key], library);
    const extras = extrasOf(r);
    const unsure = st === "skipped" ? [] : toConfirm(r);
    const stop = `row:${r.key}`;
    const panel = `import-more-${r.key}`;
    const canSplit = ri > 0 && days.length < SAVE_LIMITS.maxDays;
    // CR-0023 (owner W-2, final): a row with nothing to check shows the plan's words on one line; "More" shows them whole.
    const tidy = (st === "matched" || st === "chosen") && !open && p.length === 0;
    // The plan's name without a trailing bracket ("Shrugs (Barbell or Dumbbell)" -> "Shrugs"), for a new exercise.
    const plain = title(r.name.replace(/\s*\([^)]*\)\s*$/g, "").trim()).slice(0, 60);
    return (
      <div key={r.key} tabIndex={-1} data-stop={stop} className={cx("scroll-mt-6 space-y-2 rounded-xl border p-3", st === "skipped" ? "border-line opacity-70" : p.length ? "border-down/50" : "border-line", marked === stop && "ring-2 ring-accent")} data-testid="import-row" data-ready={p.length === 0} data-status={st} data-match-class={r.matchClass}>
        {/* U-c4: what the plan said stays on every row read from a file, small, above the name. A row with nothing to check has no badge. */}
        <div className="flow-root">
          {/* Floated, and one line tall, so the plan's words run beside it and then the row's full width (on a phone they were squeezed into a third of it). */}
          {(st === "needs" || st === "unclear" || st === "skipped") && (
            <span className={cx("float-right ml-2 rounded-full px-2 text-xs leading-4 font-semibold", st === "skipped" ? "bg-surface-2 text-muted" : "bg-down/12 text-down")} data-testid="import-row-status">{STATUS_LABEL[st]}</span>
          )}
          {r.unclear
            ? <p className="text-xs text-muted" data-testid="import-row-unclear">Read from the image, not clearly: <span className="font-mono break-words">{r.source}</span></p>
            : r.source === ""
              ? <p className="text-xs text-muted" data-testid="import-row-manual">Added by you</p>
              : <p className={cx("text-xs text-muted", tidy && "truncate")} title={r.source}>From the plan: <span className={cx("font-mono", !tidy && "break-words")}>{r.source}</span></p>}
        </div>
        <div role="group" aria-label="Exercise">
          <div className="flex items-start gap-2">
            {/* CR-0020: the shared exercise picker (search, aliases, filters), with this row's suggestions first. The name is always this button, so any match can be changed (U-c6). */}
            <button type="button" className={NAME_BUTTON} disabled={!library} onClick={() => setPicking({ day: d.key, row: r.key })} data-testid="import-exercise" data-choice={r.choice}>
              {r.choice === "" ? "Choose…" : r.choice === SKIP ? "Skipped" : r.choice === "new" ? (r.name.trim() ? `New exercise: ${title(r.name.trim()).slice(0, 60)}` : "New exercise") : nameOf(r)}
            </button>
            {/* U-c11: weight, unit, rest, notes, remove, move and "Start a new day here". Held open while a problem is inside it. */}
            <Button variant="ghost" className="shrink-0 border border-line" aria-label={`${open ? "Less" : "More"}: weight, rest, notes and order`} aria-expanded={open} aria-controls={open ? panel : undefined} disabled={forced} title={forced ? "Open while something in it needs you" : undefined} onClick={() => setMore((m) => ({ ...m, [r.key]: !open }))} data-testid="import-more">{open ? "Less" : "More"}</Button>
          </div>
          <p className="mt-1 text-xs text-muted" data-testid="import-row-class">{classWords(r)}</p>
        </div>
        {/* CR-0023 (W-c15, U-c6): a name that could be more than one exercise is answered in one tap; never chosen for the person. */}
        {!r.choice && r.source !== "" && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choices for this exercise">
            {r.chips.map((c) => <button key={c.id} type="button" className={CHIP_CHOICE} onClick={() => setRow(d.key, r.key, { choice: c.id })} data-testid="import-suggestion">{c.name}</button>)}
            {r.chips.length === 0 && !r.unclear && plain && <button type="button" className={CHIP_CHOICE} onClick={() => setRow(d.key, r.key, { choice: "new", name: plain })} data-testid="import-new">New exercise: {plain}</button>}
            <button type="button" className={CHIP_QUIET} disabled={!library} onClick={() => setPicking({ day: d.key, row: r.key })} data-testid="import-other">{r.chips.length > 0 ? "Other…" : "Search the library…"}</button>
            <button type="button" className={CHIP_QUIET} onClick={() => setRow(d.key, r.key, { choice: SKIP })} data-testid="import-skip">Skip</button>
          </div>
        )}
        {/* CR-0023 (W-c6, W-c9): room for a heading above this row, and none read. No day is made up: the person says,
            and both answers are here, one tap each (while it asks, this is the row's "Start a new day here"). */}
        {r.doubt?.boundary && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-down" data-testid="import-row-doubt" data-field="boundary">
            <span>Day: {r.doubt.boundary}. Does a new day start with this exercise?</span>
            {canSplit && <Button variant="secondary" size="sm" onClick={() => splitDay(d.key, r.key)} data-testid="import-split-day">Start a new day here</Button>}
            <Button variant="secondary" size="sm" onClick={() => setRow(d.key, r.key, { doubt: withoutBoundary(r.doubt) })} data-testid="import-row-same-day">{ri === 0 ? "This day starts here" : "It's the same day"}</Button>
          </p>
        )}
        {/* CR-0023 (W-c4): a line two readings name differently, or that only one reading has, is never chosen for the person. */}
        {!r.choice && (r.doubt?.name || r.doubt?.otherReading) && (
          <p className="text-xs text-down" data-testid="import-row-doubt" data-field="name">
            Exercise: {r.doubt.otherReading ?? r.doubt.name?.reason}, so nothing is chosen for you. Check the line against your image{r.doubt.otherReading ? ", or remove it" : ""}.
          </p>
        )}
        {r.choice === "new" && (
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Name"><Input value={r.name} maxLength={80} placeholder="Exercise name" onChange={(e) => setRow(d.key, r.key, { name: e.target.value })} data-testid="import-new-name" /></Field>
            <Field label="Muscle"><Select value={r.newMuscle} onChange={(e) => setRow(d.key, r.key, { newMuscle: e.target.value })} data-testid="import-new-muscle"><option value="">Choose…</option>{MUSCLE_GROUPS.map((m) => <option key={m} value={m}>{title(m.replace("_", " "))}</option>)}</Select></Field>
            <Field label="Equipment"><Select value={r.newEquipment} onChange={(e) => setRow(d.key, r.key, { newEquipment: e.target.value })} data-testid="import-new-equipment"><option value="">Choose…</option>{EQUIPMENT.map((m) => <option key={m} value={m}>{title(m)}</option>)}</Select></Field>
          </div>
        )}
        {/* W5: "Sets [ ] · Reps [ ] – [ ]" on one line, filled from the plan; it fits a 390 px phone and wraps on a narrower one.
            CR-0023: typing a value makes it the person's own, so what the reading doubted of it no longer applies. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2" data-testid="import-amounts">
          <label className="flex items-center gap-1 text-sm font-medium">
            <span>Sets</span>
            <span className={NUMBER_BOX}><Input className="text-center" inputMode="numeric" value={r.sets} onChange={(e) => setRow(d.key, r.key, { sets: e.target.value, doubt: withoutDoubt(r.doubt, ["sets"]) })} data-testid="import-sets" /></span>
            <span aria-hidden className="text-muted">·</span>
          </label>
          <div role="group" aria-label="Reps" className="flex items-center gap-1 text-sm font-medium">
            <span aria-hidden>Reps</span>
            <span className={NUMBER_BOX}><Input className="text-center" aria-label="Reps min" inputMode="numeric" value={r.repsMin} onChange={(e) => setRow(d.key, r.key, { repsMin: e.target.value, doubt: withoutDoubt(r.doubt, ["reps"]) })} data-testid="import-reps-min" /></span>
            <span aria-hidden className="text-muted">–</span>
            <span className={NUMBER_BOX}><Input className="text-center" aria-label="Reps max" inputMode="numeric" value={r.repsMax} onChange={(e) => setRow(d.key, r.key, { repsMax: e.target.value, doubt: withoutDoubt(r.doubt, ["reps"]) })} data-testid="import-reps-max" /></span>
          </div>
        </div>
        {st !== "skipped" && (["sets", "reps"] as const).map((f) => doubtLine(d, r, f))}
        {timedAs(r.notes) && !r.repsMin.trim() && !r.repsMax.trim() && (
          // CR-0018: a timed exercise. Workouts here record repetitions only, so none is made up or offered (product
          // review: a one-tap "1 hold" would be the app's number, counted as real repetitions in progress and records).
          <p className="text-xs text-muted" data-testid="import-timed">
            The plan gives a time ({timedAs(r.notes)}), not repetitions. This app counts repetitions only: whatever you enter is counted as
            repetitions in progress and records. The time stays in the notes. You can also skip this exercise.
          </p>
        )}
        {/* Nothing in a closed "More" is saved unseen: what it holds is said on the row. */}
        {!open && extras.length > 0 && <p className="text-xs text-muted break-words" data-testid="import-row-extras">Also saved with it: {extras.join(" · ")}</p>}
        {open && (
          <div id={panel} className="space-y-2 border-t border-line pt-2" data-testid="import-more-panel">
            <div className="grid grid-cols-3 gap-2">
              <Field label="Weight"><Input inputMode="decimal" value={r.weight} onChange={(e) => setRow(d.key, r.key, { weight: e.target.value, doubt: withoutDoubt(r.doubt, ["weight"]) })} data-testid="import-weight" /></Field>
              <Field label="Unit"><Select value={r.unit} onChange={(e) => setRow(d.key, r.key, { unit: e.target.value as "kg" | "lb" })} data-testid="import-unit"><option value="kg">kg</option><option value="lb">lb</option></Select></Field>
              <Field label="Rest (s)"><Input inputMode="numeric" value={r.rest} onChange={(e) => setRow(d.key, r.key, { rest: e.target.value, doubt: withoutDoubt(r.doubt, ["rest"]) })} data-testid="import-rest" /></Field>
            </div>
            {st !== "skipped" && (["weight", "rest"] as const).map((f) => doubtLine(d, r, f))}
            {r.unit === "lb" && isWeightText(r.weight) && <p className="text-xs text-muted">Saved as {poundsToKg(Number(r.weight.replace(",", ".")))} kg.</p>}
            <Field label="Notes"><Textarea rows={2} maxLength={1000} value={r.notes} onChange={(e) => setRow(d.key, r.key, { notes: e.target.value })} data-testid="import-notes" /></Field>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" size="sm" onClick={() => setDay(d.key, { rows: d.rows.filter((x) => x.key !== r.key) })}>Remove this exercise</Button>
              {/* CR-0020: reorder within the day, as in the plan editor. */}
              <Button variant="ghost" size="sm" disabled={ri === 0} onClick={() => moveRow(d.key, ri, -1)} data-testid="import-move-up">Move up</Button>
              <Button variant="ghost" size="sm" disabled={ri === d.rows.length - 1} onClick={() => moveRow(d.key, ri, 1)} data-testid="import-move-down">Move down</Button>
              {canSplit && !r.doubt?.boundary && (
                <Button variant="ghost" size="sm" onClick={() => splitDay(d.key, r.key)} data-testid="import-split-day">Start a new day here</Button>
              )}
            </div>
          </div>
        )}
        {/* Stage 1's one tap for a whole line read unsurely, kept for a row with more than one number to confirm. */}
        {unsure.length > 1 && (
          <Button variant="secondary" size="sm" onClick={() => setRow(d.key, r.key, confirmed(r))} data-testid="import-row-confirm">
            Confirm all: {unsure.map((c) => (c.field === "sets" ? `${r.sets} sets` : c.field === "reps" ? `${r.repsMin}${r.repsMax && r.repsMax !== r.repsMin ? `–${r.repsMax}` : ""} reps` : c.field === "weight" ? `${r.weight} ${r.unit}` : `${r.rest} s rest`)).join(" · ")}
          </Button>
        )}
        {p.length > 0 && <p className="text-xs text-down" data-testid="import-row-problems">Needs: {p.join(", ")}.</p>}
      </div>
    );
  };

  const unread = technical.length + named.length;
  return (
    <div className="space-y-4" ref={root}>
      {mode === "hand" ? (
        <Card className="space-y-1 p-5 text-sm" data-testid="import-hand-intro">
          <p>Name the program, then add its days and their exercises. Search the whole library, or make a new exercise if one is missing.</p>
          <p className="text-muted">Nothing is saved until you press Save, and your weekly schedule changes only if you tick it. <Link href="/workouts/import" className="font-medium text-accent-ink underline">Import from a file instead</Link></p>
          {!library && !error && <p role="status" className="text-muted">Loading the exercise library…</p>}
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : (
        // CR-0023 (W5): once a file has been read the chooser folds to one line, so the plan starts higher on a phone.
        // The same input stays mounted and enabled; a file that can't be read clears the review, which unfolds it again.
        <Card className={draft ? "space-y-2 px-4 py-2.5" : "space-y-3 p-5"}>
          {draft ? (
            // CR-0023 (owner W-2, final): one line, so the plan itself starts on the first screen of a phone.
            <p className="flex items-center justify-between gap-3 text-sm text-muted" data-testid="import-file-read">
              <span className="min-w-0 truncate">{fileName ? <span className="font-medium text-fg">{fileName}</span> : "Your file"} was read.</span>
              <label htmlFor="import-file-input" className="shrink-0 cursor-pointer font-medium text-accent-ink underline" data-testid="import-change-file">Change file</label>
            </p>
          ) : (
            <p className="text-sm text-muted">
              Choose a plan as a PDF, a photo or screenshot, or a CSV, TXT, Word or Excel file (up to 10 MB). Documents are read in your browser and
              not uploaded. A photo, screenshot or scanned page is read as text on our server and not kept. Nothing is saved until you check it and press Save.
            </p>
          )}
          <input type="file" accept={PLAN_FILE_ACCEPT}disabled={!library || Boolean(busy)} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} data-testid="import-file" id="import-file-input" aria-label="Choose a plan file" className={draft ? "sr-only" : "max-w-full text-sm"} />
          {busy && <p role="status" data-testid="import-busy">{busy}</p>}
          <ErrorText>{error}</ErrorText>
          {/* CR-0020: a file that couldn't be read still leaves a way to finish the program. */}
          {error && !draft && days.length === 0 && library && (
            <p className="text-sm" data-testid="import-failed-by-hand">
              <Button variant="secondary" size="sm" onClick={startByHand} data-testid="import-by-hand">Enter the plan by hand</Button>
            </p>
          )}
        </Card>
      )}

      {(draft || manual) && (
        <>
          {sheets && (
            <Card className="p-4">
              <Field label="Sheets to import" hint="Choosing again starts this review again from that sheet.">
                <Select value={sheets.chosen} onChange={(e) => chooseSheet(e.target.value)} data-testid="import-sheet">
                  <option value="">All {sheets.each.length} sheets, in order</option>
                  {sheets.each.map((x) => <option key={x.name} value={x.name}>Only “{x.name}”</option>)}
                </Select>
              </Field>
            </Card>
          )}
          {poor && (
            <Card className="space-y-2 p-4 text-sm" data-testid="import-poor">
              {draft.days.length === 0
                ? <p className="font-semibold">No exercises with sets and repetitions could be read from this file.</p>
                : <p className="font-semibold">Much of this image couldn&apos;t be read clearly.</p>}
              <p className="text-muted">
                {fromImage ? "A sharper, larger or straighter image may read better. " : ""}
                {draft.days.length === 0 ? "You can also enter the plan by hand here: nothing is saved until you press Save." : "Check each exercise against your image, remove what's wrong, and add what's missing by hand."}
              </p>
              {days.length === 0 && <Button variant="secondary" size="sm" onClick={startByHand} data-testid="import-by-hand">Enter the plan by hand</Button>}
            </Card>
          )}
          {/* CR-0018: what was read, in numbers, so a reading that drops exercises can't go unnoticed. CR-0023 (U-c7): it
              and the warnings stay on top; only the closed list of the unused text itself is below the days. */}
          {draft && days.length > 0 && (
            <p className="text-sm" data-testid="import-read-summary">
              Read {draftCount} exercise{draftCount === 1 ? "" : "s"} in {draft.days.length} day{draft.days.length === 1 ? "" : "s"}{unread > 0 ? `; ${unread} piece${unread === 1 ? " of text wasn't" : "s of text weren't"} read as an exercise (listed ${technical.length === 0 ? "above" : named.length === 0 ? "below the days" : "above and below the days"})` : ""}. {unread > 0 ? "Check each day against your plan before saving." : "Check each day against your plan."}
            </p>
          )}
          {draft && (draft.warnings.length > 0 || limitNotes(draft).length > 0) && (
            <Card className="space-y-2 p-4 text-sm" data-testid="import-warnings">
              {[...draft.warnings, ...limitNotes(draft)].map((w, i) => <p key={i} className="text-down">{w}</p>)}
            </Card>
          )}
          {named.length > 0 && days.length > 0 && (
            <Card className="space-y-2 p-4 text-sm" data-testid="import-named-lines">
              <p className="font-semibold">Found without sets and repetitions</p>
              <p className="text-muted">These name exercises from the library, but no sets or repetitions were read beside them. Add one to a day if it belongs there; you&apos;ll fill in its sets and repetitions.</p>
              <ul className="space-y-2">
                {named.slice(0, 20).map((u) => (
                  <li key={u} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">{u}</span>
                    {added.has(u) ? <span className="shrink-0 text-xs text-muted">Added</span> : (
                      <span className="flex min-w-0 flex-wrap items-center gap-1">
                        <span className="block w-40 max-w-full">
                          <Select aria-label={`Day for ${u}`} value={addTo[u] ?? days[days.length - 1].key} onChange={(e) => setAddTo((a) => ({ ...a, [u]: e.target.value }))} data-testid="import-add-line-day">
                            {days.map((d) => <option key={d.key} value={d.key}>{d.name || "Unnamed day"}</option>)}
                          </Select>
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => addLine(u, addTo[u] ?? days[days.length - 1].key)} data-testid="import-add-line">Add to this day</Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {/* CR-0022 (review F1): every day removed still leaves a way to start again, by hand or after a file. */}
          {days.length === 0 && (manual || (draft !== null && draft.days.length > 0)) && (
            <Card className="space-y-2 p-4 text-sm" data-testid="import-no-days">
              <p className="text-muted">No days left in this program. Add a day to keep building it; nothing is saved until you press Save.</p>
              <Button variant="secondary" onClick={addDay} data-testid="import-add-day">Add a day</Button>
            </Card>
          )}
          {days.length > 0 && (
            <>
              {/* CR-0023 (W5, U-c9, U-c11): the days, as tabs. Each says how many exercises it will save and, in words,
                  how many things in it need the person. It scrolls sideways (up to 14 days, long names); "Add a day"
                  is outside it. Below `sm` only the selected day's card shows; every day stays mounted (U-c10). */}
              <div ref={dayBar} tabIndex={-1} data-stop="days" className="relative -mx-4 scroll-mt-6 overflow-x-auto px-4 sm:mx-0 sm:px-0" data-testid="import-day-bar">
                <div role="tablist" aria-label="Days of this program" className="flex w-max gap-1.5 pb-1"
                  onKeyDown={(e) => {
                    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                    const to = by && shown ? days[days.indexOf(shown) + by] : undefined;
                    if (!to) return;
                    e.preventDefault();
                    openDay(to.key);
                    e.currentTarget.querySelector<HTMLElement>(`[data-day="${to.key}"]`)?.focus();
                  }}>
                  {days.map((d, di) => {
                    const on = d.key === shown?.key, n = needs.get(d.key) ?? 0, saving = d.rows.filter((r) => r.choice !== SKIP).length;
                    return (
                      <button key={d.key} type="button" role="tab" id={`import-tab-${d.key}`} aria-selected={on} aria-controls={`import-panel-${d.key}`} tabIndex={on ? 0 : -1} data-day={d.key} data-needs={n}
                        onClick={() => openDay(d.key)} data-testid="import-day-tab"
                        className={cx("flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition select-none", on ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg hover:bg-line")}>
                        <span className="max-w-[11rem] truncate">{d.name.trim() || `Day ${di + 1}`}</span>
                        <span className={cx("num", on ? "opacity-80" : "text-muted")}>{saving}<span aria-hidden="true"> ex.</span><span className="sr-only"> exercise{saving === 1 ? "" : "s"}</span></span>
                        {n > 0 && <span className={cx("rounded-full px-1.5 py-0.5 text-xs font-semibold", on ? "bg-surface text-down" : "bg-down/12 text-down")} data-testid="import-day-mark">{n} to check</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              {days.map((d, di) => (
                <Card key={d.key} role="tabpanel" id={`import-panel-${d.key}`} aria-labelledby={`import-tab-${d.key}`} className={cx("space-y-3 p-3 sm:p-4", d.key !== shown?.key && "max-sm:hidden")} data-testid="import-day" data-selected={d.key === shown?.key}>
                  <div tabIndex={-1} data-stop={`day:${d.key}`} className={cx("grid scroll-mt-6 gap-2 rounded-xl", schedule && "sm:grid-cols-[1fr_12rem]", marked === `day:${d.key}` && "ring-2 ring-accent ring-offset-4 ring-offset-surface")}>
                    <label className="flex items-center gap-2"><span className="shrink-0 text-sm font-medium text-muted">Day {di + 1}</span><Input value={d.name} maxLength={80} onChange={(e) => setDay(d.key, { name: e.target.value, ...(d.doubt?.name ? { doubt: d.doubt.boundary ? { boundary: d.doubt.boundary } : undefined } : {}) })} data-testid="import-day-name" /></label>
                    {schedule && (
                      <Field label="On the schedule">
                        <Select value={d.weekday} onChange={(e) => setDay(d.key, { weekday: e.target.value })} data-testid="import-day-weekday">
                          <option value="">Not scheduled</option>
                          {WEEKDAY_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
                        </Select>
                      </Field>
                    )}
                  </div>
                  {/* CR-0023 (W-c6): what the readings of the image leave open about this day, said plainly where it is. */}
                  {d.doubt?.name && <p className="text-xs text-down" data-testid="import-day-doubt" data-field="name">The day&apos;s name: {d.doubt.name}. It&apos;s left empty: check your image and type it.</p>}
                  {d.doubt?.boundary && (
                    <p className="text-xs text-down" data-testid="import-day-doubt" data-field="boundary">
                      The day&apos;s heading: {d.doubt.boundary}. Check against your image that this day starts here, and that its name is right.{" "}
                      <Button variant="ghost" size="sm" onClick={() => setDay(d.key, { doubt: d.doubt?.name ? { name: d.doubt.name } : undefined })} data-testid="import-day-confirm">Yes, it starts here</Button>
                    </p>
                  )}
                  {d.rows.map((r, ri) => rowView(d, r, ri))}
                  {d.rows.length < SAVE_LIMITS.maxExercisesPerDay && <Button variant="secondary" size="sm" onClick={() => addEmpty(d.key)} data-testid="import-add-exercise">Add an exercise</Button>}
                  <Field label="Notes for this day"><Textarea rows={2} maxLength={1000} value={d.notes} onChange={(e) => setDay(d.key, { notes: e.target.value })} /></Field>
                  <Button variant="ghost" size="sm" onClick={() => setDays(days.filter((x) => x.key !== d.key))}>Remove this day</Button>
                </Card>
              ))}
              {days.length < SAVE_LIMITS.maxDays && <Button variant="secondary" onClick={addDay} data-testid="import-add-day">Add a day</Button>}
            </>
          )}
          {/* CR-0023 (U-c7): the unused text itself, closed, below the days. Its count is in the summary on top. */}
          {technical.length > 0 && (
            <Card className="p-4 text-sm">
              {/* Never open by itself, and nothing in it can be added: text the reader couldn't use, for checking only. */}
              <details data-testid="import-technical">
                <summary className="text-muted">Technical details: {technical.length} piece{technical.length === 1 ? "" : "s"} of text not used</summary>
                <p className="mt-1 text-xs text-muted">What the reader found but couldn&apos;t read as an exercise with its sets: a heading, a note, a logo or a misread fragment. None of it is saved. If an exercise is missing, add it to its day with “Add an exercise”.</p>
                <ul className="mt-1 space-y-1 pl-1 font-mono text-xs text-muted" data-testid="import-unparsed">
                  {technical.slice(0, 50).map((u, i) => <li key={i} className="break-words">{u}</li>)}
                </ul>
                {technical.length > 50 && <p className="text-xs text-muted">And {technical.length - 50} more.</p>}
              </details>
            </Card>
          )}
          {days.length > 0 && (
            // CR-0023 (U-c3): every day, compactly, with what would be saved of each exercise, above the only Save.
            <Card className="scroll-mt-4 space-y-3 p-4" data-testid="import-summary" tabIndex={-1} data-stop="summary">
              <p className="font-semibold">Before you save</p>
              {/* CR-0023 (owner W-2, final): the program's name sits here, beside Save, so the first day's exercises show first on a phone. */}
              <div tabIndex={-1} data-stop="program" className={cx("scroll-mt-6 rounded-xl", marked === "program" && "ring-2 ring-accent ring-offset-4 ring-offset-bg")}>
                <Field label="Program name" hint={program.trim() || !draft ? "One name for the whole program; each day keeps its own short name." : !fromImage ? "Name this program." : suggestion ? "Name this program: a title was read from your image. Use it in one tap, or type your own." : "Name this program: a name read from an image isn't filled in, as it's often a slogan or a misreading."}><Input value={program} maxLength={60} onChange={(e) => setProgram(e.target.value)} data-testid="import-program" /></Field>
                {/* CR-0023 (U-c1): offered, never filled in; outside the label, so tapping it can't land in the name box. */}
                {suggestion && program.trim() !== suggestion && (
                  <p className="mt-2"><button type="button" className={CHIP_CHOICE} onClick={() => setProgram(suggestion.slice(0, 60))} data-testid="import-program-suggestion">Use “{suggestion}”</button></p>
                )}
              </div>
              {draft && <p className="text-sm" data-testid="import-counts">
                {counts.matched} matched · {counts.chosen} chosen by you · {counts.skipped} skipped{counts.needs ? ` · ${counts.needs} still to confirm` : ""}{counts.unclear ? ` · ${counts.unclear} unclear line${counts.unclear === 1 ? "" : "s"} to check against your image` : ""}
              </p>}
              <ol className="space-y-2 text-sm" data-testid="import-review-list">
                {days.map((d, di) => {
                  const lines = reviewLines(d, library);
                  const saving = lines.filter((l) => l.state !== "skipped").length;
                  return (
                    <li key={d.key} data-testid="import-review-day">
                      <p className="font-medium break-words">
                        {di + 1}. {d.name.trim() || "Unnamed day"}{" "}
                        <span className="font-normal text-muted">· {saving === 0 ? "left out: every exercise in it is skipped" : `${saving} exercise${saving === 1 ? "" : "s"}`}{schedule && saving > 0 && d.weekday !== "" ? ` · ${WEEKDAY_NAMES[Number(d.weekday)]}` : ""}</span>
                      </p>
                      <ul className="mt-0.5 space-y-0.5 pl-4">
                        {lines.map((l) => (
                          <li key={l.key} className={cx("break-words", l.state === "skipped" && "text-muted", l.state === "check" && "text-down")} data-state={l.state}>
                            {l.state === "skipped" ? <>{l.name}: skipped, not saved</> : (
                              <>
                                {l.name} <span className={cx("num", l.state === "ready" && "text-muted")}>{l.amount}</span>
                                {l.extras.length > 0 && <span className={l.state === "ready" ? "text-muted" : undefined}> · {l.extras.join(" · ")}</span>}
                                {l.planSaid && <span className="text-muted"> (the plan says {l.planSaid})</span>}
                                {l.state === "check" && <> · still to check</>}
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ol>
              {/* What the plan said beside what the person chose: only for rows read from the plan (CR-0020: not rows added by hand). */}
              {all.some((r) => r.source !== "" && (statusOf(r) === "chosen" || statusOf(r) === "skipped")) && (
                <ul className="space-y-1 text-sm" data-testid="import-choices">
                  {days.flatMap((d) => d.rows.filter((r) => r.source !== "" && (statusOf(r) === "chosen" || statusOf(r) === "skipped")).map((r) => (
                    <li key={r.key} className="break-words"><span className="text-muted">{d.name}: {planSaid(r)} →</span> {statusOf(r) === "skipped" ? <em>skipped</em> : nameOf(r)}</li>
                  )))}
                </ul>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} data-testid="import-schedule" />
                <span>Also add these days to my weekly schedule. <span className="text-muted">Otherwise the program is saved under My programs, and your schedule stays as it is.</span></span>
              </label>
              {schedule && (
                <div className="text-sm" data-testid="import-schedule-preview">
                  {proposed.length === 0 ? <p className="text-down">Choose a day of the week for each day you want scheduled, above.</p> : (
                    <ul className="space-y-1">
                      {proposed.map((x) => (
                        <li key={x.day}><strong>{WEEKDAY_NAMES[x.weekday]}</strong>: {x.day}{x.already.length > 0 && <span className="text-muted"> (added beside {x.already.join(", ")}, which stay{x.already.length >= 3 ? "; that day is full, so this one won't be added" : ""})</span>}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1 text-xs text-muted">Nothing already on your schedule is removed or replaced.</p>
                </div>
              )}
              {/* U-c5: the same list that enables Save, in words. While a save is on its way Save is held back too, and the line says that instead. */}
              <p className={cx("text-sm", ready || busy ? "text-muted" : "text-down")} data-testid="import-status">{busy ?? statusLine(blockers)}</p>
              {conflict ? (
                <div className="space-y-2 rounded-xl border border-line p-3 text-sm" data-testid="import-conflict">
                  <p>Your earlier save went through as <strong>{conflict.name}</strong>, without the changes you made after it. Those changes are still here, and weren&apos;t saved.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link href={`/workouts/programs/${conflict.id}`} className="font-medium text-accent-ink underline" data-testid="import-conflict-view">View the saved program</Link>
                    <button type="button" className={WRAP_BUTTON} disabled={!ready || Boolean(busy)} onClick={() => save(true)} data-testid="import-save-separately">Save my changes as a separate program</button>
                  </div>
                </div>
              ) : (
                <Button disabled={!ready || Boolean(busy)} onClick={() => save()} data-testid="import-save">Save program ({kept.length} day{kept.length === 1 ? "" : "s"})</Button>
              )}
            </Card>
          )}
        </>
      )}
      {picking && (() => {
        const d = days.find((x) => x.key === picking.day);
        const r = d?.rows.find((x) => x.key === picking.row);
        if (!d || !r) return null;
        const done = (patch: Partial<Row>) => { setRow(d.key, r.key, patch); setPicking(null); };
        return (
          <ExercisePicker open exercises={library} onClose={() => setPicking(null)} onPick={(e) => done({ choice: e.id })}
            importMode={{ suggestions: r.suggestions, newLabel: r.unclear || !r.name.trim() ? "New exercise (type its name)" : `New exercise: ${title(r.name).slice(0, 40)}`, onSkip: () => done({ choice: SKIP }), onNew: () => done({ choice: "new" }) }} />
        );
      })()}
      {/* CR-0023 (U-c3, U-c5, U-c11): the bar. Sticky in flow as the root's last child (as the schedule editor's), so it
          rests above the app's tab bar while the page scrolls and sits at the page's end without covering it. It counts
          the one list of blockers; its button goes to the next one, or, with none left, to "Before you save". What is
          happening (reading, saving), what went wrong and a save that needs a decision are said here too. */}
      {(draft || manual) && days.length > 0 && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-lg backdrop-blur lg:bottom-4" data-testid="import-bar" data-ready={ready}>
          <div className="flex flex-wrap items-center gap-2">
            <span role="status" className={cx("min-w-0 flex-1 text-sm font-medium", !busy && !ready && "text-down")} data-testid="import-bar-state">{busy ?? barLabel(blockers)}</span>
            <Button disabled={Boolean(busy)} onClick={next} data-testid="import-next">{ready ? "Review and save" : "Next"}</Button>
          </div>
          {error && <p className="mt-2 text-sm text-down" data-testid="import-bar-error">{error}</p>}
          {conflict && <p className="mt-2 text-sm" data-testid="import-bar-conflict">Your earlier save went through as <strong>{conflict.name}</strong>, without your later changes. Decide what to do with them under “Before you save”.</p>}
        </div>
      )}
    </div>
  );
}
