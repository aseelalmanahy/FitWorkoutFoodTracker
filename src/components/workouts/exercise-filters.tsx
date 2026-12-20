"use client";

import { useMemo, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { ALL_MUSCLES, countLabel, filterExercises, groupLabel, groupOf, muscleFilterLabel, partLabel, PARTS_OF, type FilterGym, type FilterHit, type MuscleFilter } from "@/lib/exercise-filter";
import { sameExerciseName } from "@/lib/exercise-search";
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLE_GROUPS, MUSCLE_LABELS } from "@/lib/labels";
import { ChipRadios } from "@/components/chip-radios";
import { FilterIcon, XIcon } from "@/components/icons";
import { Sheet } from "@/components/nutrition/sheet";
import { Button, LIST_HEADING, LIST_ITEM, LIST_ROW, MenuSelect, SearchInput, cx } from "@/components/ui";

/**
 * Exercise Explorer: the search, filters and results, shared by the exercise picker and the Exercises page, so both always
 * find the same exercises. The rules themselves are in exercise-filter.ts.
 */
export interface ExerciseOption {
  id: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  userId: string | null;
}

/** Exercise Explorer: the first row of choices. Parts of the body, then the app's own groups. */
const MUSCLE_CHOICES: MuscleFilter[] = [ALL_MUSCLES, { kind: "area", area: "Upper body" }, { kind: "area", area: "Lower body" }, ...MUSCLE_GROUPS.map((group) => ({ kind: "group" as const, group }))];
const filterKey = (f: MuscleFilter) => (f.kind === "all" ? "all" : f.kind === "area" ? f.area : f.kind === "group" ? f.group : f.target);

/** One state for every way of choosing: the buttons, the menus, the search and the body map. */
export function useExerciseFilters(all: readonly ExerciseOption[] | null, gyms: readonly FilterGym[] | null) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleFilter>(ALL_MUSCLES);
  // CR-0020 (P3): one compact equipment filter, combined with the muscle chips.
  const [equipment, setEquipment] = useState<string>("ALL");
  const [gymId, setGymId] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // Clearing removes the button that was pressed, so the focus goes to the new count instead of being lost.
  const countRef = useRef<HTMLParagraphElement>(null);
  // CR-0020: the shared search (exercise-search.ts), the same as plan import's matching: spacing, word order,
  // abbreviations ("DB", "RDL") and reviewed aliases, each result saying why it matched when it wasn't its name.
  // The muscle, equipment and gym filters apply together, and every match is listed.
  const gym = gyms?.find((g) => g.id === gymId) ?? null;
  const sections = useMemo(() => filterExercises(all ?? [], { query: q, muscle, equipment, gym }), [all, q, muscle, equipment, gym]);
  return {
    all, gyms, q, setQ, muscle, setMuscle, equipment, setEquipment, gymId, setGymId, inputRef, countRef, gym, sections,
    total: sections.reduce((n, s) => n + s.hits.length, 0),
    filtering: muscle.kind !== "all" || equipment !== "ALL" || gym !== null,
    sameName: q.trim() ? (all ?? []).find((e) => sameExerciseName(e.name, q)) : undefined,
    clear: () => { setMuscle(ALL_MUSCLES); setEquipment("ALL"); setGymId(""); countRef.current?.focus({ preventScroll: true }); },
  };
}
export type ExerciseFilterState = ReturnType<typeof useExerciseFilters>;

const EQUIPMENT_CHOICES = [{ key: "ALL", label: "All equipment", value: "ALL" }, ...EQUIPMENT.map((m) => ({ key: m as string, label: EQUIPMENT_LABELS[m], value: m as string }))];

/**
 * Search, then muscles, then the rest. `menus`: where equipment and gym are chosen. In the picker, used mid-workout, they're
 * always in view ("inline"). On the Exercises page they're behind Filters ("sheet"), and whatever is on is named beside it.
 */
