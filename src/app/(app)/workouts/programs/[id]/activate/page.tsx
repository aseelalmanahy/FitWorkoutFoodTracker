import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/server/profile";
import { activationPreview } from "@/lib/server/active-program";
import { HttpError } from "@/lib/server/api";
import { PageHeader } from "@/components/ui";
import { ActivateProgram } from "@/components/workouts/activate-program";
import { Page } from "@/components/page";
import { localToday } from "@/lib/server/nutrition/targets";
import { parseWeekdays } from "@/lib/program-templates";

export const metadata = { title: "Set as active program" };

/** UI-06: preview, then confirm, a program as the active one. Rendered fresh each time, so the preview is current. */
export default async function ActivateProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ w?: string }> }) {
  const { id } = await params;
  const { w } = await searchParams;
  const { user, profile } = await requireProfile();
  const preview = await activationPreview(user.id, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  // CR-0030: straight from the guided builder, its chosen weekdays are suggested (still changeable, nothing saved yet).
  const chosen = parseWeekdays(w, preview.days.map((d) => d.id));
  return (
    <Page width="medium">
      <PageHeader wrapTitle title="Set as active program" subtitle={preview.program.name} back={`/workouts/programs/${id}`} />
      {preview.days.length === 0 ? <p className="text-sm text-muted">This program has no workouts.</p> : (
        <ActivateProgram key={`${preview.version}:${preview.run ? `${preview.run.start}:${preview.run.end}` : ""}:${preview.ending?.id ?? ""}`} programId={preview.program.id} programName={preview.program.name} days={preview.days} proposed={chosen ?? preview.proposed} current={preview.current} version={preview.version} alreadyActive={preview.alreadyActive} run={preview.run} ending={preview.ending} today={localToday(profile.timezone)} />
      )}
    </Page>
  );
}
