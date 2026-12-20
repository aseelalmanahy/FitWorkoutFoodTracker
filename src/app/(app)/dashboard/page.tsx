import Link from "next/link";
import { prisma } from "@/lib/server/db";
import { requireProfile } from "@/lib/server/profile";
import { getSchedule, getWeekStats } from "@/lib/server/stats";
import { remainingSlots, scheduleExceptions } from "@/lib/active-program";
import { sessionDetailInclude } from "@/lib/server/workouts";
import { formatLocalDate, localParts, startOfLocalDay, WEEK_ORDER, WEEKDAYS, WEEKDAYS_SHORT, weekPos, zonedMidnight } from "@/lib/time";
import { formatVolume } from "@/lib/units";
import { workoutTimeText } from "@/lib/workout-time";
import { ButtonLink, Card, SectionTitle, Stat, cx } from "@/components/ui";
import { CompletedToday } from "@/components/workouts/completed-today";
import { prsInSessions } from "@/lib/server/prs";
import { getActiveRun, runProgress } from "@/lib/server/program-runs";
import { ProgramRunPanel } from "@/components/workouts/program-run-panel";
import { localToday } from "@/lib/server/nutrition/targets";
import { NewDayRefresh } from "@/components/new-day-refresh";
import { ChevronRight } from "@/components/icons";
import { StartWorkoutButton } from "@/components/workouts/start-workout-button";
import { gymsForStart } from "@/lib/server/gym-setup";
import { GoalCard } from "@/components/progress/goal-card";
import { Page } from "@/components/page";
import { goalProgress } from "@/lib/goal-progress";
import { getWeightEntries } from "@/lib/server/weight";
import { weightTrend } from "@/lib/weight-trend";

export const metadata = { title: "Today" };

const prSessionSelect = { id: true, name: true, startedAt: true, exercises: { select: { exerciseId: true, gymEquipmentId: true, exercise: { select: { name: true } } } } } as const;

function Ring({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden>
      <circle cx="42" cy="42" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="9" />
      <circle cx="42" cy="42" r={r} fill="none" stroke="var(--chart-1)" strokeWidth="9" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 42 42)" />
    </svg>
  );
}

