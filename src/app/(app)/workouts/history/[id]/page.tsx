import Link from "next/link";
import { prisma } from "@/lib/server/db";
import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/server/profile";
import { getExerciseHistories, getPreviousPerformances, getSessionDetail } from "@/lib/server/workouts";
import { summarizeSessions } from "@/lib/server/stats";
import { compareToPrevious, computeRecords, summarizeSets } from "@/lib/overload";
import { PrDetails, PrHelp } from "@/components/pr-details";
import { formatLocalDate } from "@/lib/time";
import { contextKey } from "@/lib/movement-patterns";
import { formatLoad, formatVolume, massUnit, toDisplayMass } from "@/lib/units";
import { Card, PageHeader, Stat, cx } from "@/components/ui";
import { workoutTimeText } from "@/lib/workout-time";
import { exerciseProgress, progressSummary, recordedSetsText, summaryText } from "@/lib/exercise-progress";
import { STATUS_TONE } from "@/components/workouts/status-tone";
import { OverloadBadge } from "@/components/overload-badge";
import { StartWorkoutButton } from "@/components/workouts/start-workout-button";
import { gymsForStart } from "@/lib/server/gym-setup";
import { DeleteSessionButton } from "./delete-button";
import { Page } from "@/components/page";

export const metadata = { title: "Workout" };

