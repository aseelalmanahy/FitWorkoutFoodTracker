"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { APP_NAME } from "@/lib/app-name";
import { DateRangePicker } from "@/components/date-range-picker";
import { amountText, NOT_RECORDED, recordRange, REPORT_SECTIONS, show, withinRange, words, type ExportDoc } from "@/lib/data-report";

type Row = Record<string, unknown>;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * CR-0034: the person's data as a readable report, from the export document fetched with their password. It opens over
 * the app; "Save as PDF" uses the browser's print (Share → Print → Save as PDF on a phone). Print styles in globals.css
 * show only this report, in light colours. Values are shown as stored; nothing is calculated or assessed.
 */
export function DataReport({ doc, onClose }: { doc: ExportDoc; onClose: () => void }) {
  const profile = (doc.profile as Row | null) ?? null;
  const tz = typeof profile?.timezone === "string" ? profile.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const shown = useMemo(() => withinRange(doc, tz, from, to), [doc, tz, from, to]);
  const all = recordRange(doc, tz);
  const range = recordRange(shown, tz);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    document.body.classList.add("printing-report");
    return () => document.body.classList.remove("printing-report");
  }, []);

  // It covers the app, so the app behind is inert, focus starts in it and Escape closes it. While its calendar is open
  // the calendar makes the report inert, and Escape is the calendar's.
  const panel = useRef<HTMLDivElement>(null);
  const closing = useRef(onClose);
  useEffect(() => { closing.current = onClose; }, [onClose]);
  useEffect(() => {
    const el = panel.current;
    if (!mounted || !el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const others = Array.from(document.body.children).filter((c) => c !== el && !c.hasAttribute("inert"));
    for (const c of others) c.setAttribute("inert", "");
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !el.hasAttribute("inert")) closing.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      for (const c of others) c.removeAttribute("inert");
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [mounted]);

  const when = (v: unknown) => {
    if (typeof v !== "string" || !v) return show(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
    return new Date(v).toLocaleString("en-US", { timeZone: tz, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  };
  const list = (k: string) => (Array.isArray(shown[k]) ? (shown[k] as Row[]) : []);
  const account = (shown.account as Row | null) ?? {};
  const sessions = list("workoutSessions");
  const plans = list("workoutPlans");
  const programs = list("workoutPrograms");
  const planName = new Map(plans.map((p) => [p.id, p.name]));
  const programName = new Map(programs.map((p) => [p.id, p.name]));
  const sorted = (rows: Row[], f: string) => [...rows].sort((a, b) => String(b[f] ?? "").localeCompare(String(a[f] ?? "")));

  const report = (
    <div id="data-report" ref={panel} tabIndex={-1} className="fixed inset-0 z-[80] overflow-y-auto bg-white text-[#111] outline-none" role="dialog" aria-modal="true" aria-label="Your data report" data-testid="data-report">
      <div className="report-controls sticky top-0 z-10 border-b border-[#ddd] bg-white/95 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-end gap-2">
          <div className="w-full">
            <DateRangePicker from={from} to={to} min={all?.first} max={all?.last} labels={["From", "To"]} testId="report-range-picker"
              boxClassName="bg-white! border-[#999]! [&_span]:text-[#333]!" onChange={(f, t) => { setFrom(f); setTo(t); }}
              extra={(close) => <button type="button" onClick={() => { close(); setFrom(""); setTo(""); }} className="min-h-11 rounded-xl bg-[#e6eaf0] px-4 font-semibold text-[#111]" data-testid="report-all-dates">All dates</button>} />
            {(from || to) && <button type="button" onClick={() => { setFrom(""); setTo(""); }} className="mt-1 min-h-11 text-sm font-medium text-[#2f4a6b] underline">Show all dates</button>}
          </div>
          <div className="flex w-full gap-2">
            <button type="button" onClick={() => window.print()} className="min-h-11 flex-1 rounded-xl bg-[#2f4a6b] px-4 font-semibold text-white" data-testid="report-print">Save as PDF</button>
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl bg-[#e6eaf0] px-4 font-semibold text-[#111]" data-testid="report-close">Close</button>
          </div>
          <p className="w-full text-xs text-[#555]">On iPhone, Save as PDF opens Print: tap Share at the top, then Save to Files.</p>
        </div>
      </div>

      <article className="report mx-auto max-w-3xl px-4 py-6 text-sm leading-relaxed">
        <header className="mb-5 border-b-2 border-[#111] pb-3">
          <h1 className="text-xl font-bold">Personal activity and food log, as entered by you</h1>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-[#333]">
            <dt>Generated</dt><dd>{when(doc.exportedAt)}</dd>
            <dt>Account</dt><dd>{show(account.email)}</dd>
            <dt>Records</dt><dd data-testid="report-range">{range ? `${when(range.first)} to ${when(range.last)}` : "No dated records"}{(from || to) && all ? ` (filtered; all records run ${when(all.first)} to ${when(all.last)})` : ""}</dd>
            <dt>Time zone</dt><dd>{tz}</dd>
            <dt>Units</dt><dd>Weights in kg, heights in cm, energy in kcal, nutrients in g, as stored.</dd>
          </dl>
          <p className="mt-2 text-xs text-[#333]">“{NOT_RECORDED}” means no value was stored; it isn&apos;t zero. The complete record is in the JSON file from “Download my data”.</p>
        </header>

        <Section title={REPORT_SECTIONS.account}>
          <Pairs rows={[["Email", show(account.email)], ["Created", when(account.createdAt)], ["Terms accepted", when(account.termsAcceptedAt)]]} />
        </Section>

        <Section title={REPORT_SECTIONS.profile}>
          {profile ? (
            <Pairs rows={[
              ["Name", show(profile.name)], ["Birth date", when(profile.birthDate)], ["Sex", words(profile.sex)], ["Height", show(profile.heightCm, "cm")],
              ["Current weight", show(profile.currentWeightKg, "kg")], ["Goal weight", show(profile.goalWeightKg, "kg")], ["Goal", words(profile.goal)],
              ["Activity level", words(profile.activityLevel)], ["Experience", words(profile.experience)], ["Workout days per week", show(profile.workoutDaysPerWeek)],
              ["Units shown in the app", words(profile.unitSystem)], ["Calorie target you set", show(profile.calorieTargetOverride, "kcal")],
              ["Active program", show(profile.activeProgramId ? programName.get(profile.activeProgramId) : null)],
            ]} />
          ) : <Empty />}
        </Section>

        <Section title={REPORT_SECTIONS.workoutSessions} count={sessions.length}>
          {sessions.length === 0 ? <Empty /> : sorted(sessions, "startedAt").map((s, i) => (
            <div key={i} className="report-block mb-4">
              <h3 className="font-semibold">{show(s.name)} <span className="font-normal text-[#444]">· {when(s.startedAt)}{s.endedAt ? ` to ${when(s.endedAt)}` : ""} · {words(s.status)}</span></h3>
              {typeof s.notes === "string" && s.notes && <p className="text-xs text-[#333]">Notes: {s.notes}</p>}
              <Table head={["Exercise", "Set", "Reps", "Weight", "Warm-up", "RPE"]} rows={(s.exercises as Row[] ?? []).flatMap((e) => {
                const name = show((e.exercise as Row | null)?.name);
                const sets = (e.sets as Row[]) ?? [];
                return sets.length === 0 ? [[name, NONE, "", "", "", ""]] : sets.map((set) => [name, show(set.setNumber), show(set.reps), show(set.weightKg, "kg"), set.isWarmup ? "Yes" : "No", show(set.rpe)]);
              })} />
            </div>
          ))}
        </Section>

        <Section title={REPORT_SECTIONS.progress} note="From the export: completed sessions, warm-ups excluded. Not filtered by date.">
          <Table head={["Exercise", "Completed sessions", "Working sets", "Heaviest working set", "First", "Last"]}
            rows={list("progress").map((p) => [show(p.exerciseName), show(p.completedSessions), show(p.workingSets), show(p.heaviestWorkingSetKg, "kg"), when(p.firstPerformedAt), when(p.lastPerformedAt)])} />
        </Section>

        <Section title={REPORT_SECTIONS.weightLog} count={list("weightLog").length}>
          <Table head={["Date", "Kind", "Value"]} rows={sorted(list("weightLog"), "date").map((w) => [when(w.date), words(w.kind), show(w.value, "kg")])} />
        </Section>

        <Section title={REPORT_SECTIONS.foodEntries} count={list("foodEntries").length}>
          <Table head={["Date", "Meal", "Food", "Amount", "kcal", "Protein", "Carbs", "Fat", "Fibre"]}
            rows={sorted(list("foodEntries"), "date").map((e) => [when(e.date), words(e.mealType), `${show(e.foodName)}${e.brand ? ` (${e.brand})` : ""}`, amountText(e), show(e.kcal), show(e.protein, "g"), show(e.carbs, "g"), show(e.fat, "g"), show(e.fiber, "g")])} />
        </Section>

        <Section title={REPORT_SECTIONS.nutritionTargets} note="A target with no kcal means you stopped using a target from that date.">
          <Table head={["From", "kcal/day", "Protein", "Carbs", "Fat", "Source"]}
            rows={sorted(list("nutritionTargets"), "effectiveFrom").map((t) => [when(t.effectiveFrom), show(t.kcal), show(t.proteinG, "g"), show(t.carbsG, "g"), show(t.fatG, "g"), words(t.source)])} />
        </Section>

        <Section title={REPORT_SECTIONS.workoutPrograms}>
          <Table head={["Program", "How it was made", "Created"]} rows={programs.map((p) => [show(p.name), words(p.origin), when(p.createdAt)])} />
        </Section>

        <Section title={REPORT_SECTIONS.programPeriods} note="Timed periods of following a program (CR-0027). An ongoing program has none.">
          <Table head={["Program", "Start", "End", "Original end", "Status", "Finished"]}
            rows={sorted(list("programPeriods"), "startDate").map((r) => [show(r.programName), when(r.startDate), when(r.endDate), when(r.originalEndDate), words(r.status), when(r.finishedAt)])} />
        </Section>

        <Section title={REPORT_SECTIONS.workoutPlans}>
          {plans.length === 0 ? <Empty /> : plans.map((p, i) => (
            <div key={i} className="report-block mb-4">
              <h3 className="font-semibold">{show(p.name)}{p.programId ? <span className="font-normal text-[#444]"> · {show(programName.get(p.programId))}</span> : null}</h3>
              <Table head={["Exercise", "Sets", "Reps", "Weight", "Rest"]} rows={((p.exercises as Row[]) ?? []).map((e) => [
                show((e.exercise as Row | null)?.name), show(e.targetSets),
                e.targetRepsMin === e.targetRepsMax ? show(e.targetRepsMin) : `${show(e.targetRepsMin)}–${show(e.targetRepsMax)}`,
                show(e.targetWeightKg, "kg"), show(e.restSeconds, "s"),
              ])} />
            </div>
          ))}
        </Section>

        <Section title={REPORT_SECTIONS.schedule}>
          <Table head={["Day", "Workout plan"]} rows={list("schedule").map((s) => [typeof s.weekday === "number" ? WEEKDAYS[s.weekday] ?? show(s.weekday) : show(s.weekday), show(planName.get(s.templateId))])} />
        </Section>

        <Section title={REPORT_SECTIONS.customExercises}>
          <Table head={["Exercise", "Muscle", "Equipment"]} rows={list("customExercises").map((e) => [show(e.name), words(e.primaryMuscle), words(e.equipment)])} />
        </Section>

        <Section title={REPORT_SECTIONS.customFoods} note="Nutrients per 100 g or ml.">
          <Table head={["Food", "Per 100", "kcal", "Protein", "Carbs", "Fat", "Fibre"]}
            rows={list("customFoods").map((f) => [`${show(f.name)}${f.brand ? ` (${f.brand})` : ""}`, typeof f.basisUnit === "string" ? f.basisUnit.toLowerCase() : show(f.basisUnit), show(f.kcalPer100), show(f.proteinPer100, "g"), show(f.carbsPer100, "g"), show(f.fatPer100, "g"), show(f.fiberPer100, "g")])} />
        </Section>

        <Section title={REPORT_SECTIONS.gyms}>
          <Table head={["Gym", "Equipment"]} rows={list("gyms").map((g) => [show(g.name), ((g.equipment as Row[]) ?? []).map((m) => show(m.name ?? words(m.kind))).join(", ") || "None"])} />
        </Section>

        <Section title={REPORT_SECTIONS.feedback}>
          <Table head={["Date", "Category", "Message", "Status"]} rows={sorted(list("feedback"), "createdAt").map((f) => [when(f.createdAt), words(f.category), show(f.description), words(f.status)])} />
        </Section>

        <footer className="mt-8 border-t border-[#999] pt-3 text-xs text-[#333]">
          This is your own log, as you entered it in {APP_NAME}. It isn&apos;t a medical, clinical or official record, and it isn&apos;t advice.
        </footer>
      </article>
    </div>
  );
  return mounted ? createPortal(report, document.body) : null;
}

const NONE = "No sets";

function Section({ title, count, note, children }: { title: string; count?: number; note?: string; children: ReactNode }) {
  return (
    <section className="report-section mb-6">
      <h2 className="mb-1 border-b border-[#999] pb-1 text-base font-bold">{title}{count !== undefined ? <span className="font-normal text-[#444]"> ({count})</span> : null}</h2>
      {note && <p className="mb-1 text-xs text-[#444]">{note}</p>}
      {children}
    </section>
  );
}

function Empty() {
  return <p className="text-[#444]">None.</p>;
}

function Pairs({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-3 gap-y-0.5">
      {rows.map(([k, v]) => [<dt key={`${k}-k`} className="text-[#444]">{k}</dt>, <dd key={`${k}-v`}>{v}</dd>])}
    </dl>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  if (rows.length === 0) return <Empty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead><tr>{head.map((h) => <th key={h} className="border-b border-[#999] px-1.5 py-1 text-left font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="break-inside-avoid">{r.map((c, j) => <td key={j} className="border-b border-[#ddd] px-1.5 py-1 align-top">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
