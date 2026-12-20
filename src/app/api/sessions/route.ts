import { route, parseBody } from "@/lib/server/api";
import { startSessionSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";
import { startWorkout } from "@/lib/server/start-workout";

export const GET = route(async (req, { user }) => {
  const take = Math.min(Math.max(Math.trunc(Number(req.nextUrl.searchParams.get("limit"))) || 20, 1), 100);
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
 * Only one in-progress workout is allowed at a time, however many devices ask at once (CR-0036).
 */
export const POST = route(async (req, { user }) => startWorkout(user.id, await parseBody(req, startSessionSchema)));
