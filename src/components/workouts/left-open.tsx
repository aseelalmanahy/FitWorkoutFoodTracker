"use client";

import { useState } from "react";
import { Button, Card, ErrorText, Input, cx } from "@/components/ui";
import { Sheet } from "@/components/nutrition/sheet";
import { endProblem, lastSetAsEnd, MAX_WORKOUT_MS } from "@/lib/workout-time";
import { formatLocalDate, fromLocalInput, startOfLocalDay, toLocalInput } from "@/lib/time";
import { formatDuration } from "@/lib/units";

const DAY = { weekday: "long", month: "long", day: "numeric" } as const;
const DAY_TIME = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } as const;

/** CR-0036: what can be done with a workout that was never finished. Nothing happens to it until one is chosen. */
export function LeftOpenNotice({ startedAt, timeZone, hasSets, busy, onFinish, onDiscard }: { startedAt: Date; timeZone: string; hasSets: boolean; busy: boolean; onFinish: () => void; onDiscard: () => void }) {
  const day = formatLocalDate(startedAt, timeZone, DAY);
  // A workout started earlier today and left idle is still today's: it isn't "from" another day, and its sets already count today.
  const today = startOfLocalDay(startedAt, timeZone).getTime() === startOfLocalDay(new Date(), timeZone).getTime();
  return (
    <Card className="mt-3 border-accent/40 p-4" data-testid="left-open">
      <p className="font-bold">{today ? "This workout from earlier today is still open" : `This workout from ${day} is still open`}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
        {hasSets ? <li><strong className="text-fg">Finish it</strong> to save it. You’ll be asked when it ended.</li> : <li>Nothing is logged in it, so it can’t be finished yet.</li>}
        {today ? (
          <>
            <li><strong className="text-fg">Still training?</strong> Keep logging below.</li>
            <li><strong className="text-fg">Starting a different workout?</strong> {hasSets ? "Finish or discard" : "Discard"} this one first.</li>
          </>
        ) : (
          <>
            <li><strong className="text-fg">Keep logging</strong> below if you’re adding sets you did then. They’ll count on {day}.</li>
            <li><strong className="text-fg">Training today?</strong> {hasSets ? "Finish or discard" : "Discard"} this one first, then start a new workout, so today’s sets count today.</li>
          </>
        )}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {hasSets && <Button onClick={onFinish} disabled={busy} data-testid="left-open-finish">Finish it</Button>}
        <Button variant="ghost" className="text-down" onClick={onDiscard} disabled={busy} data-testid="left-open-discard">Discard it</Button>
      </div>
    </Card>
  );
}

/** Asks when a workout that was left open ended. Nothing is chosen beforehand, and not knowing is an answer. */
export function WhenEndedSheet({ open, startedAt, lastSetAt, timeZone, busy, error, onClose, onSave }: {
  open: boolean;
  startedAt: Date;
  lastSetAt: Date | null;
  timeZone: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  /** The end, or null when the person doesn't know it. `isLastSet`: it's when the last set was logged. */
  onSave: (end: Date | null, isLastSet: boolean) => void;
}) {
  const [chosen, setChosen] = useState<{ option: "lastSet" | "time" | "unknown"; lastSetMs: number | null } | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const lastSet = lastSetAsEnd(startedAt, lastSetAt);
  // The last set was deleted, or another is the last now: what was chosen was the old one's time, so it's asked again.
  const lastSetMs = lastSet?.getTime() ?? null;
  const choice = chosen?.option === "lastSet" && chosen.lastSetMs !== lastSetMs ? null : (chosen?.option ?? null);
  const took = (end: Date) => formatDuration((end.getTime() - startedAt.getTime()) / 1000);
  const typedEnd = fromLocalInput(typed, timeZone, startedAt);
  const latest = new Date(Math.min(Date.now(), startedAt.getTime() + MAX_WORKOUT_MS));

  function save() {
    if (!choice) return setProblem("Choose one of these first.");
    if (choice === "unknown") return onSave(null, false);
    const end = choice === "lastSet" ? lastSet : typedEnd;
    const wrong = end ? endProblem(startedAt, end, new Date()) : "Choose the date and time it ended.";
    setProblem(wrong);
    if (end && !wrong) onSave(end, choice === "lastSet");
  }
  const option = (value: NonNullable<typeof choice>, title: string, detail: string) => (
    <label className={cx("flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3", choice === value ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2")}>
      <input type="radio" name="when-ended" className="mt-1 size-4 accent-[var(--accent)]" checked={choice === value} disabled={busy} onChange={() => { setChosen({ option: value, lastSetMs }); setProblem(null); }} data-testid={`ended-${value}`} />
      <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span>
    </label>
  );

  return (
    <Sheet open={open} title="When did this workout end?" locked={busy} onClose={onClose}>
      <div className="space-y-2" data-testid="when-ended">
        <p className="text-sm text-muted">It started {formatLocalDate(startedAt, timeZone, DAY_TIME)}, and stays on that day in your history. All your sets are kept.</p>
        {lastSet && option("lastSet", "When I logged the last set", `${formatLocalDate(lastSet, timeZone, DAY_TIME)} · ${took(lastSet)}`)}
        {option("time", "At another time", "Choose the date and time below")}
        {choice === "time" && (
          <label className="block px-1 text-sm font-medium">Ended at
            <Input type="datetime-local" className="mt-1 h-12! text-base!" value={typed} min={toLocalInput(startedAt, timeZone)} max={toLocalInput(latest, timeZone)} disabled={busy}
              onChange={(e) => { setTyped(e.target.value); setProblem(null); }} data-testid="ended-at" />
            {typedEnd && !endProblem(startedAt, typedEnd, new Date()) && <span className="mt-1 block text-xs text-muted">{took(typedEnd)} long</span>}
          </label>
        )}
        {option("unknown", "I don’t know", "It’s saved without a duration, and adds nothing to your time totals")}
        {(problem || error) && <ErrorText>{problem ?? error}</ErrorText>}
        <Button size="lg" className="w-full" onClick={save} disabled={busy} data-testid="ended-save">{busy ? "Saving…" : "Finish workout"}</Button>
      </div>
    </Sheet>
  );
}
