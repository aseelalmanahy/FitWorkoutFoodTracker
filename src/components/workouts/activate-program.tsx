"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { buildWeek, MAX_PER_DAY, scheduleChanges } from "@/lib/active-program";
import { WEEK_ORDER, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/time";
import { Button, Card, ErrorText, cx } from "@/components/ui";
import { DateRangePicker } from "@/components/date-range-picker";
import { DURATION_WEEKS, daysBetween, endForWeeks, periodProblem } from "@/lib/program-run";
import { addDays } from "@/lib/nutrition";

type Day = { id: string; name: string; exercises: number };
const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
type Slot = { weekday: number; position: number; templateId: string; name: string; program: string | null };

/**
 * UI-06: the preview before a program becomes the active one. Each workout day gets its weekdays (suggested, and
 * changeable); the exact changes to the weekly schedule are listed, removals first; nothing happens until Confirm.
 */
export function ActivateProgram({ programId, programName, days, proposed, current, version, alreadyActive, run = null, ending = null, today }: {
  programId: string; programName: string; days: Day[]; proposed: Record<string, number[]>; current: Slot[]; version: string; alreadyActive: boolean;
  /** The period this program already has running, kept unless the person chooses another length. */
  run?: { start: string; end: string; week: number; weeks: number; ended: boolean; notStarted: boolean } | null;
  /** Another program's running period, which this ends whatever length is chosen. */
  ending?: { name: string; start: string; end: string; ended: boolean; notStarted: boolean } | null;
  /** The person's local date: a timed program starts today unless they choose custom dates. */
  today: string;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState(proposed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  // CR-0027: ongoing (no end date) is the default, unless a period is running: that's then kept (QA17-1).
  const [length, setLength] = useState<"keep" | "ongoing" | "timed">(run ? "keep" : "ongoing");
  const timed = length === "timed";
  const [weeks, setWeeks] = useState<number | "custom">(6);
  const [custom, setCustom] = useState({ start: today, end: endForWeeks(today, 10) });
  const period = weeks === "custom" ? custom : { start: today, end: endForWeeks(today, weeks) };
  const periodError = timed ? periodProblem(period.start, period.end, today) : null;
  const dayIds = days.map((d) => d.id);
  const nameOf = (id: string) => days.find((d) => d.id === id)?.name ?? current.find((s) => s.templateId === id)?.name ?? "A workout";

  const plan = useMemo(() => {
    try {
      const week = buildWeek(dayIds, chosen);
      return { week, ...scheduleChanges(current, week), problem: null as string | null };
    } catch (e) { return { week: null, removed: [], added: [], problem: (e as Error).message }; }
  }, [chosen, current, dayIds]);
  const kept = current.filter((s) => !plan.removed.some((r) => r.weekday === s.weekday && r.templateId === s.templateId));

  const toggle = (id: string, d: number) => setChosen((c) => {
    const has = (c[id] ?? []).includes(d);
    return { ...c, [id]: has ? c[id].filter((x) => x !== d) : [...(c[id] ?? []), d].sort() };
  });

  async function confirm() {
    setBusy(true); setError(null);
    try {
      await api("POST", `/api/programs/${programId}/activate`, { weekdays: chosen, version, duration: timed ? { kind: "timed", ...period } : { kind: length } });
      router.replace("/workouts");
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setStale(true);
      setError(e instanceof ApiError ? e.message : "That couldn't be saved. Try again.");
      setBusy(false);
    }
  }

  const slotLabel = (s: { weekday: number; templateId: string }) => {
    const c = current.find((x) => x.templateId === s.templateId);
    return <>{WEEKDAYS[s.weekday]}: <strong className="text-fg">{nameOf(s.templateId)}</strong>{c && c.program !== programName && <span> ({c.program ?? "individual plan"})</span>}</>;
  };

  return (
    <div className="space-y-5">
      {alreadyActive && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-ink">This is already your active program. Confirming again sets its weekdays as chosen below.</p>}
      <section aria-labelledby="days-title">
        <h2 id="days-title" className="mb-2 font-semibold">1. Choose the days for each workout</h2>
        <p className="mb-3 text-sm text-muted">Suggested from your current schedule, or spread across the week. Change any of them. A workout with no day stays in the program and can still be started at any time.</p>
        <p className="mb-3 text-sm font-medium text-fg" data-testid="activate-help">Select one or more days. Select a day again to remove it.</p>
        <div className="space-y-2">
          {days.map((d, i) => (
            <Card key={d.id} className="p-4" data-testid="activate-day">
              <p className="font-semibold break-words"><span className="text-muted">{i + 1}.</span> {d.name}</p>
              <p className="mb-2 text-xs text-muted">{d.exercises} exercise{d.exercises === 1 ? "" : "s"}</p>
              <div role="group" aria-label={`Days for ${d.name}`} className="flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((k) => {
                  const w = WEEKDAYS_SHORT[k];
                  const on = (chosen[d.id] ?? []).includes(k);
                  return (
                    <button key={w} type="button" aria-pressed={on} aria-label={`${WEEKDAYS[k]}${on ? ", selected" : ""}`} onClick={() => toggle(d.id, k)} data-testid="activate-weekday"
                      className={cx("min-w-11 rounded-full border px-2.5 py-1.5 text-sm", on ? "border-accent bg-accent text-accent-fg font-semibold" : "border-line text-muted hover:text-fg")}>{w}</button>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="changes-title" data-testid="activate-changes">
        <h2 id="changes-title" className="mb-2 font-semibold">2. Check the changes to your weekly schedule</h2>
        {plan.problem ? <ErrorText>{plan.problem} At most {MAX_PER_DAY} workouts a day.</ErrorText> : (
          <Card className="space-y-3 p-4 text-sm">
            <div data-testid="activate-removed">
              <p className="font-semibold">{plan.removed.length ? `Removed from the schedule (${plan.removed.length})` : "Nothing removed from the schedule"}</p>
              {plan.removed.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">{plan.removed.map((s) => <li key={`${s.weekday}-${s.templateId}`}>{slotLabel(s)}</li>)}</ul>}
              {plan.removed.length > 0 && <p className="mt-1 text-xs text-muted">Only the schedule entries go. Those plans, their exercises and their workout history all stay.</p>}
            </div>
            <div data-testid="activate-added">
              <p className="font-semibold">{plan.added.length ? `Added (${plan.added.length})` : "Nothing added"}</p>
              {plan.added.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">{plan.added.map((s) => <li key={`${s.weekday}-${s.templateId}`}>{slotLabel(s)}</li>)}</ul>}
            </div>
            <div>
              <p className="font-semibold">{kept.length ? `Unchanged (${kept.length})` : "Nothing unchanged"}</p>
              {kept.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">{kept.map((s) => <li key={`${s.weekday}-${s.templateId}`}>{slotLabel(s)}</li>)}</ul>}
            </div>
          </Card>
        )}
      </section>

      <section aria-labelledby="length-title" data-testid="activate-length">
        <h2 id="length-title" className="mb-2 font-semibold">3. How long will you follow it?</h2>
        <div role="radiogroup" aria-labelledby="length-title" className="space-y-2">
          {([
            ...(run ? [["keep", "Keep the current period", `${longDate(run.start)} to ${longDate(run.end)}${run.ended ? ", now over" : run.notStarted ? "" : `, week ${run.week} of ${run.weeks}`}. It's still counted against the days it started with.`]] as const : []),
            ["ongoing", "Ongoing", "No end date. It stays active until you change it, as now."],
            ["timed", run ? "Start a new period" : "Set a duration", "A fixed period, with a results report at the end."],
          ] as const).map(([v, title, help]) => (
            <button key={v} type="button" role="radio" aria-checked={length === v} onClick={() => setLength(v)} data-testid={`length-${v}`}
              className={cx("flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left", length === v ? "border-2 border-accent bg-accent-soft" : "border-line bg-surface")}>
              <span aria-hidden className={cx("size-5 shrink-0 rounded-full", length === v ? "border-[6px] border-accent" : "border-2 border-line-strong")} />
              <span><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{help}</span></span>
            </button>
          ))}
        </div>
        {run && length !== "keep" && <p className="mt-2 text-sm font-medium text-fg" role="status" data-testid="length-ends-run">This ends the current period today. Its report stays in Workouts.</p>}
        {timed && (
          <Card className="mt-2 space-y-3 p-4" data-testid="length-options">
            <div role="group" aria-label="Duration" className="grid grid-cols-5 gap-1.5">
              {[...DURATION_WEEKS, "custom" as const].map((w) => (
                <button key={w} type="button" aria-pressed={weeks === w} onClick={() => setWeeks(w)} data-testid={`length-${w}`}
                  className={cx("min-h-11 rounded-xl text-sm font-semibold", weeks === w ? "bg-accent text-accent-fg" : "border border-line bg-surface-2 text-fg")}>{w === "custom" ? "Custom" : `${w} wk`}</button>
              ))}
            </div>
            {weeks === "custom" ? (
              <DateRangePicker from={custom.start} to={custom.end} min={addDays(today, -60)} labels={["Start", "End"]} testId="length-dates"
                validate={(f, t) => periodProblem(f, t, today)} onChange={(f, t) => setCustom({ start: f, end: t })} />
            ) : (
              <div className="grid grid-cols-2 gap-2 text-center" data-testid="length-dates">
                {([["Start", period.start], ["End", period.end]] as const).map(([l, d]) => (
                  <div key={l} className="rounded-xl bg-surface-2 px-3 py-2"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{l}</p><p className="font-semibold" data-testid={`length-${l.toLowerCase()}`}>{longDate(d)}</p></div>
                ))}
              </div>
            )}
            <p className="text-sm text-muted" data-testid="length-summary">{periodError ?? `${Math.ceil((daysBetween(period.start, period.end) + 1) / 7)} weeks, ${longDate(period.start)} to ${longDate(period.end)}. You can extend it or finish early later.`}</p>
          </Card>
        )}
      </section>

      {ending && (
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-ink" data-testid="activate-ends-other">
          {ending.notStarted
            ? <>This cancels the period planned for <strong>{ending.name}</strong> ({longDate(ending.start)} to {longDate(ending.end)}), which hasn&apos;t started.</>
            : ending.ended
              ? <>Your period of <strong>{ending.name}</strong> ended on {longDate(ending.end)}. It&apos;s recorded as completed, and its report stays in Workouts.</>
              : <>This ends your current period of <strong>{ending.name}</strong> ({longDate(ending.start)} to {longDate(ending.end)}) today. It can&apos;t be resumed. Its report stays in Workouts.</>}
        </p>
      )}
      <p className="text-sm text-muted">Completed workouts and progress don&apos;t change. Other programs and plans stay saved, and you can still start any of them when you like.</p>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex flex-wrap gap-2">
        {stale ? (
          <Button onClick={() => router.refresh()} data-testid="activate-reload">Show the updated preview</Button>
        ) : (
          <Button onClick={confirm} disabled={busy || !!plan.problem || !!periodError} data-testid="activate-confirm">{busy ? "Saving…" : "Activate program"}</Button>
        )}
        <Button variant="secondary" onClick={() => router.back()} disabled={busy}>Cancel</Button>
      </div>
    </div>
  );
}
