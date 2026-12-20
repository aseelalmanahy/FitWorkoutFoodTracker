import { RECORD_HELP, RECORD_LABELS, type PrDetail, type RecordKind } from "@/lib/overload";
import { formatLoad, formatMass, formatVolume, massUnit, toDisplayLoad, type UnitSystem } from "@/lib/units";
import { PrBadge } from "@/components/overload-badge";

/** A recorded set, as "175 lb × 8 reps" (or "12 reps" with no added weight). */
const setText = (s: { weightKg: number; reps: number }, units: UnitSystem) =>
  s.weightKg > 0 ? `${toDisplayLoad(s.weightKg, units)} ${massUnit(units)} × ${s.reps} rep${s.reps === 1 ? "" : "s"}` : `${s.reps} reps`;

function line(d: PrDetail, units: UnitSystem) {
  switch (d.kind) {
    case "heaviestWeight":
      return { change: `${formatLoad(d.previous, units)} → ${formatLoad(d.value, units)}`, how: d.set ? `Recorded set: ${setText(d.set, units)}` : null };
    case "bestE1rm":
      return { change: `${formatMass(d.previous, units)} → ${formatMass(d.value, units)}`, how: d.set ? `Recorded set: ${setText(d.set, units)} · ${d.method === "single" ? "a 1-rep set: its actual weight" : "Epley formula"}` : null };
    case "mostReps":
      return { change: `${d.previous} → ${d.value} reps${d.set && d.set.weightKg > 0 ? ` at ${formatLoad(d.set.weightKg, units)}` : ""}`, how: "Same weight as the earlier best" };
    case "bestVolume":
      return { change: `${formatVolume(d.previous, units)} → ${formatVolume(d.value, units)}`, how: d.sets ? `Weight × reps over ${d.sets} working set${d.sets === 1 ? "" : "s"}` : null };
  }
}

/**
 * CR-0028: the PRs one exercise set in one workout, grouped: one heading, then each record with its previous and new
 * values and the set behind it. Shared by Workout History, Exercise Progress and the program report.
 */
export function PrDetails({ details, units, exercise }: { details: PrDetail[]; units: UnitSystem; exercise?: string }) {
  if (!details.length) return null;
  return (
    <div className="mt-2 rounded-xl bg-accent-soft/60 px-3 py-2.5" data-testid="pr-details">
      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        <PrBadge label={details.length === 1 ? "New PR" : `${details.length} new PRs`} />
        {exercise && <span>{exercise}</span>}
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {details.map((d) => {
          const l = line(d, units);
          return (
            <li key={d.kind} className="text-sm" data-testid="pr-detail" data-kind={d.kind}>
              <span className="font-semibold">{RECORD_LABELS[d.kind]}</span>{" "}
              <span className="num" data-testid="pr-change">{l.change}</span>
              {l.how && <span className="block text-xs text-muted" data-testid="pr-how">{l.how}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A short explanation of each record type. */
export function PrHelp({ className = "" }: { className?: string }) {
  return (
    <details className={`text-sm ${className}`} data-testid="pr-help">
      <summary className="cursor-pointer font-medium text-accent-ink">What each PR means</summary>
      <dl className="mt-1.5 space-y-1.5">
        {(Object.keys(RECORD_LABELS) as RecordKind[]).map((k) => (
          <div key={k}><dt className="font-semibold">{RECORD_LABELS[k]}</dt><dd className="text-muted">{RECORD_HELP[k]}</dd></div>
        ))}
        <div><dt className="font-semibold">How records are compared</dt><dd className="text-muted">Only working sets with a recorded weight and reps count. A specific machine is compared only with itself. Your first workout of an exercise sets the starting point.</dd></div>
      </dl>
    </details>
  );
}
