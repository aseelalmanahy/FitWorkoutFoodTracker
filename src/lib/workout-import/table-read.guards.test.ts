import { describe, expect, it } from "vitest";
import { printWiderThanRead, type TableWord } from "./table-read";

// CR-0023 (final): a number read with fewer characters than its print holds is never shown as certain. The boxes are
// in pixels of the table image; digits here are 20 px tall, about 14 px wide, 16 px apart.
const word = (text: string, x0: number, width: number, height = 20): TableWord => ({ text, x0, y0: 100, x1: x0 + width, y1: 100 + height, conf: 80 });

describe("CR-0023: the print is wider than the characters read", () => {
  it("one digit read from the room of two (11 shown as 1, 20 as 2)", () => {
    expect(printWiderThanRead([word("1", 300, 30)])).toBe(true);
    expect(printWiderThanRead([word("2", 300, 30)])).toBe(true);
  });
  it("two digits read from the room of a range (6-8 shown as 68)", () => {
    expect(printWiderThanRead([word("68", 300, 40)])).toBe(true);
  });
  it("a number as wide as its own characters is left alone", () => {
    expect(printWiderThanRead([word("3", 300, 14)])).toBe(false);
    expect(printWiderThanRead([word("12", 300, 30)])).toBe(false);
    expect(printWiderThanRead([word("8-12", 300, 55)])).toBe(false);
    expect(printWiderThanRead([word("30s", 300, 44)])).toBe(false);
    // Two words of one cell: "8" "-12" read apart.
    expect(printWiderThanRead([word("8", 300, 14), word("-12", 318, 38)])).toBe(false);
  });
  it("an empty cell is not a doubt of this kind", () => {
    expect(printWiderThanRead([])).toBe(false);
    expect(printWiderThanRead([word(" ", 300, 40)])).toBe(false);
  });
});
