import "server-only";
import { HttpError } from "./api";
import { prisma } from "./db";
import { saveImport } from "./workout-import";
import { findTemplate, templateOrigin, type BuilderSave } from "@/lib/program-templates";

/**
 * CR-0030: saves a program made in the guided builder, as the person's own, independent copy. The template is checked
 * against the server's catalog and only the server writes the origin ("template:<id>@<version>"). It goes through the
 * plan save used by import and hand-built programs, unchanged: all or nothing, idempotent with a key, and never
 * touching the weekly schedule. The chosen weekdays come back with the answer for the activation preview, which is
 * where the schedule changes, if the person confirms.
 */
export async function saveFromTemplate(userId: string, input: BuilderSave, key: string | null) {
  const template = findTemplate(input.template.id, input.template.version);
  if (!template) throw new HttpError(400, "That template isn't available. Go back and choose a split again.", { reason: "unknown_template" });
  const saved = await saveImport(userId, {
    programName: input.programName,
    schedule: false,
    source: "hand",
    days: input.days.map((d) => ({ name: d.name, weekday: null, notes: null, exercises: d.exercises.map((e) => ({ ...e, notes: null })) })),
  }, key, { origin: templateOrigin(template) });
  return { program: saved.program, repeated: saved.repeated, days: saved.templates.map((t, i) => ({ id: t.id, name: t.name, weekdays: input.days[i].weekdays })) };
}

/** Whether the person has an active program (the Saved screen's question differs when they don't). */
export async function hasActiveProgram(userId: string) {
  return Boolean((await prisma.profile.findUnique({ where: { userId }, select: { activeProgramId: true } }))?.activeProgramId);
}
