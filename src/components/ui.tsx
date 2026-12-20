import Link from "next/link";
import { BackLink } from "./back-link";
import type { ComponentProps, ReactNode } from "react";
import { ChevronRight, SearchIcon } from "./icons";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:brightness-110 active:brightness-95 font-semibold shadow-sm",
  secondary: "bg-surface-2 text-fg hover:bg-line font-medium",
  ghost: "text-fg hover:bg-surface-2 font-medium",
  danger: "bg-down/10 text-down hover:bg-down/20 font-medium",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm rounded-lg",
  md: "h-11 px-4 text-[15px] rounded-xl",
  lg: "h-13 px-5 text-base rounded-2xl",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 transition select-none disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl bg-surface border border-line shadow-[var(--shadow)]", className)} {...props} />;
}

/** wrapTitle: a long, user-chosen title wraps (a little smaller on a phone) instead of being cut off (UI-09). */
export function PageHeader({ title, subtitle, action, back, wrapTitle = false }: { title: string; subtitle?: ReactNode; action?: ReactNode; back?: string; wrapTitle?: boolean }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-6 pb-4 lg:pt-10 lg:pb-6">
      <div className="min-w-0">
        {/* Back returns to the previous page; `back` is the parent, used when there's no earlier page. */}
        {back && <BackLink fallback={back} />}
        <h1 className={cx("font-bold tracking-tight lg:text-[32px]", wrapTitle ? "text-2xl leading-tight [overflow-wrap:anywhere] sm:text-[28px]" : "truncate text-[28px]")} data-testid="page-title">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-center justify-between">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {action}
    </div>
  );
}

const inputShape =
  "w-full rounded-xl border px-3.5 text-[15px] text-fg placeholder:text-muted focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";
const inputBase = `${inputShape} border-line-strong bg-surface-2`;

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputBase, "h-11", className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputBase, "h-11 appearance-none", className)} {...props} />;
}

/*
 * Phase 4's shared parts. The Exercises page and the exercise picker use them first; each other screen moves to them in
 * its own approved stage, so nothing above changes how those screens look now.
 */

/** A search field, with the icon that says so. */
export function SearchInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <span className="relative block">
      <SearchIcon width={20} height={20} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <input className={cx(inputShape, "h-12 border-line-strong bg-surface pl-11", className)} {...props} />
    </span>
  );
}

/** A menu that looks like one. `active`: it's set to something, shown by its border and weight as well as its colour. */
export function MenuSelect({ active = false, className, ...props }: ComponentProps<"select"> & { active?: boolean }) {
  return (
    <span className="relative block">
      <select className={cx(inputShape, "h-11 appearance-none truncate pr-9", active ? "border-accent bg-accent-soft font-semibold" : "border-line-strong bg-surface", className)} {...props} />
      <ChevronRight width={18} height={18} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-muted" />
    </span>
  );
}

/** A row in a list: at least 56px high, a line between rows instead of a card for each. Used on the <li> and its button. */
export const LIST_ITEM = "mx-1 border-b border-line last:border-b-0";
export const LIST_ROW = "flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2";
/** A heading over part of a list: sentence case, in the text colour. */
export const LIST_HEADING = "px-3 pt-4 pb-1 text-[15px] font-semibold text-fg";

/** Loading: grey rows where the list will be, and the words for a screen reader. */
export function LoadingRows({ label, rows = 6 }: { label: string; rows?: number }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden className="mx-3 flex h-14 animate-pulse flex-col justify-center gap-2 border-b border-line last:border-b-0 motion-reduce:animate-none">
          <span className="h-3.5 w-2/5 rounded bg-surface-2" /><span className="h-3 w-1/4 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputBase, "min-h-20 py-2.5", className)} {...props} />;
}

export function Field({ label, hint, error, errorId, group, children }: { label: string; hint?: ReactNode; error?: string; errorId?: string; group?: boolean; children: ReactNode }) {
  const msg = error ? <span id={errorId} className="mt-1 block text-xs text-down">{error}</span> : hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null;
  // Button groups must not live inside <label>: the label would become the first button's accessible name.
  if (group) {
    return (
      <div role="group" aria-label={label}>
        <span className="mb-1.5 block text-sm font-medium">{label}</span>
        {children}
        {msg}
      </div>
    );
  }
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {msg}
    </label>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-xs text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="num mt-0.5 truncate text-xl font-bold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-down/10 px-3 py-2 text-sm text-down">{children}</p>;
}

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cx("h-2 overflow-hidden rounded-full bg-surface-2", className)} role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}
