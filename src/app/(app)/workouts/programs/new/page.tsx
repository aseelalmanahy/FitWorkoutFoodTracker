import Link from "next/link";
import { requireProfile } from "@/lib/server/profile";
import { prisma } from "@/lib/server/db";
import { Card, PageHeader } from "@/components/ui";
import { Page } from "@/components/page";
import { ImportFileCard } from "@/components/workouts/import-file-card";

export const metadata = { title: "New program" };

/**
 * CR-0020 (owner-approved): one start for a new program, so a failed import never leaves someone without a way to
 * finish. Build the days here, group workouts already saved (the earlier page, unchanged), or import a file.
 * CR-0029 (owner): each choice goes straight to its action. "Import from a file" opens the file chooser itself, and
 * "Group" is shown only when there are individual plans to group.
 * CR-0030: "Build my program" (the guided builder from ready-made programs) comes first.
 */
export default async function NewProgramPage() {
  const { user } = await requireProfile();
  const singles = await prisma.workoutTemplate.count({ where: { userId: user.id, programId: null } });
  const choices = [
    // CR-0030: the guided builder, from the ready-made programs.
    { href: "/workouts/programs/new/template", title: "Build my program", body: "Pick your days and a split. You get a ready list of exercises and can change anything before you save.", testId: "new-program-template" },
    { href: "/workouts/programs/new/build", title: "Build the days here", body: "Name the program, add its days (Push, Pull, Legs…) and choose each exercise from the library, with its sets, reps, weight and rest.", testId: "new-program-build" },
    ...(singles > 0 ? [{ href: "/workouts/programs/new/group", title: "Group workouts you already have", body: `Tick which of your ${singles} individual plan${singles === 1 ? "" : "s"} are days of one program, in order.`, testId: "new-program-group" }] : []),
  ];
  return (
    <Page width="medium">
      <PageHeader title="New program" subtitle="Nothing is saved until you press Save, and your weekly schedule changes only if you choose to." back="/workouts" />
      <ul className="space-y-3">
        {choices.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="block" data-testid={c.testId}>
              <Card className="p-4 hover:bg-surface-2">
                <p className="font-semibold text-accent-ink">{c.title}</p>
                <p className="mt-1 text-sm text-muted">{c.body}</p>
              </Card>
            </Link>
          </li>
        ))}
        <li><ImportFileCard /></li>
      </ul>
    </Page>
  );
}
