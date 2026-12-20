import { prisma } from "@/lib/server/db";
import { listGyms } from "@/lib/server/gyms";
import { requireProfile } from "@/lib/server/profile";
import { visibleExercises } from "@/lib/server/workouts";
import { PageHeader } from "@/components/ui";
import { Page } from "@/components/page";
import { ExerciseExplorer } from "@/components/workouts/exercise-explorer";

export const metadata = { title: "Exercises" };

/** Read-only: the exercises the person can see (the built-in ones and their own), their gyms, and which they've logged. */
export default async function ExercisesPage() {
  const { user } = await requireProfile();
  const [exercises, gyms, logged] = await Promise.all([
    prisma.exercise.findMany({ where: visibleExercises(user.id), orderBy: { name: "asc" }, select: { id: true, name: true, primaryMuscle: true, equipment: true, userId: true } }),
    listGyms(user.id),
    prisma.sessionExercise.findMany({ where: { sets: { some: {} }, session: { userId: user.id, status: "COMPLETED" } }, distinct: ["exerciseId"], select: { exerciseId: true } }),
  ]);
  return (
    <Page width="wide">
      <PageHeader title="Exercises" back="/workouts" />
      <ExerciseExplorer exercises={exercises} gyms={gyms.map((g) => ({ id: g.id, name: g.name, equipment: g.equipment.map((x) => ({ kind: x.kind, name: x.name, exerciseId: x.exerciseId })) }))} logged={logged.map((x) => x.exerciseId)} />
    </Page>
  );
}
