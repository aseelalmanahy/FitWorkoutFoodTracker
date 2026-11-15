/**
 * Owner decision: "Back" returns to the page the person came from in the app, not a fixed parent page.
 * The pages seen in this tab, in order, kept only in memory: a reload starts over, and Back then goes to the parent.
 */
const stack: string[] = [];
let replacing = false;
let popped = false;

/** The browser's back or forward was used (popstate), so the next page change may be a step back. */
export function markPop() { popped = true; }

/** Called on every page change. A browser back to the previous page pops it; anything else is a new page. */
export function recordPage(path: string) {
  const wasPop = popped;
  popped = false;
  if (stack.at(-1) === path) return;
  if (replacing) { replacing = false; stack[stack.length ? stack.length - 1 : 0] = path; return; }
  if (wasPop && stack.length > 1 && stack.at(-2) === path) { stack.pop(); return; }
  stack.push(path);
}

/** True when there's an earlier page of the app to go back to. */
export const canGoBack = () => stack.length > 1;

/** The next page change replaces the current one (going to the parent page when there's nothing to go back to). */
export function markReplace() { replacing = true; }

/** For tests. */
export function resetPages() { stack.length = 0; replacing = false; popped = false; }