export default async function DashboardPage() {
  const { user, profile } = await requireProfile();
  const tz = profile.timezone;
  const now = new Date();
  const today = localParts(now, tz).weekday;
  const [active, schedule, week, recentSessions, weightEntries, activeProgram, completedToday, startGyms] = await Promise.all([
    prisma.workoutSession.findFirst({ where: { userId: user.id, status: "IN_PROGRESS" } }),
    getSchedule(user.id),
    getWeekStats(user.id, tz, now),
    prisma.workoutSession.findMany({
      where: { userId: user.id, status: "COMPLETED", startedAt: { gte: new Date(now.getTime() - 30 * 86400000) } },
      select: prSessionSelect,
      orderBy: { startedAt: "desc" },
    }),
    getWeightEntries(user.id),
    profile.activeProgramId ? prisma.workoutProgram.findFirst({ where: { id: profile.activeProgramId, userId: user.id }, select: { id: true, name: true } }) : null,
    // CR-0025: today's finished workouts, read from the same session records Workouts writes.
    prisma.workoutSession.findMany({
      where: { userId: user.id, status: "COMPLETED", startedAt: { gte: startOfLocalDay(now, tz) } },
      include: sessionDetailInclude,
      orderBy: { startedAt: "asc" },
    }),
    gymsForStart(user.id),
  ]);

  // Personal records set in the last 30 days (the goal card counts these), by the existing record rules.
  const recentPrs = await prsInSessions(user.id, recentSessions);

  // CR-0027: once a timed program's end date has passed, Today asks what to do; nothing ends by itself.
  const run = await getActiveRun(user.id, profile.activeProgramId);
  const runInfo = run ? await runProgress(user.id, run, tz) : null;
  // Today's scheduled workouts still to do: each finished one takes its own plan off the list, and any other workout
  // (an extra one, or another day's) takes nothing off.
  const todaySlots = remainingSlots(schedule[today], completedToday);
  // Their plans, exercise by exercise, for the cards' lists before a workout starts. Read from the saved plans only.
  const todayPlan = !active && todaySlots.length > 0
    ? await prisma.templateExercise.findMany({
      where: { templateId: { in: todaySlots.map((s) => s.template.id) }, template: { userId: user.id } },
      orderBy: { position: "asc" },
      select: { id: true, templateId: true, targetSets: true, targetRepsMin: true, targetRepsMax: true, exercise: { select: { name: true } } },
    })
    : [];
  // UI-06B: today's scheduled workouts that are outside the active program are labelled as exceptions, as on Workouts.
  const todayExceptions = scheduleExceptions(schedule, activeProgram?.id ?? null).filter((x) => x.weekdays.includes(today) && todaySlots.some((s) => s.templateId === x.templateId));
  // Weeks start on Sunday: the days so far are Sunday up to today.
  const plannedThroughToday = WEEK_ORDER.slice(0, weekPos(today) + 1).reduce<number>((n, d) => n + schedule[d].length, 0);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <Page width="wide">
      <NewDayRefresh today={localToday(tz)} timeZone={tz} />
      <header className="pt-6 pb-4 lg:pt-10 lg:pb-6">
        <p className="text-sm text-muted">{formatLocalDate(now, tz, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="text-[28px] font-bold tracking-tight lg:text-[34px]">{greeting}, {profile.name.split(" ")[0]}</h1>
      </header>

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0">

      {/* Today */}
      <h2 className="mb-2 hidden text-xs font-semibold uppercase tracking-wider text-muted lg:mt-6 lg:block">Today</h2>
      {runInfo?.ended && (
        <Card className="mb-4 rounded-3xl border-2 border-accent bg-accent-soft/40 p-5" data-testid="today-run-ended">
          <p className="mb-1 font-semibold">{activeProgram?.name}</p>
          <ProgramRunPanel key={runInfo.end} p={runInfo} today={localToday(tz)} compact />
        </Card>
      )}
      {active ? (
        <Link href={`/workouts/session/${active.id}`} data-testid="today-in-progress" className="flex items-center justify-between rounded-3xl bg-accent p-5 text-accent-fg">
          <span>
            <span className="block text-xs font-semibold uppercase tracking-wide opacity-70">In progress</span>
            <span className="text-xl font-bold">{active.name}</span>
            {active.startedAt < startOfLocalDay(now, tz) && <span className="block text-sm opacity-80" data-testid="in-progress-since">Started {formatLocalDate(active.startedAt, tz)}, not finished</span>}
          </span>
          <span className="flex items-center gap-1 font-semibold">Resume workout <ChevronRight width={18} height={18} /></span>
        </Link>
      ) : completedToday.length > 0 || todaySlots.length > 0 ? (
        <div className="space-y-3">
        {completedToday.length > 0 && <CompletedToday sessions={completedToday} />}
        {todaySlots.map((slot, n) => {
          const plan = todayPlan.filter((e) => e.templateId === slot.template.id);
          return (
        <Card key={slot.id} className="rounded-3xl p-5" data-testid="today-scheduled">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{completedToday.length > 0 ? "Still to do today" : "Today’s workout"}</p>
          <p className="mt-1 text-xl font-bold">{slot.template.name}</p>
          {plan.length > 0 ? (
            <details className="group" data-testid="today-exercises">
              <summary className="-mx-2 mt-0.5 flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-lg px-2 text-sm text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{plan.length} exercise{plan.length === 1 ? "" : "s"}</span>
                <span className="flex items-center gap-1 text-xs font-medium text-accent-ink"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span>
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" /></svg></span>
              </summary>
              <ol className="mt-1 divide-y divide-line rounded-xl bg-surface-2 px-3">
                {plan.map((e, i) => (
                  <li key={e.id} className="flex items-center gap-2 py-2 text-sm" data-testid="today-exercise-planned">
                    <span className="num w-5 shrink-0 text-xs text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{e.exercise.name}</span>
                    <span className="num shrink-0 text-xs text-muted">{e.targetSets} × {e.targetRepsMin === e.targetRepsMax ? e.targetRepsMin : `${e.targetRepsMin}–${e.targetRepsMax}`}</span>
                  </li>
                ))}
              </ol>
            </details>
          ) : (
            <p className="text-sm text-muted">{slot.template._count.exercises} exercises</p>
          )}
          {n === todaySlots.length - 1 && activeProgram && todayExceptions.length > 0 && (
            <p className="mt-2 text-sm text-muted" data-testid="today-exception">
              <span className="rounded bg-surface-2 px-1 py-px text-xs font-medium text-fg">Exception</span>{" "}
              {todayExceptions.map((x) => x.name).join(" and ")} {todayExceptions.length === 1 ? "isn't" : "aren't"} in your active program, {activeProgram.name}.{" "}
              <Link href={`/workouts/programs/${activeProgram.id}#exceptions-title`} className="font-medium text-accent-ink underline-offset-2 hover:underline">Resolve</Link>
            </p>
          )}
          <StartWorkoutButton source={{ templateId: slot.template.id }} gyms={startGyms} size="lg" variant={n === 0 ? "primary" : "secondary"} className="mt-4 w-full">Start workout</StartWorkoutButton>
        </Card>
          );
        })}
        </div>
      ) : (
        <Card className="rounded-3xl p-5" data-testid="today-rest">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Today</p>
          <p className="mt-1 text-xl font-bold">Rest day</p>
          <p className="text-sm text-muted">{schedule.every((d) => d.length === 0) ? "Set up a weekly schedule to see planned workouts here." : "Recovery is part of the plan."}</p>
          {schedule.every((d) => d.length === 0) && (
            <div className="mt-4 flex gap-2"><ButtonLink href="/workouts/schedule" variant="secondary">Plan my week</ButtonLink></div>
          )}
        </Card>
      )}

      {/* Week */}
      <SectionTitle>This week</SectionTitle>
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Ring value={week.workouts} max={week.planned} />
            <span className="num absolute inset-0 grid place-items-center text-lg font-bold">
              {week.planned > 0 ? `${Math.round(Math.min(1, week.workouts / week.planned) * 100)}%` : week.workouts}
            </span>
          </div>
          <div>
            <p className="num text-2xl font-bold">{week.workouts}<span className="text-base font-medium text-muted"> / {week.planned} workouts</span></p>
            <p className="text-sm text-muted">{week.planned ? `${plannedThroughToday} planned through today` : "No schedule set"}</p>
          </div>
        </div>
        <ul className="mt-4 grid grid-cols-7" aria-label="This week's days" data-testid="week-strip">
          {WEEK_ORDER.map((i, pos) => {
            const d = WEEKDAYS_SHORT[i];
            const planned = schedule[i].length > 0, done = week.completedDays.has(i);
            const { date, count, href } = week.days[pos];
            const when = `${WEEKDAYS[i]}, ${formatLocalDate(zonedMidnight(date.year, date.month, date.day, tz), tz, { month: "long", day: "numeric" })}`;
            const status = count > 0 ? `${count} workout${count === 1 ? "" : "s"} completed, open ${count > 1 ? "the latest" : "its"} report`
              : planned ? (pos < weekPos(today) ? "planned, not completed" : "planned") : "rest day";
            const circle = (
              <span aria-hidden className={cx("grid h-8 w-8 place-items-center rounded-full text-xs font-bold",
                done ? "bg-accent text-accent-fg" : planned ? (pos < weekPos(today) ? "border-2 border-down/50 text-muted" : "border-2 border-line text-muted") : "text-muted/50",
                i === today && !done && "ring-2 ring-fg/30")}>{d[0]}</span>
            );
            // CR-0026: a day with a completed workout opens its report (several: the latest); a 44px target around the circle.
            return (
              <li key={d} className="flex justify-center">
                {href ? (
                  <Link href={href} aria-label={`${when}: ${status}`} data-testid="week-day-link"
                    className="grid h-11 w-full min-w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">{circle}</Link>
                ) : (
                  <span className="grid h-11 w-11 place-items-center">{circle}<span className="sr-only">{`${when}: ${status}`}</span></span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <Stat label="Sets" value={week.sets} />
          <Stat label="Volume" value={formatVolume(week.volumeKg, profile.unitSystem)} />
          <Stat label="Time" value={workoutTimeText(week) ?? "—"} />
        </div>
        {week.untimed > 0 && <p className="mt-2 text-xs text-muted" data-testid="week-untimed">{week.untimed} workout{week.untimed === 1 ? " has" : "s have"} no recorded duration, so {week.untimed === 1 ? "it isn’t" : "they aren’t"} in the time.</p>}
      </Card>

      </div>

      <div className="min-w-0">
      <div className="min-w-0">
      {/* Goal */}
      <SectionTitle>Goal</SectionTitle>
      <GoalCard progress={goalProgress({ goal: profile.goal, goalWeightKg: profile.goalWeightKg, trend: weightTrend(weightEntries), recentRecords: recentPrs.length })} units={profile.unitSystem} />

      </div>
      </div>
      </div>
    </Page>
  );
}
