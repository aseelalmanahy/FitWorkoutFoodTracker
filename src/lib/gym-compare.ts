/**
 * CR-0036: one exercise at two gyms, side by side. Pure rules, so they can be tested without a database.
 * A weight difference is given only when the equipment is confirmed equivalent (free weights on both sides, no named
 * machine) and the best sets have the same reps; otherwise the comparison says why it gives none. Nothing is ranked,
 * no estimated 1RM is shown, and nothing is called better or worse.
 */

export type CmpSet = { setNumber: number; reps: number; weightKg: number; isWarmup: boolean };
export type CmpSide = {
  sessionId: string;
  date: Date;
  gymId: string;
  gymName: string;
  machine: { id: string; name: string } | null;
  equipment: string;
  sets: CmpSet[];
};

/** Free weights are standard: the same load is the same at any gym. Machines and cables aren't. */
export const FREE_WEIGHT_EQUIPMENT = ["BARBELL", "DUMBBELL", "KETTLEBELL"];

/** The latest side at each gym, from sides ordered newest first; gyms in the order of their latest workout. */
export function latestPerGym(sides: CmpSide[]): CmpSide[] {
  const seen = new Map<string, CmpSide>();
  for (const s of sides) if (!seen.has(s.gymId)) seen.set(s.gymId, s);
  return [...seen.values()];
}

/** The heaviest working set with a rep, and of equal weights the one with more reps. Null when nothing was recorded. */
export function bestSet(sets: CmpSet[]): CmpSet | null {
  let best: CmpSet | null = null;
  for (const s of sets) if (!s.isWarmup && s.reps >= 1 && (!best || s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.reps > best.reps))) best = s;
  return best;
}

export type Comparability = { equivalent: true; note: string } | { equivalent: false; note: string };

export function comparability(a: CmpSide, b: CmpSide): Comparability {
  if (a.machine && b.machine) return { equivalent: false, note: `Different machines (${a.machine.name} and ${b.machine.name}), so weights aren't directly comparable.` };
  if (a.machine || b.machine) return { equivalent: false, note: "One side was on a specific machine and the other wasn't, so weights aren't directly comparable." };
  if (a.equipment === b.equipment && FREE_WEIGHT_EQUIPMENT.includes(a.equipment)) return { equivalent: true, note: "Same free-weight equipment at both gyms, with no specific machine." };
  return { equivalent: false, note: "The equipment at each gym isn't confirmed to be the same, so weights aren't directly comparable." };
}

/** The weight difference between the two best sets, in kg (b minus a), or why there isn't one. */
export function weightDifference(a: CmpSide, b: CmpSide): { kg: number } | { reason: string } {
  if (!comparability(a, b).equivalent) return { reason: "No difference is shown for equipment that isn't confirmed the same." };
  const x = bestSet(a.sets), y = bestSet(b.sets);
  if (!x || !y) return { reason: "One side has no working sets recorded." };
  if (x.reps !== y.reps) return { reason: `The best sets have different reps (${x.reps} and ${y.reps}), so no difference is shown.` };
  return { kg: y.weightKg - x.weightKg };
}
