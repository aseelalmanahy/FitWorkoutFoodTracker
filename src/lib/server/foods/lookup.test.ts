// CR-0015, database first: what reaches a provider, and what is answered from PostgreSQL or memory instead.
// Mocked fetch and Prisma only: no network, no database.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { _resetGuard } from "./guard";
import { SingleFlight } from "./http";
import { _resetOffCache } from "./openfoodfacts";
import { _resetUsdaCache, searchUsda } from "./usda";
import { _resetFoodLookups, lookupExternalFood, NOT_FOUND_TTL_MS, searchFoods } from "./service";
import { ExternalFoodError } from "./types";

const db = vi.hoisted(() => {
  let stored: Record<string, unknown> | null = null;
  const tx = {
    food: { upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => (stored = { ...create, id: `food-${String(create.sourceId)}`, userId: null })), findUniqueOrThrow: vi.fn(async () => ({ ...stored, servings: [] })) },
    foodServing: { findMany: vi.fn(async () => []), create: vi.fn(async () => ({})), update: vi.fn(), deleteMany: vi.fn() },
  };
  return { tx, prisma: { food: { findMany: vi.fn(), findUnique: vi.fn() }, $transaction: vi.fn(async (run: (t: typeof tx) => unknown) => run(tx)) } };
});
vi.mock("@/lib/server/db", () => ({ prisma: db.prisma }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const DAY = 24 * 60 * 60 * 1000;
/** A cached Open Food Facts row, as PostgreSQL would return it. */
const row = (sourceId: string, over: Record<string, unknown> = {}) => ({
  id: `row-${sourceId}`, source: "OPEN_FOOD_FACTS", sourceId, userId: null, name: `Product ${sourceId}`, brand: "Acme", barcode: sourceId, dataType: "Packaged",
  basisUnit: "G", kcalPer100: new Prisma.Decimal(100), proteinPer100: new Prisma.Decimal(5), carbsPer100: new Prisma.Decimal(10), fatPer100: new Prisma.Decimal(2),
  fiberPer100: null, origin: "off.test", fetchedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), servings: [], ...over,
});
let fetches: string[];
let product: (code: string) => Response;
beforeEach(() => {
  process.env.FDC_API_KEY = "test-key";
  process.env.FDC_BASE_URL = "https://fdc.test/v1";
  process.env.OFF_BASE_URL = "https://off.test";
  _resetGuard(); _resetOffCache(); _resetUsdaCache(); _resetFoodLookups();
  db.prisma.food.findMany.mockReset().mockResolvedValue([]);
  db.prisma.food.findUnique.mockReset().mockResolvedValue(null);
  fetches = [];
  product = (code) => json({ status: 1, product: { code, product_name: `Product ${code}`, brands: "Acme", nutriments: { "energy-kcal_100g": 100 } } });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url);
    fetches.push(`${u.host}${u.pathname}`);
    await new Promise((r) => setTimeout(r, 5)); // a provider takes a moment, so concurrent lookups overlap
    const m = u.pathname.match(/\/api\/v2\/product\/(\d+)\.json$/);
    if (m) return product(m[1]);
    if (u.host === "fdc.test") return json({ totalHits: 1, currentPage: 1, foods: [{ fdcId: 1, description: "Milk, whole", dataType: "SR Legacy", foodNutrients: [] }] });
    return json({ hits: [], count: 0, page: 1, page_size: 40, page_count: 0, took: 1, timed_out: false, is_count_exact: true, debug: { query: {} } });
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("CR-0015: provider records, database first", () => {
  it("a trusted, fresh saved record is answered from PostgreSQL: no provider request", async () => {
    db.prisma.food.findUnique.mockResolvedValue(row("3017620422003"));
    const f = await lookupExternalFood("OPEN_FOOD_FACTS", "3017620422003", "u1");
    expect(f.id).toBe("row-3017620422003");
    expect(fetches).toEqual([]);
  });
  it("a UPC-A finds the record saved under its 13-digit form (as Open Food Facts keys it): no provider request", async () => {
    db.prisma.food.findMany.mockResolvedValue([row("0036000291452")]);
    const f = await lookupExternalFood("OPEN_FOOD_FACTS", "036000291452", "u1");
    expect(f.sourceId).toBe("0036000291452");
    expect(fetches).toEqual([]);
    expect(db.prisma.food.findMany.mock.calls[0][0].where.sourceId.in).toEqual(expect.arrayContaining(["0036000291452", "00036000291452"]));
  });
  it("two different saved records for forms of one code: neither is chosen; the provider is asked for the exact code", async () => {
    db.prisma.food.findMany.mockResolvedValue([row("0036000291452"), row("00036000291452", { name: "Other" })]);
    await lookupExternalFood("OPEN_FOOD_FACTS", "036000291452", "u1");
    expect(fetches).toEqual(["off.test/api/v2/product/036000291452.json"]);
  });
  it("a saved record of another origin (a test stand-in, or another endpoint) is never used, even through a GTIN form", async () => {
    db.prisma.food.findMany.mockResolvedValue([row("0036000291452", { origin: "127.0.0.1:4010" })]);
    await lookupExternalFood("OPEN_FOOD_FACTS", "036000291452", "u1");
    expect(fetches).toHaveLength(1);
  });
  it("six people asking at once for one uncached record make one provider request, and all get the same record", async () => {
    const got = await Promise.all(["u1", "u2", "u3", "u1", "u2", "u3"].map((u) => lookupExternalFood("OPEN_FOOD_FACTS", "7712345678903", u)));
    expect(fetches).toEqual(["off.test/api/v2/product/7712345678903.json"]);
    expect(new Set(got.map((f) => f.id)).size).toBe(1);
  });
  it("a request that arrives just after another stored the record reads it, and doesn't ask again", async () => {
    await lookupExternalFood("OPEN_FOOD_FACTS", "7712345678903", "u1");
    db.prisma.food.findUnique.mockResolvedValue(row("7712345678903"));
    await lookupExternalFood("OPEN_FOOD_FACTS", "7712345678903", "u2");
    expect(fetches).toHaveLength(1);
  });
  it("a stale saved record is refreshed from the provider when it answers", async () => {
    db.prisma.food.findUnique.mockResolvedValue(row("3017620422003", { fetchedAt: new Date(Date.now() - 40 * DAY) }));
    await lookupExternalFood("OPEN_FOOD_FACTS", "3017620422003", "u1");
    expect(fetches).toEqual(["off.test/api/v2/product/3017620422003.json"]);
  });
});

describe("CR-0015: unknown barcodes, remembered briefly", () => {
  const unknown = (code: string, u = "u1") => lookupExternalFood("OPEN_FOOD_FACTS", code, u).then(() => "found", (e: ExternalFoodError) => e.kind);
  it("asked once; the same unknown code again, by anyone, within the time isn't asked again", async () => {
    product = () => json({ status: 0, status_verbose: "product not found" });
    expect([await unknown("9912345678906"), await unknown("9912345678906"), await unknown("9912345678906", "u2")]).toEqual(["not_found", "not_found", "not_found"]);
    expect(fetches).toHaveLength(1);
  });
  it("after the time, it's asked again (a product added to Open Food Facts is found)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    product = () => json({ status: 0 });
    await unknown("9912345678906");
    vi.setSystemTime(Date.now() + NOT_FOUND_TTL_MS + 1000);
    product = (code) => json({ status: 1, product: { code, product_name: "Now listed", nutriments: { "energy-kcal_100g": 50 } } });
    expect(await unknown("9912345678906")).toBe("found");
    expect(fetches).toHaveLength(2);
  });
  it("only a 'not found' is remembered: an outage isn't, so the next lookup asks again", async () => {
    product = () => json({ error: "down" }, 503);
    expect(await unknown("9912345678906")).toBe("http");
    product = (code) => json({ status: 1, product: { code, product_name: "Back", nutriments: { "energy-kcal_100g": 50 } } });
    expect(await unknown("9912345678906")).toBe("found");
  });
  it("a UPC-A and its EAN-13 form share the memory: one unknown product, one request", async () => {
    product = () => json({ status: 0 });
    await unknown("036000291452");
    await unknown("0036000291452");
    expect(fetches).toHaveLength(1);
  });
});

describe("CR-0015: a shared request never hands one person another's rate limit", () => {
  it("someone who joined a request refused by its starter's own budget makes their own attempt", async () => {
    const flight = new SingleFlight<string>();
    let release!: () => void;
    const leader = flight.run("k", () => new Promise<string>((_, reject) => { release = () => reject(new ExternalFoodError("OPEN_FOOD_FACTS", "user_rate_limited", "slow down")); }), (e) => e instanceof ExternalFoodError && e.kind === "user_rate_limited");
    const follower = flight.run("k", async () => "own answer", (e) => e instanceof ExternalFoodError && e.kind === "user_rate_limited");
    release();
    await expect(leader).rejects.toMatchObject({ kind: "user_rate_limited" });
    await expect(follower).resolves.toBe("own answer");
  });
  it("a provider failure is still shared (it isn't anyone's own)", async () => {
    const flight = new SingleFlight<string>();
    const own = (e: unknown) => e instanceof ExternalFoodError && e.kind === "user_rate_limited";
    let release!: () => void;
    const leader = flight.run("k", () => new Promise<string>((_, reject) => { release = () => reject(new ExternalFoodError("OPEN_FOOD_FACTS", "timeout", "slow")); }), own);
    const second = vi.fn(async () => "should not run");
    const follower = flight.run("k", second, own);
    release();
    await expect(leader).rejects.toMatchObject({ kind: "timeout" });
    await expect(follower).rejects.toMatchObject({ kind: "timeout" });
    expect(second).not.toHaveBeenCalled();
  });
});

describe("CR-0015: manual search", () => {
  it("a barcode typed in the search box is answered from a fresh saved record: no provider request", async () => {
    db.prisma.food.findMany.mockImplementation(async (args: { where: { source?: string } }) => (args.where.source === "OPEN_FOOD_FACTS" ? [row("0036000291452")] : []));
    const r = await searchFoods("u1", "036000291452", ["CUSTOM", "OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS.map((i) => [i.sourceId, i.foodId])).toEqual([["0036000291452", "row-0036000291452"]]);
    expect(fetches).toEqual([]);
  });
  it("when a provider can't be searched, saved records matching every word are offered, and said to be only that", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw Object.assign(new TypeError("fetch failed"), { name: "TypeError" }); }));
    const saved = row("3017620422003", { name: "Nutella hazelnut spread", brand: "Ferrero", fetchedAt: new Date(Date.now() - 40 * DAY) });
    db.prisma.food.findMany.mockImplementation(async (args: { where: { source?: string; origin?: string } }) => (args.where.source === "OPEN_FOOD_FACTS" && args.where.origin === "off.test" ? [saved] : []));
    const r = await searchFoods("u1", "nutella spread", ["CUSTOM", "OPEN_FOOD_FACTS"]);
    expect(r.errors.map((e) => e.source)).toEqual(["OPEN_FOOD_FACTS"]);
    expect(r.localFallback).toEqual(["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS).toMatchObject([{ name: "Nutella hazelnut spread", foodId: "row-3017620422003", stale: true }]);
    const where = db.prisma.food.findMany.mock.calls.find((c) => c[0].where.origin)![0].where;
    expect(where).toMatchObject({ userId: null, source: "OPEN_FOOD_FACTS", origin: "off.test" });
  });
  it("when the provider answers and nothing saved matches, its results are shown as they are", async () => {
    const r = await searchFoods("u1", "milk", ["USDA"]);
    expect(r.localFallback).toEqual([]);
    expect(r.results.USDA.map((i) => i.name)).toEqual(["Milk, whole"]);
  });
});

describe("owner 2026-11-16: a product scanned once is found by typing its name", () => {
  /** Saved records for the saved-products lookup (it filters by origin), as PostgreSQL would answer it. */
  const savedRows = (rows: ReturnType<typeof row>[]) => db.prisma.food.findMany.mockImplementation(async (args: { where: { source?: string; origin?: string } }) =>
    (args.where.source === "OPEN_FOOD_FACTS" && args.where.origin === "off.test" ? rows : []));
  it("Open Food Facts' text search doesn't return it, but the saved record is shown, with no extra provider request", async () => {
    savedRows([row("0012345678905", { name: "Shaved steak", brand: null })]);
    const r = await searchFoods("u1", "shaved steak", ["CUSTOM", "OPEN_FOOD_FACTS"]);
    expect(r.errors).toEqual([]);
    expect(r.localFallback).toEqual([]);
    expect(r.results.OPEN_FOOD_FACTS).toMatchObject([{ sourceId: "0012345678905", name: "Shaved steak", foodId: "row-0012345678905" }]);
    expect(fetches).toEqual(["off.test/search"]);
  });
  it("a brand typed first that the record doesn't list doesn't hide it: most of the words are enough", async () => {
    savedRows([row("0012345678905", { name: "Shaved steak", brand: null }), row("0049705310182", { name: "Rotelle", brand: "Market Basket" })]);
    const r = await searchFoods("u1", "market basket shaved steak", ["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS.map((i) => i.name)).toEqual(["Shaved steak", "Rotelle"]);
  });
  it("one or two words must all match: \"greek yogurt\" doesn't bring back every yogurt", async () => {
    savedRows([row("0001", { name: "Strawberry yogurt", brand: "Acme" }), row("0002", { name: "Greek Yogurt", brand: "Chobani" })]);
    const r = await searchFoods("u1", "greek yogurt", ["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS.map((i) => i.name)).toEqual(["Greek Yogurt"]);
  });
  it("a saved record past the cache age is offered without the stale mark: opening it refreshes it first", async () => {
    savedRows([row("0012345678905", { name: "Shaved steak", brand: null, fetchedAt: new Date(Date.now() - 40 * DAY) })]);
    const r = await searchFoods("u1", "shaved steak", ["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS[0]).not.toHaveProperty("stale");
  });
  it("only records from the endpoint configured now are looked up", async () => {
    await searchFoods("u1", "shaved steak", ["OPEN_FOOD_FACTS"]);
    const where = db.prisma.food.findMany.mock.calls.find((c) => c[0].where.origin)![0].where;
    expect(where).toMatchObject({ userId: null, source: "OPEN_FOOD_FACTS", origin: "off.test" });
  });
  it("a saved record the provider also returned is shown once, and comes before equal matches", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ hits: [
      { code: "0000000000001", product_name: "Shaved steak", brands: ["Trader Joe's"], nutriments: { "energy-kcal_100g": 150 } },
      { code: "0012345678905", product_name: "Shaved steak", brands: ["Store"], nutriments: { "energy-kcal_100g": 160 } },
    ], count: 2, page: 1, page_size: 40, page_count: 1, took: 1, timed_out: false, is_count_exact: true, debug: { query: {} } })));
    savedRows([row("0012345678905", { name: "Shaved steak", brand: "Store", kcalPer100: new Prisma.Decimal(160) })]);
    const r = await searchFoods("u1", "shaved steak", ["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS.map((i) => i.sourceId)).toEqual(["0012345678905", "0000000000001"]);
  });
  it("a saved packaged product with every typed word goes first, above records named exactly as typed", async () => {
    const hit = (code: string) => ({ code, product_name: "Diet Coke", brands: ["Coca-Cola"], nutriments: { "energy-kcal_100g": 0.4, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 } });
    vi.stubGlobal("fetch", vi.fn(async () => json({ hits: ["0000000000001", "0000000000002", "0000000000003"].map(hit), count: 3, page: 1, page_size: 40, page_count: 1, took: 1, timed_out: false, is_count_exact: true, debug: { query: {} } })));
    savedRows([row("0049000028911", { name: "Diet Coke Soft Drink", brand: "Coca-Cola" })]);
    const r = await searchFoods("u1", "diet coke", ["OPEN_FOOD_FACTS"]);
    expect(r.results.OPEN_FOOD_FACTS[0].sourceId).toBe("0049000028911");
  });
  it("when the saved-products lookup fails, the provider's answer is still shown", async () => {
    db.prisma.food.findMany.mockImplementation(async (args: { where: { origin?: string } }) => { if (args.where.origin) throw new Error("db down"); return []; });
    const r = await searchFoods("u1", "milk", ["USDA"]);
    expect(r.results.USDA.map((i) => i.name)).toEqual(["Milk, whole"]);
  });
});

describe("CR-0015: manual search, continued", () => {
  it("a cached search expires after its time (USDA: 6 hours), and is then asked again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await searchUsda("milk", "u1", 50);
    await searchUsda("milk", "u1", 50);
    expect(fetches).toHaveLength(1);
    vi.setSystemTime(Date.now() + 6 * 60 * 60 * 1000 + 1000);
    await searchUsda("milk", "u1", 50);
    expect(fetches).toHaveLength(2);
  });
});
