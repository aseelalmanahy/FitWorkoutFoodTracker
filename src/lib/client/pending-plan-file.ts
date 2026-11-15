/**
 * CR-0029: a plan file chosen on New program, handed to the import screen in the same tab so it is read at once
 * instead of asking for the file a second time. It lives only in this page's memory, is taken once, and is never
 * stored or uploaded by this hand-off.
 */
let pending: File | null = null;

export function setPendingPlanFile(file: File) {
  pending = file;
}

export function takePendingPlanFile(): File | null {
  const f = pending;
  pending = null;
  return f;
}
