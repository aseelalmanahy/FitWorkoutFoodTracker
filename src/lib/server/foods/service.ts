import "server-only";
import { Prisma, type Food, type FoodServing, type FoodSource } from "@prisma/client";
import { prisma } from "../db";
import { HttpError } from "../api";
import { logServerError } from "../safe-log";
import { MAX_SERVING_AMOUNT, NUTRIENT_KEYS, sanitizePer100, type Nutrients } from "@/lib/nutrition";
import { getUsdaFood, searchUsda, usdaOrigin } from "./usda";
import { getOffProduct, offOrigin, searchOff } from "./openfoodfacts";
import { rankFoods, singular } from "./rank";
import { checkGtin, compressToUpcE, gtinForms } from "@/lib/food/gtin";
import { isOwnRateLimit, SingleFlight, TtlCache } from "./http";

/**
 * Candidates asked of each provider in one request, then ordered by relevance (FOOD-02) and trimmed to what's shown.
 * A larger pool costs no extra request, and lets the plain food surface when the provider ranks it lower.
 */
export const SEARCH_CANDIDATES = { USDA: 50, OPEN_FOOD_FACTS: 40 } as const;
export const SEARCH_SHOWN = 25;
import { ExternalFoodError, hasAnyNutrient, type ExternalSource, type NormalizedFood } from "./types";
import { revisionOf } from "./revision";

/** Cached external foods are refreshed from the source after this age. */
export const FOOD_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const dec = (v: number | null | undefined) => (v == null ? null : new Prisma.Decimal(v));
export const toNum = (v: Prisma.Decimal | null | undefined) => (v == null ? null : Number(v));

export interface FoodDto {
  id: string;
  source: FoodSource;
  sourceId: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  dataType: string | null;
  basisUnit: "G" | "ML";
  per100: Nutrients;
  servings: { id: string; label: string; amount: number; isDefault: boolean }[];
  isCustom: boolean;
  complete: boolean;
  /** V2.6.1: the revision of the data shown (src/lib/server/foods/revision.ts); a save can be bound to it. */
  revision: string;
  /** CR-0014: when the provider's record was last fetched (null for the person's own foods, or never recorded). */
  fetchedAt: string | null;
  /**
   * CR-0014: a provider record older than the cache's maximum age, kept only because its provider couldn't be reached
   * to refresh it. Shown with a warning, never silently. Always false for the person's own foods.
   */
  stale: boolean;
  /** CR-0018: the provider host that produced this record (null for the person's own foods). */
  origin?: string | null;
}

type FoodWithServings = Food & { servings: FoodServing[] };

const origins: Record<ExternalSource, () => string> = { USDA: usdaOrigin, OPEN_FOOD_FACTS: offOrigin };

/**
 * A cached external food is trusted only if it was produced by the provider
 * endpoint configured right now. This keeps records written by a test stub
 * (or a different endpoint) from being served as live provider data.
 * Custom foods are always trusted. Legacy rows without an origin are not.
 */
export function isTrustedFood(f: Pick<Food, "source" | "origin">): boolean {
  return f.source === "CUSTOM" || f.origin === origins[f.source as ExternalSource]();
}

export function per100Of(f: Pick<Food, "kcalPer100" | "proteinPer100" | "carbsPer100" | "fatPer100" | "fiberPer100">): Nutrients {
  return { kcal: toNum(f.kcalPer100), protein: toNum(f.proteinPer100), carbs: toNum(f.carbsPer100), fat: toNum(f.fatPer100), fiber: toNum(f.fiberPer100) };
}

const isComplete = (n: Nutrients) => n.kcal != null && n.protein != null && n.carbs != null && n.fat != null;

