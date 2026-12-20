"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, AUTH_TIMEOUT_MS } from "@/lib/client/api";
import { forgetNextGym } from "@/lib/client/next-gym";
import { Button, ErrorText } from "@/components/ui";

/** Leaves only once the server has ended the session: the sign-in page would otherwise say what isn't so, on a shared device too. */
export function useLogout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function logout() {
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/auth/logout", undefined, { timeoutMs: AUTH_TIMEOUT_MS });
    } catch {
      setBusy(false);
      setError("You may still be signed in: the server couldn't be reached. Check your connection, then log out again.");
      return;
    }
    forgetNextGym(); // it is this person's; the next one to sign in here starts without it
    router.replace("/login");
    router.refresh();
  }
  return { logout, busy, error };
}

export function LogoutButton({ className }: { className?: string }) {
  const { logout, busy, error } = useLogout();
  return (
    <>
      <Button type="button" variant="secondary" className={className} onClick={logout} disabled={busy}>{busy ? "Logging out…" : "Log out"}</Button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
