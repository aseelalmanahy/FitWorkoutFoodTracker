"use client";

import { useEffect, useId, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent } from "react";
import { figure, VIEWBOX, VIEWS_OF, type Sex, type Shape, type View } from "@/lib/body-figure";
import { chosenMuscle, filterForMuscle, musclesOf, type MuscleFilter } from "@/lib/exercise-filter";
import { MUSCLES, type MuscleId } from "@/lib/muscles";
import { cx } from "@/components/ui";

/**
 * Exercise Explorer: the body map. Another way to set the muscle filter, never the only one: every muscle here is also a
 * button in the filters. Both figures have the same muscles, so the choice between them never changes the exercises.
 */
type Crop = "whole" | "upper" | "lower";
const CROPS: Record<Crop, { box: string; from: number; to: number }> = {
  whole: { box: `10 8 380 ${VIEWBOX.height - 8}`, from: 0, to: VIEWBOX.height },
  upper: { box: "10 8 380 440", from: 0, to: 448 },
  lower: { box: "90 350 220 524", from: 350, to: VIEWBOX.height },
};
const inCrop = (s: Shape, crop: Crop) => s.spot.y > CROPS[crop].from && s.spot.y < CROPS[crop].to;

/** Half of a 44px touch target: how far from a tap a muscle is still looked for. */
const REACH = 22;

const FIGURE_KEY = "body-map-figure";
/** The figure last chosen on this device. It's never taken from the profile, and never sent anywhere. */
export function useFigure(): [Sex, (s: Sex) => void] {
  const [sex, setSex] = useState<Sex>("female");
  useEffect(() => { try { if (localStorage.getItem(FIGURE_KEY) === "male") setSex("male"); } catch { /* storage is off: the first one */ } }, []);
  return [sex, (s) => { setSex(s); try { localStorage.setItem(FIGURE_KEY, s); } catch { /* kept for this visit */ } }];
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-surface-2 p-0.5" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={cx("h-11 min-w-0 flex-1 rounded-[10px] px-2 text-sm forced-colors:aria-pressed:outline-2 forced-colors:aria-pressed:-outline-offset-4", v === value ? "bg-surface font-semibold text-fg shadow-sm" : "font-medium text-muted")}>{text}</button>
      ))}
    </div>
  );
}

const SKIN = "fill-surface-2 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]";
const FILL = { primary: "fill-accent-2 forced-colors:fill-[Highlight]", secondary: "", rest: "fill-line-strong forced-colors:fill-[Canvas]" };

