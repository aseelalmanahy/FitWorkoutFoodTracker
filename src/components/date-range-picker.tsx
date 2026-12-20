"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Sheet } from "@/components/nutrition/sheet";
import { Button } from "@/components/ui";
import { addMonths, dayLongText, dayText, deviceToday, monthGrid, monthIndex, monthOf, monthTitle, type YearMonth } from "@/lib/calendar-month";

type Which = "start" | "end";

/**
 * One calendar for a start and an end date, like a travel site's: tapping either box opens it; choosing the start moves
 * straight on to the end, the days between are highlighted, and choosing the end closes it and applies the range.
 */
export function DateRangePicker({
  from, to, min, max, onChange, names, submitOnPick = false, validate, labels = ["Start date", "End date"], testId = "date-range", boxClassName = "", trigger, extra,
}: {
  from: string;
  to: string;
  min?: string;
  max?: string;
  /** Called once a whole range is chosen. */
  onChange?: (from: string, to: string) => void;
  /** Names for hidden inputs, so the range goes with an enclosing GET form. */
  names?: [string, string];
  /** Submits the enclosing form once a whole range is chosen. */
  submitOnPick?: boolean;
  /** A reason the range can't be used, shown in the calendar instead of applying it. */
  validate?: (from: string, to: string) => string | null;
  labels?: [string, string];
  testId?: string;
  boxClassName?: string;
  /** Replaces the two boxes with another button that opens the calendar. */
  trigger?: (open: () => void) => ReactNode;
  /** More actions under the calendar, such as "This week". */
  extra?: (close: () => void) => ReactNode;
}) {
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const [editing, setEditing] = useState<Which | null>(null);
  const [view, setView] = useState<YearMonth>(() => monthOf(from || to || max || deviceToday()));
  const [slide, setSlide] = useState<"next" | "prev" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const today = deviceToday();

  useEffect(() => { setStart(from); setEnd(to); }, [from, to]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const open = (which: Which) => {
    setProblem(null);
    setSlide(null);
    setView(monthOf((which === "end" ? end || start : start || end) || max || today));
    setEditing(which);
  };
  const cancel = () => { clearTimeout(timer.current); setStart(from); setEnd(to); setEditing(null); };
  const apply = (s: string, e: string) => {
    const why = validate?.(s, e) ?? null;
    if (why) { setProblem(why); return; }
    clearTimeout(timer.current); // Done pressed right after the end day applies once
    // A moment to see the range highlighted before the calendar closes.
    timer.current = setTimeout(() => {
      setEditing(null);
      onChange?.(s, e);
      if (submitOnPick) requestAnimationFrame(() => wrap.current?.closest("form")?.requestSubmit());
    }, 260);
  };
  const pick = (day: string) => {
    setProblem(null);
    if (editing === "start" || !start || day < start) {
      setStart(day);
      if (end && end < day) setEnd("");
      setEditing("end"); // the end date is next
      return;
    }
    setEnd(day);
    apply(start, day);
  };
  const turn = (n: number) => { setSlide(n > 0 ? "next" : "prev"); setView((v) => addMonths(v, n)); };

  const lo = min ? monthIndex(monthOf(min)) : -Infinity, hi = max ? monthIndex(monthOf(max)) : Infinity, at = monthIndex(view);
  const disabled = (d: string) => Boolean((min && d < min) || (max && d > max));

  const box = (which: Which, i: number) => {
    const value = which === "start" ? start : end;
    return (
      <button key={which} type="button" onClick={() => open(which)} aria-haspopup="dialog" data-testid={`${testId}-${which}`}
        aria-label={`${labels[i]}: ${value ? dayLongText(value) : "not chosen"}`}
        className={`flex min-h-14 w-full min-w-0 flex-col items-center justify-center rounded-xl border bg-surface-2 px-2 py-1.5 text-center transition-[border-color,box-shadow] duration-200 ${editing === which ? "border-accent ring-2 ring-accent" : "border-line-strong"} ${boxClassName}`}>
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted">{labels[i]}</span>
        <span className={`num text-[15px] font-semibold ${value ? "" : "text-muted"}`}>{value ? dayText(value) : "Choose"}</span>
      </button>
    );
  };

  return (
    <div ref={wrap} className="min-w-0">
      {names && <><input type="hidden" name={names[0]} value={start} /><input type="hidden" name={names[1]} value={end} /></>}
      {trigger ? trigger(() => open("start")) : <div className="grid grid-cols-2 gap-2" data-testid={testId}>{box("start", 0)}{box("end", 1)}</div>}

      <Sheet open={editing !== null} title="Choose dates" onClose={cancel}>
        <div data-testid={`${testId}-calendar`}>
          {/* Which date is being chosen; the highlight moves to End as soon as Start is picked. */}
          <div className="relative grid grid-cols-2 rounded-2xl bg-surface-2 p-1">
            <span aria-hidden className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-surface shadow-sm transition-transform duration-300 ease-out ${editing === "end" ? "translate-x-full" : ""}`} />
            {(["start", "end"] as const).map((w, i) => {
              const v = w === "start" ? start : end;
              return (
                <button key={w} type="button" onClick={() => setEditing(w)} aria-pressed={editing === w} data-testid={`${testId}-tab-${w}`}
                  className="relative flex min-h-12 flex-col items-center justify-center rounded-xl text-center">
                  <span className={`text-[11px] font-medium uppercase tracking-wide ${editing === w ? "text-accent-ink" : "text-muted"}`}>{labels[i]}</span>
                  <span className="num text-sm font-semibold">{v ? dayText(v) : "Choose"}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-center text-sm text-muted" aria-live="polite">{editing === "end" ? "Now choose the end date" : "Choose the start date"}</p>

          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={() => turn(-1)} disabled={at <= lo} aria-label="Previous month" className="flex size-11 items-center justify-center rounded-full text-xl hover:bg-surface-2 disabled:opacity-30">‹</button>
            <h3 className="text-base font-semibold" aria-live="polite">{monthTitle(view)}</h3>
            <button type="button" onClick={() => turn(1)} disabled={at >= hi} aria-label="Next month" className="flex size-11 items-center justify-center rounded-full text-xl hover:bg-surface-2 disabled:opacity-30">›</button>
          </div>

          <div className="overflow-hidden">
            <div key={at} className={slide === "next" ? "cal-in-next" : slide === "prev" ? "cal-in-prev" : ""}>
              <div className="grid grid-cols-7 text-center text-xs font-medium text-muted" aria-hidden>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="py-1">{d}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-y-1" role="grid" aria-label={monthTitle(view)}>
                {monthGrid(view).map((d, i) => {
                  if (!d) return <span key={i} />;
                  const isStart = d === start, isEnd = d === end, inside = Boolean(start && end && d > start && d < end);
                  const band = (start && end && start !== end) && (inside || isStart || isEnd);
                  return (
                    <div key={d} className={`relative flex h-11 items-center justify-center ${band ? "bg-accent-soft" : ""} ${band && isStart ? "rounded-l-full" : ""} ${band && isEnd ? "rounded-r-full" : ""}`}>
                      <button type="button" disabled={disabled(d)} onClick={() => pick(d)} data-testid={`${testId}-day-${d}`}
                        aria-label={dayLongText(d)} aria-pressed={isStart || isEnd}
                        className={`num flex size-11 items-center justify-center rounded-full text-sm transition-colors duration-150 disabled:text-muted disabled:opacity-40 ${isStart || isEnd ? "bg-accent font-semibold text-accent-fg" : "hover:bg-surface-2"} ${d === today && !(isStart || isEnd) ? "font-bold text-accent-ink underline underline-offset-4" : ""}`}>
                        {Number(d.slice(8))}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {problem && <p role="alert" className="mt-2 text-center text-sm font-medium text-down" data-testid={`${testId}-error`}>{problem}</p>}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {extra?.(cancel)}
            <Button type="button" disabled={!start || !end} onClick={() => apply(start, end)} data-testid={`${testId}-done`}>Done</Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
