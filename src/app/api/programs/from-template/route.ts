import { route, parseBody } from "@/lib/server/api";
import { readIdempotencyKey } from "@/lib/server/idempotency";
import { saveFromTemplate } from "@/lib/server/program-builder";
import { builderSaveSchema } from "@/lib/program-templates";

/** CR-0030: save a program from the guided builder. Never changes the weekly schedule; activation is a separate, confirmed step. */
export const POST = route(async (req, { user }) => {
  const key = readIdempotencyKey(req);
  const input = await parseBody(req, builderSaveSchema, { maxBytes: 128 * 1024 });
  return saveFromTemplate(user.id, input, key);
});
