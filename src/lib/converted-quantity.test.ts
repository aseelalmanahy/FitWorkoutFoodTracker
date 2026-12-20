import { describe, expect, it } from "vitest";
import { convertedQuantity } from "./nutrition";

describe("QA17-26: switching the unit", () => {
  it("keeps the 3 decimals that are saved", () => {
    expect(convertedQuantity(1, 240)).toBe("0.004");
    expect(convertedQuantity(100, 28.3495)).toBe("3.527");
  });
  it("never turns an amount into 0", () => expect(convertedQuantity(1, 5000)).toBe(""));
});
