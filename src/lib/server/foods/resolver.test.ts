import { describe, expect, it, vi } from "vitest";
import { Prisma, type Food, type FoodServing } from "@prisma/client";
import { parseLabelText } from "@/lib/server/labels/text-parse";
import { resolveBarcode, resolveLabel, resolveMeal, sameData, type ResolverDeps } from "./resolver";
import { ExternalFoodError } from "./types";

vi.mock("server-only", () => ({}));

type F = Food & { servings: FoodServing[] };
const NOW = new Date("2026-11-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
let n = 0;
function food(over: Partial<Food> & { kcal?: number | null; servings?: [string, number][] } = {}): F {
  n++;
  const { kcal = 100, servings = [["1 serving (30 g)", 30]], ...rest } = over;
  const base: Food = {
    id: `food-${n}`, source: "OPEN_FOOD_FACTS", sourceId: "4006381333931", userId: null, name: "Muesli", brand: "Acme", barcode: "4006381333931",
    dataType: null, basisUnit: "G", kcalPer100: kcal === null ? null : new Prisma.Decimal(kcal), proteinPer100: new Prisma.Decimal(10), carbsPer100: new Prisma.Decimal(60),
    fatPer100: new Prisma.Decimal(5), fiberPer100: null, fetchedAt: new Date(NOW.getTime() - DAY), origin: "world.openfoodfacts.org",
    createdAt: NOW, updatedAt: NOW, ...rest,
  };
  return { ...base, servings: servings.map(([label, amount], i) => ({ id: `${base.id}-s${i}`, foodId: base.id, label, amount: new Prisma.Decimal(amount), isDefault: i === 0, position: i })) };
}
function deps(over: Partial<ResolverDeps> = {}): ResolverDeps & { fetchByBarcode: ReturnType<typeof vi.fn> } {
  return {
    ownByBarcode: async () => [],
    cachedByBarcode: async () => [],
    fetchByBarcode: vi.fn(async () => { throw new ExternalFoodError("OPEN_FOOD_FACTS", "not_found", "No product"); }),
    isTrusted: (f) => f.source === "CUSTOM" || f.origin === "world.openfoodfacts.org",
    now: () => NOW,
    ...over,
  } as ResolverDeps & { fetchByBarcode: ReturnType<typeof vi.fn> };
}

describe("V2.6.1 unified resolver: barcodes", () => {
  it("scenario 8: an invalid check digit is refused before any lookup or provider call", async () => {
    const d = deps();
    const r = await resolveBarcode("u1", "4006381333932", d);
    expect(r).toMatchObject({ status: "invalid", reason: "check_digit" });
    expect(d.fetchByBarcode).not.toHaveBeenCalled();
  });
  it("a person's own code with no check digit still finds their own food, and nothing else", async () => {
    const mine = food({ source: "CUSTOM", sourceId: "c1", userId: "u1", barcode: "123456", origin: null });
    const d = deps({ ownByBarcode: async (_u, codes) => (codes.includes("123456") ? [mine] : []) });
    const r = await resolveBarcode("u1", "123456", d);
    expect(r).toMatchObject({ status: "found", conflict: false, chosen: { id: mine.id } });
    expect(d.fetchByBarcode).not.toHaveBeenCalled();
  });
  it("a trusted, fresh cached record is used with no provider call (the local catalog first)", async () => {
    const cached = food();
    const d = deps({ cachedByBarcode: async () => [cached] });
    const r = await resolveBarcode("u1", "4006381333931", d);
    expect(r).toMatchObject({ status: "found", conflict: false, chosen: { id: cached.id } });
    if (r.status === "found") expect(r.candidates[0]).toMatchObject({ loggable: true, provenance: { trust: "provider" }, freshness: { stale: false, ageDays: 1 } });
    expect(d.fetchByBarcode).not.toHaveBeenCalled();
  });
  it("scenario 9: the person's own food and the provider's disagree, so both are offered and nothing is chosen", async () => {
    const mine = food({ source: "CUSTOM", sourceId: "c1", userId: "u1", name: "My muesli", kcal: 380, origin: null });
    const theirs = food({ kcal: 410 });
    const r = await resolveBarcode("u1", "4006381333931", deps({ ownByBarcode: async () => [mine], cachedByBarcode: async () => [theirs] }));
    expect(r).toMatchObject({ status: "found", conflict: true, chosen: null });
    if (r.status === "found") expect(r.candidates.map((c) => c.source).sort()).toEqual(["CUSTOM", "OPEN_FOOD_FACTS"]);
  });
  it("one product cached under its UPC and EAN forms with the same data isn't a conflict", async () => {
    const a = food({ sourceId: "036000291452", barcode: "036000291452" }), b = food({ sourceId: "0036000291452", barcode: "0036000291452" });
    const r = await resolveBarcode("u1", "036000291452", deps({ cachedByBarcode: async () => [a, b] }));
    expect(r).toMatchObject({ status: "found", conflict: false });
  });
  it("scenarios 10 and 11: the provider is down and the copy is stale: offered marked stale, not chosen", async () => {
    const stale = food({ fetchedAt: new Date(NOW.getTime() - 45 * DAY) });
    const d = deps({ cachedByBarcode: async () => [stale], fetchByBarcode: vi.fn(async () => { throw new ExternalFoodError("OPEN_FOOD_FACTS", "unavailable", "down"); }) });
    const r = await resolveBarcode("u1", "4006381333931", d);
    expect(d.fetchByBarcode).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ status: "found", chosen: null, providerError: { kind: "unavailable" } });
    if (r.status === "found") expect(r.candidates[0].freshness).toMatchObject({ stale: true, ageDays: 45 });
  });
  it("scenario 11: a cached copy of untrusted origin is never substituted, even when the provider is down", async () => {
    const stub = food({ origin: "127.0.0.1:4010" });
    const r = await resolveBarcode("u1", "4006381333931", deps({ cachedByBarcode: async () => [stub], fetchByBarcode: vi.fn(async () => { throw new ExternalFoodError("OPEN_FOOD_FACTS", "unavailable", "down"); }) }));
    expect(r).toMatchObject({ status: "not_found", providerError: { kind: "unavailable" } });
  });
  it("a stale trusted copy is refreshed from the provider when it answers, and the fresh record is offered", async () => {
    const stale = food({ fetchedAt: new Date(NOW.getTime() - 45 * DAY) });
    const fresh = food({ fetchedAt: NOW, kcal: 105 });
    const r = await resolveBarcode("u1", "4006381333931", deps({ cachedByBarcode: async () => [stale], fetchByBarcode: vi.fn(async () => fresh) }));
    expect(r).toMatchObject({ status: "found", chosen: { id: fresh.id }, conflict: false });
  });
  it("CR-0014: the existing lookup's HTTP errors are read as they are: an unknown code isn't an outage", async () => {
    const { HttpError } = await import("../api");
    const unknown = new HttpError(404, "Product not found", { source: "OPEN_FOOD_FACTS", kind: "not_found" });
    const r = await resolveBarcode("u1", "4006381333931", deps({ fetchByBarcode: vi.fn(async () => { throw unknown; }) }));
    expect(r).toMatchObject({ status: "not_found", providerError: { kind: "not_found" }, failure: unknown });
    const limited = new HttpError(429, "Too many lookups", { source: "OPEN_FOOD_FACTS", kind: "user_rate_limited", retryAfterSec: 30 }, { "Retry-After": "30" });
    const l = await resolveBarcode("u1", "4006381333931", deps({ fetchByBarcode: vi.fn(async () => { throw limited; }) }));
    expect(l).toMatchObject({ status: "not_found", providerError: { kind: "user_rate_limited" }, failure: limited });
  });
});

