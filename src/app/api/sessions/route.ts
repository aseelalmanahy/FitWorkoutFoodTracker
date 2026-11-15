import { route, parseBody, HttpError, notFound } from "@/lib/server/api";
import { startSessionSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";
import { getOwnedGym } from "@/lib/server/gyms";
import { planRows, restoreGymSetup } from "@/lib/server/gym-setup";

export const GET = route(async (req, { user }) => {
  const take = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? 20) || 20, 100);
  const cursor = req.nextUrl.searchParams.get("cursor");
  const sessions = await prisma.workoutSession.findMany({
    where: { userId: user.id, status: "COMPLETED" },
    orderBy: { startedAt: "desc" },
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { exercises: { include: { sets: true, exercise: { select: { name: true } } } } },
  });
  const hasMore = sessions.length > take;
  return { sessions: sessions.slice(0, take), nextCursor: hasMore ? sessions[take - 1].id : null };
});

/**
 * Start a workout: from a plan, by repeating a previous workout, or empty.
 * Only one in-progress workout is allowed at a time.
 */
export const POST = route(async (req, { user }) => {
  const input = await parseBody(req, startSessionSchema);
  const active = await prisma.workoutSession.findFirst({ where: { userId: user.id, status: "IN_PROGRESS" } });
  if (active) throw new HttpError(409, "Finish or discard your current workout first", { sessionId: active.id });
  const gymLocationId = input.gymLocationId ?? null;
  if (gymLocationId) await getOwnedGym(user.id, gymLocationId); // someone else's gym is "not found"

  if ("templateId" in input) {
    const t = await prisma.workoutTemplate.findFirst({
      where: { id: input.templateId, userId: user.id },
      include: { exercises: { orderBy: { position: "asc" } } },
    });
    if (!t) throw notFound("Workout plan");
    // CR-0035: at a gym, set up like the last workout of this plan there (its swaps and machines), in the same transaction.
    return prisma.$transaction(async (tx) => {
      const session = await tx.workoutSession.create({
        data: { userId: user.id, gymLocationId, templateId: t.id, name: t.name, exercises: { create: planRows(t) } },
      });
      const setupFrom = gymLocationId ? await restoreGymSetup(tx, user.id, session.id, t.id, gymLocationId) : null;
      return { session, setupFrom };
    }, { maxWait: 5_000, timeout: 15_000 });
  }

  if ("fromSessionId" in input) {
    const src = await prisma.workoutSession.findFirst({
      where: { id: input.fromSessionId, userId: user.id },
      // What was performed, as before CR-0026 kept Not started exercises in finished workouts.
      include: { exercises: { where: { sets: { some: {} } }, orderBy: { position: "asc" } } },
    });
    if (!src) throw notFound("Workout");
    const session = await prisma.workoutSession.create({
      data: {
        userId: user.id,
        gymLocationId,
        templateId: src.templateId,
        name: src.name,
        exercises: {
          // Each keeps the plan entry it came from, if the plan still has it (saving a plan makes its entries new rows).
          create: src.exercises.map((e, position) => ({ exerciseId: e.exerciseId, position, restSeconds: e.restSeconds, templateExerciseId: e.templateExerciseId })),
        },
      },
    });
    return { session };
  }

  const session = await prisma.workoutSession.create({ data: { userId: user.id, name: input.name, gymLocationId } });
  return { session };
});
