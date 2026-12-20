"use client";

import type { Equipment as PrismaEquipment } from "@prisma/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { api, ApiError, newIdempotencyKey, SAVE_TIMEOUT_MS, saveFailureMessage } from "@/lib/client/api";
import { WEEK_ORDER, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/time";
import { findAlternatives } from "@/lib/movement-patterns";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/lib/labels";
import { poundsToKg } from "@/lib/workout-import/save-schema";
import { formatLoad, toDisplayLoad } from "@/lib/units";
import { parseNum } from "@/lib/client/api";
import { adjacentSimilar, assignWeek, BUILDER_LIMITS, encodeWeekdays, shiftReps, templatesFor, type ProgramTemplate } from "@/lib/program-templates";
import { Button, ErrorText, Input, Select, cx } from "@/components/ui";
import { CheckIcon, PlusIcon } from "@/components/icons";
import { Sheet } from "@/components/nutrition/sheet";
import { ExercisePicker, PickerEntry, type ExerciseOption } from "./exercise-picker";

type Equipment = PrismaEquipment;
type Gym = { id: string; name: string; kinds: string[] };
type Warn = { kind: "sets" | "reps"; prev: { sets: number; repsMin: number; repsMax: number } };
type Row = { uid: string; exerciseId: string | null; name: string; muscle: string | null; equipment: string | null; sets: number; repsMin: number; repsMax: number; weightKg: number | null; rest: number | null; replaced: boolean; warn: Warn | null };
type Work = { key: string; name: string; muscles: string; rows: Row[] };
type Step = "days" | "split" | "week" | "exercises" | "edit" | "review" | "saved";
type Saved = { program: { id: string; name: string }; days: { id: string; name: string; weekdays: number[] }[] };

const STEPS: Step[] = ["days", "split", "week", "exercises", "edit", "review"];
const REST_CHOICES = [null, 45, 60, 90, 120, 150, 180] as const;
const restLabel = (s: number | null) => (s === null ? "Off" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const repsLabel = (r: { repsMin: number; repsMax: number }) => (r.repsMin === r.repsMax ? `${r.repsMin}` : `${r.repsMin}–${r.repsMax}`);
const dayList = (wds: number[]) => WEEK_ORDER.filter((d) => wds.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(" · ");
let uidSeq = 0;
const uid = () => `r${++uidSeq}`;

/**
 * CR-0030 (owner-approved, mock v3): a guided builder from the catalog's ready-made programs. The person picks their
 * weekdays, a split that fits that many days, which workout goes on which day, and then changes anything: sets, reps,
 * rest, weight, exercises and names. Nothing is saved until Save, and saving never changes the weekly schedule: making
 * the program active is the existing, confirmed activation preview, opened with the weekdays chosen here.
 */
export function ProgramBuilder({ library, resolved, gyms, currentDays, hasActive, unit: defaultUnit }: {
  library: ExerciseOption[];
  /** Catalog exercise name → the built-in library row, or null when this library doesn't have it. */
  resolved: Record<string, string | null>;
  gyms: Gym[];
  /** The weekdays on the person's current schedule, offered as a shortcut (never preselected). */
  currentDays: number[];
  hasActive: boolean;
  unit: "lb" | "kg";
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("days");
  const [days, setDays] = useState<number[]>([]);
  const [template, setTemplate] = useState<ProgramTemplate | null>(null);
  const [assign, setAssign] = useState<Record<number, string>>({});
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [works, setWorks] = useState<Record<string, Work>>({});
  const [tab, setTab] = useState<string>("");
  const [editing, setEditing] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [programName, setProgramName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const idem = useRef(newIdempotencyKey());
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);

  const fits = templatesFor(days.length);
  // The program's workouts, in the template's order, each with the weekdays it was given.
  const week = useMemo(() => {
    if (!template) return [];
    const keys = template.rotation.filter((k, i, a) => a.indexOf(k) === i && Object.values(assign).includes(k));
    return keys.map((k) => ({ key: k, name: works[k]?.name ?? template.workouts.find((w) => w.key === k)!.name, muscles: template.workouts.find((w) => w.key === k)!.muscles, weekdays: Object.keys(assign).map(Number).filter((d) => assign[d] === k).sort((a, b) => a - b) }));
  }, [template, assign, works]);
  const backToBack = adjacentSimilar(week);

  function freshWorks(t: ProgramTemplate): Record<string, Work> {
    return Object.fromEntries(t.workouts.map((w) => [w.key, {
      key: w.key, name: w.name, muscles: w.muscles,
      rows: w.exercises.map((e) => {
        const id = resolved[e.name] ?? null;
        const lib = id ? byId.get(id) : undefined;
        return { uid: uid(), exerciseId: id, name: e.name, muscle: lib?.primaryMuscle ?? null, equipment: lib?.equipment ?? null, sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, weightKg: null, rest: e.rest, replaced: false, warn: null };
      }),
    }]));
  }
  function choose(t: ProgramTemplate) {
    if (template?.id !== t.id) { setWorks(freshWorks(t)); setProgramName(t.name); }
    setTemplate(t);
  }
  function arrange() {
    if (!template) return;
    const a: Record<number, string> = {};
    for (const w of assignWeek(template, days)) for (const d of w.weekdays) a[d] = w.key;
    setAssign(a);
    setSwapFrom(null);
    setTab(template.rotation.find((k) => Object.values(a).includes(k)) ?? "");
    setStep("week");
  }
  function tapDay(d: number) {
    if (swapFrom === null) return setSwapFrom(d);
    if (swapFrom !== d) setAssign((a) => ({ ...a, [d]: a[swapFrom], [swapFrom]: a[d] }));
    setSwapFrom(null);
  }

  const updateRow = (key: string, rowUid: string, f: (r: Row) => Row) =>
    setWorks((w) => ({ ...w, [key]: { ...w[key], rows: w[key].rows.map((r) => (r.uid === rowUid ? f(r) : r)) } }));
  const prev = (r: Row) => ({ sets: r.sets, repsMin: r.repsMin, repsMax: r.repsMax });
  function setSets(key: string, r: Row, sets: number) {
    const v = Math.min(BUILDER_LIMITS.sets.max, Math.max(BUILDER_LIMITS.sets.min, sets));
    const warn = v > BUILDER_LIMITS.sets.warnAbove && r.sets <= BUILDER_LIMITS.sets.warnAbove ? { kind: "sets" as const, prev: prev(r) } : r.warn;
    updateRow(key, r.uid, (x) => ({ ...x, sets: v, warn }));
  }
  function setReps(key: string, r: Row, next: { min: number; max: number }) {
    const min = Math.max(BUILDER_LIMITS.reps.min, Math.min(next.min, BUILDER_LIMITS.reps.max));
    const max = Math.max(min, Math.min(next.max, BUILDER_LIMITS.reps.max));
    const warn = max > BUILDER_LIMITS.reps.warnAbove && r.repsMax <= BUILDER_LIMITS.reps.warnAbove ? { kind: "reps" as const, prev: prev(r) } : r.warn;
    updateRow(key, r.uid, (x) => ({ ...x, repsMin: min, repsMax: max, warn }));
  }
  function move(key: string, rowUid: string, by: -1 | 1) {
    setWorks((w) => {
      const rows = [...w[key].rows];
      const i = rows.findIndex((r) => r.uid === rowUid);
      const j = i + by;
      if (i < 0 || j < 0 || j >= rows.length) return w;
      [rows[i], rows[j]] = [rows[j], rows[i]];
      return { ...w, [key]: { ...w[key], rows } };
    });
  }
  function pick(key: string, rowUid: string | null, e: ExerciseOption) {
    if (rowUid) {
      updateRow(key, rowUid, (r) => ({ ...r, exerciseId: e.id, name: e.name, muscle: e.primaryMuscle, equipment: e.equipment, replaced: true }));
    } else {
      setWorks((w) => ({ ...w, [key]: { ...w[key], rows: [...w[key].rows, { uid: uid(), exerciseId: e.id, name: e.name, muscle: e.primaryMuscle, equipment: e.equipment, sets: 3, repsMin: 8, repsMax: 12, weightKg: null, rest: null, replaced: false, warn: null }] } }));
    }
  }

  const problems = week.flatMap((w) => {
    const rows = works[w.key]?.rows ?? [];
    if (!(works[w.key]?.name ?? "").trim()) return [`A workout needs a name.`];
    if (rows.length === 0) return [`${w.name} has no exercises. Add one, or go back and choose a different split.`];
    return rows.filter((r) => !r.exerciseId).map((r) => `${w.name}: choose an exercise for “${r.name}”.`);
  });

  async function save() {
    if (!template) return;
    setBusy(true); setError(null);
    const body = {
      template: { id: template.id, version: template.version },
      programName: programName.trim(),
      days: week.map((w) => ({
        name: works[w.key].name.trim(),
        weekdays: w.weekdays,
        exercises: works[w.key].rows.map((r) => ({ exerciseId: r.exerciseId!, targetSets: r.sets, targetRepsMin: r.repsMin, targetRepsMax: r.repsMax, targetWeightKg: r.weightKg, restSeconds: r.rest })),
      })),
    };
    try {
      setSaved(await api<Saved>("POST", "/api/programs/from-template", body, { idempotencyKey: idem.current, timeoutMs: SAVE_TIMEOUT_MS }));
      setStep("saved");
    } catch (e) {
      const d = e instanceof ApiError ? (e.details as { reason?: string } | undefined) : undefined;
      setError(d?.reason === "idempotency_conflict" && e instanceof ApiError ? e.message : saveFailureMessage(e));
    } finally { setBusy(false); }
  }

  const n = STEPS.indexOf(step);
  const back = () => (n > 0 ? setStep(STEPS[n - 1]) : router.push("/workouts/programs/new"));
  const editRow = editing ? works[tab]?.rows.find((r) => r.uid === editing) ?? null : null;
  const replaceRow = replacing ? works[tab]?.rows.find((r) => r.uid === replacing) ?? null : null;

  if (step === "saved" && saved) {
    const activate = `/workouts/programs/${saved.program.id}/activate?w=${encodeURIComponent(encodeWeekdays(saved.days))}`;
    return (
      <div className="space-y-5 pb-8" data-testid="builder-saved">
        <div className="flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-up text-white"><CheckIcon className="size-6" /></span>
          <div role="status">
            <p className="text-xl font-bold">Saved as your program</p>
            <p className="text-sm text-muted">The template is unchanged.</p>
          </div>
        </div>
        <div className="rounded-3xl bg-surface p-5 shadow-sm">
          <h1 className="text-2xl font-extrabold break-words">{saved.program.name}</h1>
          <p className="mt-1 text-sm text-muted">{saved.days.length} workout{saved.days.length === 1 ? "" : "s"} · {saved.days.map((d) => `${d.name}: ${dayList(d.weekdays)}`).join(" · ")}</p>
        </div>
        <div className="space-y-3 rounded-3xl bg-surface p-5 shadow-sm">
          <h2 className="text-xl font-extrabold">{hasActive ? "Make it your active program?" : "Start this program?"}</h2>
          {hasActive ? (
            <p className="text-sm text-muted">Next you&apos;ll see exactly what changes on your weekly schedule before anything does. Your past workouts, history and current program all stay saved.</p>
          ) : (
            <p className="text-sm text-muted">You have no active program. Next you&apos;ll see your week before anything changes.</p>
          )}
          <Link href={activate} className="flex min-h-13 items-center justify-center rounded-2xl bg-accent px-5 font-semibold text-accent-fg" data-testid="builder-activate">{hasActive ? "Yes, review and make it active" : "Review and start it"}</Link>
          <Link href={`/workouts/programs/${saved.program.id}`} className="flex min-h-13 items-center justify-center rounded-2xl border border-line bg-surface px-5 font-semibold" data-testid="builder-keep">{hasActive ? "Keep it saved, not active" : "Not now"}</Link>
          <p className="text-xs text-muted" data-testid="builder-weekdays-note">If you keep it for later, you&apos;ll confirm its weekdays when you make it active.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-44">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={back} aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-surface shadow-sm" data-testid="builder-back">
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span className="text-xs font-semibold text-muted">Step {n + 1} of {STEPS.length}{step === "edit" || step === "review" ? " · not saved" : ""}</span>
      </div>
      <div aria-hidden className="grid grid-cols-6 gap-1.5">{STEPS.map((s, i) => <span key={s} className={cx("h-1.5 rounded-full", i <= n ? "bg-accent" : "bg-line")} />)}</div>

      {step === "days" && (
        <section className="space-y-5" data-testid="builder-days">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight">Which days do you want to train?</h1>
            <p className="mt-2 text-muted">Tap your days. Any number from 1 to 7.</p>
          </div>
          <div className="rounded-3xl bg-surface p-4 shadow-sm">
            <div role="group" aria-label="Training days" className="grid grid-cols-7 gap-1.5">
              {WEEK_ORDER.map((d) => {
                const on = days.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} aria-label={WEEKDAYS[d]} data-testid="builder-day"
                    onClick={() => setDays((x) => (on ? x.filter((y) => y !== d) : [...x, d].sort((a, b) => a - b)))}
                    className={cx("h-12 min-w-0 rounded-full text-sm", on ? "bg-accent font-bold text-accent-fg" : "border border-line bg-surface text-muted")}>{WEEKDAYS_SHORT[d].slice(0, 2)}</button>
                );
              })}
            </div>
            <p className="mt-4 border-t border-line pt-3 text-center" data-testid="builder-day-count"><span className="text-4xl font-extrabold">{days.length}</span> <span className="font-semibold text-muted">day{days.length === 1 ? "" : "s"} a week</span></p>
          </div>
          {currentDays.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3">
              <span className="min-w-0 flex-1 text-sm">Your current schedule trains <strong>{dayList(currentDays)}</strong>.</span>
              <button type="button" onClick={() => setDays(currentDays)} className="min-h-11 shrink-0 rounded-xl bg-surface px-3 text-sm font-semibold text-accent-ink" data-testid="builder-use-current">Use those</button>
            </div>
          )}
          <Footer label={days.length ? dayList(days) : "Choose at least one day"} action="Continue" disabled={!days.length} onClick={() => { if (template && !template.fits.includes(days.length)) setTemplate(null); setStep("split"); }} />
        </section>
      )}

      {step === "split" && (
        <section className="space-y-4" data-testid="builder-split">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight">Pick a split</h1>
            <p className="mt-2 text-muted">These fit {days.length} day{days.length === 1 ? "" : "s"}: {dayList(days)}.</p>
          </div>
          <div role="radiogroup" aria-label="Split" className="space-y-3">
            {fits.map((t) => {
              const on = template?.id === t.id;
              const preview = Object.fromEntries(assignWeek(t, days).flatMap((w) => w.weekdays.map((d) => [d, t.workouts.find((x) => x.key === w.key)!.short])));
              return (
                <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => choose(t)} data-testid="builder-split-option"
                  className={cx("block w-full rounded-3xl border-2 bg-surface p-4 text-left shadow-sm", on ? "border-accent" : "border-transparent")}>
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-xl font-extrabold">{t.name}</span>
                    <span aria-hidden className={cx("size-6 shrink-0 rounded-full", on ? "border-[7px] border-accent" : "border-2 border-line-strong")} />
                  </span>
                  <span className="mt-1 block text-sm text-muted">{t.summary}</span>
                  <span className="mt-3 grid grid-cols-7 gap-1.5">
                    {WEEK_ORDER.map((d) => (
                      <span key={d} className="flex min-w-0 flex-col items-center gap-1">
                        <span className={cx("flex h-9 w-full items-center justify-center rounded-lg text-[11px] font-bold", preview[d] ? "bg-hero text-hero-fg" : "bg-surface-2")}>{preview[d] ?? ""}</span>
                        <span className="text-[11px] text-muted">{WEEKDAYS_SHORT[d].slice(0, 2)}</span>
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <Footer label={template ? template.name : "Choose a split"} action="Continue" disabled={!template} onClick={arrange} />
        </section>
      )}

      {step === "week" && template && (
        <section className="space-y-4" data-testid="builder-week">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight">Arrange your week</h1>
            <p className="mt-2 text-muted">Tap two days to swap their workouts.</p>
          </div>
          <ol className="space-y-2.5">
            {WEEK_ORDER.filter((d) => assign[d]).map((d) => {
              const w = works[assign[d]];
              const sel = swapFrom === d;
              return (
                <li key={d}>
                  <button type="button" aria-pressed={sel} onClick={() => tapDay(d)} data-testid="builder-week-day"
                    className={cx("flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 bg-surface px-4 py-3 text-left shadow-sm", sel ? "border-accent" : "border-transparent")}>
                    <span className="w-12 shrink-0 text-sm font-semibold text-muted">{WEEKDAYS_SHORT[d]}</span>
                    <span className="min-w-0 flex-1"><span className="block font-extrabold break-words">{w.name}</span><span className="block text-xs text-muted">{w.muscles}</span></span>
                  </button>
                </li>
              );
            })}
          </ol>
          {swapFrom !== null && <p role="status" className="rounded-2xl bg-hero px-4 py-3 text-sm text-hero-fg">{works[assign[swapFrom]].name} on {WEEKDAYS[swapFrom]} selected. Tap another day to swap with it.</p>}
          {backToBack.length > 0 && (
            <p className="rounded-2xl bg-[#f4ebe1] px-4 py-3 text-sm text-fg" data-testid="builder-spacing-note">
              {backToBack.map((b) => `${WEEKDAYS[b.first]} and ${WEEKDAYS[b.second]}`).join(", ")}: similar workouts back to back. That&apos;s your choice; it&apos;s only a note.
            </p>
          )}
          <Footer label={`${week.length} workout${week.length === 1 ? "" : "s"} · ${days.length} day${days.length === 1 ? "" : "s"}`} action="Continue" onClick={() => setStep("exercises")} />
        </section>
      )}

      {step === "exercises" && template && (
        <section className="space-y-4" data-testid="builder-exercises">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight">Your exercises</h1>
            <p className="mt-2 text-muted">A ready list for each workout. No weights are filled in. Change anything next.</p>
          </div>
          {week.map((w) => (
            <div key={w.key} className="rounded-3xl bg-surface p-4 shadow-sm">
              <p className="text-lg font-extrabold break-words">{works[w.key].name}</p>
              <p className="text-sm text-muted">{dayList(w.weekdays)}</p>
              <ol className="mt-3 space-y-1.5">
                {works[w.key].rows.map((r) => (
                  <li key={r.uid} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-medium break-words">{r.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{r.sets} × {repsLabel(r)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <Footer label={`${week.reduce((a, w) => a + works[w.key].rows.length, 0)} exercises`} action="Make it yours" onClick={() => setStep("edit")} />
        </section>
      )}

      {step === "edit" && template && works[tab] && (
        <section className="space-y-4" data-testid="builder-edit">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight">Make it yours</h1>
            <p className="mt-2 text-muted">Change any number, swap any exercise. Sets 1–20, reps 1–100.</p>
          </div>
          <div role="tablist" aria-label="Workouts" className="flex gap-1 overflow-x-auto rounded-2xl bg-line/60 p-1">
            {week.map((w) => (
              <button key={w.key} type="button" role="tab" aria-selected={tab === w.key} onClick={() => setTab(w.key)} data-testid="builder-tab"
                className={cx("min-h-11 min-w-0 flex-1 rounded-xl px-3 text-sm whitespace-nowrap", tab === w.key ? "bg-surface font-bold shadow-sm" : "font-medium text-muted")}>{works[w.key].name || "Untitled"}</button>
            ))}
          </div>
          <div className="flex items-center gap-3 rounded-3xl bg-surface p-4 shadow-sm">
            <Input aria-label="Workout name" value={works[tab].name} maxLength={80} onChange={(e) => setWorks((w) => ({ ...w, [tab]: { ...w[tab], name: e.target.value } }))} className="min-w-0 flex-1 text-lg font-bold" data-testid="builder-workout-name" />
            <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-ink">{dayList(week.find((w) => w.key === tab)?.weekdays ?? [])}</span>
          </div>
          <ul className="space-y-2.5">
            {works[tab].rows.map((r) => (
              <li key={r.uid} className="space-y-2.5 rounded-2xl bg-surface p-3 shadow-sm" data-testid="builder-row">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(r.uid)} className="min-w-0 flex-1 text-left" data-testid="builder-row-open">
                    <span className="block font-bold leading-snug break-words">{r.name}</span>
                    <span className="block text-xs text-muted">{r.exerciseId ? `${r.muscle ? MUSCLE_LABELS[r.muscle as keyof typeof MUSCLE_LABELS] : ""}${r.equipment ? ` · ${EQUIPMENT_LABELS[r.equipment as Equipment]}` : ""}` : "Not in your library: choose an exercise"}{r.rest !== null ? ` · rest ${restLabel(r.rest)}` : ""}{r.weightKg !== null ? ` · ${fmtWeight(r.weightKg, defaultUnit)}` : ""}</span>
                  </button>
                  {r.replaced && <span className="shrink-0 rounded-lg bg-[#f4ebe1] px-2 py-0.5 text-[11px] font-bold text-down">Replaced</span>}
                  <button type="button" onClick={() => setReplacing(r.uid)} aria-label={`Replace ${r.name}`} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-accent-ink" data-testid="builder-row-replace">
                    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h13l-3-3M20 17H7l3 3" /></svg>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Stepper label="sets" value={`${r.sets}`} onMinus={() => setSets(tab, r, r.sets - 1)} onPlus={() => setSets(tab, r, r.sets + 1)} minusOff={r.sets <= BUILDER_LIMITS.sets.min} plusOff={r.sets >= BUILDER_LIMITS.sets.max} testId="builder-sets" />
                  <Stepper label="reps" value={repsLabel(r)} onMinus={() => setReps(tab, r, shiftReps(r.repsMin, r.repsMax, -1))} onPlus={() => setReps(tab, r, shiftReps(r.repsMin, r.repsMax, 1))} minusOff={r.repsMin <= BUILDER_LIMITS.reps.min} plusOff={r.repsMax >= BUILDER_LIMITS.reps.max} testId="builder-reps" />
                </div>
                {r.warn && (
                  <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f4ebe1] px-3 py-2 text-sm" data-testid="builder-warn">
                    <span className="min-w-0 flex-1">{r.warn.kind === "sets" ? `${r.sets} sets is more than ${BUILDER_LIMITS.sets.warnAbove} for one exercise.` : `Up to ${r.repsMax} reps is more than ${BUILDER_LIMITS.reps.warnAbove}.`} Keep it?</span>
                    <button type="button" className="min-h-11 rounded-lg bg-surface px-3 font-semibold" onClick={() => updateRow(tab, r.uid, (x) => ({ ...x, warn: null }))} data-testid="builder-warn-keep">Keep</button>
                    <button type="button" className="min-h-11 rounded-lg bg-surface px-3 font-semibold" onClick={() => updateRow(tab, r.uid, (x) => ({ ...x, ...x.warn!.prev, warn: null }))} data-testid="builder-warn-undo">Undo</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setAdding(true)} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong font-semibold text-accent-ink" data-testid="builder-add">
            <PlusIcon className="size-5" />Add exercise
          </button>
          <Footer label={`${week.length} workout${week.length === 1 ? "" : "s"} · ${dayList(days)}`} sub="Name it next" action="Review" disabled={week.some((w) => works[w.key].rows.some((r) => r.warn))} onClick={() => setStep("review")} />
        </section>
      )}

      {step === "review" && template && (
        <section className="space-y-4" data-testid="builder-review">
          <h1 className="text-3xl font-extrabold leading-tight">Name your program</h1>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-muted">Program name</span>
            <Input value={programName} maxLength={60} onChange={(e) => setProgramName(e.target.value)} data-testid="builder-program-name" className="text-lg font-bold" />
          </label>
          <div className="rounded-3xl bg-hero p-4 text-hero-fg">
            {week.map((w, i) => (
              <div key={w.key} className={cx("flex items-center gap-3 py-2.5", i > 0 && "border-t border-white/10")}>
                <span className="w-24 shrink-0 text-sm font-semibold text-hero-muted">{dayList(w.weekdays)}</span>
                <span className="min-w-0 flex-1 font-extrabold break-words">{works[w.key].name}</span>
                <span className="shrink-0 text-sm text-hero-muted">{works[w.key].rows.length} ex.</span>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted">Saving makes your own program. Your weekly schedule doesn&apos;t change, and it isn&apos;t made active until you say so.</p>
          {problems.length > 0 && <ul className="space-y-1" data-testid="builder-problems">{problems.map((p) => <li key={p}><ErrorText>{p}</ErrorText></li>)}</ul>}
          {error && <ErrorText>{error}</ErrorText>}
          <Footer label={`${week.reduce((a, w) => a + works[w.key].rows.length, 0)} exercises`} action={busy ? "Saving…" : "Save"} disabled={busy || problems.length > 0 || !programName.trim()} onClick={save} testId="builder-save" />
        </section>
      )}

      {editRow && (
        <EditSheet row={editRow} unit={defaultUnit} index={works[tab].rows.indexOf(editRow)} count={works[tab].rows.length} workout={works[tab].name}
          onClose={() => setEditing(null)}
          onSets={(v) => setSets(tab, editRow, v)}
          onReps={(min, max) => setReps(tab, editRow, { min, max })}
          onChange={(f) => updateRow(tab, editRow.uid, f)}
          onMove={(by) => move(tab, editRow.uid, by)}
          onReplace={() => { setEditing(null); setReplacing(editRow.uid); }}
          onRemove={() => { setWorks((w) => ({ ...w, [tab]: { ...w[tab], rows: w[tab].rows.filter((r) => r.uid !== editRow.uid) } })); setEditing(null); }} />
      )}
      {replaceRow && <ReplaceSheet row={replaceRow} library={library} gyms={gyms} onClose={() => setReplacing(null)} onPick={(e) => { pick(tab, replaceRow.uid, e); setReplacing(null); }} />}
      <ExercisePicker open={adding} exercises={library} onClose={() => setAdding(false)} onPick={(e) => { pick(tab, null, e); setAdding(false); }} />
    </div>
  );
}

const systemOf = (unit: "lb" | "kg") => (unit === "kg" ? "METRIC" : "IMPERIAL");
const fmtWeight = (kg: number, unit: "lb" | "kg") => formatLoad(kg, systemOf(unit));

function Footer({ label, sub, action, onClick, disabled, testId = "builder-continue" }: { label: string; sub?: string; action: string; onClick: () => void; disabled?: boolean; testId?: string }) {
  return (
    <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-3xl border border-line bg-surface/95 p-2.5 shadow-lg backdrop-blur">
      <span className="min-w-0 flex-1 pl-2">
        <span className="block truncate text-sm font-semibold">{label}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      <Button onClick={onClick} disabled={disabled} className="min-h-12 shrink-0 px-5" data-testid={testId}>{action}</Button>
    </div>
  );
}

function Stepper({ label, value, onMinus, onPlus, minusOff, plusOff, testId }: { label: string; value: string; onMinus: () => void; onPlus: () => void; minusOff?: boolean; plusOff?: boolean; testId: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-surface-2 p-1" data-testid={testId}>
      <button type="button" aria-label={`Fewer ${label}`} disabled={minusOff} onClick={onMinus} className="size-11 rounded-lg bg-surface text-xl font-bold shadow-sm disabled:opacity-40" data-testid={`${testId}-minus`}>−</button>
      <span className="min-w-0 text-center leading-tight"><span className="block text-lg font-extrabold tabular-nums" data-testid={`${testId}-value`}>{value}</span><span className="block text-[11px] text-muted">{label}</span></span>
      <button type="button" aria-label={`More ${label}`} disabled={plusOff} onClick={onPlus} className="size-11 rounded-lg bg-surface text-xl font-bold shadow-sm disabled:opacity-40" data-testid={`${testId}-plus`}>+</button>
    </div>
  );
}

function EditSheet({ row, unit: initialUnit, index, count, workout, onClose, onSets, onReps, onChange, onMove, onReplace, onRemove }: {
  row: Row; unit: "lb" | "kg"; index: number; count: number; workout: string; onClose: () => void;
  onSets: (v: number) => void; onReps: (min: number, max: number) => void; onChange: (f: (r: Row) => Row) => void; onMove: (by: -1 | 1) => void; onReplace: () => void; onRemove: () => void;
}) {
  const [unit, setUnit] = useState(initialUnit);
  const shown = row.weightKg === null ? "" : String(toDisplayLoad(row.weightKg, systemOf(unit)));
  const [text, setText] = useState(shown);
  const typedKg = unit === "kg" ? parseNum(text) : poundsToKg(parseNum(text));
  const badWeight = text.trim() !== "" && !(typedKg >= 0 && typedKg <= 1000);
  const setWeight = (v: string, u = unit) => {
    setText(v);
    const num = parseNum(v);
    onChange((r) => ({ ...r, weightKg: v.trim() === "" || !Number.isFinite(num) || num < 0 || (u === "kg" ? num : poundsToKg(num)) > 1000 ? null : u === "kg" ? Math.round(num * 100) / 100 : poundsToKg(num) }));
  };
  return (
    <Sheet open title={row.name} onClose={onClose}>
      <div className="space-y-4" data-testid="builder-edit-sheet">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{workout} · exercise {index + 1} of {count}</p>
        <div className="grid grid-cols-3 gap-2">
          <Stepper label="sets" value={`${row.sets}`} onMinus={() => onSets(row.sets - 1)} onPlus={() => onSets(row.sets + 1)} minusOff={row.sets <= 1} plusOff={row.sets >= BUILDER_LIMITS.sets.max} testId="sheet-sets" />
          <Stepper label="reps from" value={`${row.repsMin}`} onMinus={() => onReps(row.repsMin - 1, row.repsMax)} onPlus={() => onReps(row.repsMin + 1, Math.max(row.repsMax, row.repsMin + 1))} minusOff={row.repsMin <= 1} plusOff={row.repsMin >= BUILDER_LIMITS.reps.max} testId="sheet-reps-min" />
          <Stepper label="reps to" value={`${row.repsMax}`} onMinus={() => onReps(row.repsMin, row.repsMax - 1)} onPlus={() => onReps(row.repsMin, row.repsMax + 1)} minusOff={row.repsMax <= row.repsMin} plusOff={row.repsMax >= BUILDER_LIMITS.reps.max} testId="sheet-reps-max" />
        </div>
        <p className="text-xs text-muted">Sets 1–20 · reps 1–100. We ask before more than 8 sets or 30 reps.</p>
        <div>
          <label htmlFor="builder-weight" className="mb-2 block text-sm font-semibold text-muted">Target weight <span className="font-normal">(optional)</span></label>
          <div className="flex gap-2">
            <Input id="builder-weight" inputMode="decimal" value={text} onChange={(e) => setWeight(e.target.value)} className="min-w-0 flex-1" data-testid="sheet-weight" />
            <div role="group" aria-label="Unit" className="grid w-28 shrink-0 grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
              {(["lb", "kg"] as const).map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} onClick={() => { setUnit(u); if (text) setWeight(text, u); }} className={cx("rounded-lg text-sm", unit === u ? "bg-surface font-bold shadow-sm" : "text-muted")}>{u}</button>
              ))}
            </div>
          </div>
          {badWeight && <p role="alert" className="mt-1 text-sm text-down" data-testid="sheet-weight-error">Enter a number up to 1000 kg, or leave it empty. Until then no target weight is saved.</p>}
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">Rest between sets</p>
          <div className="grid grid-cols-4 gap-1.5">
            {REST_CHOICES.map((s) => (
              <button key={String(s)} type="button" aria-pressed={row.rest === s} onClick={() => onChange((r) => ({ ...r, rest: s }))} data-testid="sheet-rest"
                className={cx("min-h-11 rounded-xl text-sm", row.rest === s ? "bg-hero font-bold text-hero-fg" : "border border-line bg-surface")}>{restLabel(s)}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={index === 0} onClick={() => onMove(-1)} data-testid="sheet-up">Move up</Button>
          <Button variant="secondary" disabled={index === count - 1} onClick={() => onMove(1)} data-testid="sheet-down">Move down</Button>
          <Button variant="secondary" onClick={onReplace} data-testid="sheet-replace">Replace</Button>
          <Button variant="secondary" onClick={onRemove} data-testid="sheet-remove">Remove</Button>
        </div>
        <Button onClick={onClose} className="w-full" data-testid="sheet-done">Done</Button>
      </div>
    </Sheet>
  );
}

function ReplaceSheet({ row, library, gyms, onClose, onPick }: { row: Row; library: ExerciseOption[]; gyms: Gym[]; onClose: () => void; onPick: (e: ExerciseOption) => void }) {
  const [gymId, setGymId] = useState(gyms[0]?.id ?? "");
  const [own, setOwn] = useState<"search" | "map" | null>(null);
  const gym = gyms.find((g) => g.id === gymId) ?? null;
  const planned = row.exerciseId ? library.find((e) => e.id === row.exerciseId) : undefined;
  // The same reviewed movement-pattern alternatives the workout swap uses; never "unavailable" when the gym's equipment isn't set up.
  const alts = planned ? findAlternatives(planned, library.map((e) => ({ ...e, equipment: e.equipment as Equipment })), { equipment: gym && gym.kinds.length ? (gym.kinds as Equipment[]) : null }) : [];
  return (
    <>
      <Sheet open={!own} title={`Replace ${row.name}`} onClose={onClose}>
        <div className="space-y-3" data-testid="builder-replace">
          <PickerEntry onOpen={setOwn} searchTestId="replace-choose-own" />
          {gyms.length > 0 && (
            <label className="block text-sm">
              <span className="mb-1 block font-semibold text-muted">Gym</span>
              <Select value={gymId} onChange={(e) => setGymId(e.target.value)} data-testid="replace-gym">
                <option value="">No gym chosen</option>
                {gyms.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Select>
            </label>
          )}
          <p className="text-sm text-muted">Same movement first.{gym ? (gym.kinds.length ? ` Marked by what ${gym.name} has.` : ` ${gym.name}'s equipment isn't set up, so availability isn't known.`) : ""} Sets and reps stay.</p>
          {alts.length === 0 && <p className="text-sm">No reviewed alternative for this exercise. Choose one yourself, above.</p>}
          <ul className="space-y-1.5">
            {alts.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onPick(library.find((e) => e.id === a.id)!)} data-testid="replace-option"
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-left">
                  <span className="min-w-0 flex-1"><span className="block font-semibold break-words">{a.name}</span><span className="block text-xs text-muted">{EQUIPMENT_LABELS[a.equipment]}{a.needs ? ` · needs ${a.needs}` : ""}</span></span>
                  {gym && gym.kinds.length > 0 && <span className={cx("shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold", a.available ? "bg-[#e6f0ea] text-up" : "bg-surface text-muted")}>{a.available ? `At ${gym.name}` : `Not at ${gym.name}`}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
      <ExercisePicker open={own !== null} startOn={own ?? "search"} exercises={library} onClose={() => setOwn(null)} onPick={onPick} />
    </>
  );
}

