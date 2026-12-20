import { route, parseBody } from "@/lib/server/api";
import { programRunActionSchema } from "@/lib/validation";
import { continueOngoing, extendRun, finishRun } from "@/lib/server/program-runs";
import { prisma } from "@/lib/server/db";

/** CR-0027: extend a running program period, finish it (early or on time), or continue the program as ongoing. */
export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const input = await parseBody(req, programRunActionSchema);
  const tz = (await prisma.profile.findUnique({ where: { userId: user.id }, select: { timezone: true } }))?.timezone ?? "UTC";
  const run = input.action === "extend" ? await extendRun(user.id, params.id, input.end, tz)
    : input.action === "finish" ? await finishRun(user.id, params.id, tz)
    : await continueOngoing(user.id, params.id, tz);
  return { run: { id: run.id, status: run.status } };
});
