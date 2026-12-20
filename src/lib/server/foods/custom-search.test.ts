// Custom-food search: which of a person's own foods a query matches. No database: the Prisma filter the
// service builds is evaluated here against in-memory foods, using Prisma's documented meaning of each
// operator in it (case-insensitive `contains`, AND, OR, relation `some`). The real query runs in the
// guarded API suites, on the test database only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { CUSTOM_SEARCH_MAX_WORDS, customFoodWhere, localTestSources, ownCustomFoodsWhere, recentFoods, searchFoods } from "./service";

const db = vi.hoisted(() => ({ prisma: { food: { findMany: vi.fn() }, foodEntry: { findMany: vi.fn() } } }));
vi.mock("@/lib/server/db", () => ({ prisma: db.prisma }));

interface MemFood { id: string; sourceId?: string; userId: string | null; source: string; name: string; brand: string | null; barcode: string | null; servings: { label: string }[] }

type Where = Record<string, unknown>;
const contains = (value: string | null, f: { contains: string; mode?: string }) =>
  value !== null && (f.mode === "insensitive" ? value.toLowerCase().includes(f.contains.toLowerCase()) : value.includes(f.contains));

/** Evaluates exactly the operators customFoodWhere uses, and refuses anything else, so a new operator can't pass unnoticed. */
function matches(food: MemFood, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "AND") return (cond as Where[]).every((w) => matches(food, w));
    if (key === "NOT") return !matches(food, cond as Where);
    if (key === "sourceId") return (food.sourceId ?? food.id).startsWith((cond as { startsWith: string }).startsWith);
    if (key === "OR") return (cond as Where[]).some((w) => matches(food, w));
    if (key === "userId" || key === "source") return food[key] === cond;
    // A barcode is matched as typed, or (CR-0020, D1) as any of its forms; `in` never matches a food with no barcode.
    if (key === "barcode") return typeof cond === "string" ? food.barcode === cond : food.barcode !== null && (cond as { in: string[] }).in.includes(food.barcode);
    if (key === "name" || key === "brand") return contains(food[key], cond as { contains: string; mode?: string });
    if (key === "servings") {
      const some = (cond as { some: { label: { contains: string; mode?: string } } }).some;
      return food.servings.some((s) => contains(s.label, some.label));
    }
    throw new Error(`The test evaluator doesn't know "${key}"`);
  });
}

const me = "user-me";
const other = "user-other";
const foods: MemFood[] = [
  { id: "egg", userId: me, source: "CUSTOM", name: "Whole egg (demo)", brand: null, barcode: null, servings: [{ label: "1 large" }] },
  { id: "banana", userId: me, source: "CUSTOM", name: "Banana (demo)", brand: null, barcode: null, servings: [{ label: "1 medium" }] },
  { id: "yogurt", userId: me, source: "CUSTOM", name: "Plain Greek yogurt (demo)", brand: null, barcode: null, servings: [{ label: "1 container" }] },
  { id: "chicken", userId: me, source: "CUSTOM", name: "Chicken breast, cooked (demo)", brand: null, barcode: null, servings: [{ label: "1 portion" }] },
  { id: "bar", userId: me, source: "CUSTOM", name: "Protein bar", brand: "Hillside", barcode: "5012345678900", servings: [{ label: "1 bar" }] },
  { id: "their-egg", userId: other, source: "CUSTOM", name: "Large egg", brand: null, barcode: "5012345678900", servings: [{ label: "1 large" }] },
  { id: "usda-egg", userId: null, source: "USDA", name: "Egg, whole, raw", brand: null, barcode: null, servings: [{ label: "1 large" }] },
  // BUG-02: as the demo account's seed makes them. Made-up values, so never offered in a search.
  { id: "seeded-oats", sourceId: "demo-food-oats", userId: me, source: "CUSTOM", name: "Rolled oats (demo)", brand: null, barcode: null, servings: [{ label: "1/2 cup dry" }] },
  { id: "seeded-shake", sourceId: "demo-food-shake", userId: me, source: "CUSTOM", name: "Protein shake", brand: null, barcode: "5012345678917", servings: [{ label: "1 bottle" }] },
];
const search = (userId: string, q: string) => foods.filter((f) => matches(f, customFoodWhere(userId, q) as Where)).map((f) => f.id);

