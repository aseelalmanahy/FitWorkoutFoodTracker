/**
 * Progressive-overload analysis. Pure functions — no I/O.
 *
 * Definitions
 *  - Working set: any set not flagged as warm-up.
 *  - Volume load: Σ (load × reps) over working sets (Haff, Strength Cond J 2010).
 *    For unloaded bodyweight movements load = 0, so total reps is used instead.
 *  - Estimated 1RM: Epley, 1RM = w·(1 + r/30). A 1-rep set is its actual weight; only 2–10 reps are estimated
 *    (CR-0028), as prediction error grows with rep count (LeSuer et al., JSCR 1997). Always labelled an estimate.
 *    No set is assumed to be to failure: the estimate is only what the formula gives for the recorded set.
 *  - Weights are stored in kg, so every comparison is in one unit; display converts.
 *  - A set with a missing or invalid weight or rep count is ignored: it can't set a record.
 */

export interface SetLike {
  reps: number;
  weightKg: number;
  isWarmup?: boolean;
}

export interface ExerciseSummary {
  workingSets: number;
  /** The set behind the best estimated 1RM. */
  bestE1rmSet: { weightKg: number; reps: number } | null;
  totalReps: number;
  topWeightKg: number;
  repsAtTopWeight: number;
  volumeKg: number;
  bestE1rmKg: number | null;
  bestSetReps: number;
}

const EPS = 1e-6;
/** CR-0028: sets of more than 10 reps don't give an estimated 1RM. */
export const E1RM_MAX_REPS = 10;

/** A recorded set that can count: whole reps above 0, and a known weight of 0 (bodyweight) or more. */
export const isValidSet = (s: SetLike) =>
  Number.isFinite(s.reps) && Number.isInteger(s.reps) && s.reps > 0 && Number.isFinite(s.weightKg) && s.weightKg >= 0;

export function epley1rm(weightKg: number, reps: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isInteger(reps) || reps < 1 || reps > E1RM_MAX_REPS || weightKg <= 0) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export function summarizeSets(sets: SetLike[]): ExerciseSummary {
  const working = sets.filter((s) => !s.isWarmup && isValidSet(s));
  let topWeightKg = 0;
  let repsAtTopWeight = 0;
  let volumeKg = 0;
  let totalReps = 0;
  let bestE1rmKg: number | null = null;
  let bestE1rmSet: ExerciseSummary["bestE1rmSet"] = null;
  let bestSetReps = 0;
  for (const s of working) {
    totalReps += s.reps;
    volumeKg += s.weightKg * s.reps;
    bestSetReps = Math.max(bestSetReps, s.reps);
    if (s.weightKg > topWeightKg + EPS) {
      topWeightKg = s.weightKg;
      repsAtTopWeight = s.reps;
    } else if (Math.abs(s.weightKg - topWeightKg) <= EPS) {
      repsAtTopWeight = Math.max(repsAtTopWeight, s.reps);
    }
    const e = epley1rm(s.weightKg, s.reps);
    if (e !== null && (bestE1rmKg === null || e > bestE1rmKg)) { bestE1rmKg = e; bestE1rmSet = { weightKg: s.weightKg, reps: s.reps }; }
  }
  return { workingSets: working.length, bestE1rmSet, totalReps, topWeightKg, repsAtTopWeight, volumeKg, bestE1rmKg, bestSetReps };
}

export type Trend = "up" | "same" | "down";
export type OverloadStatus = "first" | "improved" | "matched" | "decreased" | "mixed";

export interface OverloadComparison {
  status: OverloadStatus;
  weight: Trend;
  /** Reps at the top weight; only meaningful when the top weight is unchanged. */
  reps: Trend | null;
  volume: Trend;
  sets: Trend;
  deltas: { weightKg: number; reps: number | null; volumeKg: number; sets: number; totalReps: number };
  headline: string;
}

const trend = (curr: number, prev: number): Trend =>
  curr > prev + EPS ? "up" : curr < prev - EPS ? "down" : "same";

/**
 * Compare a current performance against the previous one for the same exercise.
 * Decision order mirrors how lifters evaluate progression: load first, then
 * reps at that load, then total work.
 */
