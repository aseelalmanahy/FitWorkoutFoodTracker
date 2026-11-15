// BUG-02: a cached provider food is served only if the provider configured now produced it. The test database holds
// records written by local stand-ins in earlier test runs (origin "localhost:<port>"); with the real providers
// configured, none of them may be offered as a USDA or Open Food Facts record.
import { afterEach, describe, expect, it, vi } from "vitest";
import { isSeededDemoFood, isTrustedFood } from "./service";

vi.mock("@/lib/server/db", () => ({ prisma: {} }));

const saved = { fdc: process.env.FDC_BASE_URL, off: process.env.OFF_BASE_URL };
afterEach(() => {
  for (const [k, v] of [["FDC_BASE_URL", saved.fdc], ["OFF_BASE_URL", saved.off]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe("isTrustedFood", () => {
  it("with the real providers, trusts only their own records", () => {
    delete process.env.FDC_BASE_URL;
    delete process.env.OFF_BASE_URL;
    expect(isTrustedFood({ source: "USDA", origin: "api.nal.usda.gov" })).toBe(true);
    expect(isTrustedFood({ source: "OPEN_FOOD_FACTS", origin: "world.openfoodfacts.org" })).toBe(true);
    for (const origin of ["localhost:61125", "127.0.0.1:4010", null, "api.nal.usda.gov.example.com", "world.openfoodfacts.org"]) {
      expect(isTrustedFood({ source: "USDA", origin }), String(origin)).toBe(false);
    }
    for (const origin of ["localhost:49266", null, "api.nal.usda.gov"]) expect(isTrustedFood({ source: "OPEN_FOOD_FACTS", origin }), String(origin)).toBe(false);
  });

  it("with a local stand-in configured for tests, trusts only that stand-in's records, never the real ones", () => {
    process.env.FDC_BASE_URL = "http://localhost:61125/fdc/v1";
    process.env.OFF_BASE_URL = "http://localhost:61125/off";
    expect(isTrustedFood({ source: "USDA", origin: "localhost:61125" })).toBe(true);
    expect(isTrustedFood({ source: "USDA", origin: "localhost:61018" })).toBe(false);
    expect(isTrustedFood({ source: "USDA", origin: "api.nal.usda.gov" })).toBe(false);
  });

  it("a person's own custom food is theirs, whatever is configured", () => {
    expect(isTrustedFood({ source: "CUSTOM", origin: null })).toBe(true);
  });
});

describe("isSeededDemoFood", () => {
  it("recognizes the demo seed's ids only", () => {
    expect(isSeededDemoFood({ source: "CUSTOM", sourceId: "demo-food-oats" })).toBe(true);
    expect(isSeededDemoFood({ source: "CUSTOM", sourceId: "0b9f5c1e-6a0e-4f43-9a51-1d2d3c4b5a69" })).toBe(false);
    expect(isSeededDemoFood({ source: "CUSTOM", sourceId: "idem_0123456789abcdef0123456789abcdef" })).toBe(false);
    expect(isSeededDemoFood({ source: "USDA", sourceId: "demo-food-oats" })).toBe(false);
  });
});
