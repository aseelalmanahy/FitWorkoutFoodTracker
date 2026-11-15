import "server-only";
import { computeRecords, RECORD_LABELS } from "@/lib/overload";
import type { PrRow } from "@/lib/pr-groups";
import { getExerciseHistories } from "./workouts";

type PrSession = { id: string; name: string; exercises: { exerciseId: string; gymEquipmentId?: string | null; exercise: { name: string } }[] };

/**
 * Every record set in the given sessions, judged against the exercise's whole history (the first time is a baseline),
 * by the shared rules in computeRecords. CR-0028: each context is judged on its own, as on Workout History and
 * Exercise Progress: a specific machine only against that machine, and sets with no machine against each other.
 */
export async function prsInSessions(userId: string, sessions: PrSession[]): Promise<PrRow[]> {
  const contexts = new Map<string, { exerciseId: string; machine: string | null; name: string }>();
  for (const s of sessions) for (const e of s.exercises) {
    const machine = e.gymEquipmentId ?? null;
    contexts.set(`${e.exerciseId}|${machine ?? ""}`, { exerciseId: e.exerciseId, machine, name: e.exercise.name });
  }
  const machines = [...new Set([...contexts.values()].map((c) => c.machine))];
  const byMachine = await Promise.all(machines.map((m) => getExerciseHistories(userId, [...new Set([...contexts.values()].filter((c) => c.machine === m).map((c) => c.exerciseId))], { gymEquipmentId: m })));
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const prs: PrRow[] = [];
  for (const c of contexts.values()) {
    const h = byMachine[machines.indexOf(c.machine)].get(c.exerciseId) ?? [];
    const records = computeRecords(h);
    for (const [sid, kinds] of records.prsBySession) {
      const s = byId.get(sid);
      if (s) prs.push({ exercise: c.name, exerciseId: c.exerciseId, kinds: kinds.map((k) => RECORD_LABELS[k]), details: records.detailsBySession.get(sid) ?? [], machineId: c.machine, date: h.find((x) => x.sessionId === sid)!.date, sessionId: sid, sessionName: s.name });
    }
  }
  return prs.sort((a, b) => b.date.getTime() - a.date.getTime());
}
