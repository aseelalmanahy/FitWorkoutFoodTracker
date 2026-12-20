import { correctionOf } from "@/lib/food/correction";
import "server-only";
import type { Food, FoodServing } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { candidateFromFood, candidateFromLabel, candidatesFromMealItem, isUnambiguous, type FoodCandidate } from "@/lib/food/candidate";
import { checkGtin, GTIN_ERRORS, gtinForms, isCustomBarcode } from "@/lib/food/gtin";
import type { LabelExtraction } from "@/lib/label-extraction";
import type { MealIdentification } from "@/lib/meal-identification";
import { HttpError } from "../api";
import { DEMO_FOOD_ID_PREFIX, FOOD_CACHE_MAX_AGE_MS, foodToDto, isTrustedFood, publicError, resolveExternalFood, searchFoods, type FoodDto, type SearchResponse, type SearchSource } from "./service";
import { revisionOf } from "./revision";
import { ExternalFoodError } from "./types";

/**
 * Food Architecture V2.6.1: the unified food resolver. Every way of finding a food (search, barcode, label reading,
 * meal photo) returns typed candidates (src/lib/food/candidate.ts), checked the same way:
 *  - the local catalog first: the person's own foods, then cached provider records that are trusted (from the
 *    endpoint configured now) and fresh (younger than the cache's 30 days); no provider call for those;
 *  - providers only when needed, through the existing clients, with their rate limits, circuit breaker and errors;
 *  - a stale record is offered only marked stale, and only when its provider can't be reached; a record of
 *    untrusted origin is never offered as loggable;
 *  - several different foods for one barcode are all returned, marked as a conflict: nothing is chosen for the person;
 *  - readings and photo suggestions are untrusted candidates, never loggable as they stand.
 * Behind FOOD_RESOLVER_V2 for the barcode route until reviewed; search and the readers' outputs are adapted as-is.
 */

type FoodWithServings = Food & { servings: FoodServing[] };

export interface ResolverDeps {
  /** The person's own foods carrying any of these barcodes (never a seeded demo food). */
  ownByBarcode(userId: string, codes: string[]): Promise<FoodWithServings[]>;
  /** Cached provider records carrying any of these barcodes. */
  cachedByBarcode(codes: string[]): Promise<FoodWithServings[]>;
  /** The provider's record for a barcode, refreshed if needed (the existing resolveExternalFood). */
  fetchByBarcode(code: string, userId: string): Promise<FoodWithServings>;
  isTrusted(food: FoodWithServings): boolean;
  now(): Date;
}

export const defaultDeps: ResolverDeps = {
  ownByBarcode: (userId, codes) => prisma.food.findMany({ where: { userId, source: "CUSTOM", barcode: { in: codes }, NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } } }, include: { servings: true }, orderBy: { updatedAt: "desc" } }),
  cachedByBarcode: (codes) => prisma.food.findMany({ where: { userId: null, source: { not: "CUSTOM" }, OR: [{ barcode: { in: codes } }, { source: "OPEN_FOOD_FACTS", sourceId: { in: codes } }] }, include: { servings: true }, orderBy: { createdAt: "asc" } }),
  fetchByBarcode: (code, userId) => resolveExternalFood("OPEN_FOOD_FACTS", code, userId),
  isTrusted: (f) => isTrustedFood(f),
  now: () => new Date(),
};

export const revisionOfFood = (f: FoodWithServings | FoodDto) => {
  const dto = "per100" in f ? f : foodToDto(f);
  return revisionOf({ source: dto.source, sourceId: dto.sourceId, name: dto.name, brand: dto.brand, basisUnit: dto.basisUnit, per100: dto.per100, servings: dto.servings, ...(dto.source === "CUSTOM" ? { own: { barcode: dto.barcode, dataType: dto.dataType } } : {}) });
};

