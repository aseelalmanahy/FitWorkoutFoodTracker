import "server-only";
import type { Prisma, Profile } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./api";
import { localToday } from "./nutrition/targets";
import { history as nutritionHistory } from "./nutrition/entries";
import { getWeightEntries } from "./weight";
import { nutritionEnabled } from "./release-scope";
import { prsInSessions } from "./prs";
import { addDays, fromIsoDate, toIsoDate } from "@/lib/nutrition";
import { localParts, zonedMidnight } from "@/lib/time";
import { weightTrend } from "@/lib/weight-trend";
import { contextKey } from "@/lib/movement-patterns";
import { adherence, bestByWorkout, continuedStatus, daysBetween, periodProblem, planDayOf, runPosition, scheduledThrough, strengthChange, type PlanDay, type RunStatus } from "@/lib/program-run";

/**
 * CR-0027: timed program periods. An ongoing program has no run and behaves exactly as before. A run is only ever
 * created, extended, finished or ended by the person's own choice; workout completion is read from finished workouts
 * (one source of truth), and nothing is marked done, or invented, for them.
 */

type Tx = Prisma.TransactionClient;
export type Duration = { kind: "keep" } | { kind: "ongoing" } | { kind: "timed"; start: string; end: string };

const iso = (d: Date) => toIsoDate(d);
const localIso = (d: Date, tz: string) => { const p = localParts(d, tz); return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`; };
const dayStart = (d: string, tz: string) => { const t = fromIsoDate(d); return zonedMidnight(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), tz); };
export const planOf = (run: { plan: Prisma.JsonValue }) => (Array.isArray(run.plan) ? (run.plan as unknown as PlanDay[]) : []);

/**
 * Called inside activation's transaction, after the schedule is set. Confirming the program that already has a running
 * period keeps it, unless the person chose otherwise: setting weekdays again isn't a choice to end it (QA17-1). Its plan
 * stays as it was activated. Any other choice ends a running period (its sessions and report stay): as "completed" from its
 * end date on, as Finish does, and as "switched" before it. A timed one then starts a new period with the plan as activated.
 */
export async function startRunOnActivation(tx: Tx, userId: string, program: { id: string; name: string }, week: string[][], names: Map<string, string>, duration: Duration | undefined, timeZone: string) {
  if (!duration || duration.kind === "keep") {
    const running = await tx.programRun.findFirst({ where: { userId, status: "ACTIVE", programId: program.id }, orderBy: { createdAt: "desc" } });
    if (running) return running;
    if (duration) throw new HttpError(409, "This program period has already ended. Review the updated preview, then confirm again.");
  }
  const finishedAt = new Date();
  await tx.programRun.updateMany({ where: { userId, status: "ACTIVE", endDate: { lte: fromIsoDate(localToday(timeZone)) } }, data: { status: "COMPLETED", finishedAt } });
  await tx.programRun.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "SWITCHED", finishedAt } });
  if (!duration || duration.kind === "ongoing") return null;
  const problem = periodProblem(duration.start, duration.end, localToday(timeZone));
  if (problem) throw new HttpError(400, problem);
  const plan: PlanDay[] = [...names.keys()].map((templateId) => ({ templateId, name: names.get(templateId)!, weekdays: week.flatMap((ids, wd) => (ids.includes(templateId) ? [wd] : [])) }));
  return tx.programRun.create({
    data: { userId, programId: program.id, programName: program.name, startDate: fromIsoDate(duration.start), endDate: fromIsoDate(duration.end), originalEndDate: fromIsoDate(duration.end), plan: plan as unknown as Prisma.InputJsonValue },
  });
}

/**
 * Before a workout plan is deleted, in the same transaction: every period that planned it keeps the IDs of the workouts
 * done from it, as deleting it clears their link to it. The plan's row must be locked, so none can start meanwhile.
 */
export async function keepDeletedPlan(tx: Tx, userId: string, templateId: string) {
  await tx.$queryRaw`SELECT id FROM "ProgramRun" WHERE "userId" = ${userId} ORDER BY id FOR UPDATE`;
  const runs = (await tx.programRun.findMany({ where: { userId } })).filter((r) => planOf(r).some((p) => p.templateId === templateId));
  if (!runs.length) return;
  // A day early, as a local day can start before the UTC date does.
  const from = new Date(Math.min(...runs.map((r) => r.startDate.getTime())) - 86400000);
  const sessions = await tx.workoutSession.findMany({ where: { userId, templateId, startedAt: { gte: from } }, select: { id: true } });
  for (const run of runs) {
    const plan = planOf(run).map((p) => (p.templateId === templateId ? { ...p, sessionIds: sessions.map((s) => s.id) } : p));
    await tx.programRun.update({ where: { id: run.id }, data: { plan: plan as unknown as Prisma.InputJsonValue } });
  }
}

/** Inside a program's deletion: its running period ends, as Finish would end it, so its report can still be read. */
export async function endRunOfDeletedProgram(tx: Tx, userId: string, programId: string, tz: string) {
  const runs = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "ProgramRun" WHERE "userId" = ${userId} AND "programId" = ${programId} AND status = 'ACTIVE' ORDER BY id FOR UPDATE`;
  for (const { id } of runs) {
    const run = await tx.programRun.findUniqueOrThrow({ where: { id } });
    await tx.programRun.update({ where: { id }, data: { status: finishedStatus(run, tz), finishedAt: new Date() } });
  }
}