export function compareToPrevious(prev: ExerciseSummary | null, curr: ExerciseSummary): OverloadComparison {
  if (!prev || prev.workingSets === 0) {
    return {
      status: "first",
      weight: "same",
      reps: null,
      volume: "same",
      sets: "same",
      deltas: { weightKg: 0, reps: null, volumeKg: 0, sets: 0, totalReps: 0 },
      headline: "First logged session — baseline set.",
    };
  }

  const bodyweight = prev.topWeightKg <= EPS && curr.topWeightKg <= EPS;
  const weight = trend(curr.topWeightKg, prev.topWeightKg);
  const sameWeight = weight === "same";
  const reps = sameWeight ? trend(curr.repsAtTopWeight, prev.repsAtTopWeight) : null;
  // For bodyweight movements "volume" is total reps.
  const volume = bodyweight ? trend(curr.totalReps, prev.totalReps) : trend(curr.volumeKg, prev.volumeKg);
  const sets = trend(curr.workingSets, prev.workingSets);

  let status: OverloadStatus;
  let headline: string;
  if (weight === "up") {
    status = "improved";
    headline = "Weight increased.";
  } else if (weight === "down") {
    status = volume === "up" ? "mixed" : "decreased";
    headline = volume === "up" ? "Less weight, but more total volume." : "Weight decreased.";
  } else if (reps === "up") {
    status = "improved";
    headline = "More reps at the same weight.";
  } else if (reps === "down") {
    status = volume === "up" ? "mixed" : "decreased";
    headline = volume === "up" ? "Fewer reps on the top set, but more total volume." : "Fewer reps at the same weight.";
  } else if (volume === "up") {
    status = "improved";
    headline = bodyweight ? "More total reps." : "Total volume increased.";
  } else if (volume === "down") {
    status = "decreased";
    headline = bodyweight ? "Fewer total reps." : "Total volume decreased.";
  } else {
    status = "matched";
    headline = "Matched previous performance.";
  }

  return {
    status,
    weight,
    reps,
    volume,
    sets,
    deltas: {
      weightKg: curr.topWeightKg - prev.topWeightKg,
      reps: sameWeight ? curr.repsAtTopWeight - prev.repsAtTopWeight : null,
      volumeKg: curr.volumeKg - prev.volumeKg,
      sets: curr.workingSets - prev.workingSets,
      totalReps: curr.totalReps - prev.totalReps,
    },
    headline,
  };
}

/**
 * The comparison while a workout is still going. Until as many working sets are logged as last time, they're compared
 * with that many of last time's, in order: a workout isn't "down" just because it isn't finished.
 */
export function compareSoFar(prevSets: SetLike[] | null, sets: SetLike[]): OverloadComparison {
  if (!prevSets) return compareToPrevious(null, summarizeSets(sets));
  const done = sets.filter((s) => !s.isWarmup && isValidSet(s)).length;
  return compareToPrevious(summarizeSets(prevSets.filter((s) => !s.isWarmup && isValidSet(s)).slice(0, done)), summarizeSets(sets));
}

// ─── Personal records ───────────────────────────────────────────────────────

export interface SessionPerformance {
  sessionId: string;
  date: Date;
  sets: SetLike[];
}

export type RecordKind = "heaviestWeight" | "bestE1rm" | "mostReps" | "bestVolume";

/** CR-0028: four separate records, never combined into one score. */
export const RECORD_LABELS: Record<RecordKind, string> = {
  heaviestWeight: "Heaviest weight",
  bestE1rm: "Estimated 1RM",
  mostReps: "Repetition PR",
  bestVolume: "Training volume",
};

/** One line on what each record means, shown wherever records are. */
export const RECORD_HELP: Record<RecordKind, string> = {
  heaviestWeight: "The most weight lifted for at least one rep.",
  bestE1rm: "An estimate of your one-rep max from a set of 2–10 reps, by the Epley formula: weight × (1 + reps ÷ 30). A 1-rep set counts as its actual weight. Sets over 10 reps aren't used.",
  mostReps: "More reps than ever before at the same weight.",
  bestVolume: "Weight × reps added up over the exercise's working sets in one workout.",
};

export interface RecordValue {
  value: number;
  sessionId: string;
  date: Date;
  /** The set behind it: the heaviest set, the estimated 1RM's set, or the repetition record's set. */
  set?: { weightKg: number; reps: number };
  /** Training volume: how many working sets it added up. */
  sets?: number;
  /** Repetition PR: the best reps before it, at the same weight. */
  previous?: number;
}

