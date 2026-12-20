import { requireProfile } from "@/lib/server/profile";
import { PlanImport } from "@/components/workouts/plan-import";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Build a program" };

/**
 * CR-0020 (owner-approved): a program built by hand, with no file. The import review's own editor and save path: one
 * program with its days, saved as the person's own, and the weekly schedule changed only if they tick it.
 */
export default async function BuildProgramPage() {
  const { profile } = await requireProfile();
  return (
    <Page width="medium">
      <PageHeader title="Build a program" subtitle="Day by day, from the exercise library." back="/workouts/programs/new" />
      <PlanImport mode="hand" units={profile.unitSystem} />
    </Page>
  );
}