// NUT-AUD-O7: GET /api/foods, the list of the person's own custom foods.
describe("the own-foods list", () => {
  const list = (userId: string) => foods.filter((f) => matches(f, ownCustomFoodsWhere(userId) as Where)).map((f) => f.id);
  it("is this person's own custom foods only, and never a seeded demo food", () => {
    expect(list(me)).toEqual(["egg", "banana", "yogurt", "chicken", "bar"]);
    expect(list(other)).toEqual(["their-egg"]);
    expect(list("user-nobody")).toEqual([]);
  });
  it("uses the same demo-food rule as search", () => {
    expect(ownCustomFoodsWhere(me)).toEqual({ userId: me, source: "CUSTOM", NOT: { sourceId: { startsWith: "demo-food-" } } });
  });
});

describe("custom-food matching", () => {
  it.each([
    ["large egg", ["egg"]],
    ["egg", ["egg"]],
    ["EGG Large", ["egg"]],
    ["greek yogurt", ["yogurt"]],
    ["yogurt greek", ["yogurt"]],
    ["chicken breast", ["chicken"]],
    ["banana", ["banana"]],
    ["medium banana", ["banana"]],
    ["hillside", ["bar"]],
    ["container", ["yogurt"]],
  ])("%j finds %j", (q, expected) => expect(search(me, q)).toEqual(expected));

  it.each(["pizza", "large banana", "egg banana", "medium egg", "eggs", "oatmeal"])("%j finds nothing", (q) => {
    // "large banana": the words are in two different foods, and must never combine into a match.
    // "eggs" and "oatmeal": no word is dropped or stemmed, so these still need their own records.
    expect(search(me, q)).toEqual([]);
  });

  it("returns only the signed-in person's own custom foods", () => {
    expect(search(me, "large")).toEqual(["egg"]); // not their egg, nor the USDA one, though both are served "1 large"
    expect(search(other, "large egg")).toEqual(["their-egg"]);
    const w = customFoodWhere(me, "large egg");
    expect([w.userId, w.source]).toEqual([me, "CUSTOM"]); // at the top level, so no OR inside can widen it
  });

  it("BUG-02: never offers a seeded demo food, by its words, its serving or its barcode", () => {
    for (const q of ["rolled oats", "oats", "oats demo", "cup dry", "protein shake", "bottle", "5012345678917"]) expect(search(me, q), q).toEqual([]);
    // Recognized by the seed's id, not by the name: a person's own food named "(demo)" is still theirs to find.
    expect(search(me, "whole egg demo")).toEqual(["egg"]);
  });

  it("A4: a 6 or 7 digit barcode on a person's own food is found by typing it", () => {
    const local: MemFood = { id: "short", userId: me, source: "CUSTOM", name: "Deli ham", brand: null, barcode: "1234567", servings: [{ label: "1 slice" }] };
    const w = customFoodWhere(me, "1234567") as Where;
    expect(matches(local, w)).toBe(true);
    expect(matches({ ...local, userId: other }, w)).toBe(false); // still only this person's
    expect(matches({ ...local, barcode: "7654321" }, w)).toBe(false);
  });

  it("a barcode still matches the barcode only, for this person only", () => {
    expect(customFoodWhere(me, "5012345678900")).toEqual({ userId: me, source: "CUSTOM", NOT: { sourceId: { startsWith: "demo-food-" } }, barcode: { in: ["5012345678900", "05012345678900"] } });
    expect(search(me, "5012345678900")).toEqual(["bar"]);
  });

  describe("CR-0020 (D1): the person's own food is found by any form of its barcode", () => {
    // A corrected version made from Open Food Facts carries the product's 13 digits; the package prints the UPC-A's 12.
    const correction: MemFood = { id: "corrected", userId: me, source: "CUSTOM", name: "Cola (my version)", brand: null, barcode: "0036000291452", servings: [{ label: "1 can" }] };
    const printed: MemFood = { ...correction, id: "printed", barcode: "036000291452" };
    const at = (f: MemFood, q: string) => matches(f, customFoodWhere(me, q) as Where);

    it("saved as EAN-13, found by the UPC-A on the package, and by its GTIN-14", () => {
      for (const q of ["036000291452", "0036000291452", "00036000291452"]) expect(at(correction, q), q).toBe(true);
    });
    it("saved as UPC-A, found by its EAN-13", () => {
      expect(at(printed, "0036000291452")).toBe(true);
    });
    it("still only this person's food, and never a different product", () => {
      expect(at({ ...correction, userId: other }, "036000291452")).toBe(false);
      expect(at(correction, "036000291453")).toBe(false); // check digit fails: matched only as typed
      expect(at({ ...correction, barcode: null }, "036000291452")).toBe(false);
    });
    it("a code whose check digit fails, or a GTIN-8, is matched only as typed", () => {
      expect(customFoodWhere(me, "036000291453").barcode).toEqual({ in: ["036000291453"] });
      expect(customFoodWhere(me, "96385074").barcode).toEqual({ in: ["96385074"] });
    });
  });

  it("is bounded: at most 8 words become conditions", () => {
    const w = customFoodWhere(me, "a b c d e f g h i j k l");
    expect((w.AND as Prisma.FoodWhereInput[]).length).toBe(CUSTOM_SEARCH_MAX_WORDS);
  });
});