export function foodToDto(f: FoodWithServings): FoodDto {
  const per100 = per100Of(f);
  const servings = [...f.servings].sort((a, b) => a.position - b.position).map((s) => ({ id: s.id, label: s.label, amount: Number(s.amount), isDefault: s.isDefault }));
  return {
    id: f.id,
    source: f.source,
    sourceId: f.sourceId,
    name: f.name,
    brand: f.brand,
    barcode: f.barcode,
    dataType: f.dataType,
    basisUnit: f.basisUnit,
    per100,
    servings,
    isCustom: f.source === "CUSTOM",
    complete: isComplete(per100),
    revision: revisionOf({ source: f.source, sourceId: f.sourceId, name: f.name, brand: f.brand, basisUnit: f.basisUnit, per100, servings, ...(f.source === "CUSTOM" ? { own: { barcode: f.barcode, dataType: f.dataType } } : {}) }),
    fetchedAt: f.source === "CUSTOM" ? null : f.fetchedAt?.toISOString() ?? null,
    stale: f.source !== "CUSTOM" && (!f.fetchedAt || Date.now() - f.fetchedAt.getTime() >= FOOD_CACHE_MAX_AGE_MS),
    origin: f.source === "CUSTOM" ? null : f.origin,
  };
}

const per100Data = (n: Nutrients) => ({
  kcalPer100: dec(n.kcal), proteinPer100: dec(n.protein), carbsPer100: dec(n.carbs), fatPer100: dec(n.fat), fiberPer100: dec(n.fiber),
});

/**
 * Insert or refresh an external food in the shared cache (deduplicated on source + sourceId).
 *
 * Concurrency: the Food upsert compiles to a native INSERT … ON CONFLICT DO UPDATE,
 * which is atomic and row-locks the food until commit, so concurrent refreshes of
 * the same food are serialized and the serving sync below never interleaves.
 *
 * Servings are synced in place, keyed by label, so IDs of unchanged servings
 * stay stable. A client holding a serving id across a refresh can still log
 * with it. Servings no longer offered by the provider are removed. Entries are
 * unaffected because they snapshot serving label and amount.
 */
export async function upsertExternalFood(n: NormalizedFood): Promise<FoodWithServings> {
  // Defense in depth: normalizers already sanitize, but nothing implausible or
  // out of DECIMAL range may reach the database through any path.
  const per100 = sanitizePer100(n.per100, n.basisUnit).per100;
  const data = {
    name: n.name.slice(0, 300), brand: n.brand?.slice(0, 200) ?? null, barcode: n.barcode, dataType: n.dataType, basisUnit: n.basisUnit,
    ...per100Data(per100), fetchedAt: new Date(), origin: origins[n.source](),
  };
  const seen = new Set<string>();
  const incoming = n.servings
    .map((s) => ({ label: s.label.slice(0, 120), amount: s.amount }))
    .filter((s) => s.amount > 0 && s.amount <= MAX_SERVING_AMOUNT && !seen.has(s.label) && seen.add(s.label));

  return prisma.$transaction(async (tx) => {
    const food = await tx.food.upsert({
      where: { source_sourceId: { source: n.source, sourceId: n.sourceId } },
      create: { source: n.source, sourceId: n.sourceId, ...data },
      update: data,
    });
    const existing = await tx.foodServing.findMany({ where: { foodId: food.id } });
    const byLabel = new Map(existing.map((s) => [s.label, s]));
    const keep = new Set<string>();
    for (const [i, s] of incoming.entries()) {
      const want = { amount: new Prisma.Decimal(s.amount), isDefault: i === 0, position: i };
      const cur = byLabel.get(s.label);
      if (cur) {
        keep.add(cur.id);
        if (!cur.amount.equals(want.amount) || cur.isDefault !== want.isDefault || cur.position !== want.position) {
          await tx.foodServing.update({ where: { id: cur.id }, data: want });
        }
      } else {
        await tx.foodServing.create({ data: { foodId: food.id, label: s.label, ...want } });
      }
    }
    const removed = existing.filter((s) => !keep.has(s.id)).map((s) => s.id);
    if (removed.length) await tx.foodServing.deleteMany({ where: { id: { in: removed } } });
    return tx.food.findUniqueOrThrow({ where: { id: food.id }, include: { servings: true } });
  });
}