const finishedStatus = (run: { endDate: Date }, tz: string): RunStatus => (localToday(tz) < iso(run.endDate) ? "EARLY" : "COMPLETED");

/** The running period of the active program, if it has one. */
export async function getActiveRun(userId: string, activeProgramId: string | null) {
  if (!activeProgramId) return null;
  return prisma.programRun.findFirst({ where: { userId, status: "ACTIVE", programId: activeProgramId }, orderBy: { createdAt: "desc" } });
}

type Run = NonNullable<Awaited<ReturnType<typeof getActiveRun>>>;

/** This program's finished workouts within the period, by local date. */
async function runSessions(userId: string, run: Run, from: string, to: string, tz: string) {
  const plan = planOf(run);
  const ids = plan.map((p) => p.templateId), kept = plan.flatMap((p) => p.sessionIds ?? []);
  if (!ids.length || to < from) return [];
  const rows = await prisma.workoutSession.findMany({
    where: { userId, status: "COMPLETED", OR: [{ templateId: { in: ids } }, { id: { in: kept } }], startedAt: { gte: dayStart(from, tz), lt: dayStart(addDays(to, 1), tz) } },
    orderBy: { startedAt: "asc" },
    include: { exercises: { orderBy: { position: "asc" }, include: { exercise: { select: { name: true } }, sets: { orderBy: { setNumber: "asc" } }, machine: { select: { name: true } }, substitutedBy: { select: { id: true } } } } },
  });
  return rows.flatMap((s) => { const planDay = planDayOf(plan, s); return planDay ? [{ ...s, planDay, date: localIso(s.startedAt, tz) }] : []; });
}

/** The active card: where today is, and finished against scheduled so far and in all. */
export async function runProgress(userId: string, run: Run, tz: string) {
  const today = localToday(tz);
  const start = iso(run.startDate), end = iso(run.endDate);
  const pos = runPosition(start, end, today);
  const plan = planOf(run);
  const upTo = today < end ? today : end;
  const sessions = await runSessions(userId, run, start, upTo, tz);
  const a = adherence(plan, start, end, sessions.map((s) => ({ templateId: s.planDay, date: s.date })));
  return {
    id: run.id, start, end, ...pos,
    doneSoFar: sessions.length,
    scheduledSoFar: pos.notStarted ? 0 : scheduledThrough(plan, start, upTo),
    scheduledTotal: a.scheduled,
    percent: a.scheduled ? Math.round((a.onSchedule / a.scheduled) * 100) : null,
  };
}

/** A running period's dates and place in it, without reading any workout. */
export const runDates = (run: Run, tz: string) => {
  const start = iso(run.startDate), end = iso(run.endDate);
  return { start, end, ...runPosition(start, end, localToday(tz)) };
};

async function lockRun(tx: Tx, userId: string, id: string) {
  const rows = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM "ProgramRun" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
  if (!rows.length) throw new HttpError(404, "Program period not found");
  if (rows[0].status !== "ACTIVE") throw new HttpError(409, "This program period has already ended.");
  return tx.programRun.findUniqueOrThrow({ where: { id } });
}

