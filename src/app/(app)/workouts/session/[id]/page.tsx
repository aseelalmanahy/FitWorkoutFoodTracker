import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/server/profile";
import { getPreviousPerformances, getSessionDetail } from "@/lib/server/workouts";
import { listGyms } from "@/lib/server/gyms";
import { setupSource } from "@/lib/server/gym-setup";
import { prisma } from "@/lib/server/db";
import { contextKey } from "@/lib/movement-patterns";
import { targetForExercise } from "@/lib/swap-target";
import { WorkoutLogger, type LoggerExercise, type LoggerGym } from "@/components/workouts/workout-logger";
import { Page } from "@/components/page";

export const metadata = { title: "Log workout" };

const pickSet = (s: { id: string; setNumber: number; reps: number; weightKg: number; isWarmup: boolean }) => ({
  id: s.id, setNumber: s.setNumber, reps: s.reps, weightKg: s.weightKg, isWarmup: s.isWarmup,
});

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { id } = await params;
  const { setup: setupId } = await searchParams;
  const { user, profile } = await requireProfile();
  const session = await getSessionDetail(user.id, id);
  if (!session) notFound();
  if (session.status === "COMPLETED") redirect(`/workouts/history/${id}`);

  // Previous performance per context: a machine's sets are compared only with that machine's.
  const [prev, gymRows] = await Promise.all([
    getPreviousPerformances(user.id, session.exercises.map((e) => ({ exerciseId: e.exerciseId, gymEquipmentId: e.gymEquipmentId })), { excludeSessionId: id }),
    listGyms(user.id),
  ]);
  // The plan entry each row was started from (as Today and History read it, CR-0026), else the plan's entry for its exercise.
  const tplRows = session.template?.exercises ?? [];
  const entryFor = (e: { templateExerciseId: string | null; plannedExerciseId: string | null; exerciseId: string }) =>
    tplRows.find((t) => t.id === e.templateExerciseId) ?? tplRows.find((t) => t.exerciseId === (e.plannedExerciseId ?? e.exerciseId));
  const gyms: LoggerGym[] = gymRows.map((g) => ({
    id: g.id, name: g.name,
    machines: g.equipment.flatMap((m) => (m.name ? [{ id: m.id, name: m.name, exerciseId: m.exerciseId }] : [])),
  }));

  const initial: LoggerExercise[] = session.exercises.map((e) => {
    const p = prev.get(contextKey(e.exerciseId, e.gymEquipmentId));
    // A swapped-in exercise keeps the plan's sets and reps for what it replaced, but not its weight (WT-04).
    const t = entryFor(e);
    const swappedIn = e.plannedExerciseId != null && e.plannedExerciseId !== e.exerciseId;
    return {
      id: e.id,
      exercise: { id: e.exercise.id, name: e.exercise.name, equipment: e.exercise.equipment },
      notes: e.notes,
      restSeconds: e.restSeconds,
      sets: e.sets.map(pickSet),
      prev: p ? { date: p.date.toISOString(), sets: p.sets.map(pickSet) } : null,
      target: targetForExercise(t ? { sets: t.targetSets, repsMin: t.targetRepsMin, repsMax: t.targetRepsMax, weightKg: t.targetWeightKg } : null, { swappedIn }),
      machine: e.machine?.name ? { id: e.machine.id, name: e.machine.name } : null,
      planned: e.plannedExercise ? { name: e.plannedExercise.name } : null,
      swappedOut: e.substitutedBy.length > 0,
    };
  });

  // CR-0035: the workout its setup was restored from, named only if it really is the last of this plan at this gym.
  let setup: { label: string } | null = null;
  if (setupId && session.templateId && session.gymLocationId) {
    const src = await setupSource(prisma, user.id, session.templateId, session.gymLocationId, session.startedAt);
    const gym = gymRows.find((g) => g.id === session.gymLocationId);
    if (src?.id === setupId && gym) setup = { label: `${src.name} at ${gym.name}, ${src.startedAt.toLocaleDateString("en-US", { timeZone: profile.timezone, month: "short", day: "numeric" })}` };
  }

  // The logger stays one focused column on every screen: it's a task, and wider wouldn't help.
  return (
    <Page width="focused">
      <WorkoutLogger sessionId={id} name={session.name} startedAt={session.startedAt.toISOString()} units={profile.unitSystem} initial={initial} initialNotes={session.notes}
        gyms={gyms} gymId={session.gymLocationId} fromPlan={Boolean(session.templateId)} setup={setup} />
    </Page>
  );
}
