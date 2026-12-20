import "server-only";
import { prisma } from "./db";
import { HttpError, notFound } from "./api";
import { limitLockWait } from "./auth";
import { getOwnedGym } from "./gyms";
import { planRows, repeatRows, restoreGymSetup } from "./gym-setup";
import { holdingTheWorkout } from "./workouts";
import type { Prisma } from "@prisma/client";
import type { z } from "@/lib/zod";
import type { startSessionSchema } from "@/lib/validation";

type Start = z.infer<typeof startSessionSchema>;

async function refuseIfActive(db: Pick<Prisma.TransactionClient, "workoutSession">, userId: string) {
  const active = await db.workoutSession.findFirst({ where: { userId, status: "IN_PROGRESS" }, orderBy: { startedAt: "desc" }, select: { id: true } });
  // The app opens this workout instead of starting another.
  if (active) throw new HttpError(409, "Finish or discard your current workout first", { sessionId: active.id });
}

/**
 * CR-0036: the only place a workout is created, so a person never has two in progress. Every start, from a plan, a
 * previous workout or empty, holds the person's own row from its check to its commit. So two phones pressing Start at
 * once take turns, and the second sees the first one's workout. Another person's start waits for nothing.
 *
 * NO KEY UPDATE conflicts with itself, which is the point, but not with rows being added for this person elsewhere.
 */
export async function startWorkout(userId: string, input: Start) {
  // The usual refusals first, without holding anything.
  await refuseIfActive(prisma, userId);
  const gymLocationId = input.gymLocationId ?? null;
  if (gymLocationId) await getOwnedGym(userId, gymLocationId); // someone else's gym is "not found"

  return holdingTheWorkout(userId, async (tx) => {
    await limitLockWait(tx);
    const me = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
    if (!me.length) throw notFound("Account");
    await refuseIfActive(tx, userId);

    // The plan is held while its entries are copied, so a save of it can't remove one before its copy refers to it.
    const holdPlan = (id: string) => tx.$queryRaw`SELECT id FROM "WorkoutTemplate" WHERE id = ${id} AND "userId" = ${userId} FOR SHARE`;

    if ("templateId" in input) {
      await holdPlan(input.templateId);
      const t = await tx.workoutTemplate.findFirst({
        where: { id: input.templateId, userId },
        include: { exercises: { orderBy: { position: "asc" } } },
      });
      if (!t) throw notFound("Workout plan");
      const session = await tx.workoutSession.create({
        data: { userId, gymLocationId, templateId: t.id, name: t.name, exercises: { create: planRows(t) } },
      });
      // CR-0035: at a gym, set up like the last workout of this plan there (its swaps and machines), in the same transaction.
      const setupFrom = gymLocationId ? await restoreGymSetup(tx, userId, session.id, t.id, gymLocationId) : null;
      return { session, setupFrom };
    }

    if ("fromSessionId" in input) {
      const from = await tx.workoutSession.findFirst({ where: { id: input.fromSessionId, userId }, select: { templateId: true } });
      if (from?.templateId) await holdPlan(from.templateId);
      const src = await tx.workoutSession.findFirst({
        where: { id: input.fromSessionId, userId },
        // What was performed, as before CR-0026 kept Not started exercises in finished workouts.
        include: { exercises: { where: { sets: { some: {} } }, orderBy: { position: "asc" } }, template: { include: { exercises: { orderBy: { position: "asc" } } } } },
      });
      if (!src) throw notFound("Workout");
      const session = await tx.workoutSession.create({
        data: {
          userId,
          gymLocationId,
          templateId: src.templateId,
          name: src.name,
          exercises: { create: await repeatRows(tx, userId, src, gymLocationId) },
        },
      });
      return { session };
    }

    return { session: await tx.workoutSession.create({ data: { userId, name: input.name, gymLocationId } }) };
  });
}