/** Extend: a new end date; the history and the original end are kept. */
export async function extendRun(userId: string, id: string, end: string, tz: string) {
  return prisma.$transaction(async (tx) => {
    const run = await lockRun(tx, userId, id);
    const start = iso(run.startDate), today = localToday(tz);
    if (end <= iso(run.endDate)) throw new HttpError(400, "Choose an end date after the current one.");
    if (end < today) throw new HttpError(400, "Choose an end date from today on.");
    if (daysBetween(start, end) + 1 > 52 * 7) throw new HttpError(400, "A program period can be up to 52 weeks.");
    return tx.programRun.update({ where: { id }, data: { endDate: fromIsoDate(end) } });
  });
}

/** Finish: early before the end date, completed from it. The program stops being active; the schedule is left as is. */
export async function finishRun(userId: string, id: string, tz: string) {
  return prisma.$transaction(async (tx) => {
    // The profile first, as in activating or deleting a program or plan, so this and one of those can't each wait for the other.
    await tx.$queryRaw`SELECT "userId" FROM "Profile" WHERE "userId" = ${userId} FOR UPDATE`;
    const run = await lockRun(tx, userId, id);
    const status = finishedStatus(run, tz);
    await tx.profile.updateMany({ where: { userId, activeProgramId: run.programId ?? "__none__" }, data: { activeProgramId: null } });
    return tx.programRun.update({ where: { id }, data: { status, finishedAt: new Date() } });
  });
}

/** Continue as ongoing: the period ends and keeps its report; the program stays active with no end date. */
export async function continueOngoing(userId: string, id: string, tz: string) {
  return prisma.$transaction(async (tx) => {
    const run = await lockRun(tx, userId, id);
    return tx.programRun.update({ where: { id }, data: { status: continuedStatus(localToday(tz), iso(run.endDate)), finishedAt: new Date() } });
  });
}

/** Finished periods with a report, newest first. */
export const listReports = async (userId: string, tz: string) =>
  (await prisma.programRun.findMany({ where: { userId, status: { not: "ACTIVE" } }, orderBy: { finishedAt: "desc" }, select: { id: true, programName: true, startDate: true, endDate: true, status: true, finishedAt: true, plan: true } }))
    // One ended before its first day covers no day at all, so it has nothing to report.
    .filter((r) => reportEnd(r, tz) >= iso(r.startDate))
    .map((r) => ({ ...r, status: reportStatus(r, tz) }));

/** The end of what the report covers: the end date, or the day it was finished if that was earlier. */
export function reportEnd(run: { endDate: Date; finishedAt: Date | null; status: string }, tz: string) {
  const end = iso(run.endDate);
  if (!run.finishedAt) return end;
  const fin = localIso(run.finishedAt, tz);
  return fin < end ? fin : end;
}

/** Before QF-12, continuing a completed period stored ONGOING too, so it's read by its dates. */
const reportStatus = (run: { endDate: Date; finishedAt: Date | null; status: string }, tz: string) =>
  (run.status === "ONGOING" ? continuedStatus(reportEnd(run, tz), iso(run.endDate)) : run.status) as RunStatus;

