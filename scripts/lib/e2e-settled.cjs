// CR-0036: after a save, the app refreshes the page in the background (router.refresh). Leaving or reloading during that
// cuts the refresh short, which Firefox reports as NS_BINDING_ABORTED or "Error in input stream". The save is already done
// by then, so a suite waits for the refresh rather than ignoring the error.
const assert = require("node:assert/strict");

/** Follows a page's background page requests (Next's "_rsc"). Call it when the page is created. Returns a wait. */
function trackRefreshes(page) {
  const open = new Set();
  let last = Date.now();
  const ended = (r) => { if (open.delete(r)) last = Date.now(); };
  page.on("request", (r) => {
    // A new document ends the old one's requests, and Firefox doesn't always report that they ended.
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) open.clear();
    else if (/[?&]_rsc=/.test(r.url())) { open.add(r); last = Date.now(); }
  });
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  /** Resolves once they've all ended and none has started for a moment, counted from now. */
  return async function settled() {
    last = Date.now();
    const until = Date.now() + 15_000;
    while (open.size > 0 || Date.now() - last < 250) {
      assert.ok(Date.now() < until, `the page's background requests finish: ${[...open].map((r) => new URL(r.url()).pathname).join(", ")}`);
      await page.waitForTimeout(25);
    }
  };
}

module.exports = { trackRefreshes };
