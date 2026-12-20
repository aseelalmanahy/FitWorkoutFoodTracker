/** PROTOTYPE. The interactive Muscle Explorer. Standalone: nothing in src/ imports it, and it saves nothing. */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { Equipment } from "@prisma/client";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/lib/labels";
import { ENTRIES, GYMS, PROPOSED, VIEWS_OF, inGym, muscleOf, relation, targetLabel, type Entry } from "./data";
import { VIEWBOX, figure, type Sex, type View } from "./figure";
import { MUSCLES, MUSCLE_IDS, type MuscleId } from "./muscles";

type Crop = "whole" | "upper" | "lower";
const CROPS: Record<Crop, string> = { whole: `10 8 380 ${VIEWBOX.height - 8}`, upper: "10 8 380 440", lower: "90 350 220 524" };
const cx = (...c: (string | false | null)[]) => c.filter(Boolean).join(" ");

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="bm-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

/** The drawing alone. With `onPick` it's a radio group (one Tab stop, arrow keys move); without, a labelled picture. */
export function BodyFigure({ sex, view, crop = "whole", primary, secondary = [], onPick, label }: {
  sex: Sex; view: View; crop?: Crop; primary: MuscleId[]; secondary?: MuscleId[]; label: string; onPick?: (m: MuscleId, nearby: MuscleId[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null), hatch = useId();
  const f = useMemo(() => figure(sex, view), [sex, view]);
  const order = f.shapes.map((s) => s.muscle);
  const [hover, setHover] = useState<MuscleId | null>(null);
  const stop = order.find((m) => primary.includes(m)) ?? order[0];

  // A fingertip covers more than one small muscle. The nearest to the tap is chosen, and the others are offered by name.
  const near = (e: MouseEvent) => {
    const direct = (e.target as Element).closest<SVGElement>("[data-muscle]")?.dataset.muscle as MuscleId | undefined;
    const found: MuscleId[] = direct ? [direct] : [];
    if (e.clientX || e.clientY) for (const r of [0, 5, 10, 16]) for (let i = 0; i < (r ? 12 : 1); i++) {
      const m = document.elementFromPoint(e.clientX + r * Math.cos((i * Math.PI) / 6), e.clientY + r * Math.sin((i * Math.PI) / 6))?.closest<SVGElement>("[data-muscle]");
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
    svg.current?.querySelector<SVGElement>(`[role="radio"][data-muscle="${next}"]`)?.focus();
  };
  return (
    <svg ref={svg} viewBox={CROPS[crop]} className={cx("bm-figure", !!onPick && "bm-live")} role={onPick ? "radiogroup" : "img"} aria-label={label} onClick={onPick && near} onPointerLeave={() => setHover(null)}>
      <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" className="bm-hatch-bg" /><rect width="3.2" height="7" className="bm-hatch-line" /></pattern></defs>
      <g aria-hidden>{[...f.outline, ...f.head].map((d, i) => <path key={i} d={d} className="bm-skin" />)}</g>
      {f.shapes.map(({ muscle, sides }) => {
        const state = primary.includes(muscle) ? "primary" : secondary.includes(muscle) ? "secondary" : "rest";
        return sides.map((d, side) => (
          <path key={muscle + side} d={d} data-muscle={muscle} aria-hidden className={cx("bm-muscle", `bm-${state}`, hover === muscle && state === "rest" && "bm-hover")} style={state === "secondary" ? { fill: `url(#${hatch})` } : undefined}
            onPointerEnter={onPick && (() => setHover(muscle))} />
        ));
      })}
      <g aria-hidden className="bm-detail">{f.detail.map((d, i) => <path key={i} d={d} />)}</g>
      {/* What the keyboard and a screen reader use: one per muscle, at its widest part, where a screen reader taps. */}
      {onPick && f.shapes.map(({ muscle, sides, spot }) => (
        <g key={muscle} className="bm-control">
          <circle cx={spot.x} cy={spot.y} r={Math.min(spot.r, 12)} data-muscle={muscle} role="radio" aria-checked={primary.includes(muscle)} aria-label={MUSCLES[muscle].label} tabIndex={muscle === stop ? 0 : -1}
            onKeyDown={(e) => key(e, muscle)} />
          <path aria-hidden d={sides.join("")} />
        </g>
      ))}
      {/* Drawn again on top, so a neighbour never covers the outline of the chosen muscle. */}
      {onPick && <g aria-hidden className="bm-selected">{f.shapes.filter((s) => primary.includes(s.muscle)).map((s) => <path key={s.muscle} d={s.sides.join("")} />)}</g>}
    </svg>
  );
}

function Row({ e, via, onOpen }: { e: Entry; via: string; onOpen: (e: Entry) => void }) {
  return (
    <li>
      <button type="button" className="bm-row" onClick={() => onOpen(e)} data-testid="exercise">
        <span>
          <b>{e.name}</b>{e.proposed && <em className="bm-tag">Proposed, not in the app</em>}
          <small>{EQUIPMENT_LABELS[e.equipment]}{e.needs ? ` · needs ${e.needs}` : ""} · {via}</small>
        </span>
        <span aria-hidden>›</span>
      </button>
    </li>
  );
}

function Details({ entry, sex, pool, onOpen, onClose }: { entry: Entry; sex: Sex; pool: Entry[]; onOpen: (e: Entry) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.scrollTo(0, 0);
    ref.current?.querySelector("h2")?.focus();
  }, [entry]);
  const p = entry.primary.map(muscleOf), s = entry.secondary.map(muscleOf).filter((m) => !p.includes(m));
  const views = (["front", "back"] as View[]).filter((v) => [...p, ...s].some((m) => VIEWS_OF[m].includes(v)));
  const alternatives = entry.alternatives.map((n) => pool.find((e) => e.name === n)).filter((e): e is Entry => !!e);
  return (
    <dialog ref={ref} className="bm-dialog" aria-labelledby="bm-d-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="bm-dialog-body">
        <header className="bm-between"><h2 id="bm-d-title" tabIndex={-1}>{entry.name}</h2><button type="button" className="bm-btn" onClick={() => ref.current?.close()}>Close</button></header>
        <p className="bm-muted">{EQUIPMENT_LABELS[entry.equipment]}{entry.needs ? ` · needs ${entry.needs}` : ""}{entry.pattern ? ` · ${entry.pattern}` : ""}{entry.group ? ` · listed under ${MUSCLE_LABELS[entry.group]} in the app today` : ""}</p>
        {entry.proposed && <p className="bm-note">A proposal from the library research. It isn&apos;t in the app or its database.</p>}
        <div className="bm-two">
          <div className="bm-mini">{views.map((v) => <BodyFigure key={v} sex={sex} view={v} primary={p} secondary={s} label={`${v === "front" ? "Front" : "Back"} of the body with the muscles ${entry.name} works marked`} />)}</div>
          <div>
            <h3><i className="bm-key" aria-hidden />Mainly works</h3>
            <ul className="bm-plain">{entry.primary.map((t) => <li key={t}>{targetLabel(t)}</li>)}</ul>
            {entry.secondary.length > 0 && <><h3><i className="bm-key bm-key-2" aria-hidden />Also works</h3><ul className="bm-plain">{entry.secondary.map((t) => <li key={t}>{targetLabel(t)}</li>)}</ul></>}
          </div>
        </div>
        <h3>How to do it</h3>
        {entry.steps.length ? (
          <>
            <p className="bm-note">Draft wording for this prototype. No qualified person has reviewed it{entry.proposed ? "." : ", and it describes the movement, not this exact exercise."}</p>
            <ol>{entry.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            {entry.mistake && <p><b>Common mistake:</b> {entry.mistake}</p>}
          </>
        ) : <p className="bm-muted">No instructions for this one yet.</p>}
        <h3>Alternatives</h3>
        {alternatives.length ? <ul className="bm-list">{alternatives.map((a) => <Row key={a.key} e={a} via={a.pattern ?? "Similar"} onOpen={onOpen} />)}</ul> : <p className="bm-muted">None listed for this movement.</p>}
      </div>
    </dialog>
  );
}

export function MuscleExplorer() {
  const results = useRef<HTMLElement>(null);
  const [sex, setSex] = useState<Sex>("female");
  const [view, setView] = useState<View>("front");
  const [crop, setCrop] = useState<Crop>("whole");
  const [mode, setMode] = useState<"map" | "list">("map");
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [nearby, setNearby] = useState<MuscleId[]>([]);
  const [emphasis, setEmphasis] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [equipment, setEquipment] = useState<Equipment | "">("");
  const [gym, setGym] = useState("any");
  const [withProposed, setWithProposed] = useState(false);
  const [open, setOpen] = useState<Entry | null>(null);

  const pool = useMemo(() => (withProposed ? [...ENTRIES, ...PROPOSED] : ENTRIES), [withProposed]);
  const pick = (m: MuscleId, near: MuscleId[] = []) => {
    setMuscle(m);
    setNearby(near.filter((x) => x !== m));
    if (m !== muscle) setEmphasis(null);
    if (!VIEWS_OF[m].includes(view)) setView(VIEWS_OF[m][0]);
  };
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = pool.filter((e) => (!equipment || e.equipment === equipment) && inGym(e, gym) && words.every((w) => [e.name, ...e.aliases].join(" ").toLowerCase().includes(w)));
  const main = muscle ? matches.filter((e) => relation(e, muscle, emphasis) === "primary") : [];
  const also = muscle ? matches.filter((e) => relation(e, muscle, emphasis) === "secondary") : [];
  const count = (m: MuscleId) => pool.filter((e) => relation(e, m, null) === "primary").length;
  const info = muscle && MUSCLES[muscle];
  const filtered = !!(query || equipment || gym !== "any" || emphasis);

  return (
    <main className="bm">
      <p className="bm-banner" role="note">Prototype. It uses the app&apos;s real exercises, saves nothing, and is not part of the app.</p>
      <header><h1>Muscle explorer</h1><p className="bm-muted">Choose a muscle to see the exercises that work it.</p></header>
      <div className="bm-cols">
        <section aria-label="Choose a muscle" className="bm-card bm-picker">
          <Segmented label="How to choose" value={mode} options={[["map", "Body map"], ["list", "Muscle list"]]} onChange={setMode} />
          {mode === "map" ? (
            <>
              <div className="bm-controls">
                <Segmented label="Side of the body" value={view} options={[["front", "Front"], ["back", "Back"]]} onChange={setView} />
                <Segmented label="Figure" value={sex} options={[["female", "Female"], ["male", "Male"]]} onChange={setSex} />
              </div>
              <BodyFigure sex={sex} view={view} crop={crop} primary={muscle ? [muscle] : []} onPick={pick} label={`${view === "front" ? "Front" : "Back"} of a ${sex} body. Use the arrow keys to move between muscles.`} />
              {info && <button type="button" className="bm-btn bm-jump" onClick={() => results.current?.scrollIntoView()}>{info.label}: see {main.length + also.length} exercise{main.length + also.length === 1 ? "" : "s"}</button>}
              <Segmented label="Zoom" value={crop} options={[["whole", "Whole"], ["upper", "Upper"], ["lower", "Lower"]]} onChange={setCrop} />
              <p className="bm-muted bm-small">Both figures show the same muscles and exercises. Choose whichever you like.</p>
            </>
          ) : (["Upper body", "Core", "Lower body"] as const).map((area) => (
            <div key={area}>
              <h2 className="bm-section">{area}</h2>
              <div className="bm-chips">
                {MUSCLE_IDS.filter((m) => MUSCLES[m].area === area).map((m) => (
                  <button key={m} type="button" className="bm-chip" aria-pressed={m === muscle} aria-label={`${MUSCLES[m].label}, ${count(m)} exercises`} onClick={() => pick(m)}>{MUSCLES[m].label} <small>{count(m)}</small></button>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section aria-label="Exercises" className="bm-results" ref={results}>
          <div aria-live="polite" data-testid="chosen">
            {info ? <><h2>{info.label}</h2><p className="bm-muted">{info.plain}</p>{info.note && <p className="bm-small">{info.note}</p>}</> : <h2>No muscle chosen</h2>}
          </div>
          {nearby.length > 0 && (
            <div className="bm-chips" role="group" aria-label="Close to where you tapped">
              <span className="bm-muted bm-small">Did you mean</span>
              {nearby.map((m) => <button key={m} type="button" className="bm-chip" onClick={() => pick(m, [muscle!, ...nearby])}>{MUSCLES[m].label}</button>)}
            </div>
          )}
          {info?.emphases && (
            <div className="bm-chips" role="group" aria-label="Emphasis">
              <button type="button" className="bm-chip" aria-pressed={!emphasis} onClick={() => setEmphasis(null)}>Any part</button>
              {info.emphases.map((x) => <button key={x} type="button" className="bm-chip" aria-pressed={emphasis === x} onClick={() => setEmphasis(x)}>{x[0].toUpperCase() + x.slice(1)} emphasis</button>)}
            </div>
          )}
          <div className="bm-filters">
            <label className="bm-wide">Search exercises<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, such as row" /></label>
            <label>Equipment<select aria-label="Equipment" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment | "")}><option value="">All equipment</option>{(Object.keys(EQUIPMENT_LABELS) as Equipment[]).filter((x) => pool.some((e) => e.equipment === x)).map((x) => <option key={x} value={x}>{EQUIPMENT_LABELS[x]}</option>)}</select></label>
            <label>Gym<select aria-label="Gym" value={gym} onChange={(e) => setGym(e.target.value)}>{GYMS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
          </div>
          <label className="bm-check"><input type="checkbox" checked={withProposed} onChange={(e) => setWithProposed(e.target.checked)} /> Also show the {PROPOSED.length} proposed exercises</label>
          <p role="status" className="bm-muted bm-small" data-testid="count">{muscle ? `${main.length} mainly work it, ${also.length} also work it.` : words.length ? `${matches.length} exercises found.` : "Choose a muscle, or search by name."}</p>
          {muscle ? (
            <>
              {main.length > 0 && <><h3 className="bm-section">Mainly works this</h3><ul className="bm-list bm-card">{main.map((e) => <Row key={e.key} e={e} via={e.pattern ?? "No pattern"} onOpen={setOpen} />)}</ul></>}
              {also.length > 0 && <><h3 className="bm-section">Also works this</h3><ul className="bm-list bm-card">{also.map((e) => <Row key={e.key} e={e} via={`mainly ${[...new Set(e.primary.map((t) => MUSCLES[muscleOf(t)].label))].join(", ")}`} onOpen={setOpen} />)}</ul></>}
              {!main.length && !also.length && (
                <div className="bm-card bm-empty">
                  <b>{filtered ? "Nothing matches these filters." : "The library has no exercise for this muscle yet."}</b>
                  {filtered && <button type="button" className="bm-btn" onClick={() => { setQuery(""); setEquipment(""); setGym("any"); setEmphasis(null); }}>Clear filters</button>}
                </div>
              )}
            </>
          ) : words.length > 0 && <ul className="bm-list bm-card">{matches.map((e) => <Row key={e.key} e={e} via={e.primary.map(targetLabel).join(", ")} onOpen={setOpen} />)}</ul>}
        </section>
      </div>
      {open && <Details entry={open} sex={sex} pool={pool} onOpen={setOpen} onClose={() => setOpen(null)} />}
    </main>
  );
}