describe("V2.6.1 unified resolver: readings and photo suggestions are untrusted", () => {
  it("scenario 13: an incomplete reading becomes a candidate with only the agreed values, no name, never loggable", () => {
    const e = parseLabelText("Nutrition Facts\nServing size 1 bar (40g)\nCalories 190\nTotal Fat 69\nProtein 4g\nTotal Carbohydrate 26g");
    const c = resolveLabel(e, "local:tesseract")!;
    expect(c).toMatchObject({ source: "LABEL_READING", loggable: false, identity: { name: null }, provenance: { trust: "untrusted_suggestion" } });
    expect(c.profile!.nutrients).toEqual({ kcal: 190, protein: 4, carbs: 26, fat: null, fiber: null });
    expect(c.missing).toEqual(expect.arrayContaining(["name", "fat", "fiber"]));
    expect(JSON.stringify(c)).not.toContain("69"); // the misread text never reaches a field
    expect(resolveLabel(parseLabelText("REAL FOOD YOU FEEL GOOD ABOUT EATING"), "local")).toBeNull();
  });
  it("scenario 14: a meal suggestion (even a wrong one) is names only: no nutrition, no food, never loggable", () => {
    const cands = resolveMeal({ containsFood: true, items: [{ name: "ramen", category: "mixed_dish", certainty: "possible", observation: "A noodle soup", possibleIngredients: [], preparation: null, alternatives: ["pho"] }] }, "local:clip");
    expect(cands.map((c) => c.identity.name)).toEqual(["ramen", "pho"]);
    for (const c of cands) expect(c).toMatchObject({ profile: null, loggable: false, identity: { foodId: null }, provenance: { trust: "untrusted_suggestion" } });
  });
});

describe("V2.6.1 conflicts: rounding isn't a disagreement, and the person's own food comes first", () => {
  it("the person's own food that differs only by rounding is chosen, with no choice step", async () => {
    const mine = food({ source: "CUSTOM", sourceId: "c2", userId: "u1", name: "My muesli (from the label)", kcal: 100.4, origin: null });
    const theirs = food({ kcal: 100 });
    const r = await resolveBarcode("u1", "4006381333931", deps({ ownByBarcode: async () => [mine], cachedByBarcode: async () => [theirs] }));
    expect(r).toMatchObject({ status: "found", conflict: false, chosen: { id: mine.id } });
    if (r.status === "found") expect(r.candidates[0].source).toBe("CUSTOM");
  });
  it("a value one gives and the other doesn't is a disagreement", () => {
    const base = { basisUnit: "G" as const, per100: { kcal: 100, protein: 10, carbs: 60, fat: 5, fiber: null } };
    expect(sameData(base, { ...base, per100: { ...base.per100, fiber: 3 } })).toBe(false);
    expect(sameData(base, { ...base, per100: { ...base.per100, kcal: 104 } })).toBe(true);
    expect(sameData(base, { ...base, per100: { ...base.per100, kcal: 107 } })).toBe(false);
    expect(sameData(base, { ...base, basisUnit: "ML" })).toBe(false);
  });
});
