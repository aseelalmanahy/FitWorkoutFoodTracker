"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { canGoBack, markPop, markReplace, recordPage } from "@/lib/client/nav-history";

/** Records each page the person sees, so Back can return to it. Rendered once, in the app's layout. */
export function NavTracker() {
  const pathname = usePathname();
  useEffect(() => {
    window.addEventListener("popstate", markPop);
    return () => window.removeEventListener("popstate", markPop);
  }, []);
  useEffect(() => { recordPage(window.location.pathname + window.location.search); }, [pathname]);
  return null;
}

/**
 * "‹ Back": the page the person came from, as the browser's own back does. With no earlier page in the app (opened
 * from a link, or after a reload), it goes to `fallback`, the page's parent, replacing this one so Back can't loop.
 */
export function BackLink({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <Link href={fallback} data-testid="back-link"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (canGoBack()) router.back();
        else { markReplace(); router.replace(fallback); }
      }}
      className="-my-2.5 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-fg">
      <span aria-hidden>‹</span> Back
    </Link>
  );
}
