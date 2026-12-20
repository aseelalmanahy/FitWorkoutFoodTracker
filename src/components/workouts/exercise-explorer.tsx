"use client";

import { useRef, useState } from "react";
import { muscleFilterLabel, type FilterGym } from "@/lib/exercise-filter";
import { Sheet } from "@/components/nutrition/sheet";
import { Card, cx } from "@/components/ui";
import { ChevronRight } from "@/components/icons";
import { BodyMap, useFigure } from "./body-map";
import { ExerciseDetails } from "./exercise-details";
import { ExerciseFilterBar, ExerciseResults, useExerciseFilters, type ExerciseOption } from "./exercise-filters";

/** The Exercises page: look up, never change. The same filters and results as the exercise picker, with the body map. */
export function ExerciseExplorer({ exercises, gyms, logged }: { exercises: ExerciseOption[]; gyms: FilterGym[]; logged: string[] }) {
  const f = useExerciseFilters(exercises, gyms);
  const [sex, setSex] = useFigure();
  // Closed at first: nobody needs the map to find an exercise.
  const [map, setMap] = useState(false);
  const [open, setOpen] = useState<ExerciseOption | null>(null);
  const title = useRef<HTMLHeadingElement>(null), list = useRef<HTMLElement>(null);
  const jump = () => { list.current?.scrollIntoView(); title.current?.focus({ preventScroll: true }); };
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className="min-w-0 space-y-2">
        <ExerciseFilterBar f={f} menus="sheet" />
        <Card className="overflow-hidden">
          <button type="button" aria-expanded={map} aria-controls="exercise-body-map" onClick={() => setMap(!map)} data-testid="body-map-toggle"
            className="flex h-12 w-full items-center justify-between px-4 text-[15px] font-medium hover:bg-surface-2 focus-visible:-outline-offset-2">
            Explore body muscles <ChevronRight width={18} height={18} aria-hidden className={cx("text-muted transition-transform motion-reduce:transition-none", map && "rotate-90")} />
          </button>
          <div id="exercise-body-map">{map && <div className="px-4 pb-4 pt-1"><BodyMap value={f.muscle} onChange={f.setMuscle} sex={sex} onSex={setSex} total={f.total} onJump={jump} /></div>}</div>
        </Card>
      </div>
      <section ref={list} aria-labelledby="exercise-results" className="relative min-w-0 scroll-mt-4" data-testid="exercise-results">
        {/* For screen readers and the map's "See exercises": on screen, the page's title and the chosen buttons say it. */}
        <h2 ref={title} id="exercise-results" tabIndex={-1} className="sr-only">{f.muscle.kind === "all" ? "Exercises" : muscleFilterLabel(f.muscle)}</h2>
        <Card className="px-1 pb-2 pt-1"><ExerciseResults f={f} onPick={setOpen} icon={ChevronRight} /></Card>
      </section>
      <Sheet open={open !== null} title={open?.name ?? ""} onClose={() => setOpen(null)}>
        {open && <ExerciseDetails exercise={open} all={exercises} sex={sex} logged={logged.includes(open.id)} onOpen={setOpen} />}
      </Sheet>
    </div>
  );
}
