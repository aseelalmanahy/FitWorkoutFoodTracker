/**
 * CR-0018 (reconciliation): a person's corrected version of a provider record. It's an ordinary CUSTOM food (private,
 * theirs, in PostgreSQL) that remembers which record it corrects, in the food's existing free-text `dataType` column
 * ("Correction:OPEN_FOOD_FACTS:0603608000931"), so no migration is needed. The provider's record is never changed.
 */
export type CorrectionTarget = { source: "OPEN_FOOD_FACTS" | "USDA"; sourceId: string };

const PATTERN = /^Correction:(OPEN_FOOD_FACTS|USDA):(\d{1,20})$/;

export const correctionDataType = (t: CorrectionTarget) => `Correction:${t.source}:${t.sourceId}`;

/** The record a food corrects, from its `dataType`; null for anything else. */
export function correctionOf(dataType: string | null | undefined): CorrectionTarget | null {
  const m = PATTERN.exec(dataType ?? "");
  return m ? { source: m[1] as CorrectionTarget["source"], sourceId: m[2] } : null;
}

export const providerName = (source: CorrectionTarget["source"]) => (source === "USDA" ? "USDA" : "Open Food Facts");

/** The product's page on openfoodfacts.org: only for a record that came from the real Open Food Facts (never a test stand-in). */
export const offProductUrl = (f: { source: string; sourceId: string; origin?: string | null }) =>
  f.source === "OPEN_FOOD_FACTS" && f.origin === "world.openfoodfacts.org" && /^\d{6,14}$/.test(f.sourceId) ? `https://world.openfoodfacts.org/product/${f.sourceId}` : null;
