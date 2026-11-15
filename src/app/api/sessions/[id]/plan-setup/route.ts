import { route } from "@/lib/server/api";
import { resetToPlan } from "@/lib/server/gym-setup";

/** CR-0035 "Use plan as written": undo a restored gym setup before anything is logged. */
export const POST = route<{ id: string }>(async (_req, { user, params }) => resetToPlan(user.id, params.id));
