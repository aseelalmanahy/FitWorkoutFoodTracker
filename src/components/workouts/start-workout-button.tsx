"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { Button, ErrorText, Input } from "@/components/ui";
import { Sheet } from "@/components/nutrition/sheet";

type Source = { templateId: string } | { fromSessionId: string } | { name: string };
export type StartGym = { id: string; name: string };

/**
 * CR-0035: starting a workout asks where. Two or more gyms: a one-tap list (the likeliest first), or "Not at a gym".
 * One gym: it's used without asking, and can be changed in the workout. None: the gym's name, or "Not at a gym".
 * A workout already in progress is resumed instead, without asking anything.
 */
export function StartWorkoutButton({ source, gyms, activeId = null, children, variant = "primary", size = "md", className }: {
  source: Source;
  /** The person's gyms, in the order to offer them. */
  gyms: StartGym[];
  /** The workout in progress, if any: resumed rather than starting another. */
  activeId?: string | null;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  // A gym saved here whose workout then didn't start: trying again starts there, rather than adding it a second time.
  const saved = useRef<{ id: string; name: string } | null>(null);

  const resume = (id: string) => { if (confirm("You already have a workout in progress. Resume it?")) router.push(`/workouts/session/${id}`); };

  async function start(gymLocationId: string | null) {
    setBusy(true);
    setError(null);
    try {
      const { session, setupFrom } = await api<{ session: { id: string }; setupFrom?: { id: string } | null }>("POST", "/api/sessions", { ...source, ...(gymLocationId ? { gymLocationId } : {}) });
      router.push(`/workouts/session/${session.id}${setupFrom ? `?setup=${setupFrom.id}` : ""}`);
    } catch (e) {
      const err = e as ApiError;
      const active = (err.details as { sessionId?: string } | undefined)?.sessionId;
      setBusy(false);
      if (err.status === 409 && active) { setAsking(false); resume(active); } else if (asking) setError(err.message); else alert(err.message);
    }
  }

  async function addGymAndStart() {
    setBusy(true);
    setError(null);
    try {
      const wanted = name.trim();
      if (!saved.current) saved.current = { id: (await api<{ gym: { id: string } }>("POST", "/api/gyms", { name: wanted })).gym.id, name: wanted };
      else if (saved.current.name !== wanted) {
        await api("PATCH", `/api/gyms/${saved.current.id}`, { name: wanted });
        saved.current.name = wanted;
      }
      await start(saved.current.id);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  function click() {
    if (activeId) return resume(activeId);
    if (gyms.length === 1) return start(gyms[0].id);
    setAsking(true);
  }

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={click} disabled={busy} data-testid="start-workout">
        {busy && !asking ? "Starting…" : children}
      </Button>
      <Sheet open={asking} title={gyms.length ? "Which gym today?" : "Where do you train?"} locked={busy} onClose={() => { setAsking(false); setError(null); }}>
        <div data-testid="gym-prompt">
          {gyms.length > 0 ? (
            <div className="space-y-2">
              {gyms.map((g) => (
                <button key={g.id} type="button" onClick={() => start(g.id)} disabled={busy} data-testid="gym-choice"
                  className="flex min-h-14 w-full items-center rounded-xl border border-line-strong bg-surface-2 px-4 text-left text-base font-semibold transition-colors hover:border-accent disabled:opacity-60">
                  {g.name}
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) addGymAndStart(); }} className="space-y-2">
              <label className="block text-sm font-medium">Gym name
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="For example: Planet Fitness" className="mt-1 h-12! text-base!" data-testid="new-gym-name" />
              </label>
              <p className="text-xs text-muted">Add its equipment later in Gyms, so swaps can show what it has.</p>
              <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()} data-testid="new-gym-start">{busy ? "Starting…" : "Save and start"}</Button>
            </form>
          )}
          <Button variant="ghost" className="mt-2 min-h-12 w-full" onClick={() => start(null)} disabled={busy} data-testid="gym-none">Not at a gym</Button>
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      </Sheet>
    </>
  );
}
