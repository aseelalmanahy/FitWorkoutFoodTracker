/**
 * Food Architecture V2.6.1 (unified resolver contract): one candidate shape for every way a food is found, whether
 * a search, a barcode, a label reading or a meal photo, so each is checked, shown and confirmed the same way.
 *
 * A candidate says what it is (identity), what its nutrition is per (profile), where it came from and how much to
 * trust it (provenance), how old it is (freshness), which revision of the food it shows (revision), and what it
 * lacks (missing). Provider authenticity, data freshness and nutritional completeness are separate fields, as one
 * doesn't imply another: a fresh provider record can lack fibre; a stale one can be complete.
 *
 * Readings of a label and suggestions from a meal photo are untrusted suggestions: they're never loggable as they
 * stand, carry no text OCR read as a name, and a meal suggestion carries no nutrition at all. The person confirms the
 * exact food, serving and quantity before anything is saved.
 */
import type { LabelExtraction } from "@/lib/label-extraction";
import type { MealItem } from "@/lib/meal-identification";
import { NUTRIENT_KEYS, type Nutrients } from "@/lib/nutrition";
import { missingNutrients, type MetricUnit, type NutritionBasis, type NutritionProfile } from "./nutrition-basis";

export type CandidateSource = "USDA" | "OPEN_FOOD_FACTS" | "CUSTOM" | "LABEL_READING" | "MEAL_PHOTO";
/** provider: from the configured provider endpoint. owner: the person's own food. untrusted: a reading or a guess. */
export type CandidateTrust = "provider" | "owner" | "untrusted_suggestion";

export interface FoodCandidate {
  /** Stable within one response: what the person picks. */
  key: string;
  source: CandidateSource;
  identity: { foodId: string | null; sourceId: string | null; barcode: string | null; name: string | null; brand: string | null };
  profile: NutritionProfile | null;
  servings: { id: string | null; label: string; amount: number; unit: MetricUnit }[];
  provenance: { trust: CandidateTrust; origin: string | null; reader: string | null };
  /** For provider records: when fetched, and whether past the cache's age. Null where it doesn't apply. */
  freshness: { fetchedAt: string | null; ageDays: number | null; stale: boolean } | null;
  /** The food revision this candidate shows (see src/lib/server/foods/revision.ts); logging is bound to it. */
  revision: string | null;
  /** What the person still has to supply or check: missing nutrients, and "name" or "serving" where absent. */
  missing: string[];
  /** Can be logged as it is, after the person confirms the food and quantity. */
  loggable: boolean;
}

/** The provider-food fields a candidate needs (the shape of FoodDto, kept structural so this file stays client-safe). */
export interface CatalogFood {
  id: string;
  source: "USDA" | "OPEN_FOOD_FACTS" | "CUSTOM";
  sourceId: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  basisUnit: "G" | "ML";
  per100: Nutrients;
  servings: { id: string; label: string; amount: number }[];
}

export interface CatalogMeta {
  trusted: boolean;
  origin: string | null;
  fetchedAt: Date | null;
  revision: string;
  /** For freshness: the cache's maximum age. */
  maxAgeMs: number;
  now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stored food as a candidate. An external food of untrusted origin is never loggable. */
export function candidateFromFood(food: CatalogFood, meta: CatalogMeta): FoodCandidate {
  const unit: MetricUnit = food.basisUnit === "ML" ? "ml" : "g";
  const basis: NutritionBasis = food.basisUnit === "ML" ? "per_100ml" : "per_100g";
  const custom = food.source === "CUSTOM";
  const now = meta.now ?? new Date();
  const ageMs = meta.fetchedAt ? now.getTime() - meta.fetchedAt.getTime() : null;
  return {
    key: `${food.source}:${food.sourceId}`,
    source: food.source,
    identity: { foodId: food.id, sourceId: food.sourceId, barcode: food.barcode, name: food.name, brand: food.brand },
    profile: { basis, nutrients: { ...food.per100 } },
    servings: food.servings.map((s) => ({ id: s.id, label: s.label, amount: s.amount, unit })),
    provenance: { trust: custom ? "owner" : meta.trusted ? "provider" : "untrusted_suggestion", origin: custom ? null : meta.origin, reader: null },
    freshness: custom ? null : { fetchedAt: meta.fetchedAt?.toISOString() ?? null, ageDays: ageMs === null ? null : Math.floor(ageMs / DAY_MS), stale: ageMs === null || ageMs >= meta.maxAgeMs },
    revision: meta.revision,
    missing: missingNutrients(food.per100),
    loggable: custom || meta.trusted,
  };
}

/**
 * A label reading as a candidate: only values the reader marked "read" (two readings agreed), with their unit; the
 * text OCR read is never used, not even as a name, and the name is left for the person. Never loggable: the person
 * reviews it, names it and saves it as their own food first.
 */
export function candidateFromLabel(e: LabelExtraction, reader: string, index = 0): FoodCandidate | null {
  if (!e.isNutritionLabel) return null;
  const column = e.columns.find((c) => c.basis === "per_100g" || c.basis === "per_100ml") ?? e.columns.find((c) => c.basis === "per_serving");
  if (!column) return null;
  const nutrients = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    const f = column[k];
    const unitOk = k === "kcal" ? f.unit === "kcal" : f.unit === "g";
    nutrients[k] = f.status === "read" && f.value !== null && unitOk ? f.value : null;
  }
  const serving = e.servingSize.status === "read" && e.servingSize.amount !== null && (e.servingSize.unit === "g" || e.servingSize.unit === "ml")
    ? { label: `${e.servingSize.amount} ${e.servingSize.unit}`, amount: e.servingSize.amount, unit: e.servingSize.unit as MetricUnit } : null;
  const basis: NutritionBasis = column.basis === "per_100ml" ? "per_100ml" : column.basis === "per_100g" ? "per_100g" : "per_serving";
  const profile: NutritionProfile = basis === "per_serving"
    ? { basis, nutrients, serving: serving ? { label: serving.label, amount: serving.amount, unit: serving.unit } : { label: "1 serving", amount: null, unit: null } }
    : { basis, nutrients };
  return {
    key: `LABEL_READING:${index}`,
    source: "LABEL_READING",
    identity: { foodId: null, sourceId: null, barcode: null, name: null, brand: null },
    profile,
    servings: serving ? [{ id: null, ...serving }] : [],
    provenance: { trust: "untrusted_suggestion", origin: null, reader },
    freshness: null,
    revision: null,
    missing: ["name", ...missingNutrients(nutrients), ...(serving ? [] : ["serving"])],
    loggable: false,
  };
}

/** A meal-photo suggestion as candidates: names only (the main one and its alternatives), no nutrition, never loggable. */
export function candidatesFromMealItem(item: MealItem, reader: string, index = 0): FoodCandidate[] {
  if (item.certainty === "unknown" || !item.name) return [];
  return [item.name, ...(item.alternatives ?? [])].map((name, i) => ({
    key: `MEAL_PHOTO:${index}:${i}`,
    source: "MEAL_PHOTO",
    identity: { foodId: null, sourceId: null, barcode: null, name, brand: null },
    profile: null,
    servings: [],
    provenance: { trust: "untrusted_suggestion", origin: null, reader },
    freshness: null,
    revision: null,
    missing: ["food record", "serving", "quantity"],
    loggable: false,
  }));
}

/** Whether a candidate may be offered as the one result without asking: only a single loggable, non-stale candidate. */
export const isUnambiguous = (candidates: FoodCandidate[]) =>
  candidates.length === 1 && candidates[0].loggable && !(candidates[0].freshness?.stale ?? false);