/**
 * Client-safe view of a provider error. Configuration problems are reported
 * as a generic "unavailable" (the detail is logged server-side), and a
 * provider-side 429 is "unavailable" too, since it affects everyone. Only the
 * caller's own budget is reported as `user_rate_limited`.
 */
export function publicError(e: ExternalFoodError): { kind: string; message: string; retryAfterSec?: number } {
  const kind = e.kind === "not_configured" || e.kind === "rate_limited" ? "unavailable" : e.kind;
  const retryAfterSec = e.retryAfterMs ? Math.ceil(e.retryAfterMs / 1000) : undefined;
  return { kind, message: e.message, ...(retryAfterSec ? { retryAfterSec } : {}) };
}

export function toHttpError(e: unknown): unknown {
  if (!(e instanceof ExternalFoodError)) return e;
  const p = publicError(e);
  const status = e.kind === "not_found" ? 404 : e.kind === "user_rate_limited" ? 429
    : e.kind === "not_configured" || e.kind === "rate_limited" || e.kind === "unavailable" ? 503 : e.kind === "timeout" ? 504 : 502;
  return new HttpError(status, p.message, { source: e.source, kind: p.kind, ...(p.retryAfterSec ? { retryAfterSec: p.retryAfterSec } : {}) },
    p.retryAfterSec ? { "Retry-After": String(p.retryAfterSec) } : undefined);
}

const fetchers: Record<ExternalSource, (id: string, userId?: string) => Promise<NormalizedFood>> = { USDA: getUsdaFood, OPEN_FOOD_FACTS: getOffProduct };

/**
 * CR-0015: a barcode Open Food Facts doesn't have is remembered for a short while, so the same unknown code scanned
 * again, by anyone, isn't asked again at once. Short, so a product added to Open Food Facts is found soon after.
 * In memory, per server process: a restart forgets it, and the first lookup after that asks the provider again.
 */
export const NOT_FOUND_TTL_MS = 15 * 60 * 1000;
const notFound = new TtlCache<true>(NOT_FOUND_TTL_MS, 2000);
/** One provider request per record at a time, shared by everyone asking for it then (FOOD-01, extended in CR-0015). */
const lookups = new SingleFlight<FoodWithServings>();
/** Test hook. */
export const _resetFoodLookups = () => notFound.clear();

const isFresh = (f: FoodWithServings) => isTrustedFood(f) && !!f.fetchedAt && Date.now() - f.fetchedAt.getTime() < FOOD_CACHE_MAX_AGE_MS;

/**
 * The key a provider record is known by: an Open Food Facts code by its canonical GTIN, so its UPC-A, EAN-13 and
 * UPC-E forms are one product; with the endpoint's host, so a test stand-in's answers are never another's.
 */
function lookupKey(source: ExternalSource, sourceId: string): string {
  const gtin = source === "OPEN_FOOD_FACTS" ? checkGtin(sourceId) : null;
  return `${source}|${origins[source]()}|${gtin?.valid ? gtin.gtin14 : sourceId}`;
}

/**
 * The cached row for a provider record: by its exact id, or, for an Open Food Facts code, by another form of the same
 * GTIN (Open Food Facts keys a US product by its 13-digit form; packages print 12 digits, or 8 as UPC-E). Only one
 * trusted row may match: if several did, none is chosen, and the provider is asked for the exact code.
 */
async function cachedRecord(source: ExternalSource, sourceId: string): Promise<FoodWithServings | null> {
  const exact = await prisma.food.findUnique({ where: { source_sourceId: { source, sourceId } }, include: { servings: true } });
  if (exact || source !== "OPEN_FOOD_FACTS") return exact;
  const forms = gtinForms(sourceId).filter((f) => f !== sourceId);
  if (!forms.length) return null;
  const rows = (await prisma.food.findMany({ where: { source, userId: null, sourceId: { in: forms } }, include: { servings: true } })).filter(isTrustedFood);
  return rows.length === 1 ? rows[0] : null;
}