export default async function SessionDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { id } = await params;
  const { done } = await searchParams;
  const { user, profile } = await requireProfile();
  const session = await getSessionDetail(user.id, id);
  if (!session) notFound();
  if (session.status === "IN_PROGRESS") redirect(`/workouts/session/${id}`);

  const units = profile.unitSystem;
  const [startGyms, active] = await Promise.all([gymsForStart(user.id, session.gymLocationId), prisma.workoutSession.findFirst({ where: { userId: user.id, status: "IN_PROGRESS" }, select: { id: true } })]);
  // Multi-gym: each exercise is compared, and its records counted, in its own context: one machine's sets only with
  // that machine's, and sets with no machine with the shared history.
  const contexts = [...new Map(session.exercises.map((e) => [contextKey(e.exerciseId, e.gymEquipmentId), { exerciseId: e.exerciseId, gymEquipmentId: e.gymEquipmentId }])).values()];
  const machineIds = [...new Set(contexts.map((c) => c.gymEquipmentId))];
  const [prev, ...historyByMachine] = await Promise.all([
    getPreviousPerformances(user.id, contexts, { excludeSessionId: id, before: session.startedAt }),
    ...machineIds.map((m) => getExerciseHistories(user.id, contexts.filter((c) => c.gymEquipmentId === m).map((c) => c.exerciseId), { gymEquipmentId: m })),
  ]);
  const sum = summarizeSessions([session]);
  const prsByContext = new Map(contexts.map((c) => {
    const history = historyByMachine[machineIds.indexOf(c.gymEquipmentId)].get(c.exerciseId) ?? [];
    return [contextKey(c.exerciseId, c.gymEquipmentId), computeRecords(history).detailsBySession.get(id) ?? []];
  }));
  const prCount = [...prsByContext.values()].reduce((n, l) => n + l.length, 0);
  // CR-0026: each exercise's status by the same rules as the workout screen and Today; Not started ones are kept.
  const progress = new Map(session.exercises.map((e) => [e.id, exerciseProgress(e.sets, e.targetSets, e.substitutedBy.length > 0)]));
  const summary = progressSummary([...progress.values()]);

  return (
    <Page width="wide">
      <PageHeader
        title={session.name}
        subtitle={formatLocalDate(session.startedAt, profile.timezone, { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
        back="/workouts/history"
      />
      {session.gym && <p className="-mt-2 mb-3 text-sm text-muted" data-testid="history-gym">At {session.gym.name}</p>}
      {done && (
        <Card className="mb-4 border-accent/40 bg-accent/10 p-4">
          <p className="font-bold">Workout complete</p>
          <p className="text-sm text-muted">{prCount > 0 ? `You set ${prCount} personal record${prCount > 1 ? "s" : ""}.` : "Logged and saved."}</p>
        </Card>
      )}
      <Card className="grid grid-cols-4 gap-2 p-4 lg:max-w-3xl">
        <Stat label="Time" value={workoutTimeText(sum) ?? "—"} sub={sum.untimed ? "Not recorded" : undefined} />
        <Stat label="Sets" value={sum.sets} />
        <Stat label={`Vol (${massUnit(units)})`} value={Math.round(toDisplayMass(sum.volumeKg, units)).toLocaleString()} />
        <Stat label="PRs" value={prCount} />
      </Card>

      <p className="mt-3 text-sm font-semibold" data-testid="history-summary">{summaryText(summary)}</p>

      <div className="mt-3 grid gap-3 md:grid-cols-2 md:items-start">
        {session.exercises.map((e) => {
          const key = contextKey(e.exerciseId, e.gymEquipmentId);
          const p = prev.get(key);
          // An exercise done more than once here is one performance, as in Progress: compared and its records shown once.
          const same = session.exercises.filter((x) => x.sets.length > 0 && contextKey(x.exerciseId, x.gymEquipmentId) === key);
          const firstTime = same.length === 0 || same[0].id === e.id;
          const cmp = compareToPrevious(p ? summarizeSets(p.times.flat()) : null, summarizeSets(same.flatMap((x) => x.sets)));
          const prs = firstTime ? prsByContext.get(key) ?? [] : [];
          const compared = firstTime && same.some((x) => x.sets.some((s) => !s.isWarmup));
          const st = progress.get(e.id)!;
          let n = 0;
          return (
            <Card key={e.id} className="p-4" data-testid="history-exercise" data-status={st.status}>
              <div className="flex items-start justify-between gap-2">
                <Link href={`/progress/${e.exerciseId}${e.gymEquipmentId ? `?machine=${e.gymEquipmentId}` : ""}`} className="font-bold hover:underline">{e.exercise.name}</Link>
                {compared && <OverloadBadge status={cmp.status} />}
              </div>
              <p className="mt-1 flex items-center gap-2">
                <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_TONE[st.status])} data-testid="history-status">{st.label}</span>
                <span className="num text-xs text-muted" data-testid="history-sets">{recordedSetsText(st)}</span>
              </p>
              {e.plannedExercise && <p className="text-xs font-medium text-accent-ink" data-testid="history-swapped-in">Swapped in for {e.plannedExercise.name}</p>}
              {e.substitutedBy.length > 0 && e.sets.length > 0 && <p className="text-xs font-medium text-muted" data-testid="history-swapped-out">Swapped out partway; these sets are kept</p>}
              {e.machine?.name && <p className="text-xs text-muted" data-testid="history-machine">On {e.machine.name}: compared with this machine only</p>}
              {compared && <p className="mt-0.5 text-xs text-muted">{cmp.headline}{p && <> · vs {formatLocalDate(p.date, profile.timezone)}</>}</p>}
              {prs.length > 0 && (
                <PrDetails details={prs} units={units} />
              )}
              <ul className="mt-3 space-y-1">
                {e.sets.map((s) => (
                  <li key={s.id} className="num flex items-center justify-between text-sm">
                    <span className={s.isWarmup ? "text-info" : "text-muted"}>{s.isWarmup ? "Warm-up" : `Set ${++n}`}</span>
                    <span className="font-semibold">{s.weightKg > 0 ? `${formatLoad(s.weightKg, units)} × ${s.reps}` : `${s.reps} reps`}</span>
                  </li>
                ))}
              </ul>
              {e.notes && (
                <div className="mt-3 rounded-xl bg-surface-2 px-3 py-2" data-testid="history-exercise-note">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Exercise note</p>
                  <p className="mt-0.5 whitespace-pre-line text-sm">{e.notes}</p>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      {prCount > 0 && <PrHelp className="mt-3 lg:max-w-3xl" />}
      {session.notes && (
        <Card className="mt-3 p-4 lg:max-w-3xl" data-testid="history-workout-notes">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Workout notes</h2>
          <p className="mt-1 whitespace-pre-line text-sm">{session.notes}</p>
        </Card>
      )}

      <div className="mx-auto mt-5 max-w-xl space-y-2">
        <StartWorkoutButton source={{ fromSessionId: session.id }} gyms={startGyms} activeId={active?.id} size="lg" className="w-full">Repeat this workout</StartWorkoutButton>
        <p className="text-center text-xs text-muted">Starts a new workout with the same exercises. Your sets from this session show as “previous”.</p>
        <DeleteSessionButton sessionId={session.id} />
      </div>
      <p className="mt-2 text-center text-xs text-muted">Total volume = Σ weight × reps for working sets. {formatVolume(sum.volumeKg, units)}.</p>
    </Page>
  );
}
