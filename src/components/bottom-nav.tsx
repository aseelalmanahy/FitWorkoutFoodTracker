"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/app-name";
import { ChartIcon, DumbbellIcon, FeedbackIcon, ForkIcon, HomeIcon, UserIcon } from "./icons";
import { BrandMark } from "./brand";
import { cx } from "./ui";

const ITEMS = [
  { href: "/dashboard", label: "Today", Icon: HomeIcon },
  { href: "/workouts", label: "Workouts", Icon: DumbbellIcon },
  { href: "/nutrition", label: "Nutrition", Icon: ForkIcon },
  { href: "/progress", label: "Progress", Icon: ChartIcon },
  { href: "/profile", label: "Profile", Icon: UserIcon },
  // UI-11: the existing feedback page, from anywhere. It's told which page it was opened from, to offer the way back.
  { href: "/feedback", label: "Feedback", Icon: FeedbackIcon },
];

/** Closed by default: Nutrition shows only when the server says this release has it (lib/server/release-scope.ts). */
const itemsFor = (nutrition: boolean) => (nutrition ? ITEMS : ITEMS.filter((i) => i.href !== "/nutrition"));

const isActive = (path: string, href: string) => path === href || path.startsWith(href + "/");
/** The feedback page's own "from" rule: a plain app path (no query), or nothing. */
const hrefFor = (href: string, path: string) =>
  href === "/feedback" && !isActive(path, "/feedback") && /^\/[A-Za-z0-9/_-]{0,119}$/.test(path) ? `/feedback?from=${path}` : href;

/** Phones and tablets: a bar at the bottom, in reach of a thumb. Hidden on desktop, where the side bar takes over. */
export function BottomNav({ nutrition = false }: { nutrition?: boolean }) {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/85 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl md:max-w-3xl">
        {itemsFor(nutrition).map(({ href, label, Icon }) => {
          const active = isActive(path, href);
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={hrefFor(href, path)}
                aria-current={active ? "page" : undefined}
                className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition max-[359px]:text-[10px]", active ? "text-fg" : "text-muted hover:text-fg")}
              >
                <span className={cx("grid h-7 w-11 place-items-center rounded-full transition", active && "bg-accent-soft text-accent-ink")}>
                  <Icon width={20} height={20} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Desktop: a fixed side bar, so the content can use the width beside it. */
export function SideNav({ nutrition = false }: { nutrition?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-surface/70 px-3 py-6 backdrop-blur-xl lg:flex">
      <Link href="/dashboard" className="mb-8 flex items-center gap-2.5 px-3">
        <BrandMark className="h-8 w-8" />
        {/* The full name, which wraps between its words to fit the side bar. */}
        <span className="min-w-0 text-base font-semibold leading-tight tracking-tight">{APP_NAME}</span>
      </Link>
      <ul className="space-y-1">
        {itemsFor(nutrition).map(({ href, label, Icon }) => {
          const active = isActive(path, href);
          return (
            <li key={href}>
              <Link
                href={hrefFor(href, path)}
                aria-current={active ? "page" : undefined}
                className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition",
                  active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                <Icon width={20} height={20} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-auto px-3 text-xs text-muted">{nutrition ? "Training, food and progress" : "Training and progress"}</p>
    </nav>
  );
}
