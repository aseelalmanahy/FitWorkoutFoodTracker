import { requireProfile } from "@/lib/server/profile";
import { prisma } from "@/lib/server/db";
import { listGyms } from "@/lib/server/gyms";
import { visibleExercises } from "@/lib/server/workouts";
import { Page } from "@/components/page";
import { ProgramBuilder } from "@/components/workouts/program-builder";
import { PROGRAM_TEMPLATES } from "@/lib/program-templates";

export const metadata = { title: "Build my program" };

/**
 * CR-0030 (owner-approved): the guided builder. Days → split → arrange the week → exercises → make it yours →
 * review → save. The catalog's exercise names are resolved here to the built-in library rows (never to someone's own
 * exercise of the same name); a name that isn't in this library is left for the person to choose, never guessed.
 */
export default async function TemplateBuilderPage() {
  const { user, profile } = await requireProfile();
  const [library, gyms, slots] = await Promise.all([
    prisma.exercise.findMany({ where: visibleExercises(user.id), orderBy: { name: "asc" }, select: { id: true, name: true, userId: true, primaryMuscle: true, equipment: true } }),
    listGyms(user.id),
    prisma.scheduleSlot.findMany({ where: { userId: user.id }, select: { weekday: true } }),
  ]);
  const builtIn = new Map(library.filter((e) => e.userId === null).map((e) => [e.name, e.id]));
  const names = [...new Set(PROGRAM_TEMPLATES.flatMap((t) => t.workouts.flatMap((w) => w.exercises.map((e) => e.name))))];
  const resolved = Object.fromEntries(names.map((n) => [n, builtIn.get(n) ?? null]));
  return (
    <Page width="medium">
      <ProgramBuilder
        library={library}
        resolved={resolved}
        gyms={gyms.map((g) => ({ id: g.id, name: g.name, kinds: [...new Set(g.equipment.map((e) => e.kind))] }))}
        currentDays={[...new Set(slots.map((s) => s.weekday))].sort((a, b) => a - b)}
        hasActive={Boolean(profile.activeProgramId)}
        unit={profile.unitSystem === "METRIC" ? "kg" : "lb"}
      />
    </Page>
  );
}