/**
 * CR-0015, database first: a provider record from PostgreSQL when a trusted, fresh copy exists (no provider request);
 * otherwise one request, shared by everyone asking for the same record at that moment, and stored. A stale trusted
 * copy is returned only if the provider can't answer, and it says it's stale (FoodDto.stale); an untrusted copy never
 * is. Errors are the provider's own (ExternalFoodError); `resolveExternalFood` turns them into HTTP answers.
 */
export async function lookupExternalFood(source: ExternalSource, sourceId: string, userId?: string): Promise<FoodWithServings> {
  const existing = await cachedRecord(source, sourceId);
  if (existing && isFresh(existing)) return existing;
  const key = lookupKey(source, sourceId);
  const unknown = () => new ExternalFoodError(source, "not_found", "No product found for this barcode.");
  if (notFound.get(key)) {
    if (existing && isTrustedFood(existing)) return existing;
    throw unknown();
  }
  return lookups.run(key, async () => {
    // A request just ahead of this one may have stored it since this one looked.
    const now = await cachedRecord(source, sourceId);
    if (now && isFresh(now)) return now;
    try {
      return await upsertExternalFood(await fetchers[source](sourceId, userId));
    } catch (e) {
      // Only a code the provider could have been asked about: an id refused before any request (not a barcode) isn't
      // remembered, so junk ids can't crowd real "no product" answers out of the shared cache.
      if (source === "OPEN_FOOD_FACTS" && e instanceof ExternalFoodError && e.kind === "not_found" && /^\d{6,14}$/.test(sourceId)) notFound.set(key, true);
      // A stale copy from the same provider is better than nothing during an outage;
      // a copy of unknown or different origin is never used.
      if (now && isTrustedFood(now)) return now;
      throw e;
    }
  }, isOwnRateLimit);
}

/**
 * Return a cached external food, fetching or refreshing it from the source when
 * needed. If the refresh fails but a cached copy exists, the cached copy is used.
 */
export async function resolveExternalFood(source: ExternalSource, sourceId: string, userId?: string): Promise<FoodWithServings> {
  try {
    return await lookupExternalFood(source, sourceId, userId);
  } catch (e) {
    throw toHttpError(e);
  }
}

export async function getVisibleFood(userId: string, id: string): Promise<FoodWithServings | null> {
  return prisma.food.findFirst({ where: { id, OR: [{ userId: null }, { userId }] }, include: { servings: true } });
}

/**
 * Visible food that is safe to log from: custom foods, or external foods from the
 * configured provider. Untrusted external rows are refreshed from the provider first.
 */
export async function getLoggableFood(userId: string, id: string): Promise<FoodWithServings | null> {
  const food = await getVisibleFood(userId, id);
  if (!food || isTrustedFood(food)) return food;
  return resolveExternalFood(food.source as ExternalSource, food.sourceId, userId);
}

// ─── Search ─────────────────────────────────────────────────────────────────

export type SearchSource = ExternalSource | "CUSTOM";

export interface SearchItem {
  key: string;
  foodId: string | null;
  source: SearchSource;
  sourceId: string;
  name: string;
  brand: string | null;
  dataType: string | null;
  basisUnit: "G" | "ML";
  per100: Nutrients;
  servings: { label: string; amount: number }[];
  complete: boolean;
  hasNutrition: boolean;
  /** CR-0015: a saved provider record past the cache age (only ever from the local catalog). */
  stale?: boolean;
}

