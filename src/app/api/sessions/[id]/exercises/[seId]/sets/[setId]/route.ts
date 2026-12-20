import type { Prisma } from "@prisma/client";
import { route, parseBody, notFound } from "@/lib/server/api";
import { updateSetSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";
import { changeInProgress } from "@/lib/server/workouts";

type P = { id: string; seId: string; setId: string };

/** Read before the workout is held, so someone else's is "not found", and again once it is, as the set may have gone. */
async function ownedSet(db: Pick<Prisma.TransactionClient, "setEntry">, userId: string, p: P) {
  const set = await db.setEntry.findFirst({
    where: { id: p.setId, sessionExerciseId: p.seId, sessionExercise: { sessionId: p.id, session: { userId } } },
  });
  if (!set) throw notFound("Set");
  return set;
}

export const PATCH = route<P>(async (req, { user, params }) => {
  await ownedSet(prisma, user.id, params);
  const input = await parseBody(req, updateSetSchema);
  return { set: await changeInProgress(user.id, params.id, async (tx) => {
    const set = await ownedSet(tx, user.id, params);
    return tx.setEntry.update({ where: { id: set.id }, data: input });
  }) };
});

export const DELETE = route<P>(async (_req, { user, params }) => {
  await ownedSet(prisma, user.id, params);
  await changeInProgress(user.id, params.id, async (tx) => {
    const set = await ownedSet(tx, user.id, params);
    await tx.setEntry.delete({ where: { id: set.id } });
    // Keep set numbers contiguous.
    const rest = await tx.setEntry.findMany({ where: { sessionExerciseId: set.sessionExerciseId }, orderBy: { setNumber: "asc" } });
    for (const [i, s] of rest.entries()) {
      if (s.setNumber !== i + 1) await tx.setEntry.update({ where: { id: s.id }, data: { setNumber: i + 1 } });
    }
  });
  return { ok: true };
});
