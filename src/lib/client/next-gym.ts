/** The gym chosen for the next workout, remembered on this device until the person signs out or deletes their account. */
export const NEXT_GYM_KEY = "fit.nextGym";

export function forgetNextGym() {
  try { localStorage.removeItem(NEXT_GYM_KEY); } catch { /* storage is off, so nothing was kept */ }
}
