"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { Button, ErrorText, cx } from "@/components/ui";
import { addDays } from "@/lib/nutrition";
import { daysBetween, extendedEnd } from "@/lib/program-run";

export type RunProgress = {
  id: string; start: string; end: string; weeks: number; week: number; daysLeft: number; notStarted: boolean; ended: boolean; startsIn: number;
  doneSoFar: number; scheduledSoFar: number; scheduledTotal: number; percent: number | null;
};

const day = (d: string, year = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });

/**
 * CR-0027: a timed program's place in its period, on the active program card; and, once its end date has passed, the
 * "period has ended" choices (also on Today). Every change is the person's own choice; nothing ends by itself.
 */
export function ProgramRunPanel({ p, today, compact = false }: { p: RunProgress; today: string; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extending, setExtending] = useState(false);
  const [endInput, setEndInput] = useState(addDays(p.end > today ? p.end : today, 14));

  async function act(body: object, then?: string) {
    setBusy(true); setError(null);
    try {
      await api("PATCH", `/api/program-runs/${p.id}`, body);
      if (then) router.push(then); else { setExtending(false); router.refresh(); }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That couldn't be saved. Try again.");
    } finally { setBusy(false); }
  }
  const finish = () => act({ action: "finish" }, `/workouts/programs/reports/${p.id}`);
  const finishEarly = () => {
    // Not started yet: there's nothing to report on, so it ends without a report.
    if (p.notStarted) { if (confirm(`End this program period before it starts? It was planned to start ${day(p.start)}. Your weekly schedule stays as it is.`)) void act({ action: "finish" }); return; }
    const early = daysBetween(today, p.end);
    if (early <= 0) { if (confirm("Finish this program? Today is its last day. Missed workouts stay missed.")) void finish(); return; }
    if (confirm(`Finish this program early? It was planned to end ${day(p.end)}; finishing today is ${early} day${early === 1 ? "" : "s"} early, and the report will say so. Missed workouts stay missed.`)) void finish();
  };
  const extendBy = (weeks: number) => act({ action: "extend", end: extendedEnd(p.end, today, weeks) });

  const extendPanel = extending && (
    <div className="space-y-2 rounded-xl bg-surface-2 p-3" data-testid="run-extend">
      <p className="text-sm font-semibold">Extend to a new end date</p>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 4].map((w) => <Button key={w} variant="secondary" size="sm" disabled={busy} onClick={() => extendBy(w)} data-testid={`run-extend-${w}`}>+{w} wk</Button>)}
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">Or end on
        <input type="date" value={endInput} min={p.end < today ? today : addDays(p.end, 1)} onChange={(e) => setEndInput(e.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-2" data-testid="run-extend-date" />
        <Button size="sm" disabled={busy || !endInput} onClick={() => act({ action: "extend", end: endInput })} data-testid="run-extend-save">Save</Button>
      </label>
      <p className="text-xs text-muted">Your workouts so far stay part of it; only the end date moves.</p>
    </div>
  );

  if (p.ended) {
    return (
      <div className={cx("space-y-3", compact ? "" : "border-t border-line p-4")} data-testid="run-ended">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent-ink">Program period ended</p>
        <p className="text-lg font-bold leading-snug">Your program period has ended. Review results</p>
        <p className="text-sm text-muted">{day(p.start)} – {day(p.end)} · {p.doneSoFar} of {p.scheduledTotal} scheduled workouts done.</p>
        <Button size="lg" className="w-full" disabled={busy} onClick={finish} data-testid="run-finish">Finish program &amp; view report</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => setExtending((v) => !v)} aria-expanded={extending} data-testid="run-extend-open">Extend program</Button>
          <Button variant="secondary" disabled={busy} onClick={() => act({ action: "ongoing" })} data-testid="run-ongoing">Continue as ongoing</Button>
        </div>
        <p className="text-xs text-muted">If you continue as ongoing, this period&apos;s report is kept in Workouts, under Program reports.</p>
        {extendPanel}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    );
  }
  if (compact) return null;

  return (
    <div className="space-y-3 border-t border-line p-4" data-testid="run-progress">
      <p className="text-sm text-muted" data-testid="run-dates">{p.weeks} weeks · {day(p.start)} – {day(p.end, true)}</p>
      {p.notStarted ? (
        <p className="font-semibold" data-testid="run-week">Starts {day(p.start)}, in {p.startsIn} day{p.startsIn === 1 ? "" : "s"}</p>
      ) : (
        <div>
          <div className="flex items-baseline justify-between text-sm"><span className="font-semibold" data-testid="run-week">Week {p.week} of {p.weeks}</span><span className="text-muted" data-testid="run-left">{p.daysLeft === 0 ? "Last day" : `${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left`}</span></div>
          <div aria-hidden className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${p.weeks}, minmax(0, 1fr))` }}>
            {Array.from({ length: p.weeks }, (_, i) => <span key={i} className={cx("h-2 rounded-full", i + 1 < p.week ? "bg-accent" : i + 1 === p.week ? "bg-accent/55" : "bg-surface-2")} />)}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">Workouts so far</p><p className="num mt-0.5 text-xl font-bold" data-testid="run-so-far">{p.doneSoFar} <span className="text-sm font-medium text-muted">of {p.scheduledSoFar} scheduled</span></p></div>
        <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">Whole program</p><p className="num mt-0.5 text-xl font-bold" data-testid="run-total">{p.doneSoFar} <span className="text-sm font-medium text-muted">of {p.scheduledTotal}</span></p></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => setExtending((v) => !v)} aria-expanded={extending} data-testid="run-extend-open">Extend</Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={finishEarly} data-testid="run-finish-early">{p.notStarted ? "End period" : p.daysLeft === 0 ? "Finish" : "Finish early"}</Button>
      </div>
      {extendPanel}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
