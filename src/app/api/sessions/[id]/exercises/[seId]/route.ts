import { route, parseBody, notFound } from "@/lib/server/api";
import { updateSessionExerciseSchema } from "@/lib/validation";
import { changeInProgress, getOwnedSessionExercise } from "@/lib/server/workouts";

type P = { id: string; seId: string };

export const PATCH = route<P>(async (req, { user, params }) => {
  await getOwnedSessionExercise(user.id, params.id, params.seId);
  const input = await parseBody(req, updateSessionExerciseSchema);
  const updated = await changeInProgress(user.id, params.id, async (tx) => {
    const se = await tx.sessionExercise.findFirst({ where: { id: params.seId, sessionId: params.id } });
    if (!se) throw notFound("Exercise entry");
    if (input.move) {
      const neighbour = await tx.sessionExercise.findFirst({
        where: {
          sessionId: se.sessionId,
          position: input.move === "up" ? { lt: se.position } : { gt: se.position },
        },
        orderBy: { position: input.move === "up" ? "desc" : "asc" },
      });
      if (neighbour) {
        await tx.sessionExercise.update({ where: { id: se.id }, data: { position: neighbour.position } });
        await tx.sessionExercise.update({ where: { id: neighbour.id }, data: { position: se.position } });
      }
    }
    return tx.sessionExercise.update({
      where: { id: se.id },
      data: {
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.restSeconds !== undefined ? { restSeconds: input.restSeconds } : {}),
      },
    });
  });
  return { sessionExercise: updated };
});

export const DELETE = route<P>(async (_req, { user, params }) => {
  await getOwnedSessionExercise(user.id, params.id, params.seId);
  await changeInProgress(user.id, params.id, async (tx) => {
    const { count } = await tx.sessionExercise.deleteMany({ where: { id: params.seId, sessionId: params.id } });
    if (count === 0) throw notFound("Exercise entry");
  });
  return { ok: true };
});
