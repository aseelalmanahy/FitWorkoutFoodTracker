import { route, parseBody } from "@/lib/server/api";
import { updateSessionSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";
import { changeInProgress, finishSession, getOwnedSession, getSessionDetail } from "@/lib/server/workouts";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  await getOwnedSession(user.id, params.id);
  return { session: await getSessionDetail(user.id, params.id) };
});

export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const existing = await getOwnedSession(user.id, params.id);
  const input = await parseBody(req, updateSessionSchema);
  const changes = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };
  if (input.finish) {
    const end = typeof input.endedAt === "string" ? new Date(input.endedAt) : input.endedAt;
    return { session: await finishSession(user.id, existing.id, changes, end, input.endIsLastSet) };
  }
  return { session: await changeInProgress(user.id, existing.id, (tx) => tx.workoutSession.update({ where: { id: existing.id }, data: changes })) };
});

/**
 * Deleting a workout, finished or not, is the person's choice in History. `discard=1` is the workout screen's Discard,
 * for one still in progress: it's refused if another device has finished it meanwhile, so that can't delete a saved one.
 */
export const DELETE = route<{ id: string }>(async (req, { user, params }) => {
  await getOwnedSession(user.id, params.id);
  if (req.nextUrl.searchParams.get("discard") === "1") {
    await changeInProgress(user.id, params.id, (tx) => tx.workoutSession.delete({ where: { id: params.id } }));
    return { ok: true };
  }
  await prisma.workoutSession.delete({ where: { id: params.id } });
  return { ok: true };
});