export function ExerciseFilterBar({ f, gymsFailed = false, menus, map }: {
  f: ExerciseFilterState; gymsFailed?: boolean; menus: "inline" | "sheet";
  /** In the picker, the body map goes here, by the muscle buttons. The Exercises page has it in a card of its own. */
  map?: ReactNode;
}) {
  const { all, gyms, q, setQ, muscle, setMuscle, equipment, setEquipment, gym, setGymId, sections, total, filtering, clear, countRef } = f;
  const group = groupOf(muscle), parts = group ? PARTS_OF[group] : [], sheet = menus === "sheet", hasGyms = Boolean(gyms?.length);
  const [open, setOpen] = useState(false);
  const on = [
    ...(equipment !== "ALL" ? [{ key: "equipment", label: EQUIPMENT_LABELS[equipment], remove: () => setEquipment("ALL") }] : []),
    ...(gym ? [{ key: "gym", label: gym.name, remove: () => setGymId("") }] : []),
  ];
  const search = <SearchInput ref={f.inputRef} placeholder="Search exercises" aria-label="Search exercises by name or muscle" value={q} onChange={(e) => setQ(e.target.value)} />;
  const gymEmpty = gym && gym.equipment.length === 0 && <p className="pb-1 text-[13px] text-muted" data-testid="picker-gym-empty">{gym.name}’s equipment isn’t set up, so nothing is hidden.</p>;
  return (
    <>
      {sheet ? search : (
        <div className="flex flex-wrap items-center gap-2">
          <div className={hasGyms ? "w-full" : "min-w-0 flex-1"}>{search}</div>
          <div className={hasGyms ? "min-w-0 flex-1" : "w-40 shrink-0"}>
            <MenuSelect active={equipment !== "ALL"} value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label="Filter by equipment" data-testid="picker-equipment">
              {EQUIPMENT_CHOICES.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}
            </MenuSelect>
          </div>
          {hasGyms && (
            <div className="min-w-0 flex-1">
              <MenuSelect active={gym !== null} value={gym ? gym.id : ""} onChange={(e) => setGymId(e.target.value)} aria-label="Filter by gym" data-testid="picker-gym">
                <option value="">Any gym</option>
                {gyms!.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </MenuSelect>
            </div>
          )}
        </div>
      )}
      {map}
      <ChipRadios name="picker-muscle" legend="Filter by muscle group" layout={sheet ? "scroll-lg-wrap" : "scroll"} value={group ?? filterKey(muscle)} onChange={setMuscle} choices={MUSCLE_CHOICES.map((value) => ({ key: filterKey(value), label: muscleFilterLabel(value), value }))} />
      {/* The parts stay in view: they're the way to a single muscle without the body map. */}
      {group && parts.length > 0 && (
        <ChipRadios key={group} name="picker-part" legend={`Filter by part of ${groupLabel(group)}`} layout={sheet ? "scroll-lg-wrap" : "scroll"} value={filterKey(muscle)} onChange={setMuscle}
          choices={[{ key: group, label: `All ${groupLabel(group).toLowerCase()}`, value: { kind: "group", group } as MuscleFilter }, ...parts.map((target) => ({ key: target as string, label: partLabel(target), value: { kind: "muscle", target } as MuscleFilter }))]} />
      )}
      <div className="flex min-h-11 items-center justify-between gap-1">
        <p ref={countRef} tabIndex={-1} role="status" className="min-w-0 flex-1 text-sm text-muted" data-testid="picker-count">{all === null ? "" : countLabel(sections, muscle)}</p>
        {filtering && <Button variant="ghost" className="shrink-0" aria-label="Clear filters" onClick={clear} data-testid="picker-clear">Clear</Button>}
        {sheet && (
          <Button variant="secondary" className="shrink-0" aria-haspopup="dialog" aria-label={on.length ? `Filters, ${on.length} on` : undefined} onClick={() => setOpen(true)} data-testid="filters-open">
            <FilterIcon width={18} height={18} aria-hidden /> Filters
            {on.length > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-accent-fg" data-testid="filters-count">{on.length}</span>}
          </Button>
        )}
      </div>
      {sheet && on.length > 0 && (
        <ul aria-label="Filters on" className="flex flex-wrap gap-2 pb-1" data-testid="filters-on">
          {on.map((x) => (
            <li key={x.key} className="min-w-0"><button type="button" aria-label={`${x.label}, remove this filter`} onClick={() => { x.remove(); countRef.current?.focus({ preventScroll: true }); }}
              className="flex h-11 max-w-full items-center gap-2 rounded-full border border-accent bg-accent-soft px-3.5 text-sm font-medium"><span className="truncate">{x.label}</span><XIcon width={16} height={16} aria-hidden className="shrink-0" /></button></li>
          ))}
        </ul>
      )}
      {gymEmpty}
      {gymsFailed && <p className="pb-1 text-[13px] text-muted">Your gyms couldn’t be loaded, so you can’t filter by gym now.</p>}
      {sheet && (
        <Sheet open={open} title="Filters" onClose={() => setOpen(false)}>
          <div className="space-y-5">
            {/* Chips, not a menu: one tap instead of two. Each choice applies at once. */}
            <ChipRadios name="filters-equipment" legend="Equipment" showLegend layout="wrap" value={equipment} onChange={setEquipment} choices={EQUIPMENT_CHOICES} />
            {hasGyms && <div><ChipRadios name="filters-gym" legend="Gym" showLegend layout="wrap" value={gym ? gym.id : ""} onChange={setGymId} choices={[{ key: "", label: "Any gym", value: "" }, ...gyms!.map((g) => ({ key: g.id, label: g.name, value: g.id }))]} />{gymEmpty && <p className="mt-1.5 text-[13px] text-muted">This gym’s equipment isn’t set up, so nothing is hidden.</p>}</div>}
            <p role="status" className="sr-only">{countLabel(sections, muscle)}</p>
            <Button size="lg" className="w-full" onClick={() => setOpen(false)} data-testid="filters-show">Show {total} {total === 1 ? "exercise" : "exercises"}</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Every match, main and other muscles apart. `icon` says what choosing one does: add it, or open it. */
export function ExerciseResults({ f, onPick, icon: Icon }: { f: ExerciseFilterState; onPick: (e: ExerciseOption) => void; icon: ComponentType<SVGProps<SVGSVGElement>> }) {
  const { all, q, muscle, equipment, gym, sections, total, filtering, sameName } = f;
  const group = groupOf(muscle), chosen = muscleFilterLabel(muscle);
  const onlyMuscle = muscle.kind !== "all" && !q.trim() && equipment === "ALL" && !gym;
  const row = ({ exercise: e, why, needs }: FilterHit<ExerciseOption>) => (
    <li key={e.id} className={LIST_ITEM}>
      <button type="button" onClick={() => onPick(e)} className={LIST_ROW} data-testid="picker-result">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="block text-[15px] font-medium leading-5">{e.name}</span>
          <span className="block text-[13px] leading-[18px] text-muted">{MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}{e.userId ? " · Custom" : ""}{needs && <> · <span data-testid="picker-needs">Needs {needs}{gym?.equipment.length ? `, which ${gym.name}’s list can’t confirm` : ""}</span></>}</span>
          {why && <span className="block text-[13px] leading-[18px] text-muted" data-testid="picker-why">{why}</span>}
        </span>
        <Icon width={18} height={18} className="shrink-0 text-muted" />
      </button>
    </li>
  );
  return (
    <>
    {/* The library's own gaps are said, not left to look like a mistake. */}
    {onlyMuscle && total > 0 && !sections.some((s) => s.key === "primary") && <p className="px-3 pt-3 text-sm text-muted" data-testid="picker-no-primary">The library has no exercise that mainly works {chosen} yet.</p>}
    {sections.map((sec) => (
      <section key={sec.key} aria-label={sec.key === "all" ? "Exercises" : undefined} aria-labelledby={sec.key === "all" ? undefined : `picker-${sec.key}`} data-testid={`picker-section-${sec.key}`}>
        {sec.key !== "all" && (
          <h3 id={`picker-${sec.key}`} className={LIST_HEADING}>
            {sec.key === "primary" ? `Mainly works ${chosen}` : sec.key === "secondary" ? `Also works ${chosen}` : "Your own exercises"} ({sec.hits.length})
          </h3>
        )}
        {sec.key === "unknown" && <p className="px-3 pb-1 text-[13px] text-muted">{group ? `Saved under ${groupLabel(group)}. Which part they work isn’t recorded.` : "Which part of the body they work isn’t recorded."}</p>}
        <ul>{sec.hits.map(row)}</ul>
      </section>
    ))}
    {all !== null && total === 0 && (q.trim() || filtering) && (
      <div className="px-3 py-3 text-sm text-muted" data-testid="picker-none">
        {q.trim() ? <>No exercise matches “{q.trim()}”{filtering ? " with these filters" : ""}.</> : equipment === "ALL" && !gym ? `The library has no exercise for ${chosen} yet.` : "No exercise matches these filters."}
      </div>
    )}
    {all !== null && total === 0 && filtering && <div className="px-3 pb-2"><Button variant="secondary" onClick={f.clear} data-testid="picker-none-clear">Clear filters</Button></div>}
    {sameName && !sections.some((sec) => sec.hits.some((h) => h.exercise.id === sameName.id)) && (
      <p className="px-3 py-3 text-sm text-muted" data-testid="picker-hidden"><strong className="font-medium text-fg">{sameName.name}</strong> exists, but your filters hide it.</p>
    )}
    {muscle.kind !== "all" && total > 0 && <p className="px-3 pt-3 text-[13px] text-muted">Muscles are a general guide, not a measurement.</p>}
    </>
  );
}
