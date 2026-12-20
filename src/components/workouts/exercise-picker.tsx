"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/client/api";
import type { FilterGym } from "@/lib/exercise-filter";
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLE_GROUPS, MUSCLE_LABELS } from "@/lib/labels";
import { Button, ErrorText, LIST_HEADING, LIST_ITEM, LIST_ROW, LoadingRows, MenuSelect, cx } from "@/components/ui";
import { ChevronRight, PlusIcon, SearchIcon } from "@/components/icons";
import { BodyMap, BodyMapButton, useFigure } from "./body-map";
import { ExerciseFilterBar, ExerciseResults, useExerciseFilters, type ExerciseOption } from "./exercise-filters";

export type { ExerciseOption };

/**
 * CR-0020: plan import uses the same picker to choose a row's exercise. Its suggestions come first; Skip and "New
 * exercise" only tell the row (the new exercise is made when the program is saved, never here).
 */
export interface ImportPick { suggestions: { id: string; name: string }[]; newLabel: string; onSkip: () => void; onNew: () => void }
/** CR-0023: the secondary button's look, with words that wrap inside the screen's width. */
const IMPORT_ACTION = "flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-surface-2 px-3 py-2 text-center text-[15px] font-medium text-fg transition select-none hover:bg-line [overflow-wrap:anywhere]";

/**
 * For a sheet that offers a few exercises of its own first (swap, replace): the whole library, by search or by the body,
 * at its top. Without this the body map is hidden behind a list that looks like the only choice.
 */
export function PickerEntry({ onOpen, searchTestId }: { onOpen: (startOn: "search" | "map") => void; searchTestId: string }) {
  return (
    <div role="group" aria-label="Choose from all exercises" className="grid grid-cols-2 gap-2" data-testid="picker-entry">
      <Button variant="secondary" className="min-w-0 px-3" onClick={() => onOpen("search")} data-testid={searchTestId}><SearchIcon width={18} height={18} aria-hidden className="shrink-0" /> All exercises</Button>
      <BodyMapButton className="justify-center" onClick={() => onOpen("map")} data-testid="picker-entry-map" />
    </div>
  );
}

