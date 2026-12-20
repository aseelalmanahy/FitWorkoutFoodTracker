import "server-only";
import { prisma } from "./db";
import type { CmpSide } from "@/lib/gym-compare";

/**
 * CR-0036: every completed performance of an exercise at a known gym, newest first, from the recorded workouts as they
 * are: the workout's gym, the row's machine (always at that gym) and its sets. Rows with no working set are left out.
 */
export async function exerciseAtGyms(userId: string, exerciseId: string): Promise<CmpSide[]> {
  const rows = await prisma.sessionExercise.findMany({
    where: { exerciseId, sets: { some: { isWarmup: false } }, session: { userId, status: "COMPLETED", gymLocationId: { not: null } } },
    orderBy: [{ session: { startedAt: "desc" } }, { position: "asc" }],
    select: {
      exercise: { select: { equipment: true } },
      machine: { select: { id: true, name: true } },
      session: { select: { id: true, startedAt: true, gym: { select: { id: true, name: true } } } },
      sets: { orderBy: { setNumber: "asc" }, select: { setNumber: true, reps: true, weightKg: true, isWarmup: true } },
    },
  });
  const sides = rows.flatMap((r) => (r.session.gym ? [{
    sessionId: r.session.id, date: r.session.startedAt, gymId: r.session.gym.id, gymName: r.session.gym.name,
    machine: r.machine?.name ? { id: r.machine.id, name: r.machine.name } : null, equipment: r.exercise.equipment, sets: r.sets,
  }] : []));
  // The exercise twice in one workout, on the same equipment, is one performance, as in Progress.
  const out: CmpSide[] = [];
  for (const s of sides) {
    const same = out.find((x) => x.sessionId === s.sessionId && (x.machine?.id ?? null) === (s.machine?.id ?? null));
    if (same) same.sets = [...same.sets, ...s.sets];
    else out.push(s);
  }
  return out;
}

/** How many gyms the exercise was done at, for showing the Compare gyms link only when there are two or more. */
export async function gymCountFor(userId: string, exerciseId: string): Promise<number> {
  const rows = await prisma.workoutSession.findMany({
    where: { userId, status: "COMPLETED", gymLocationId: { not: null }, exercises: { some: { exerciseId, sets: { some: { isWarmup: false } } } } },
    distinct: ["gymLocationId"], select: { gymLocationId: true },
  });
  return rows.length;
}
