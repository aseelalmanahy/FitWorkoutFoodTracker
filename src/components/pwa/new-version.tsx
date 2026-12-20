"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

/** The version this page is running, which on a phone can be older than the one being served. */
const VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

/**
 * An app on a phone's Home Screen is paused, not closed, so it can go on showing an old version for days. When it's opened
 * again this asks whether its own version is still served, and if not, offers the new one. It never reloads by itself:
 * something could be half typed. Only a clear "not found" counts, so being offline or a server error says nothing.
 */
export function NewVersion() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!VERSION) return;
    let asking = false;
    const ask = async () => {
      if (asking || document.visibilityState !== "visible") return;
      asking = true;
      // HEAD, as the service worker answers a GET for this file from its own store.
      try { if ((await fetch(`/_next/static/${VERSION}/_buildManifest.js`, { method: "HEAD", cache: "no-store" })).status === 404) setReady(true); } catch { /* offline: asked again next time */ }
      asking = false;
    };
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("pageshow", ask);
    return () => { document.removeEventListener("visibilitychange", ask); window.removeEventListener("pageshow", ask); };
  }, []);
  if (!ready) return null;
  return (
    <div role="status" data-testid="new-version" className="fixed inset-x-0 top-0 z-50 border-b border-line bg-surface px-4 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] shadow-lg">
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <p className="min-w-0 flex-1 text-sm"><strong className="font-semibold">A new version is ready.</strong> Save anything you&apos;re editing first.</p>
        <Button variant="ghost" onClick={() => setReady(false)}>Later</Button>
        <Button onClick={() => window.location.reload()} data-testid="new-version-update">Update</Button>
      </div>
    </div>
  );
}

/** For checking which version a phone really has. */
export function AppVersion() {
  return VERSION ? <p className="mt-4 text-center text-xs text-muted" data-testid="app-version">Version {VERSION}</p> : null;
}