/** What one PR was: the record before, the new one, and the set or sets behind it. */
export interface PrDetail {
  kind: RecordKind;
  previous: number;
  value: number;
  set?: { weightKg: number; reps: number };
  sets?: number;
  /** Estimated 1RM: Epley, or a 1-rep set's actual weight. */
  method?: "epley" | "single";
}

export interface RecordHistory {
  current: Partial<Record<RecordKind, RecordValue>>;
  /** sessionId → record kinds that were set (strictly beaten) in that session. */
  prsBySession: Map<string, RecordKind[]>;
  /** sessionId → each PR's previous and new values and the set behind it, grouped by session. */
  detailsBySession: Map<string, PrDetail[]>;
}

const KIND_ORDER = Object.keys(RECORD_LABELS) as RecordKind[];
const weightKey = (kg: number) => Math.round(kg * 1000);

/**
 * Walk sessions chronologically and track all-time bests. A record counts as a PR only when it strictly exceeds every
 * earlier session; the first time establishes a baseline and is not flagged. A repetition PR is more reps than ever
 * before at the same weight, so the first time at a weight is its baseline. Call this with one exercise's history in
 * one context (a specific machine, or none), so different machines are never compared.
 */
export function computeRecords(history: SessionPerformance[]): RecordHistory {
  const sorted = [...history].sort((a, b) => a.date.getTime() - b.date.getTime());
  const current: Partial<Record<RecordKind, RecordValue>> = {};
  const prsBySession = new Map<string, RecordKind[]>();
  const detailsBySession = new Map<string, PrDetail[]>();
  const repsAtWeight = new Map<number, RecordValue>();

  for (const s of sorted) {
    const working = s.sets.filter((x) => !x.isWarmup && isValidSet(x));
    if (!working.length) continue;
    const sum = summarizeSets(working);
    const details: PrDetail[] = [];
    const take = (kind: RecordKind, value: number, extra: Omit<PrDetail, "kind" | "previous" | "value">) => {
      const prev = current[kind];
      if (!prev || value > prev.value + EPS) {
        if (prev) details.push({ kind, previous: prev.value, value, ...extra });
        current[kind] = { value, sessionId: s.sessionId, date: s.date, set: extra.set, sets: extra.sets };
      }
    };
    if (sum.topWeightKg > 0) take("heaviestWeight", sum.topWeightKg, { set: { weightKg: sum.topWeightKg, reps: sum.repsAtTopWeight } });
    if (sum.bestE1rmKg !== null && sum.bestE1rmSet) take("bestE1rm", sum.bestE1rmKg, { set: sum.bestE1rmSet, method: sum.bestE1rmSet.reps === 1 ? "single" : "epley" });
    if (sum.volumeKg > 0) take("bestVolume", sum.volumeKg, { sets: sum.workingSets });

    // Repetition PR: at each weight, this session's best reps against every earlier session's at that same weight.
    // When it happens at several weights, the heaviest is the one shown.
    const best = new Map<number, { weightKg: number; reps: number }>();
    for (const x of working) { const k = weightKey(x.weightKg); if (!best.has(k) || x.reps > best.get(k)!.reps) best.set(k, { weightKg: x.weightKg, reps: x.reps }); }
    let repPr: PrDetail | null = null;
    for (const [k, b] of best) {
      const before = repsAtWeight.get(k);
      if (before && b.reps > before.value && (!repPr || b.weightKg > repPr.set!.weightKg)) repPr = { kind: "mostReps", previous: before.value, value: b.reps, set: b };
      if (!before || b.reps > before.value) repsAtWeight.set(k, { value: b.reps, sessionId: s.sessionId, date: s.date, set: b });
    }
    if (repPr) {
      details.push(repPr);
      // CR-0028A: the repetition record shown is the latest real one, with its own weight and the record it beat there.
      current.mostReps = { value: repPr.value, previous: repPr.previous, sessionId: s.sessionId, date: s.date, set: repPr.set };
    }

    if (details.length) {
      details.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
      prsBySession.set(s.sessionId, details.map((d) => d.kind));
      detailsBySession.set(s.sessionId, details);
    }
  }
  return { current, prsBySession, detailsBySession };
}