export function ExercisePicker({ open, onClose, onPick, exercises, importMode, startOn = "search" }: {
  open: boolean; onClose: () => void; onPick: (e: ExerciseOption) => void;
  /** The library already loaded by the page (plan import); otherwise the picker loads it. */
  exercises?: ExerciseOption[] | null;
  importMode?: ImportPick;
  /** "map" opens it on the body, without bringing up a phone's keyboard. */
  startOn?: "search" | "map";
}) {
  const [loaded, setAll] = useState<ExerciseOption[] | null>(null);
  const all = exercises ?? loaded;
  // The person's own gyms, for "what can I do there". Null while loading, or when they couldn't be loaded.
  const [gyms, setGyms] = useState<FilterGym[] | null>(null);
  const [gymsFailed, setGymsFailed] = useState(false);
  const f = useExerciseFilters(all, gyms);
  const { q, setQ, filtering, inputRef } = f;
  const [creating, setCreating] = useState(false);
  // WT-09: no preselected muscle or equipment, so a new exercise is never filed under a default it wasn't given.
  const [newMuscle, setNewMuscle] = useState<string>("");
  const [newEquip, setNewEquip] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  // The body map, in every place an exercise is added or chosen: they all use this picker. While it's open the whole picker
  // scrolls, so the body has room; choosing a muscle offers the way back to the list, filtered.
  const [map, setMap] = useState(false);
  const [sex, setSex] = useFigure();
  const body = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (map && body.current && toggle.current) body.current.scrollTop += toggle.current.getBoundingClientRect().top - body.current.getBoundingClientRect().top;
    // Again when the gyms arrive: their menu can move everything below it down.
  }, [map, gyms]);
  const startRef = useRef(startOn);
  useEffect(() => { startRef.current = startOn; });
  // WT-01: parents pass a new onClose on every render (the workout logger re-renders every second for its clock).
  // Reading it through a ref keeps the reset below tied to opening the picker, not to unrelated re-renders.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // Each opening starts clean; nothing else resets the search.
  useEffect(() => {
    if (!open) return;
    setQ("");
    const onMap = startRef.current === "map";
    setMap(onMap);
    setCreating(false);
    setNewMuscle("");
    setNewEquip("");
    setError(null);
    const t = setTimeout(() => (onMap ? toggle.current?.querySelector("button") : inputRef.current)?.focus({ preventScroll: onMap }), 50);
    // Captured, so Escape closes only the picker, and not also the sheet it was opened from (swapping an exercise).
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onCloseRef.current(); } };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
      // Cleared on closing too, so a reopened picker never shows the last search, even for one frame.
      setQ("");
      setCreating(false);
      setNewMuscle("");
      setNewEquip("");
      setError(null);
    };
  }, [open, setQ, inputRef]);

  // As in Sheet: in <body>, with everything else inert, so a keyboard or a screen reader stays in the picker. On closing,
  // focus goes back to what opened it.
  useLayoutEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const others = Array.from(document.body.children).filter((el) => el !== overlay.current && !el.hasAttribute("inert"));
    for (const el of others) el.setAttribute("inert", "");
    return () => {
      for (const el of others) el.removeAttribute("inert");
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    // Read again at each opening: gyms can change in between. Without them, every other filter still works.
    api<{ gyms: FilterGym[] }>("GET", "/api/gyms").then((r) => { if (current) { setGyms(r.gyms); setGymsFailed(false); } }).catch(() => { if (current) setGymsFailed(true); });
    return () => { current = false; };
  }, [open]);

  useEffect(() => {
    if (open && !all && exercises === undefined) api<{ exercises: ExerciseOption[] }>("GET", "/api/exercises").then((r) => setAll(r.exercises)).catch((e) => setError(e.message));
  }, [open, all, exercises]);

  // A new result starts at its top, not where the last one was scrolled to.
  useEffect(() => { results.current?.scrollTo({ top: 0 }); }, [q, f.muscle, f.equipment, f.gymId]);
  const suggested = importMode && !q.trim() && !filtering
    ? importMode.suggestions.map((x) => (all ?? []).find((e) => e.id === x.id)).filter((e): e is ExerciseOption => Boolean(e)) : [];

  async function create() {
    setError(null);
    if (!newMuscle || !newEquip) { setError("Choose the main muscle and the equipment."); return; }
    try {
      const { exercise } = await api<{ exercise: ExerciseOption }>("POST", "/api/exercises", { name: q.trim(), primaryMuscle: newMuscle, equipment: newEquip });
      setAll((a) => [...(a ?? []), exercise].sort((x, y) => x.name.localeCompare(y.name)));
      onPick(exercise);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div ref={overlay} className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Choose exercise" onClick={(e) => e.stopPropagation()}
        className="flex h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] sm:h-[85dvh] sm:rounded-3xl">
        <div className="flex items-center justify-between px-4 pt-3">
          {/* CR-0023 (W5): from a plan's review an exercise is chosen for a row, not added to a workout. */}
          <h2 className="text-lg font-bold">{importMode ? "Choose the exercise" : "Add exercise"}</h2>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <div ref={body} tabIndex={-1} className={cx("relative min-h-0 flex-1", map ? "overflow-y-auto" : "flex flex-col")} data-testid="picker-body">
        <div className="space-y-2 px-4 pt-2"><ExerciseFilterBar f={f} gymsFailed={gymsFailed} menus="inline" map={
          <div ref={toggle}>
            <BodyMapButton className="w-full" aria-expanded={map} aria-controls="picker-body-map" onClick={() => setMap(!map)} data-testid="body-map-toggle">
              <ChevronRight width={18} height={18} aria-hidden className={cx("ml-auto shrink-0 transition-transform motion-reduce:transition-none", map && "rotate-90")} />
            </BodyMapButton>
            <div id="picker-body-map">{map && <div className="pb-2 pt-2"><BodyMap inPicker value={f.muscle} onChange={f.setMuscle} sex={sex} onSex={setSex} total={f.total} onJump={() => { setMap(false); f.countRef.current?.focus({ preventScroll: true }); }} /></div>}</div>
          </div>
        } /></div>
        <div ref={results} tabIndex={-1} className={cx("relative border-t border-line px-2 pb-2", !map && "min-h-0 flex-1 overflow-y-auto")} data-testid="picker-results">
          {all === null && !error && <LoadingRows label="Loading exercises…" />}
          {suggested.length > 0 && <h3 className={LIST_HEADING}>Suggested</h3>}
          {suggested.length > 0 && <ul>{suggested.map((e) => (
            <li key={`s-${e.id}`} className={LIST_ITEM}>
              <button type="button" onClick={() => onPick(e)} className={LIST_ROW} data-testid="picker-suggestion">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block text-[15px] font-medium leading-5">{e.name}</span>
                  <span className="block text-[13px] leading-[18px] text-muted">{MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}{e.userId ? " · Custom" : ""}</span>
                </span>
                <PlusIcon width={18} height={18} className="shrink-0 text-muted" />
              </button>
            </li>
          ))}</ul>}
          {suggested.length > 0 && <h3 className={LIST_HEADING}>All exercises</h3>}
          <ExerciseResults f={f} onPick={onPick} icon={PlusIcon} />
          {!importMode && all !== null && q.trim().length >= 2 && !f.sameName && (
            <div className="px-3 py-3">
              {!creating ? (
                <Button variant="secondary" className="w-full" onClick={() => setCreating(true)}>Create “{q.trim()}”</Button>
              ) : (
                <div className="space-y-2 rounded-xl bg-surface-2 p-3">
                  <p className="text-sm font-medium">New exercise: {q.trim()}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <MenuSelect active={Boolean(newMuscle)} value={newMuscle} onChange={(e) => setNewMuscle(e.target.value)} aria-label="Main muscle" data-testid="new-exercise-muscle">
                      <option value="" disabled>Main muscle…</option>
                      {MUSCLE_GROUPS.map((m) => <option key={m} value={m}>{MUSCLE_LABELS[m]}</option>)}
                    </MenuSelect>
                    <MenuSelect active={Boolean(newEquip)} value={newEquip} onChange={(e) => setNewEquip(e.target.value)} aria-label="Equipment" data-testid="new-exercise-equipment">
                      <option value="" disabled>Equipment…</option>
                      {EQUIPMENT.map((m) => <option key={m} value={m}>{EQUIPMENT_LABELS[m]}</option>)}
                    </MenuSelect>
                  </div>
                  <Button className="w-full" onClick={create} disabled={!newMuscle || !newEquip} data-testid="new-exercise-create">Create and add</Button>
                </div>
              )}
            </div>
          )}
        </div>
        </div>
        {importMode && (
          // Plan import: leaving the exercise out, or making a new one when the program is saved.
          // CR-0023 (U-c11): their words wrap. The shared Button is one line (ui.tsx: `whitespace-nowrap`), so on a phone
          // "New exercise: Dumbbell Shoulder Press" ran under its neighbour and off the screen; these two are spelled out.
          <div className="grid grid-cols-2 gap-2 border-t border-line px-4 py-3">
            <button type="button" className={IMPORT_ACTION} onClick={importMode.onSkip} data-testid="picker-skip">Skip: don&apos;t save this exercise</button>
            <button type="button" className={IMPORT_ACTION} onClick={importMode.onNew} data-testid="picker-new">{importMode.newLabel}</button>
          </div>
        )}
        {error && <div className="px-4 pb-3"><ErrorText>{error}</ErrorText></div>}
      </div>
    </div>,
    document.body,
  );
}
