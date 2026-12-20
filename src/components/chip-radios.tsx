"use client";

import { useLayoutEffect, useRef } from "react";
import { cx } from "./ui";

/**
 * One choice out of several, as real radio buttons drawn as chips: one Tab stop, arrow keys to change, and "2 of 16" from a
 * screen reader. "scroll" is one row that scrolls sideways, with the chosen one kept in view, so a choice that is on is never
 * out of sight; "wrap" shows every choice; "scroll-lg-wrap" scrolls on a phone and wraps on a desktop, where a mouse
 * scrolls sideways badly. tabIndex -1: Firefox makes anything that scrolls a Tab stop.
 */
export function ChipRadios<T>({ name, legend, choices, value, onChange, layout = "scroll", showLegend = false }: {
  name: string; legend: string; choices: { key: string; label: string; value: T }[]; value: string; onChange: (v: T) => void;
  layout?: "scroll" | "wrap" | "scroll-lg-wrap"; showLegend?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const chip = row.current?.querySelector("input:checked")?.parentElement;
    if (row.current && chip) row.current.scrollLeft = chip.offsetLeft - (row.current.clientWidth - chip.offsetWidth) / 2;
  }, [value]);
  return (
    <fieldset className="min-w-0" data-testid={name}>
      <legend className={showLegend ? "mb-1.5 text-sm font-medium" : "sr-only"}>{legend}</legend>
      <div ref={row} tabIndex={-1} className={cx("relative flex", layout === "wrap" ? "flex-wrap gap-2" : "-mx-4 gap-1.5 overflow-x-auto px-4 py-0.5", layout === "scroll-lg-wrap" && "lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0")}>
        {choices.map((c) => (
          <label key={c.key} className={cx("relative flex h-11 min-w-11 max-w-full shrink-0 cursor-pointer items-center justify-center rounded-full px-3.5 text-[13px] font-medium select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-current forced-colors:has-[:checked]:outline-2",
            value === c.key ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg hover:bg-line")}>
            <input type="radio" name={name} className="absolute inset-0 m-0 cursor-pointer opacity-0" checked={value === c.key} onChange={() => onChange(c.value)} />
            <span className="truncate">{c.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