/** The drawing alone. With `onPick` it's a radio group (one Tab stop, arrow keys move); without, a labelled picture. */
export function BodyFigure({ sex, view, crop = "whole", primary, secondary = [], checked = null, onPick, label, className }: {
  sex: Sex; view: View; crop?: Crop; primary: readonly MuscleId[]; secondary?: readonly MuscleId[]; checked?: MuscleId | null; label: string; className?: string;
  onPick?: (m: MuscleId, nearby: MuscleId[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null), hatch = useId();
  const f = useMemo(() => figure(sex, view), [sex, view]);
  const controls = f.shapes.filter((s) => inCrop(s, crop)), order = controls.map((s) => s.muscle);
  const [hover, setHover] = useState<MuscleId | null>(null);
  const stop = order.find((m) => primary.includes(m)) ?? order[0];

  // A fingertip covers more than one small muscle. The one under it, or nearest, is chosen, and every other one within a
  // 44px circle is offered by name, nearest first: so a muscle too thin to tap is always a 44px button away.
  const near = (e: MouseEvent) => {
    const direct = (e.target as Element).closest<SVGElement>("[data-muscle]")?.dataset.muscle as MuscleId | undefined;
    const found: MuscleId[] = direct ? [direct] : [];
    if (e.clientX || e.clientY) for (const r of [0, 3, 6, 10, 14, 18, REACH]) for (let i = 0; i < (r ? 24 : 1); i++) {
      const m = document.elementFromPoint(e.clientX + r * Math.cos((i * Math.PI) / 12), e.clientY + r * Math.sin((i * Math.PI) / 12))?.closest<SVGElement>("[data-muscle]");
      if (m && svg.current?.contains(m) && !found.includes(m.dataset.muscle as MuscleId)) found.push(m.dataset.muscle as MuscleId);
    }
    if (found.length) onPick?.(found[0], found.slice(1));
  };
  const key = (e: KeyboardEvent, m: MuscleId) => {
    const i = order.indexOf(m), n = order.length;
    const to = ({ ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1 + n, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 } as Record<string, number>)[e.key];
    const next = to === undefined ? (e.key === " " || e.key === "Enter" ? m : null) : order[to % n];
    if (!next) return;
    e.preventDefault();
    onPick?.(next, []);
    svg.current?.querySelector<SVGElement>(`[role="radio"][data-muscle="${next}"]`)?.focus({ preventScroll: true });
  };
  return (
    <svg ref={svg} viewBox={CROPS[crop].box} role={onPick ? "radiogroup" : "img"} aria-label={label} onClick={onPick && near} onPointerLeave={() => setHover(null)}
      className={cx("block w-full touch-manipulation select-none", onPick && "cursor-pointer", className)} data-testid={onPick ? "body-map-figure" : undefined} data-figure={`${sex}-${view}`}>
      <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" className="fill-surface-2" /><rect width="3.2" height="7" className="fill-accent-2 forced-colors:fill-[Highlight]" /></pattern></defs>
      <g aria-hidden>{[...f.outline, ...f.head].map((d, i) => <path key={i} d={d} className={SKIN} />)}</g>
      {f.shapes.map(({ muscle, sides }) => {
        const state = primary.includes(muscle) ? "primary" : secondary.includes(muscle) ? "secondary" : "rest";
        return sides.map((d, side) => (
          <path key={muscle + side} d={d} data-muscle={muscle} data-state={state} aria-hidden fill={state === "secondary" ? `url(#${hatch})` : undefined} strokeWidth={1.6}
            className={cx("stroke-surface forced-colors:stroke-[CanvasText]", hover === muscle && state === "rest" ? "fill-accent" : FILL[state])}
            onPointerEnter={onPick && ((e) => { if (e.pointerType === "mouse") setHover(muscle); })} />
        ));
      })}
      <g aria-hidden className="pointer-events-none fill-none stroke-surface" strokeWidth={1.3}>{f.detail.map((d, i) => <path key={i} d={d} />)}</g>
      {/* What the keyboard and a screen reader use: one per muscle, at its widest part, where a screen reader taps. */}
      {onPick && controls.map(({ muscle, sides, spot }) => (
        <g key={muscle} className="pointer-events-none">
          <circle cx={spot.x} cy={spot.y} r={Math.min(spot.r, 12)} data-muscle={muscle} role="radio" aria-checked={checked === muscle} aria-label={MUSCLES[muscle].label} tabIndex={muscle === stop ? 0 : -1}
            className="peer fill-transparent outline-none!" onKeyDown={(e) => key(e, muscle)} />
          <path aria-hidden d={sides.join("")} strokeWidth={9} className="fill-none stroke-none peer-focus-visible:stroke-(--ring) forced-colors:peer-focus-visible:stroke-[Highlight]" />
        </g>
      ))}
      {/* Drawn again on top, so neither a neighbour nor the focus ring covers a chosen muscle: it's marked by more than colour. */}
      {onPick && <g aria-hidden strokeWidth={3} className="pointer-events-none fill-accent-2 stroke-fg forced-colors:fill-[Highlight] forced-colors:stroke-[CanvasText]">{f.shapes.filter((s) => primary.includes(s.muscle)).map((s) => <path key={s.muscle} data-chosen={s.muscle} d={s.sides.join("")} />)}</g>}
    </svg>
  );
}

/** The way to the body map wherever an exercise is chosen: the same words, icon and look in the picker and in the sheets that lead to it. */
export function BodyMapButton({ className, children, ...props }: ComponentProps<"button">) {
  return (
    <button type="button" className={cx("flex h-11 min-w-0 items-center gap-2 rounded-xl bg-accent-soft px-3 text-left text-[15px] font-semibold text-accent-ink forced-colors:border", className)} {...props}>
      <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="4" r="2.5" /><path d="M5 10c2-1.5 4.500-2 7-2s5 .5 7 2M9 8.500V15l-1 6.500M15 8.500V15l1 6.500M9 15h6" /></svg>
      <span className="truncate">Body muscles</span>{children}
    </button>
  );
}

export function BodyMap({ value, onChange, sex, onSex, total, onJump, inPicker = false }: {
  value: MuscleFilter; onChange: (f: MuscleFilter) => void; sex: Sex; onSex: (s: Sex) => void;
  /** How many exercises are listed now, and the way to them: on a phone they're below the map. */
  total: number; onJump: () => void;
  /** In the picker the results are below the map at every width, so the way to them stays in sight, and the body is shorter. */
  inPicker?: boolean;
}) {
  const [view, setView] = useState<View>("front");
  const [crop, setCrop] = useState<Crop>("whole");
  const [near, setNear] = useState<{ chosen: MuscleId; others: MuscleId[] } | null>(null);
  const marked = musclesOf(value), one = chosenMuscle(value), info = one && MUSCLES[one];

  // A muscle chosen with the buttons is shown: the body turns round, or zooms out, if it isn't in sight.
  const wanted = marked.join();
  useEffect(() => {
    const ms = wanted ? (wanted.split(",") as MuscleId[]) : [];
    if (!ms.length) return;
    const to = ms.some((m) => VIEWS_OF[m].includes(view)) ? view : VIEWS_OF[ms[0]][0];
    if (to !== view) setView(to);
    if (!figure("male", to).shapes.some((s) => ms.includes(s.muscle) && inCrop(s, crop))) setCrop("whole");
    // Only when the choice changes: the person can still turn the body round, or zoom, afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const pick = (m: MuscleId, others: MuscleId[]) => { setNear({ chosen: m, others }); onChange(filterForMuscle(m)); };
  const others = near && near.chosen === one ? near.others : [];
  return (
    <section aria-label="Body map" className="space-y-2.5" data-testid="body-map">
      <div className="grid grid-cols-2 gap-2">
        <Segmented label="Side of the body" value={view} options={[["front", "Front"], ["back", "Back"]]} onChange={setView} />
        <Segmented label="Figure" value={sex} options={[["female", "Female"], ["male", "Male"]]} onChange={onSex} />
      </div>
      <Segmented label="Zoom" value={crop} options={[["whole", "Whole body"], ["upper", "Upper"], ["lower", "Lower"]]} onChange={setCrop} />
      <p className="text-sm text-muted">Tap a muscle to see its exercises.</p>
      <BodyFigure sex={sex} view={view} crop={crop} primary={marked} checked={one} onPick={pick} className={inPicker ? "h-[min(46vh,440px)]" : "h-[min(56vh,480px)]"}
        label={`${view === "front" ? "Front" : "Back"} of a ${sex} body. Use the arrow keys to move between muscles.`} />
      {/* Under the figure, so nothing that appears after a tap moves the body from under the finger. */}
      {marked.length > 0 && <div className="text-sm" data-testid="body-map-chosen">
        {info ? <><span className="font-semibold">{info.label}</span>{info.plain !== info.label && <span className="text-muted"> · {info.plain}</span>}{info.note && <span className="block text-xs text-muted">{info.note}</span>}</>
          : <span className="text-muted">The muscles you filtered by are marked.</span>}
      </div>}
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Close to where you tapped" data-testid="body-map-near">
          <span className="text-sm text-muted">Did you mean</span>
          {others.map((m) => <button key={m} type="button" onClick={() => pick(m, [near!.chosen, ...others.filter((x) => x !== m)])} className="h-11 rounded-full bg-surface-2 px-3.5 text-[13px] font-medium">{MUSCLES[m].label}</button>)}
        </div>
      )}
      {value.kind !== "all" && <button type="button" onClick={onJump} className={cx("h-11 w-full rounded-xl bg-accent text-sm font-semibold text-accent-fg", inPicker ? "sticky bottom-2" : "lg:hidden")} data-testid="body-map-jump">See {total} {total === 1 ? "exercise" : "exercises"}</button>}
      <p className="text-xs text-muted">Both figures show the same muscles and exercises. Muscles are a general guide, not a measurement.</p>
    </section>
  );
}
