import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/server/db";
import { requireProfile } from "@/lib/server/profile";
import { visibleExercises } from "@/lib/server/workouts";
import { exerciseAtGyms } from "@/lib/server/gym-compare";
import { bestSet, comparability, latestPerGym, weightDifference, type CmpSet, type CmpSide } from "@/lib/gym-compare";
import { EQUIPMENT_LABELS } from "@/lib/gyms";
import { formatLocalDate } from "@/lib/time";
import { formatMass } from "@/lib/units";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ChevronRight } from "@/components/icons";
import { Page } from "@/components/page";

export const metadata = { title: "Compare gyms" };

/** How many sets a column shows before "Show all". */
const SETS_SHOWN = 4;

/**
 * CR-0036: one exercise at two gyms, side by side: each gym's latest workout of it, with its equipment, date and time,
 * sets and best set, and a link to the workout. A difference is shown only for confirmed equivalent equipment.
 */
export default async function CompareGymsPage({ params, searchParams }: { params: Promise<{ exerciseId: string }>; searchParams: Promise<{ a?: string; b?: string }> }) {
  const { exerciseId } = await params;
  const q = await searchParams;
  const { user, profile } = await requireProfile();
  const exercise = await prisma.exercise.findFirst({ where: { id: exerciseId, ...visibleExercises(user.id) }, select: { id: true, name: true } });
  if (!exercise) notFound();
  const units = profile.unitSystem, tz = profile.timezone;
  const gyms = latestPerGym(await exerciseAtGyms(user.id, exercise.id));
  const back = `/progress/${exercise.id}`;

  if (gyms.length < 2) {
    return (
      <Page width="wide">
        <PageHeader title="Compare gyms" subtitle={exercise.name} back={back} />
        <EmptyState title="Not enough gyms yet" body="Compare gyms needs this exercise in finished workouts at two or more of your gyms." />
      </Page>
    );
  }

  // The two gyms: as chosen, or the two most recently used. Choosing the other column's gym swaps them.
  const pick = (id: string | undefined, fallback: CmpSide) => gyms.find((g) => g.gymId === id) ?? fallback;
  let a = pick(q.a, gyms[0]);
  let b = pick(q.b, gyms.find((g) => g.gymId !== a.gymId)!);
  if (a.gymId === b.gymId) b = gyms.find((g) => g.gymId !== a.gymId)!;
  const href = (x: CmpSide, y: CmpSide) => `/progress/${exercise.id}/compare?a=${x.gymId}&b=${y.gymId}`;
  const cmp = comparability(a, b);
  const diff = weightDifference(a, b);

  const setText = (s: CmpSet) => `${s.reps} × ${formatMass(s.weightKg, units)}`;
  const chooser = (label: string, current: CmpSide, other: CmpSide, left: boolean) => (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-muted">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {gyms.map((g) => {
          const on = g.gymId === current.gymId;
          const to = g.gymId === other.gymId ? (left ? href(other, current) : href(current, other)) : left ? href(g, other) : href(other, g);
          return (
            <Link key={g.gymId} href={to} aria-current={on ? "true" : undefined} data-testid={left ? "compare-gym-a" : "compare-gym-b"}
              className={`flex min-h-11 max-w-full items-center rounded-full border px-3 text-sm ${on ? "border-accent bg-accent-soft font-semibold" : "border-line"}`}>
              <span className="truncate">{g.gymName}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );

  const column = (s: CmpSide, testId: string) => {
    const best = bestSet(s.sets);
    const working = s.sets.length;
    return (
      <Card className="min-w-0 p-3" data-testid={testId}>
        <h2 className="truncate text-base font-bold" data-testid="compare-gym-name">{s.gymName}</h2>
        <p className="mt-0.5 text-xs text-muted">{s.machine ? s.machine.name : "No specific machine"} · {EQUIPMENT_LABELS[s.equipment as keyof typeof EQUIPMENT_LABELS] ?? s.equipment}</p>
        <p className="mt-0.5 text-xs text-muted">{formatLocalDate(s.date, tz, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</p>
        <p className="text-xs text-muted">{formatLocalDate(s.date, tz, { hour: "numeric", minute: "2-digit" })}</p>

        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">Best set</p>
        <p className="num text-sm font-semibold" data-testid="compare-best">{best ? setText(best) : "Not recorded"}</p>

        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">Sets ({working})</p>
        <ol className="num mt-1 space-y-0.5 text-sm">
          {s.sets.slice(0, SETS_SHOWN).map((x) => <li key={x.setNumber} className="break-words">{x.setNumber}. {setText(x)}{x.isWarmup ? " (warm-up)" : ""}</li>)}
        </ol>
        {s.sets.length > SETS_SHOWN && (
          <details className="group" data-testid="compare-more">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-accent-ink">
              <span className="group-open:hidden">Show all {s.sets.length} sets</span><span className="hidden group-open:inline">Show fewer</span>
            </summary>
            <ol className="num space-y-0.5 text-sm" start={SETS_SHOWN + 1}>
              {s.sets.slice(SETS_SHOWN).map((x) => <li key={x.setNumber} className="break-words">{x.setNumber}. {setText(x)}{x.isWarmup ? " (warm-up)" : ""}</li>)}
            </ol>
          </details>
        )}
        <Link href={`/workouts/history/${s.sessionId}`} className="mt-2 flex min-h-11 items-center gap-0.5 text-sm font-medium text-accent-ink" data-testid="compare-report">
          Workout report <ChevronRight width={16} height={16} />
        </Link>
      </Card>
    );
  };

  return (
    <Page width="wide">
      <PageHeader title="Compare gyms" subtitle={`${exercise.name} · each gym's latest workout`} back={back} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        {chooser("Left", a, b, true)}
        {chooser("Right", b, a, false)}
      </div>
      <p className={`mb-3 rounded-xl px-3 py-2 text-sm ${cmp.equivalent ? "bg-surface-2" : "border border-line-strong bg-surface-2"}`} role="note" data-testid="compare-note">
        {cmp.note}
        {"kg" in diff
          ? <span className="mt-1 block font-medium" data-testid="compare-diff">{diff.kg === 0 ? `Both best sets were the same weight at ${bestSet(a.sets)!.reps} reps.` : `${diff.kg > 0 ? b.gymName : a.gymName}'s best set was ${formatMass(Math.abs(diff.kg), units)} heavier, at the same ${bestSet(a.sets)!.reps} reps.`}</span>
          : cmp.equivalent && <span className="mt-1 block" data-testid="compare-no-diff">{diff.reason}</span>}
      </p>
      <div className="grid grid-cols-2 gap-2 lg:gap-4">
        {column(a, "compare-a")}
        {column(b, "compare-b")}
      </div>
    </Page>
  );
}
