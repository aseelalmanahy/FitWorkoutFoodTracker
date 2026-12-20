import { route, parseBody, HttpError } from "@/lib/server/api";
import { scheduleSchema } from "@/lib/validation";
import { prisma } from "@/lib/server/db";

export const GET = route(async (_req, { user }) => {
  const slots = await prisma.scheduleSlot.findMany({
    where: { userId: user.id },
    orderBy: [{ weekday: "asc" }, { position: "asc" }],
    include: { template: { select: { id: true, name: true } } },
  });
  return { slots };
});

/** Replace the whole weekly schedule. days[0] = Monday; empty array = rest day. */
export const PUT = route(async (req, { user }) => {
  const { days } = await parseBody(req, scheduleSchema);
  const ids = [...new Set(days.flat())];
  return prisma.$transaction(async (tx) => {
    // One save at a time per person, as in activation: two at once would each clear the old week, then both add theirs.
    await tx.$queryRaw`SELECT "userId" FROM "Profile" WHERE "userId" = ${user.id} FOR UPDATE`;
    const owned = await tx.workoutTemplate.count({ where: { userId: user.id, id: { in: ids } } });
    if (owned !== ids.length) throw new HttpError(400, "Unknown workout plan in schedule");
    // UI-06: with an active program, only its workouts can be added. Assignments already on the schedule may stay, so
    // saving never forces a silent removal.
    const profile = await tx.profile.findUnique({ where: { userId: user.id }, select: { activeProgramId: true } });
    if (profile?.activeProgramId) {
      const allowed = new Set([
        ...(await tx.workoutTemplate.findMany({ where: { userId: user.id, programId: profile.activeProgramId }, select: { id: true } })).map((t) => t.id),
        ...(await tx.scheduleSlot.findMany({ where: { userId: user.id }, select: { templateId: true } })).map((s) => s.templateId),
      ]);
      if (ids.some((id) => !allowed.has(id))) throw new HttpError(400, "Only workouts from your active program can be added to the schedule. Change the active program first.");
    }
    await tx.scheduleSlot.deleteMany({ where: { userId: user.id } });
    await tx.scheduleSlot.createMany({
      data: days.flatMap((templateIds, weekday) =>
        templateIds.map((templateId, position) => ({ userId: user.id, weekday, templateId, position })),
      ),
    });
    return { ok: true };
  });
});
