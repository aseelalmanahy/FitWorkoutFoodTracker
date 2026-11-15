/**
 * What a food record can honestly say about itself. Pure functions, using only what's stored. Where
 * something came from is a different claim from whether it's accurate, and from whether it's the food
 * on the plate, so nothing here says "verified". A food saved from a label photo, a correction read from
 * a photo and a correction typed by hand are all stored the same way, so nothing here can say a custom
 * food came from a label, a photo or a keyboard either (CR-0023, owner decision F-2: no provenance is
 * stored, in `dataType` or anywhere else). The screens that make a food show how each value was entered
 * while they're open; afterwards a person's own food says only that it isn't recorded.
 */
import { NUTRIENT_LABELS_SHORT, type NutrientKey, type Nutrients } from "./nutrition";
import { correctionOf, providerName } from "./food/correction";

export type RecordSource = "USDA" | "OPEN_FOOD_FACTS" | "CUSTOM";

export interface RecordOrigin {
  /** A short name for a list. */
  badge: string;
  /** What the record is, in a sentence. */
  detail: string;
}

export function recordOrigin(food: { source: RecordSource; dataType?: string | null }): RecordOrigin {
  if (food.source === "USDA") return { badge: food.dataType ? `USDA · ${food.dataType}` : "USDA", detail: "A public USDA FoodData Central record." };
  if (food.source === "OPEN_FOOD_FACTS") return { badge: "Open Food Facts", detail: "A community-contributed product record. Compare it with the package if you have it." };
  // CR-0018: a corrected version says which record it corrects, so the original and the correction are never confused.
  const corrects = correctionOf(food.dataType);
  if (corrects) {
    return {
      badge: `My corrected version · ${providerName(corrects.source)} ${corrects.sourceId}`,
      detail: `Your version of the ${providerName(corrects.source)} record ${corrects.sourceId}, with values entered or confirmed in your account. No one has independently checked them, and that record isn't changed.`,
    };
  }
  return { badge: "My food", detail: "Values entered or confirmed in your account. No one has independently checked them." };
}

/**
 * CR-0023 (F6): the one sentence added to the detail of a person's own food, old or new, corrected or not. True of every
 * one of them: whether a value was read from a photo, typed, or kept from a provider's record is stored nowhere. Badges
 * and `recordOrigin` are unchanged. Storing it waits for docs/qa-evidence/CR-0023/MIGRATION_PROPOSAL.md.
 */
export const ORIGIN_NOT_RECORDED_TEXT = "How each value was entered isn't recorded.";

/**
 * CR-0014: a provider record past the cache's age, kept because its provider couldn't be reached to refresh it. Null
 * for anything current, or the person's own food. Says how old it is and asks for a check; never hides the record.
 */
export function staleNotice(food: { source: RecordSource; stale?: boolean; fetchedAt?: string | null }, now = new Date()): string | null {
  if (!food.stale || food.source === "CUSTOM") return null;
  const name = food.source === "USDA" ? "USDA" : "Open Food Facts";
  if (!food.fetchedAt) return `This ${name} record may be out of date: it couldn't be refreshed. Check the values against the package before you log it.`;
  const days = Math.max(0, Math.floor((now.getTime() - new Date(food.fetchedAt).getTime()) / 86_400_000));
  return `This ${name} record may be out of date: it was last updated ${days} day${days === 1 ? "" : "s"} ago and couldn't be refreshed just now. Check the values against the package before you log it.`;
}

/** For a diary entry whose record has since been deleted. Its own saved values remain. */
export const SOURCE_NOT_AVAILABLE = "The source record is no longer available. These are the values saved when this was logged.";

const MAIN: NutrientKey[] = ["kcal", "protein", "carbs", "fat"];

/** The main values a record doesn't report. Fiber is often absent, so it doesn't make a record incomplete. */
export const missingNutrients = (values: Nutrients): NutrientKey[] => MAIN.filter((key) => values[key] == null);

export const hasNoNutrition = (values: Nutrients) => Object.values(values).every((value) => value == null);

/** Null when nothing is missing. Never suggests a value, or that a missing value is 0. */
export function missingText(values: Nutrients): string | null {
  const missing = missingNutrients(values);
  return missing.length ? `Missing: ${missing.map((key) => NUTRIENT_LABELS_SHORT[key]).join(", ")}. Not counted as 0.` : null;
}