export interface SearchResponse {
  query: string;
  barcode: boolean;
  results: Record<SearchSource, SearchItem[]>;
  errors: { source: ExternalSource; kind: string; message: string; retryAfterSec?: number }[];
  /** Providers answered by a local stand-in with a few test records, so the person isn't told it's the full catalog. */
  localTestSources: ExternalSource[];
  /** The sources this search covered, so a client never treats an unsearched source as having no matches. */
  sources: SearchSource[];
  /**
   * CR-0015: sources that couldn't be searched just now, whose results are records saved earlier in this app's
   * database instead. Only what has been opened here before: never presented as the provider's full answer.
   */
  localFallback?: ExternalSource[];
}

const fromNormalized = (n: NormalizedFood, foodId: string | null = null): SearchItem => ({
  key: `${n.source}:${n.sourceId}`, foodId, source: n.source, sourceId: n.sourceId, name: n.name, brand: n.brand, dataType: n.dataType,
  basisUnit: n.basisUnit, per100: n.per100, servings: n.servings, complete: isComplete(n.per100), hasNutrition: hasAnyNutrient(n.per100),
});

const fromDto = (d: FoodDto): SearchItem => ({
  key: `${d.source}:${d.sourceId}`, foodId: d.id, source: d.source, sourceId: d.sourceId, name: d.name, brand: d.brand, dataType: d.dataType,
  basisUnit: d.basisUnit, per100: d.per100, servings: d.servings.map(({ label, amount }) => ({ label, amount })), complete: d.complete,
  hasNutrition: hasAnyNutrient(d.per100), ...(d.stale ? { stale: true } : {}),
});

/**
 * CR-0015: provider records saved in this app's database that match every word of a search, from the endpoint
 * configured now (a record of other origin is never offered). Used only when the provider can't be searched: a few
 * saved records are never taken for the provider's whole catalog.
 */
export const LOCAL_CATALOG_LIMIT = 50;
async function localCatalog(source: ExternalSource, q: string): Promise<SearchItem[]> {
  const words = customSearchWords(q);
  if (!words.length) return [];
  const rows = await prisma.food.findMany({
    where: { userId: null, source, origin: origins[source](), AND: words.map((w) => ({ OR: [{ name: { contains: w, mode: "insensitive" as const } }, { brand: { contains: w, mode: "insensitive" as const } }] })) },
    include: { servings: true },
    take: LOCAL_CATALOG_LIMIT,
  });
  return rows.filter(isTrustedFood).map((r) => fromDto(foodToDto(r)));
}

/**
 * Owner, 2026-11-16: "the search should and must work similar to the scan". Every provider record saved in this app
 * (each barcode scanned, each result opened) is also looked up by name, alongside the provider's own answer, so a
 * product scanned once is found by typing from then on, whether or not the provider's text search returns it. No
 * request to a provider. A record matches when most of the query's words are in its name or brand: all of one or two
 * words, at least half of more, so a brand the record doesn't list ("market basket shaved steak" for a saved
 * "Shaved steak") doesn't hide it. Only records from the endpoint configured now (CR-0018), as for every saved record.
 * Opening one still goes through the resolver, which refreshes a record past the cache's age first, so the stale mark
 * isn't shown here.
 */
export const SAVED_MATCH_LIMIT = 100;
/** Added to a saved record's relevance, so among equally good matches, products already used in this app come first. */
export const SAVED_BOOST = 50;
/**
 * A saved packaged product carrying every word typed goes first (owner: "work similar to the scan"): "diet coke"
 * otherwise put the scanned Diet Coke at #24, under dozens of records named exactly "Diet Coke". Packaged products
 * only: USDA's generic records are ranked as the benchmark measures, and a saved "Milk, chocolate" mustn't jump
 * ahead of milk.
 */
