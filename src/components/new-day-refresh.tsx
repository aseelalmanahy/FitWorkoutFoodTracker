"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { localParts } from "@/lib/time";

/**
 * Asks the server for the page again once the person's day has changed, so one left open overnight doesn't go on
 * adding food to yesterday, or offering yesterday's workout. A day the person chose in the address stays chosen. What's typed on the page is kept.
 */
export function NewDayRefresh({ today, timeZone }: { today: string; timeZone: string }) {
  const router = useRouter();
  useEffect(() => {
    let tries = 0, nextTry = 0;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const p = localParts(new Date(), timeZone);
      const now = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
      // The new page brings a new `today`, which starts this again. Until it does, the request may have failed, so it's
      // tried a few more times, and no more than that: a device whose clock is wrong would ask for ever.
      if (now <= today || tries >= 5 || Date.now() < nextTry || navigator.onLine === false) return;
      tries++;
      nextTry = Date.now() + 60_000 * tries;
      router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 30_000);
    return () => { document.removeEventListener("visibilitychange", check); clearInterval(timer); };
  }, [router, today, timeZone]);
  return null;
}