function toCandidate(f: FoodWithServings, deps: ResolverDeps): { candidate: FoodCandidate; dto: FoodDto } {
  const dto = foodToDto(f);
  const candidate = candidateFromFood(dto, { trusted: deps.isTrusted(f), origin: f.origin, fetchedAt: f.fetchedAt, revision: revisionOfFood(dto), maxAgeMs: FOOD_CACHE_MAX_AGE_MS, now: deps.now() });
  return { candidate, dto };
}

/**
 * Two candidates agree when they have the same basis and every nutrient matches within rounding: both missing, or
 * both given and within max(1 unit, 5%). Names aren't compared: a person names their own food as they like.
 * (Product review of V2.6.1: a label-scanned custom food differs from the provider's record mostly by rounding, and
 * that mustn't put a choice in front of the person on every scan.)
 */
export function sameData(a: Pick<FoodDto, "basisUnit" | "per100">, b: Pick<FoodDto, "basisUnit" | "per100">): boolean {
  if (a.basisUnit !== b.basisUnit) return false;
  return (Object.keys(a.per100) as (keyof FoodDto["per100"])[]).every((k) => {
    const x = a.per100[k], y = b.per100[k];
    if (x === null || y === null) return x === y;
    return Math.abs(x - y) <= Math.max(1, 0.05 * Math.max(Math.abs(x), Math.abs(y)));
  });
}

export type BarcodeResolution =
  | { status: "invalid"; reason: "format" | "length" | "check_digit"; message: string }
  | { status: "found"; candidates: FoodCandidate[]; foods: FoodDto[]; chosen: FoodDto | null; conflict: boolean; providerError: { kind: string; message: string } | null }
  /** `failure` is the provider's own error, kept so the route answers exactly as the legacy lookup does (404, 429, 502, 503, 504). */
  | { status: "not_found"; providerError: { kind: string; message: string } | null; failure?: unknown };

/**
 * A provider failure, described for the person. The default `fetchByBarcode` (resolveExternalFood) already turns a
 * provider error into an HttpError, so both shapes are read here (CR-0014: reading only ExternalFoodError called an
 * unknown barcode an outage).
 */
function describeFailure(e: unknown): { kind: string; message: string } {
  if (e instanceof ExternalFoodError) return publicError(e);
  if (e instanceof HttpError) {
    const kind = (e.details as { kind?: unknown } | undefined)?.kind;
    return { kind: typeof kind === "string" ? kind : e.status === 404 ? "not_found" : "unavailable", message: e.message };
  }
  // Anything else (a database error, a bug) is described generically: its own text can name hosts and files.
  return { kind: "unavailable", message: "The lookup failed. Try again in a moment." };
}

export async function resolveBarcode(userId: string, rawCode: string, deps: ResolverDeps = defaultDeps): Promise<BarcodeResolution> {
  const code = rawCode.replace(/[\s-]/g, "");
  const gtin = checkGtin(code);
  // A person's own code for a custom food needs no check digit, but it's only ever matched to their own foods.
  if (!gtin.valid) {
    if (!isCustomBarcode(code)) return { status: "invalid", reason: gtin.reason, message: GTIN_ERRORS[gtin.reason] };
    const own = await deps.ownByBarcode(userId, [code]);
    if (!own.length) return gtin.reason === "check_digit" ? { status: "invalid", reason: "check_digit", message: GTIN_ERRORS.check_digit } : { status: "not_found", providerError: null };
    return found(own.map((f) => toCandidate(f, deps)), null);
  }
  const forms = gtinForms(code);
  const own = ownFirst((await deps.ownByBarcode(userId, forms)).map((f) => toCandidate(f, deps)).map((x) => ({ ...x, dataType: x.dto.dataType })));
  const cached = (await deps.cachedByBarcode(forms)).map((f) => toCandidate(f, deps));
  const usable = cached.filter((c) => c.candidate.loggable && !c.candidate.freshness!.stale);
  let external = usable;
  let providerError: { kind: string; message: string } | null = null;
  let failure: unknown;
  // Only when no trusted, fresh copy exists locally is the provider asked.
  if (!usable.length) {
    try {
      external = [toCandidate(await deps.fetchByBarcode(code, userId), deps)];
    } catch (e) {
      failure = e;
      providerError = describeFailure(e);
      // During an outage, a trusted copy is offered, marked stale; an untrusted one never is.
      external = cached.filter((c) => c.candidate.provenance.trust === "provider");
    }
  }
  const all = [...own, ...external.filter((e) => e.candidate.provenance.trust === "provider")];
  if (!all.length) return { status: "not_found", providerError, failure };
  return found(all, providerError);
}

