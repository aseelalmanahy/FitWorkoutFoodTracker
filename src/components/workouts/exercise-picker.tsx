"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { sameExerciseName, searchExercises } from "@/lib/exercise-search";
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLE_GROUPS, MUSCLE_LABELS } from "@/lib/labels";
import { Button, ErrorText, Input, Select, cx } from "@/components/ui";
import { PlusIcon } from "@/components/icons";

export interface ExerciseOption {
  id: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  userId: string | null;
}

/**
 * CR-0020: plan import uses the same picker to choose a row's exercise. Its suggestions come first; Skip and "New
 * exercise" only tell the row (the new exercise is made when the program is saved, never here).
 */
export interface ImportPick { suggestions: { id: string; name: string }[]; newLabel: string; onSkip: () => void; onNew: () => void }
/** CR-0023: the secondary button's look, with words that wrap inside the screen's width. */
const IMPORT_ACTION = "flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-surface-2 px-3 py-2 text-center text-[15px] font-medium text-fg transition select-none hover:bg-line [overflow-wrap:anywhere]";

export function ExercisePicker({ open, onClose, onPick, exercises, importMode }: {
  open: boolean; onClose: () => void; onPick: (e: ExerciseOption) => void;
  /** The library already loaded by the page (plan import); otherwise the picker loads it. */
  exercises?: ExerciseOption[] | null;
  importMode?: ImportPick;
}) {
  const [loaded, setAll] = useState<ExerciseOption[] | null>(null);
  const all = exercises ?? loaded;
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string>("ALL");
  // CR-0020 (P3): one compact equipment filter, combined with the muscle chips.
  const [equipment, setEquipment] = useState<string>("ALL");
  const [creating, setCreating] = useState(false);
  // WT-09: no preselected muscle or equipment, so a new exercise is never filed under a default it wasn't given.
  const [newMuscle, setNewMuscle] = useState<string>("");
  const [newEquip, setNewEquip] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // WT-01: parents pass a new onClose on every render (the workout logger re-renders every second for its clock).
  // Reading it through a ref keeps the reset below tied to opening the picker, not to unrelated re-renders.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // Each opening starts clean; nothing else resets the search.
  useEffect(() => {
    if (!open) return;
    setQ("");
    setCreating(false);
    setNewMuscle("");
    setNewEquip("");
    setError(null);
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      // Cleared on closing too, so a reopened picker never shows the last search, even for one frame.
      setQ("");
      setCreating(false);
      setNewMuscle("");
      setNewEquip("");
      setError(null);
    };
  }, [open]);

  useEffect(() => {
    if (open && !all && exercises === undefined) api<{ exercises: ExerciseOption[] }>("GET", "/api/exercises").then((r) => setAll(r.exercises)).catch((e) => setError(e.message));
  }, [open, all, exercises]);

  // CR-0020: the shared search (exercise-search.ts), the same as plan import's matching: spacing, word order,
  // abbreviations ("DB", "RDL") and reviewed aliases, each result saying why it matched when it wasn't its name.
  const hits = useMemo(() => searchExercises(q, all ?? [], { muscle, equipment }), [all, q, muscle, equipment]);
  const filtered = hits.map((h) => h.exercise);
  const why = new Map(hits.map((h) => [h.exercise.id, h.why]));
  const suggested = importMode && !q.trim() && muscle === "ALL" && equipment === "ALL"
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

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Choose exercise" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] sm:rounded-3xl">
        <div className="flex items-center justify-between px-4 pt-4">
          {/* CR-0023 (W5): from a plan's review an exercise is chosen for a row, not added to a workout. */}
          <h2 className="text-lg font-bold">{importMode ? "Choose the exercise" : "Add exercise"}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
        <div className="space-y-2 px-4 pt-3 pb-2">
          <div className="flex gap-2">
            <div className="min-w-0 flex-1"><Input ref={inputRef} placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="w-36 shrink-0">
              <Select value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label="Filter by equipment" data-testid="picker-equipment">
                <option value="ALL">All equipment</option>
                {EQUIPMENT.map((m) => <option key={m} value={m}>{EQUIPMENT_LABELS[m]}</option>)}
              </Select>
            </div>
          </div>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
            {["ALL", ...MUSCLE_GROUPS].map((m) => (
              <button key={m} type="button" onClick={() => setMuscle(m)}
                className={cx("h-8 shrink-0 rounded-full px-3 text-xs font-medium", muscle === m ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg")}>
                {m === "ALL" ? "All" : MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto px-2 pb-2">
          {all === null && !error && <li className="p-4 text-sm text-muted">Loading…</li>}
          {suggested.length > 0 && <li className="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">Suggested</li>}
          {suggested.map((e) => (
            <li key={`s-${e.id}`}>
              <button type="button" onClick={() => onPick(e)} className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left hover:bg-surface-2" data-testid="picker-suggestion">
                <span>
                  <span className="block font-medium">{e.name}</span>
                  <span className="text-xs text-muted">{MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}{e.userId ? " · Custom" : ""}</span>
                </span>
                <PlusIcon width={18} height={18} className="text-muted" />
              </button>
            </li>
          ))}
          {suggested.length > 0 && <li className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">All exercises</li>}
          {filtered.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => onPick(e)} className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left hover:bg-surface-2" data-testid="picker-result">
                <span>
                  <span className="block font-medium">{e.name}</span>
                  <span className="text-xs text-muted">{MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}{e.userId ? " · Custom" : ""}</span>
                  {why.get(e.id) && <span className="block text-xs text-muted" data-testid="picker-why">{why.get(e.id)}</span>}
                </span>
                <PlusIcon width={18} height={18} className="text-muted" />
              </button>
            </li>
          ))}
          {all !== null && q.trim() && filtered.length === 0 && <li className="px-3 py-3 text-sm text-muted" data-testid="picker-none">No exercise matches “{q.trim()}”.</li>}
          {!importMode && all !== null && q.trim().length >= 2 && !filtered.some((e) => sameExerciseName(e.name, q)) && (
            <li className="px-3 py-3">
              {!creating ? (
                <Button variant="secondary" className="w-full" onClick={() => setCreating(true)}>Create “{q.trim()}”</Button>
              ) : (
                <div className="space-y-2 rounded-xl bg-surface-2 p-3">
                  <p className="text-sm font-medium">New exercise: {q.trim()}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={newMuscle} onChange={(e) => setNewMuscle(e.target.value)} aria-label="Main muscle" data-testid="new-exercise-muscle">
                      <option value="" disabled>Main muscle…</option>
                      {MUSCLE_GROUPS.map((m) => <option key={m} value={m}>{MUSCLE_LABELS[m]}</option>)}
                    </Select>
                    <Select value={newEquip} onChange={(e) => setNewEquip(e.target.value)} aria-label="Equipment" data-testid="new-exercise-equipment">
                      <option value="" disabled>Equipment…</option>
                      {EQUIPMENT.map((m) => <option key={m} value={m}>{EQUIPMENT_LABELS[m]}</option>)}
                    </Select>
                  </div>
                  <Button className="w-full" onClick={create} disabled={!newMuscle || !newEquip} data-testid="new-exercise-create">Create and add</Button>
                </div>
              )}
            </li>
          )}
        </ul>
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
    </div>
  );
}