export const SAVED_FULL_MATCH_BOOST = 1500;
const savedWords = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9%]+/).filter((w) => w.length >= 2);
async function savedMatches(source: ExternalSource, q: string): Promise<{ item: SearchItem; full: boolean }[]> {
  const words = [...new Set(savedWords(q))].slice(0, CUSTOM_SEARCH_MAX_WORDS);
  if (!words.length) return [];
  const forms = [...new Set(words.flatMap((w) => [w, singular(w)]))];
  const rows = await prisma.food.findMany({
    where: { userId: null, source, origin: origins[source](), OR: forms.flatMap((w) => [{ name: { contains: w, mode: "insensitive" as const } }, { brand: { contains: w, mode: "insensitive" as const } }]) },
    include: { servings: true },
    orderBy: { updatedAt: "desc" },
    take: SAVED_MATCH_LIMIT,
  });
  const need = words.length <= 2 ? words.length : Math.ceil(words.length / 2);
  return rows.filter(isTrustedFood).flatMap((r) => {
    const have = savedWords(`${r.name} ${r.brand ?? ""}`).map(singular);
    const found = words.filter((w) => have.some((h) => h === singular(w) || h.startsWith(w))).length;
    if (found < need) return [];
    const { stale: _stale, ...item } = fromDto(foodToDto(r));
    return [{ item, full: found === words.length }];
  });
}

/** CR-0015: a barcode typed in the search box, database first: the saved record for any form of the code, else the provider's. */
async function barcodeRecords(code: string, userId: string): Promise<SearchItem[]> {
  const forms = gtinForms(code);
  const saved = forms.length
    // An Open Food Facts record's id is its code, so this is one lookup on the (source, sourceId) index.
    ? (await prisma.food.findMany({ where: { userId: null, source: "OPEN_FOOD_FACTS", sourceId: { in: forms } }, include: { servings: true } })).filter(isFresh)
    : [];
  // Every distinct fresh record is listed (none is chosen); with none, the provider is asked, once, and it's stored.
  if (saved.length) return saved.map((r) => fromDto(foodToDto(r)));
  // A code whose check digit fails was mistyped: it's never sent to a provider (the V2.6.1 rule the barcode route keeps).
  // The person's own foods are still matched by it as typed, elsewhere.
  if (!forms.length) return [];
  return [fromDto(foodToDto(await lookupExternalFood("OPEN_FOOD_FACTS", code, userId)))];
}

export const isBarcode = (q: string) => /^\d{8,14}$/.test(q);

/**
 * CR-0020 (D1): the codes a person's own food may be saved under for this code. A valid retail code is the same product
 * as UPC-A, EAN-13 or GTIN-14 (a corrected version saved from Open Food Facts carries its 13 digits, the package prints
 * 12), so all its forms match, the 8-digit UPC-E a small package prints among them; any other code (a store's own, or one whose check digit fails) only as typed.
 */
export const ownBarcodeForms = (code: string) => {
  const forms = gtinForms(code);
  return [...new Set([code, ...forms, ...forms.filter((f) => f.length === 12).flatMap(compressToUpcE)])];
};

/** Words of a custom-food search. Bounded, as each word adds to the query. */
export const CUSTOM_SEARCH_MAX_WORDS = 8;
export const customSearchWords = (q: string) => q.split(/\s+/).filter(Boolean).slice(0, CUSTOM_SEARCH_MAX_WORDS);

/**
 * Every word must match, in any order, somewhere in the same food: its name, its brand or one of its
 * serving labels. So "greek yogurt" finds "Yogurt, Greek", and "large egg" finds "Whole egg" served as "1 large".
 * Each word is its own condition on that one food, so words are never split across different foods.
 */
const wordInFood = (word: string) => ({
  OR: [
    { name: { contains: word, mode: "insensitive" as const } },
    { brand: { contains: word, mode: "insensitive" as const } },
    { servings: { some: { label: { contains: word, mode: "insensitive" as const } } } },
  ],
});