/**
 * CR-0018 (reconciliation): one rule for every barcode route, whichever resolver is on (product review: MERGE). The
 * person's own foods come first, their versions of a provider's record before the rest (each list already newest
 * first); the same food reached twice counts once; one is chosen only when all agree, otherwise none is and all are
 * offered.
 */
export function ownFirst<T extends { dataType: string | null }>(own: T[]): T[] {
  return [...own].sort((a, b) => Number(correctionOf(b.dataType) !== null) - Number(correctionOf(a.dataType) !== null));
}
export function decideAmong<T extends { id: string } & Pick<FoodDto, "basisUnit" | "per100">>(foods: T[]): { distinct: T[]; conflict: boolean } {
  const distinct = foods.filter((x, i) => foods.findIndex((y) => y.id === x.id) === i);
  return { distinct, conflict: distinct.length > 1 && distinct.some((x) => !sameData(x, distinct[0])) };
}

function found(all: { candidate: FoodCandidate; dto: FoodDto }[], providerError: { kind: string; message: string } | null): BarcodeResolution {
  // The same food reached twice (UPC and EAN forms cached separately, say) counts once.
  const distinct = all.filter((x, i) => all.findIndex((y) => y.dto.id === x.dto.id) === i);
  const { conflict } = decideAmong(distinct.map((x) => x.dto));
  const candidates = distinct.map((x) => x.candidate);
  const chosen = !conflict && isUnambiguous([candidates[0]]) ? distinct[0].dto : null;
  return { status: "found", candidates, foods: distinct.map((x) => x.dto), chosen, conflict, providerError };
}

/** Search, as candidates: the existing search (local first, then providers, ranked), each result adapted. */
export async function resolveSearch(userId: string, query: string, sources: SearchSource[]): Promise<{ response: SearchResponse; candidates: FoodCandidate[] }> {
  const response = await searchFoods(userId, query, sources);
  const candidates = (Object.values(response.results).flat()).map((item): FoodCandidate => ({
    key: item.key,
    source: item.source,
    identity: { foodId: item.foodId, sourceId: item.sourceId, barcode: null, name: item.name, brand: item.brand },
    profile: { basis: item.basisUnit === "ML" ? "per_100ml" : "per_100g", nutrients: { ...item.per100 } },
    servings: item.servings.map((s) => ({ id: null, label: s.label, amount: s.amount, unit: item.basisUnit === "ML" ? "ml" : "g" })),
    provenance: { trust: item.source === "CUSTOM" ? "owner" : "provider", origin: null, reader: null },
    freshness: null,
    revision: null, // known once the record is resolved and stored, before logging
    missing: (Object.keys(item.per100) as (keyof typeof item.per100)[]).filter((k) => item.per100[k] === null),
    loggable: false, // a search result is opened (resolved) before it can be logged, as now
  }));
  return { response, candidates };
}

/** A label reading, as an untrusted candidate (or none, if it isn't a label). */
export const resolveLabel = (e: LabelExtraction, reader: string) => candidateFromLabel(e, reader);

/** A meal photo's suggestions, as untrusted name-only candidates, to search with once the person picks one. */
export const resolveMeal = (m: MealIdentification, reader: string) => m.items.flatMap((item, i) => candidatesFromMealItem(item, reader, i));

export const resolverV2Enabled = () => process.env.FOOD_RESOLVER_V2 === "1";
