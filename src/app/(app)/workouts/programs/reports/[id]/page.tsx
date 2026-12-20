import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/server/profile";
import { buildReport } from "@/lib/server/program-runs";
import { STATUS_TEXT, daysBetween } from "@/lib/program-run";
import { formatLocalDate, WEEKDAYS_SHORT, weekPos } from "@/lib/time";
import { massUnit, toDisplayLoad, toDisplayMass, type UnitSystem } from "@/lib/units";
import { fmtKcal } from "@/lib/nutrition";
import { ButtonLink, Card, PageHeader, cx } from "@/components/ui";
import { ReportPrintButton } from "@/components/workouts/report-print-button";
import { PrDetails, PrHelp } from "@/components/pr-details";
import { Page } from "@/components/page";

export const metadata = { title: "Program report" };

const day = (d: string, year = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const signed = (n: number, digits = 0) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(digits)}`;

function setText(s: { reps: number; weightKg: number } | null, units: UnitSystem) {
  if (!s) return "—";
  return s.weightKg > 0 ? `${toDisplayLoad(s.weightKg, units)}×${s.reps}` : `${s.reps} reps`;
}

/**
 * CR-0027: what a finished program period actually produced, from recorded workouts, records, weigh-ins and food logs
 * only. Missing data says so; nothing is estimated or filled in, and workouts outside the program or its dates don't count.
 */
export default async function ProgramReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, profile } = await requireProfile();
  const r = await buildReport(user.id, profile, id);
  if (!r) notFound();
  const units = profile.unitSystem, mu = massUnit(units), tz = profile.timezone;
  const { run, overview } = r;
  const statusLine = run.status === "EARLY" ? `${STATUS_TEXT.EARLY}, ${run.earlyDays} day${run.earlyDays === 1 ? "" : "s"} before the planned end` : STATUS_TEXT[run.status];
  const maxWeek = Math.max(1, ...r.weeks.map((w) => Math.max(w.scheduled, w.done)));
  const kg = (v: number) => toDisplayMass(v, units);
  const load = (v: number) => toDisplayLoad(v, units);
  // Compared as shown, so a difference that rounds to nothing isn't "0.0 below".
  const fromGoal = r.weight && r.goalWeightKg != null ? Math.round(kg(r.weight.lastKg - r.goalWeightKg) * 10) / 10 : null;
  const partialKcal = !!r.food?.incompleteAvg.includes("kcal");
  const decimals = (v: number) => String(v).split(".")[1]?.length ?? 0;

  return (
    <Page width="medium">
      <div id="program-report" data-testid="program-report">
        <div className="no-print"><PageHeader title="Program report" back="/workouts" /></div>
        <header className="mb-4" data-testid="report-header">
          <p className="hidden text-xs font-semibold uppercase tracking-wider text-muted print:block">Program report</p>
          <h1 className="text-2xl font-bold leading-tight break-words">{run.programName}</h1>
          <p className="mt-1 text-sm text-muted">Planned {day(run.start)} – {day(run.plannedEnd, true)} · {run.weeks} week{run.weeks === 1 ? "" : "s"}{run.originalEnd !== run.plannedEnd ? ` (extended from ${short(run.originalEnd)})` : ""}</p>
          <p className="text-sm text-muted">Finished {run.finishedAt ? formatLocalDate(run.finishedAt, tz, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "—"} · Covers {daysBetween(run.start, run.until) + 1} day{daysBetween(run.start, run.until) === 0 ? "" : "s"} ·{" "}
            <span className={cx("font-semibold", run.status === "COMPLETED" ? "text-up" : "text-fg")} data-testid="report-status">{statusLine}</span></p>
        </header>

        <section aria-label="Overview" className="grid grid-cols-2 gap-2" data-testid="report-overview">
          <Card className="p-4"><p className="text-xs text-muted">Workouts</p><p className="num mt-1 text-3xl font-bold" data-testid="ov-workouts">{overview.completed}<span className="text-base font-medium text-muted"> / {overview.scheduled}</span></p><p className="text-xs text-muted">done / scheduled</p></Card>
          <Card className="p-4"><p className="text-xs text-muted">On schedule</p><p className="num mt-1 text-3xl font-bold" data-testid="ov-percent">{overview.percent === null ? "—" : `${overview.percent}%`}</p><p className="text-xs text-muted">{overview.percent === null ? "Nothing was scheduled" : `${overview.onSchedule} of ${overview.scheduled} scheduled`}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted">New PRs</p><p className="num mt-1 text-3xl font-bold" data-testid="ov-prs">{overview.prs}</p><p className="text-xs text-muted">{overview.prs ? `in ${overview.prExercises} exercise${overview.prExercises === 1 ? "" : "s"}` : "None this period"}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted">Body weight</p>
            {r.weight?.changeKg != null
              ? <><p className="num mt-1 text-3xl font-bold" data-testid="ov-weight">{signed(kg(r.weight.changeKg), 1)}<span className="text-base font-medium text-muted"> {mu}</span></p><p className="text-xs text-muted">trend {kg(r.weight.firstKg).toFixed(1)} → {kg(r.weight.lastKg).toFixed(1)}</p></>
              : <><p className="mt-1 text-xl font-bold text-muted" data-testid="ov-weight">Not enough data</p><p className="text-xs text-muted">{r.weight ? "One weigh-in in this period" : "No weigh-ins in this period"}</p></>}
          </Card>
        </section>

        <h2 className="mt-6 text-lg font-bold">Strength</h2>
        <p className="mb-2 text-sm text-muted">Best working set in the first and last session of each exercise in this program. A specific machine is compared only with itself.</p>
        {r.strength.length === 0 ? <p className="text-sm text-muted" data-testid="strength-empty">No sets were logged in this program&apos;s workouts.</p> : (
          <Card className="overflow-hidden" data-testid="strength">
            <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_4rem] gap-1.5 border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <span>Exercise</span><span className="text-right">Start</span><span className="text-right">Final</span><span className="text-right">Change</span>
            </div>
            {r.strength.map((s) => (
              <div key={`${s.exerciseId}-${s.machine ?? ""}`} className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_4rem] items-center gap-1.5 border-b border-line px-3 py-2 text-sm last:border-b-0" data-testid="strength-row">
                <span className="min-w-0 break-words">{s.name}{s.machine && <span className="block text-xs text-muted">on {s.machine}</span>}<span className="block text-xs text-muted">{s.sessions} session{s.sessions === 1 ? "" : "s"}</span></span>
                <span className="num text-right text-muted">{setText(s.first, units)}</span>
                <span className="num text-right">{setText(s.last, units)}</span>
                <span className={cx("num text-right text-xs font-semibold", !s.change ? "text-muted" : s.change.value > 0 ? "text-up" : s.change.value < 0 ? "text-down" : "text-muted")} data-testid="strength-change">
                  {!s.change ? "1 session" : s.change.kind === "weight" ? `${signed(load(s.change.value), decimals(load(s.change.value)))} ${mu}` : s.change.value === 0 ? "Same" : `${signed(s.change.value)} reps`}
                </span>
              </div>
            ))}
          </Card>
        )}

        <h2 className="mt-6 text-lg font-bold">Week by week</h2>
        <Card className="mt-2 p-4" data-testid="weekly">
          {/* A long period scrolls inside its card, so each label stays under its own bar. */}
          <div className="overflow-x-auto" tabIndex={r.weeks.length > 8 ? 0 : undefined} data-testid="weekly-scroll">
          <div role="img" aria-label={r.weeks.map((w) => `Week ${w.week}: ${w.done} done of ${w.scheduled} scheduled`).join("; ")} className="flex h-36 items-end gap-2 print:min-w-0!" style={{ minWidth: r.weeks.length * 36 }}>
            {r.weeks.map((w) => (
              <div key={w.week} className="relative h-full flex-1">
                <div className="absolute inset-x-0 bottom-0 rounded-md border-2 border-dashed border-line-strong/70" style={{ height: `${(w.scheduled / maxWeek) * 100}%` }} />
                <div className="absolute inset-x-1 bottom-0 rounded-md bg-chart-1" style={{ height: `${(w.done / maxWeek) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-2 text-center text-xs text-muted print:min-w-0!" style={{ minWidth: r.weeks.length * 36 }}>
            {r.weeks.map((w) => <span key={w.week} className="num flex-1" data-testid="weekly-label">W{w.week}<br />{w.done}/{w.scheduled}</span>)}
          </div>
          </div>
          <p className="mt-2 text-xs text-muted">Filled: workouts done. Dashed: scheduled by the plan.</p>
        </Card>

        <h2 className="mt-6 text-lg font-bold">Personal records</h2>
        {r.prGroups.length === 0 ? <p className="mt-1 text-sm text-muted" data-testid="prs-empty">No new records in this period. A record is flagged when you beat a previous best.</p> : (
          <Card className="mt-2 divide-y divide-line" data-testid="report-prs">
            {r.prGroups.map((g) => (
              <div key={g.exerciseId} className="px-4 py-2.5">
                <p className="font-semibold">{g.exercise}</p>
                {g.records.map((x, i) => (
                  <div key={i}>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted">{formatLocalDate(x.date, tz, { weekday: "short", month: "short", day: "numeric" })}</p>
                    <PrDetails details={x.details} units={units} />
                  </div>
                ))}
              </div>
            ))}
          </Card>
        )}

        {r.prGroups.length > 0 && <PrHelp className="no-print mt-2" />}

        <h2 className="mt-6 text-lg font-bold">Weight &amp; nutrition</h2>
        <Card className="mt-2 divide-y divide-line text-sm" data-testid="report-body">
          <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-muted">Weight trend</span><span className="text-right" data-testid="weight-line">{r.weight ? (r.weight.changeKg != null ? `${kg(r.weight.firstKg).toFixed(1)} → ${kg(r.weight.lastKg).toFixed(1)} ${mu} · ${r.weight.weighIns} weigh-ins` : `${kg(r.weight.firstKg).toFixed(1)} ${mu} · 1 weigh-in`) : "No weigh-ins logged"}</span></div>
          <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-muted">Goal weight</span><span className="text-right" data-testid="goal-line">{r.goalWeightKg != null ? `${kg(r.goalWeightKg).toFixed(1)} ${mu}${fromGoal === null ? "" : fromGoal === 0 ? " · level with it" : ` · ${Math.abs(fromGoal).toFixed(1)} ${mu} ${fromGoal > 0 ? "above" : "below"}`}` : "Not set"}</span></div>
          <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-muted">Food logged</span><span className="text-right" data-testid="food-line">{r.food ? `${r.food.daysLogged} of ${r.food.days} days` : "—"}</span></div>
          <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-muted">Average calories</span><span className="text-right" data-testid="kcal-line">{r.food?.avg?.kcal != null ? `${fmtKcal(r.food.avg.kcal)}${partialKcal ? "*" : ""} kcal on logged days${r.food.avgTargetKcal ? ` · target ${fmtKcal(r.food.avgTargetKcal)}` : ""}` : r.food?.daysLogged ? "Not reported by the foods logged" : "Not logged"}</span></div>
          <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-muted">Protein on target</span><span className="text-right">{r.food && r.food.proteinDaysWithTarget > 0 ? `${r.food.proteinOnTargetDays} of ${r.food.proteinDaysWithTarget} days with a target` : "No protein target or data"}</span></div>
        </Card>
        <p className="mt-1 text-xs text-muted">Days with nothing logged aren&apos;t counted as zero.{partialKcal && " * Includes days where some foods don't report calories, so the real average may be higher."}</p>

        <h2 className="mt-6 text-lg font-bold">Plan vs what happened</h2>
        <Card className="mt-2 overflow-hidden" data-testid="plan-vs-actual">
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-1.5 border-b border-line px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted"><span>Workout</span><span className="text-right">Planned</span><span className="text-right">Done</span></div>
          {r.perDay.map((d) => (
            <div key={d.templateId} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-1.5 border-b border-line px-4 py-2 text-sm" data-testid="plan-row">
              <span className="min-w-0 break-words">{d.name}<span className="block text-xs text-muted">{d.weekdays.length ? [...d.weekdays].sort((a, b) => weekPos(a) - weekPos(b)).map((x) => WEEKDAYS_SHORT[x]).join(", ") : "Not scheduled"}</span></span>
              <span className="num text-right">{d.planned}</span><span className="num text-right">{d.done}</span>
            </div>
          ))}
          <div className="space-y-1 px-4 py-3 text-sm">
            <p data-testid="plan-missed"><span className="font-semibold">Missed:</span> {r.missed.length ? r.missed.map((m) => `${m.name} ×${m.count} (week ${m.week}, ${short(m.from)}–${short(m.to)})`).join("; ") : "none"}</p>
            <p><span className="font-semibold">Changes:</span> {[
              r.swaps ? `${r.swaps} exercise swap${r.swaps === 1 ? "" : "s"}` : null,
              r.unfinished ? `${r.unfinished} exercise${r.unfinished === 1 ? "" : "s"} left unfinished` : null,
              run.originalEnd !== run.plannedEnd ? `end date extended from ${short(run.originalEnd)} to ${short(run.plannedEnd)}` : null,
              run.status === "EARLY" ? `finished ${run.earlyDays} day${run.earlyDays === 1 ? "" : "s"} early` : null,
            ].filter(Boolean).join("; ") || "none"}</p>
            <p className="text-xs text-muted">Only this program&apos;s workouts between its dates are counted. A missed workout stays missed.</p>
          </div>
        </Card>

        <div className="no-print mt-6 space-y-2">
          <ReportPrintButton />
          <div className="grid grid-cols-2 gap-2">
            <ButtonLink href="/workouts/history" variant="secondary">Workout history</ButtonLink>
            <ButtonLink href="/workouts" variant="secondary">Back to programs</ButtonLink>
          </div>
          <p className="text-center text-xs text-muted">On iPhone, Save as PDF opens Print: tap Share, then Save to Files.</p>
        </div>
        {r.sessions.length > 0 && (
          <details className="no-print mt-4 text-sm">
            <summary className="cursor-pointer font-medium text-accent-ink">{r.sessions.length === 1 ? "The workout counted" : `The ${r.sessions.length} workouts counted`}</summary>
            <ul className="mt-1 space-y-1">{r.sessions.map((s) => <li key={s.id}><Link href={`/workouts/history/${s.id}`} className="text-accent-ink">{short(s.date)} · {s.name}</Link></li>)}</ul>
          </details>
        )}
      </div>
    </Page>
  );
}