describe("searchFoods uses that query, unchanged", () => {
  beforeEach(() => db.prisma.food.findMany.mockReset());
  it("sends the same filter, a limit of 20, and includes servings", async () => {
    db.prisma.food.findMany.mockResolvedValue([]);
    const r = await searchFoods(me, "  large egg ", ["CUSTOM"]);
    const args = db.prisma.food.findMany.mock.calls[0][0];
    expect(args.where).toEqual(customFoodWhere(me, "large egg"));
    expect([args.take, args.include]).toEqual([20, { servings: true }]);
    expect(r.query).toBe("large egg");
  });
});

describe("BUG-02: Recent foods", () => {
  const food = (id: string, sourceId: string, name: string) => ({
    id, source: "CUSTOM", sourceId, userId: me, name, brand: null, barcode: null, dataType: "Custom", basisUnit: "G", origin: null,
    kcalPer100: null, proteinPer100: null, carbsPer100: null, fatPer100: null, fiberPer100: null, servings: [],
  });
  it("lists a person's own foods, but never a seeded demo food, even one they logged", async () => {
    db.prisma.foodEntry.findMany.mockResolvedValue([
      { food: food("f1", "demo-food-oats", "Rolled oats (demo)") },
      { food: food("f2", "0b9f5c1e-6a0e-4f43-9a51-1d2d3c4b5a69", "My porridge") },
      { food: food("f3", "idem_0123456789abcdef0123456789abcdef", "Overnight oats") },
    ]);
    expect((await recentFoods(me)).map((f) => f.name)).toEqual(["My porridge", "Overnight oats"]);
  });
  it("A1: leaves seeded demo foods out in the query itself, before the limit of 15, so they can't crowd out real ones", async () => {
    db.prisma.foodEntry.findMany.mockResolvedValue([]);
    await recentFoods(me);
    const args = db.prisma.foodEntry.findMany.mock.calls.at(-1)![0];
    expect(args.where).toEqual({ userId: me, foodId: { not: null }, food: { NOT: { sourceId: { startsWith: "demo-food-" } } } });
    expect(args.take).toBe(15);
  });
});

describe("local test sources", () => {
  const saved = { fdc: process.env.FDC_BASE_URL, off: process.env.OFF_BASE_URL };
  afterEach(() => {
    for (const [k, v] of [["FDC_BASE_URL", saved.fdc], ["OFF_BASE_URL", saved.off]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
  it("names a provider only when it points at this machine", () => {
    delete process.env.FDC_BASE_URL;
    delete process.env.OFF_BASE_URL;
    expect(localTestSources()).toEqual([]);
    process.env.FDC_BASE_URL = "http://127.0.0.1:4010/fdc/v1";
    process.env.OFF_BASE_URL = "http://localhost:4010/off";
    expect(localTestSources()).toEqual(["USDA", "OPEN_FOOD_FACTS"]);
    process.env.OFF_BASE_URL = "https://world.openfoodfacts.org";
    expect(localTestSources()).toEqual(["USDA"]);
    process.env.FDC_BASE_URL = "http://[::1]:4010/fdc/v1";
    expect(localTestSources()).toEqual(["USDA"]);
  });
});
