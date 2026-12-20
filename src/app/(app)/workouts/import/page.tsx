import { requireProfile } from "@/lib/server/profile";
import { PlanImport } from "@/components/workouts/plan-import";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Import a plan" };

export default async function ImportPlanPage() {
  const { profile } = await requireProfile();
  return (
    <Page width="medium">
      <PageHeader title="Import a plan" back="/workouts" />
      <PlanImport units={profile.unitSystem} />
    </Page>
  );
}