/**
 * BUG-02: the demo account's seeded foods (scripts/lib/demo-account-data.cjs, ids "demo-food-<slug>") have made-up
 * values, "not a nutrition reference". They stay in the database with the entries that use them, but a search or the
 * Recent list never offers them. A custom food a person makes gets a random or hashed id, never this prefix.
 */
export const DEMO_FOOD_ID_PREFIX = "demo-food-";
export const isSeededDemoFood = (f: { source: string; sourceId: string }) => f.source === "CUSTOM" && f.sourceId.startsWith(DEMO_FOOD_ID_PREFIX);

/**
 * NUT-AUD-O7: the list of one person's own custom foods (GET /api/foods). Their own rows only, as before, and now without
 * the seeded demo foods, which search, Recent, the barcode lookup, edit and delete already leave out. Those rows stay in
 * the database with the entries that use them, and can still be opened by id from such an entry.
 */
export const ownCustomFoodsWhere = (userId: string): Prisma.FoodWhereInput => ({ userId, source: "CUSTOM", NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } } });

/** The custom-food query for one person. Their own foods only, whatever the query says, and no seeded demo food. */
export function customFoodWhere(userId: string, q: string): Prisma.FoodWhereInput {
  // A4 (audit, 2026-11-10): a custom food's barcode may have 6 or 7 digits (validation.ts), but only 8 to 14 counted
  // as a barcode here, so typing it searched names only. Now such a number is matched as a barcode or as words.
  const shortCode = /^\d{6,7}$/.test(q) ? { AND: [{ OR: [{ barcode: q }, wordInFood(q)] }] } : null;
  return { userId, source: "CUSTOM", NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } },
    ...(isBarcode(q) ? { barcode: { in: ownBarcodeForms(q) } } : shortCode ?? { AND: customSearchWords(q).map(wordInFood) }) };
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
/** Providers configured to a local stand-in, whose few records aren't the real catalog. */
export function localTestSources(): ExternalSource[] {
  return (Object.keys(origins) as ExternalSource[]).filter((s) => LOCAL_HOSTS.has(origins[s]().replace(/:\d+$/, "")));
}

