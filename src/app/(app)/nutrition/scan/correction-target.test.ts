// CR-0023 (F4): which record the label page may start a correction of. No database: the one query is answered here
// from memory, with the row for the owner's product shaped as PostgreSQL holds it (the values recorded in
// docs/qa-evidence/CR-0023/before/food-barcode-response.json). The real query runs in the browser suites.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { REALGOOD_RECORD } from "@/lib/food/cr23-fixtures";
import { loadCorrectionTarget } from "./correction-target";

const db = vi.hoisted(() => ({ prisma: { food: { findUnique: vi.fn() } } }));
vi.mock("@/lib/server/db", () => ({ prisma: db.prisma }));

const d = (v: number | null) => (v === null ? null : new Prisma.Decimal(v));
/** The Open Food Facts row for the owner's product, as the provider's own endpoint produced it. */
const row = (over: Record<string, unknown> = {}) => ({
  id: REALGOOD_RECORD.id, source: "OPEN_FOOD_FACTS", sourceId: "0850036168058", userId: null, name: REALGOOD_RECORD.name, brand: REALGOOD_RECORD.brand, barcode: "0850036168058",
  dataType: "Packaged", basisUnit: "G", kcalPer100: d(160.714), proteinPer100: d(20.283), carbsPer100: d(4.409), fatPer100: d(6.173), fiberPer100: d(0.882),
  fetchedAt: new Date("2026-11-11T16:18:49.650Z"), origin: "world.openfoodfacts.org", createdAt: new Date("2026-11-11T16:18:49.650Z"), updatedAt: new Date("2026-11-11T16:18:49.650Z"),
  servings: [
    { id: "s1", foodId: REALGOOD_RECORD.id, label: "1 serving · 1 portion (113.398 g)", amount: d(113.398), isDefault: true, position: 0 },
    { id: "s2", foodId: REALGOOD_RECORD.id, label: "100 g", amount: d(100), isDefault: false, position: 1 },
  ],
  ...over,
});
const KEY = "OPEN_FOOD_FACTS:0850036168058";

beforeEach(() => {
  // The providers as production configures them: no stand-in endpoint.
  vi.stubEnv("OFF_BASE_URL", undefined);
  vi.stubEnv("FDC_BASE_URL", undefined);
  db.prisma.food.findUnique.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("CR-0023 F4: the record a label photo may correct, loaded under the save's own trust rule", () => {
  it("finds a packaged provider record by its source and source id, and reads it without changing anything", async () => {
    db.prisma.food.findUnique.mockResolvedValue(row());
    const food = await loadCorrectionTarget(KEY);
    expect(db.prisma.food.findUnique).toHaveBeenCalledTimes(1);
    expect(db.prisma.food.findUnique).toHaveBeenCalledWith({ where: { source_sourceId: { source: "OPEN_FOOD_FACTS", sourceId: "0850036168058" } }, include: { servings: true } });
    expect(food).toMatchObject({ source: "OPEN_FOOD_FACTS", sourceId: "0850036168058", name: "Lightly Breaded Chicken Breast Strips", brand: "Realgood Foods Co.", barcode: "0850036168058", isCustom: false });
    expect(food?.per100).toEqual(REALGOOD_RECORD.per100);
    expect(food?.servings.map((s) => [s.label, s.amount])).toEqual([["1 serving · 1 portion (113.398 g)", 113.398], ["100 g", 100]]);
    expect(Object.keys(db.prisma.food)).toEqual(["findUnique"]); // the only thing this can do to a food is read one
  });

  it.each(["", "0850036168058", "OPEN_FOOD_FACTS:", "OPEN_FOOD_FACTS:abc", "CUSTOM:1", "off:0850036168058", "USDA:1 OR 1=1", "<script>alert(1)</script>", null, undefined, 5, [KEY], { correct: KEY }])("an address that isn't exactly <SOURCE>:<digits> (%j) is nothing, and the database isn't asked", async (raw) => {
    expect(await loadCorrectionTarget(raw)).toBeNull();
    expect(db.prisma.food.findUnique).not.toHaveBeenCalled();
  });

  it("a record that isn't there is nothing", async () => {
    db.prisma.food.findUnique.mockResolvedValue(null);
    expect(await loadCorrectionTarget(KEY)).toBeNull();
  });

  it("a row that belongs to a person is never a provider's record", async () => {
    db.prisma.food.findUnique.mockResolvedValue(row({ userId: "someone" }));
    expect(await loadCorrectionTarget(KEY)).toBeNull();
  });

  it("a row the configured provider didn't produce (a test stand-in, another endpoint, or no origin at all) isn't trusted", async () => {
    for (const origin of ["127.0.0.1:4010", "example.com", null]) {
      db.prisma.food.findUnique.mockResolvedValue(row({ origin }));
      expect(await loadCorrectionTarget(KEY)).toBeNull();
    }
    // The same row is trusted where that endpoint is the one configured, as the save decides it.
    vi.stubEnv("OFF_BASE_URL", "http://127.0.0.1:4010/off");
    db.prisma.food.findUnique.mockResolvedValue(row({ origin: "127.0.0.1:4010" }));
    expect(await loadCorrectionTarget(KEY)).not.toBeNull();
  });

  it("a generic USDA food has no package to photograph; a branded one has (F-c6)", async () => {
    const usda = (dataType: string | null) => row({ source: "USDA", sourceId: "171705", barcode: null, dataType, origin: "api.nal.usda.gov" });
    for (const dataType of ["Foundation", "SR Legacy", "Survey (FNDDS)", null]) {
      db.prisma.food.findUnique.mockResolvedValue(usda(dataType));
      expect(await loadCorrectionTarget("USDA:171705")).toBeNull();
    }
    db.prisma.food.findUnique.mockResolvedValue(usda("Branded"));
    expect(await loadCorrectionTarget("USDA:171705")).toMatchObject({ source: "USDA", sourceId: "171705", dataType: "Branded" });
    expect(db.prisma.food.findUnique).toHaveBeenLastCalledWith({ where: { source_sourceId: { source: "USDA", sourceId: "171705" } }, include: { servings: true } });
  });
});