/** The end-of-program report, from recorded data only. */
export async function buildReport(userId: string, profile: Profile, id: string) {
  const tz = profile.timezone;
  const run = await prisma.programRun.findFirst({ where: { id, userId } });
  if (!run || run.status === "ACTIVE") return null;
  const plan = planOf(run);
  const start = iso(run.startDate), plannedEnd = iso(run.endDate), until = reportEnd(run, tz);
  if (until < start) return null;
  const sessions = await runSessions(userId, run, start, until, tz);
  const a = adherence(plan, start, until, sessions.map((s) => ({ templateId: s.planDay, date: s.date })));

  // Strength: per exercise and context (a machine, or free weights), first vs last session in the period.
  const ctx = new Map<string, { name: string; machine: string | null; exerciseId: string; sets: { date: string; best: { reps: number; weightKg: number } }[] }>();
  for (const s of sessions) for (const { key: k, exercise: e, best } of bestByWorkout(s.exercises, (x) => contextKey(x.exerciseId, x.gymEquipmentId))) {
    const c = ctx.get(k) ?? { name: e.exercise.name, machine: e.machine?.name ?? null, exerciseId: e.exerciseId, sets: [] };
    c.sets.push({ date: s.date, best });
    ctx.set(k, c);
  }
  const strength = [...ctx.values()].map((c) => {
    const first = c.sets[0].best, last = c.sets[c.sets.length - 1].best;
    return { exerciseId: c.exerciseId, name: c.name, machine: c.machine, sessions: c.sets.length, first: c.sets.length > 1 ? first : null, last, change: strengthChange(first, last, c.sets.length) };
  }).sort((x, y) => y.sessions - x.sessions || x.name.localeCompare(y.name));

  // PRs: the existing record rules, for this period's workouts only, grouped by exercise.
  const prs = await prsInSessions(userId, sessions.map((s) => ({ id: s.id, name: s.name, exercises: s.exercises.map((e) => ({ exerciseId: e.exerciseId, gymEquipmentId: e.gymEquipmentId, exercise: { name: e.exercise.name } })) })));
  const prGroups = [...prs.reduce((m, p) => m.set(p.exerciseId, [...(m.get(p.exerciseId) ?? []), p]), new Map<string, typeof prs>()).values()]
    .map((list) => ({ exerciseId: list[0].exerciseId, exercise: list[0].exercise, records: list.sort((x, y) => x.date.getTime() - y.date.getTime()).map((p) => ({ kinds: p.kinds, date: p.date, details: p.details ?? [] })) }));

  // Weight: the smoothed trend over all entries, read within the period. Missing stays missing.
  const entries = await getWeightEntries(userId);
  const trend = weightTrend(entries.map((e) => ({ date: e.date, weightKg: e.weightKg })));
  const inPeriod = trend.filter((t) => t.date >= start && t.date <= until);
  const weight = inPeriod.length
    ? { weighIns: inPeriod.length, firstKg: inPeriod[0].trendKg, lastKg: inPeriod[inPeriod.length - 1].trendKg, firstDate: inPeriod[0].date, lastDate: inPeriod[inPeriod.length - 1].date, changeKg: inPeriod.length > 1 ? inPeriod[inPeriod.length - 1].trendKg - inPeriod[0].trendKg : null }
    : null;

  // Nutrition: the existing period summary; days with nothing logged are counted as not logged, never as 0.
  const days = daysBetween(start, until) + 1;
  // A workout-only release leaves it out altogether (nutrition: false), which isn't the same as "not logged".
  const nutrition = nutritionEnabled();
  const food = nutrition && days > 0 ? (await nutritionHistory(userId, profile, until, days)).summary : null;

  // Plan vs actual: what was scheduled, done and missed, and what changed.
  const swaps = sessions.reduce((n, s) => n + s.exercises.filter((e) => e.substitutesId).length, 0);
  const unfinished = sessions.reduce((n, s) => n + s.exercises.filter((e) => e.substitutedBy.length === 0 && e.sets.filter((x) => !x.isWarmup).length === 0).length, 0);
  const missed = a.weeks.flatMap((w) => w.missed.map((m) => ({ week: w.week, from: w.from, to: w.to, name: m.name, count: m.count })));

  return {
    run: { id: run.id, programName: run.programName, programId: run.programId, status: reportStatus(run, tz), start, plannedEnd, originalEnd: iso(run.originalEndDate), until, finishedAt: run.finishedAt, earlyDays: run.status === "EARLY" ? daysBetween(until, plannedEnd) : 0, weeks: Math.ceil((daysBetween(start, plannedEnd) + 1) / 7) },
    overview: { completed: a.completed, scheduled: a.scheduled, onSchedule: a.onSchedule, percent: a.percent, prs: prs.length, prExercises: prGroups.length },
    weeks: a.weeks.map((w) => ({ week: w.week, from: w.from, to: w.to, scheduled: w.total, done: w.done })),
    strength, prGroups, weight, goalWeightKg: profile.goalWeightKg, nutrition, food, perDay: a.perDay, missed, swaps, unfinished,
    sessions: sessions.map((s) => ({ id: s.id, name: s.name, date: s.date })),
  };
}

export type ProgramReport = NonNullable<Awaited<ReturnType<typeof buildReport>>>;