export async function searchFoods(userId: string, query: string, sources: SearchSource[]): Promise<SearchResponse> {
  const q = query.trim();
  const barcode = isBarcode(q);
  const res: SearchResponse = { query: q, barcode, results: { CUSTOM: [], USDA: [], OPEN_FOOD_FACTS: [] }, errors: [], localTestSources: localTestSources(), localFallback: [],
    // A3: a barcode is never looked up in USDA, so USDA is never reported as searched for one.
    sources: (["CUSTOM", "USDA", "OPEN_FOOD_FACTS"] as SearchSource[]).filter((s) => sources.includes(s) && !(barcode && s === "USDA")) };

  const tasks: Promise<void>[] = [];
  /** Saved records matched by name (savedMatches): key → whether every typed word is in it. */
  const savedKeys = new Map<string, boolean>();
  if (sources.includes("CUSTOM")) {
    tasks.push(
      prisma.food
        .findMany({
          where: customFoodWhere(userId, q),
          include: { servings: true },
          orderBy: { name: "asc" },
          take: 20,
        })
        .then((rows) => { res.results.CUSTOM = rows.map((r) => fromDto(foodToDto(r))); }),
    );
  }
  const external: [ExternalSource, () => Promise<SearchItem[]>][] = [];
  if (barcode) {
    if (sources.includes("OPEN_FOOD_FACTS")) external.push(["OPEN_FOOD_FACTS", () => barcodeRecords(q, userId)]);
  } else {
    // The provider's answer, with the matching records saved in this app added (savedMatches), asked at the same time.
    const withSaved = (source: ExternalSource, run: () => Promise<SearchItem[]>) => async () => {
      const saved = savedMatches(source, q).catch((e) => { logServerError(e); return [] as Awaited<ReturnType<typeof savedMatches>>; });
      const list = await run();
      const savedList = await saved;
      for (const { item, full } of savedList) savedKeys.set(item.key, full);
      const have = new Set(list.map((i) => i.key));
      return [...list, ...savedList.map((x) => x.item).filter((i) => !have.has(i.key))];
    };
    if (sources.includes("USDA")) external.push(["USDA", withSaved("USDA", async () => (await searchUsda(q, userId, SEARCH_CANDIDATES.USDA)).map((n) => fromNormalized(n)))]);
    if (sources.includes("OPEN_FOOD_FACTS")) external.push(["OPEN_FOOD_FACTS", withSaved("OPEN_FOOD_FACTS", async () => (await searchOff(q, userId, SEARCH_CANDIDATES.OPEN_FOOD_FACTS)).map((n) => fromNormalized(n)))]);
  }
  for (const [source, run] of external) {
    tasks.push(
      run()
        .then((list) => { res.results[source] = list; })
        .catch(async (e) => {
          if (e instanceof ExternalFoodError) {
            if (barcode && e.kind === "not_found") return; // empty result, not an error
            res.errors.push({ source, ...publicError(e) });
          } else {
            logServerError(e);
            res.errors.push({ source, kind: "unknown", message: "Search failed." });
          }
          // CR-0015: the provider couldn't be searched, so what was saved here earlier is offered, said to be only that.
          if (!barcode) {
            const saved = await localCatalog(source, q).catch((err) => { logServerError(err); return []; });
            if (saved.length) { res.results[source] = saved; (res.localFallback ??= []).push(source); }
          }
        }),
    );
  }
  await Promise.all(tasks);

  // Attach ids of foods already cached so the client can skip the resolve step. Records read from PostgreSQL (a barcode,
  // or saved records during an outage) already carry theirs (CR-0015).
  const ext = [...res.results.USDA, ...res.results.OPEN_FOOD_FACTS].filter((i) => !i.foodId);
  if (ext.length) {
    const cached = await prisma.food.findMany({
      where: { OR: ext.map((i) => ({ source: i.source as ExternalSource, sourceId: i.sourceId })) },
      select: { id: true, source: true, sourceId: true, origin: true },
    });
    const ids = new Map(cached.filter(isTrustedFood).map((c) => [`${c.source}:${c.sourceId}`, c.id]));
    for (const i of ext) i.foodId = ids.get(i.key) ?? null;
  }
  // Most relevant first, for a text search. A barcode answers with one product, in the provider's order.
  if (!barcode) for (const s of ["USDA", "OPEN_FOOD_FACTS"] as const) res.results[s] = rankFoods(q, res.results[s], (i) => (!savedKeys.has(i.key) ? 0 : s === "OPEN_FOOD_FACTS" && savedKeys.get(i.key) ? SAVED_FULL_MATCH_BOOST : SAVED_BOOST)).slice(0, SEARCH_SHOWN);
  // Deduplicate within each source.
  for (const k of Object.keys(res.results) as SearchSource[]) {
    const seen = new Set<string>();
    res.results[k] = res.results[k].filter((i) => !seen.has(i.key) && seen.add(i.key));
  }
  return res;
}

export async function recentFoods(userId: string, limit = 15): Promise<FoodDto[]> {
  const rows = await prisma.foodEntry.findMany({
    // A1 (audit, 2026-11-10): seeded demo foods are left out here, before the limit, not only after it: when the
    // demo account's seed adds days of entries, they were the newest 15 and the Recent list came back empty.
    where: { userId, foodId: { not: null }, food: { NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } } } },
    orderBy: { createdAt: "desc" },
    distinct: ["foodId"],
    take: limit,
    select: { food: { include: { servings: true } } },
  });
  return rows
    .map((r) => r.food)
    .filter((f): f is FoodWithServings => !!f && (f.userId === null || f.userId === userId) && isTrustedFood(f) && !isSeededDemoFood(f))
    .map(foodToDto);
}

export { NUTRIENT_KEYS };
