import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/server/db";
import { requireProfile } from "@/lib/server/profile";
import { getExerciseHistory, getMachinesUsedFor, visibleExercises } from "@/lib/server/workouts";
import { compareToPrevious, computeRecords, RECORD_LABELS, summarizeSets, type RecordKind, type RecordValue } from "@/lib/overload";
import { PrDetails, PrHelp } from "@/components/pr-details";
import { formatLocalDate } from "@/lib/time";
import { formatLoad, formatMass, formatVolume, massUnit, toDisplayLoad, toDisplayMass } from "@/lib/units";
import { ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { gymCountFor } from "@/lib/server/gym-compare";
import { OverloadBadge } from "@/components/overload-badge";
import { ExerciseChart } from "@/components/progress/exercise-chart";
import { Page } from "@/components/page";

export const metadata = { title: "Exercise progress" };

export default async function ExerciseProgressPage({ params, searchParams }: { params: Promise<{ exerciseId: string }>; searchParams: Promise<{ machine?: string }> }) {
  const { exerciseId } = await params;
  const { machine: machineParam } = await searchParams;
  const { user, profile } = await requireProfile();
  const exercise = await prisma.exercise.findFirst({ where: { id: exerciseId, ...visibleExercises(user.id) } });
  if (!exercise) notFound();
  const units = profile.unitSystem;
  const tz = profile.timezone;

  // Multi-gym: the shared history (no specific machine, including everything from before gyms) and each machine's
  // own history are kept apart: different machines aren't mechanically equivalent, so neither are their records.
  const [machines, gymCount] = await Promise.all([getMachinesUsedFor(user.id, exercise.id), gymCountFor(user.id, exercise.id)]);
  const machine = machineParam ? machines.find((m) => m.id === machineParam) : null;
  if (machineParam && !machine) notFound();
  const history = await getExerciseHistory(user.id, exercise.id, machine?.id ?? null);
  const records = computeRecords(history);
  const summaries = history.map((h) => ({ ...h, sum: summarizeSets(h.sets) }));

  // A workout with only warm-ups is listed, but it isn't a point on the chart or anything to compare with.
  const performances = summaries.filter((s) => s.sum.workingSets > 0);
  const bodyweight = performances.every((s) => s.sum.topWeightKg === 0);
  const chart = performances.map((s) => ({
    date: s.date.toISOString(),
    label: formatLocalDate(s.date, tz, { month: "short", day: "numeric" }),
    topWeight: toDisplayLoad(s.sum.topWeightKg, units),
    e1rm: s.sum.bestE1rmKg != null ? toDisplayMass(s.sum.bestE1rmKg, units) : null,
    volume: Math.round(toDisplayMass(s.sum.volumeKg, units)),
    reps: s.sum.totalReps,
  }));

  const recordValue = (k: RecordKind, r: RecordValue) =>
    k === "mostReps" ? `${r.value} rep${r.value === 1 ? "" : "s"}${r.set && r.set.weightKg > 0 ? ` at ${formatLoad(r.set.weightKg, units)}` : ""}` : k === "bestVolume" ? formatVolume(r.value, units) : k === "heaviestWeight" ? formatLoad(r.value, units) : formatMass(r.value, units);
  const recordHow = (k: RecordKind, r: RecordValue) =>
    k === "bestE1rm" && r.set ? `${toDisplayLoad(r.set.weightKg, units)}×${r.set.reps}${r.set.reps === 1 ? ", actual weight" : ", Epley"}` : k === "bestVolume" && r.sets ? `${r.sets} working sets` : null;

  return (
    <Page width="wide">
      <PageHeader wrapTitle title={exercise.name} subtitle={`${history.length} session${history.length === 1 ? "" : "s"} logged${machine ? ` on ${machine.name}` : ""}`} back="/progress"
        action={gymCount >= 2 ? <ButtonLink href={`/progress/${exercise.id}/compare`} variant="secondary" size="sm" data-testid="compare-gyms-link">Compare gyms</ButtonLink> : undefined} />
      {machines.length > 0 && (
        <nav aria-label="History context" className="mb-3 flex flex-wrap gap-1.5" data-testid="progress-contexts">
          <Link href={`/progress/${exercise.id}`} aria-current={!machine ? "page" : undefined} className={`rounded-full border px-3 py-1 text-xs ${!machine ? "border-accent bg-accent-soft font-semibold" : "border-line"}`}>No specific machine</Link>
          {machines.map((m) => (
            <Link key={m.id} href={`/progress/${exercise.id}?machine=${m.id}`} aria-current={machine?.id === m.id ? "page" : undefined} data-testid="progress-machine"
              className={`rounded-full border px-3 py-1 text-xs ${machine?.id === m.id ? "border-accent bg-accent-soft font-semibold" : "border-line"}`}>{m.name} · {m.gym}</Link>
          ))}
        </nav>
      )}
      {machines.length > 0 && <p className="mb-3 text-xs text-muted" data-testid="progress-context-note">{machine ? `Only sets on ${machine.name} at ${machine.gym}; its records are its own.` : "Sets with no specific machine, such as free weights. Each machine's sets have their own history."}</p>}
      {history.length === 0 ? (
        <EmptyState title="No completed sessions" body="Log this exercise in a workout to see its progress." />
      ) : (
        <>
          <Card className="p-4 lg:p-6">
            {performances.length < 2 ? (
              <p className="py-8 text-center text-sm text-muted">Log at least two sessions to see a trend.</p>
            ) : (
              <ExerciseChart key={String(bodyweight)} data={chart} unit={massUnit(units)} bodyweight={bodyweight} />
            )}
          </Card>

          <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
          <section className="min-w-0">
          <SectionTitle>Personal records</SectionTitle>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-2">
            {(Object.keys(RECORD_LABELS) as RecordKind[]).map((k) => {
              const r = records.current[k];
              if (k === "mostReps") {
                // CR-0028A: the latest repetition PR, at its own weight, with the record it beat at that same weight.
                const at = (reps: number) => `${reps} rep${reps === 1 ? "" : "s"}${r?.set && r.set.weightKg > 0 ? ` at ${formatLoad(r.set.weightKg, units)}` : ""}`;
                return (
                  <Card key={k} className="p-3" data-testid="record-card" data-kind={k}>
                    <p className="text-xs text-muted">Latest repetition PR</p>
                    {r ? (
                      <>
                        <p className="num mt-0.5 text-lg font-bold" data-testid="rep-pr-value">{at(r.value)}</p>
                        {r.previous != null && <p className="num text-xs text-muted" data-testid="rep-pr-previous">Previous: {at(r.previous)}</p>}
                        <Link href={`/workouts/history/${r.sessionId}`} className="text-xs text-muted hover:underline" data-testid="rep-pr-date">Achieved {formatLocalDate(r.date, tz)}</Link>
                      </>
                    ) : (
                      <p className="mt-0.5 text-sm text-muted" data-testid="rep-pr-none">None yet. Beat your reps at a weight you&apos;ve lifted before.</p>
                    )}
                    <p className="mt-1 text-[11px] text-muted">Each weight has its own record.</p>
                  </Card>
                );
              }
              if (!r) return null;
              return (
                <Card key={k} className="p-3" data-testid="record-card" data-kind={k}>
                  <p className="text-xs text-muted">{RECORD_LABELS[k]}</p>
                  <p className="num mt-0.5 text-lg font-bold" data-testid="record-value">{recordValue(k, r)}</p>
                  {recordHow(k, r) && <p className="num text-xs text-muted">{recordHow(k, r)}</p>}
                  <Link href={`/workouts/history/${r.sessionId}`} className="text-xs text-muted hover:underline">{formatLocalDate(r.date, tz)}</Link>
                </Card>
              );
            })}
          </div>
          <PrHelp className="mt-2" />
          </section>

          <section className="min-w-0">
          <SectionTitle>Sessions</SectionTitle>
          <Card className="divide-y divide-line">
            {[...summaries].reverse().map((s, i, arr) => {
              const prev = arr.slice(i + 1).find((x) => x.sum.workingSets > 0);
              const cmp = compareToPrevious(prev ? prev.sum : null, s.sum);
              const prs = records.detailsBySession.get(s.sessionId) ?? [];
              const working = s.sets.filter((x) => !x.isWarmup);
              return (
                <Link key={s.sessionId} href={`/workouts/history/${s.sessionId}`} className="block px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{formatLocalDate(s.date, tz, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</p>
                    <div className="flex items-center gap-1.5">{s.sum.workingSets > 0 && <OverloadBadge status={cmp.status} />}</div>
                  </div>
                  <p className="num mt-1 text-sm text-muted">
                    {working.length === 0 && "Warm-up sets only"}{working.map((x) => (x.weightKg > 0 ? `${toDisplayLoad(x.weightKg, units)}×${x.reps}` : `${x.reps}`)).join(", ")}
                  </p>
                  <p className="num mt-0.5 text-xs text-muted">
                    {s.sum.workingSets} sets · {bodyweight ? `${s.sum.totalReps} reps` : formatVolume(s.sum.volumeKg, units)}
                    {s.sum.bestE1rmKg != null && <> · Est. 1RM {formatMass(s.sum.bestE1rmKg, units)}</>}
                  </p>
                  {prs.length > 0 && <PrDetails details={prs} units={units} />}
                </Link>
              );
            })}
          </Card>
          </section>
          </div>
        </>
      )}
    </Page>
  );
}
