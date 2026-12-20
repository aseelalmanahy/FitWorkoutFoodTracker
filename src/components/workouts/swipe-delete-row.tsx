"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";

const ACTION = 88; // px revealed for the Delete button
const OPEN_AT = 44; // a swipe further than this opens the row

/**
 * CR-0030: a completed workout's row that can be swiped left to reveal Delete. Deleting uses the same request as the
 * workout's report page (DELETE /api/sessions/[id]); the session and its sets go, so Today, This week, PRs and History
 * stop showing it. Delete is also reachable without swiping: focusing it (keyboard, screen reader) opens the row.
 */
export function SwipeDeleteRow({ sessionId, name, href, children, className }: { sessionId: string; name: string; href: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  const [dx, setDx] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const drag = useRef<{ x: number; y: number; base: number; horizontal: boolean | null; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const offset = drag.current?.horizontal ? dx : open ? -ACTION : 0;

  async function remove() {
    if (busy || !confirm(`Delete “${name}” permanently? Its sets and records are removed everywhere in the app.`)) return;
    setBusy(true);
    try {
      await api("DELETE", `/api/sessions/${sessionId}`);
      setGone(true);
      router.refresh();
    } catch (e) {
      alert((e as Error).message);
      setBusy(false);
    }
  }

  if (gone) return null;
  return (
    <div className="relative overflow-hidden" data-testid="swipe-row">
      <button type="button" onClick={remove} disabled={busy} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        aria-label={`Delete ${name}`} data-testid="swipe-delete"
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-down px-4 text-sm font-semibold text-bg disabled:opacity-60"
        style={{ width: ACTION }}>
        {busy ? "Deleting…" : "Delete"}
      </button>
      <Link href={href} className={`relative bg-surface select-none [-webkit-touch-callout:none] ${className ?? ""}`} data-testid="swipe-link"
        draggable={false} onDragStart={(e) => e.preventDefault()}
        style={{ transform: `translateX(${offset}px)`, transition: drag.current?.horizontal ? "none" : "transform 180ms ease", touchAction: "pan-y", position: "relative" }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          suppressClick.current = false; // touch browsers send no click after a swipe, so it mustn't wait for one
          drag.current = { x: e.clientX, y: e.clientY, base: open ? -ACTION : 0, horizontal: null, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const mx = e.clientX - d.x, my = e.clientY - d.y;
          if (d.horizontal === null && Math.abs(mx) + Math.abs(my) > 8) {
            d.horizontal = Math.abs(mx) > Math.abs(my);
            // Capture keeps the swipe if the finger leaves the row; a browser that refuses it still swipes.
            if (d.horizontal) try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not needed to swipe */ }
          }
          if (d.horizontal) {
            d.moved = true;
            setDx(Math.max(-ACTION * 1.4, Math.min(0, d.base + mx)));
          }
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.horizontal) {
            suppressClick.current = d.moved;
            setOpen(dx < -OPEN_AT);
          } else if (open) {
            // A tap on an open row closes it instead of opening the workout.
            suppressClick.current = true;
            setOpen(false);
          }
          setDx(0);
        }}
        onPointerCancel={() => { drag.current = null; setDx(0); }}
        onClickCapture={(e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false; } }}>
        {children}
      </Link>
    </div>
  );
}
