import { beforeEach, describe, expect, it } from "vitest";
import { canGoBack, markPop, markReplace, recordPage, resetPages } from "./nav-history";

describe("Back returns to the previous page", () => {
  beforeEach(resetPages);
  it("nothing to go back to on the first page", () => {
    recordPage("/workouts/history/a");
    expect(canGoBack()).toBe(false);
  });
  it("Today → report: back goes to Today, and then there's nothing further", () => {
    recordPage("/dashboard");
    recordPage("/workouts/history/a");
    expect(canGoBack()).toBe(true);
    markPop(); recordPage("/dashboard"); // the browser went back
    expect(canGoBack()).toBe(false);
  });
  it("going to the parent with nothing to go back to replaces the page, so Back can't loop", () => {
    recordPage("/workouts/history/a");
    markReplace();
    recordPage("/workouts/history");
    expect(canGoBack()).toBe(false);
  });
  it("following a link to the page before is a step forward, not back", () => {
    recordPage("/workouts/history"); recordPage("/workouts/history/a"); recordPage("/workouts/history");
    expect(canGoBack()).toBe(true);
  });
  it("a page seen twice is still a new step forward", () => {
    for (const p of ["/workouts", "/workouts/history", "/workouts/history/a", "/workouts", "/workouts/history"]) recordPage(p);
    expect(canGoBack()).toBe(true);
  });
});
