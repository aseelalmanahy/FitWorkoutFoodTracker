import { describe, expect, it } from "vitest";
import { addMonths, dayText, monthGrid, monthOf, monthTitle } from "./calendar-month";

describe("calendar month", () => {
  it("lays a month out in Sunday-first whole weeks", () => {
    const g = monthGrid({ y: 2026, m: 11 }); // Nov 1 2026 is a Sunday
    expect(g[0]).toBe("2026-11-01");
    expect(g.filter(Boolean)).toHaveLength(30);
    expect(g.length % 7).toBe(0);
    const feb = monthGrid({ y: 2026, m: 2 }); // Feb 1 2026 is a Sunday too; Feb 2028 has 29 days
    expect(feb.filter(Boolean)).toHaveLength(28);
    expect(monthGrid({ y: 2028, m: 2 }).filter(Boolean)).toHaveLength(29);
    expect(monthGrid({ y: 2026, m: 10 }).slice(0, 5)).toEqual([null, null, null, null, "2026-10-01"]);
  });
  it("moves across years", () => {
    expect(addMonths({ y: 2026, m: 12 }, 1)).toEqual({ y: 2027, m: 1 });
    expect(addMonths({ y: 2026, m: 1 }, -1)).toEqual({ y: 2025, m: 12 });
    expect(monthOf("2026-11-15")).toEqual({ y: 2026, m: 11 });
  });
  it("names days and months", () => {
    expect(dayText("2026-11-09")).toBe("Nov 9, 2026");
    expect(monthTitle({ y: 2026, m: 11 })).toBe("November 2026");
  });
});
