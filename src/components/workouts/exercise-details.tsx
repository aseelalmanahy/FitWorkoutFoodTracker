"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Equipment } from "@prisma/client";
import { VIEWS_OF, type Sex, type View } from "@/lib/body-figure";
import { groupLabel } from "@/lib/exercise-filter";
import { targetsOf } from "@/lib/exercise-targets";
import { EQUIPMENT_LABELS } from "@/lib/labels";
import { EQUIPMENT_DETAIL, findAlternatives } from "@/lib/movement-patterns";
import { muscleOf, targetName, type Target } from "@/lib/muscles";
import { ChevronRight } from "@/components/icons";
import { BodyFigure } from "./body-map";
import type { ExerciseOption } from "./exercise-filters";

const Names = ({ of }: { of: readonly Target[] }) => <ul className="text-sm">{of.map((t) => <li key={t}>{targetName(t)}</li>)}</ul>;

/**
 * What the app already knows about an exercise, and nothing else: no instructions or safety advice, which need a qualified
 * person (P2-D5, PS-Q11). A person's own exercise has only the group and equipment they chose; its muscles aren't guessed.
 */
export function ExerciseDetails({ exercise, all, sex, logged, onOpen }: { exercise: ExerciseOption; all: readonly ExerciseOption[]; sex: Sex; logged: boolean; onOpen: (e: ExerciseOption) => void }) {
  const top = useRef<HTMLDivElement>(null), first = useRef(exercise.id);
  // Another exercise in the same sheet: start at its top, with the focus there, as if it had just opened.
  useEffect(() => {
    if (first.current === exercise.id) return;
    first.current = exercise.id;
    const dialog = top.current?.closest<HTMLElement>('[role="dialog"]');
    dialog?.scrollTo({ top: 0 });
    dialog?.focus();
  }, [exercise.id]);

  const targets = targetsOf(exercise), needs = exercise.userId === null && Object.hasOwn(EQUIPMENT_DETAIL, exercise.name) ? EQUIPMENT_DETAIL[exercise.name] : null;
  const main = targets?.primary.map(muscleOf) ?? [], also = (targets?.secondary.map(muscleOf) ?? []).filter((m) => !main.includes(m));
  const views = (["front", "back"] as View[]).filter((v) => [...main, ...also].some((m) => VIEWS_OF[m].includes(v)));
  const similar = findAlternatives(exercise, all.map((e) => ({ ...e, equipment: e.equipment as Equipment })), { equipment: null });
  const heading = "text-[15px] font-semibold";
  return (
    <div ref={top} className="space-y-4" data-testid="exercise-details">
      <p className="text-sm text-muted">{groupLabel(exercise.primaryMuscle)} · {EQUIPMENT_LABELS[exercise.equipment]}{exercise.userId ? " · Custom" : ""}{needs && <span className="block">Needs {needs}</span>}</p>
      {targets ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0">{views.map((v) => <BodyFigure key={v} sex={sex} view={v} primary={main} secondary={also} className="h-52 min-w-0" label={`${v === "front" ? "Front" : "Back"} of the body, with the muscles ${exercise.name} works marked`} />)}</div>
          <div className="space-y-3">
            <div><h3 className={heading}><span aria-hidden className="mr-1.5 inline-block h-3 w-3 rounded-[3px] bg-accent-2 align-[-1px]" />Mainly works</h3><Names of={targets.primary} /></div>
            {targets.secondary.length > 0 && <div><h3 className={heading}><span aria-hidden className="mr-1.5 inline-block h-3 w-3 rounded-[3px] bg-[repeating-linear-gradient(45deg,var(--accent-2)_0_2px,var(--surface-2)_2px_5px)] align-[-1px]" />Also works</h3><Names of={targets.secondary} /></div>}
          </div>
          <p className="col-span-2 text-xs text-muted">Muscles are a general guide, not a measurement.</p>
        </div>
      ) : <p className="text-sm">This is your own exercise. You saved it under {groupLabel(exercise.primaryMuscle)}; which muscles it works isn’t recorded.</p>}
      {logged && <Link href={`/progress/${exercise.id}`} className="flex min-h-11 items-center justify-between rounded-xl bg-surface-2 px-3 text-sm font-medium" data-testid="exercise-progress">Your progress with this exercise <ChevronRight width={18} height={18} /></Link>}
      {similar.length > 0 && (
        <section aria-labelledby="similar-title">
          <h3 id="similar-title" className={heading}>Similar movement: {similar[0].pattern}</h3>
          <ul className="-mx-2">{similar.map((a) => (
            <li key={a.id}><button type="button" onClick={() => onOpen(all.find((e) => e.id === a.id)!)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-surface-2" data-testid="exercise-similar">
              <span className="min-w-0 [overflow-wrap:anywhere]"><span className="block font-medium">{a.name}</span><span className="text-xs text-muted">{EQUIPMENT_LABELS[a.equipment]}{a.needs ? ` · Needs ${a.needs}` : ""}</span></span>
              <ChevronRight width={18} height={18} className="shrink-0 text-muted" />
            </button></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
