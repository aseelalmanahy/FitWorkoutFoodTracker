import "server-only";
import { createHash } from "node:crypto";
import { NUTRIENT_KEYS, type Nutrients } from "@/lib/nutrition";

/**
 * Food Architecture V2.6.1 (immutable food revisions), the contract before the schema: a revision is identified by
 * a fingerprint of the food's meaningful data: its name, brand, basis, nutrients and servings. A provider refresh
 * that changes any of them gives a new fingerprint; one that changes nothing (a new fetch time) keeps it.
 *
 * Until the FoodRevision table exists (FOOD_V2.6.1_MIGRATION_PLAN.md), the cached Food row is still updated in place,
 * so the fingerprint is what binds a log to what the person saw: the client sends the revision it displayed, and the
 * server refuses the save if the food has changed since (409 "food_changed"), rather than silently logging a serving
 * amount or nutrients the person never saw. A FoodEntry already keeps its own snapshot, so history never changes.
 */

export interface RevisionInput {
  source: string;
  sourceId: string;
  name: string;
  brand: string | null;
  basisUnit: "G" | "ML";
  per100: Nutrients;
  servings: { label: string; amount: number }[];
  /**
   * CR-0018 (independent test, bug 3): for the person's own food, what an edit can also change: its barcode, and the
   * record it's a version of. Left out for provider records, so their revisions are exactly what they were.
   */
  own?: { barcode: string | null; dataType: string | null };
}

/** Numbers as stored (Decimal(9,3)), so 5 and 5.000 are the same revision and float noise never makes a new one. */
const fixed = (v: number | null) => (v === null ? null : (Math.round(v * 1000) / 1000).toFixed(3));

export function canonicalRevision(f: RevisionInput): string {
  return JSON.stringify({
    v: 1,
    source: f.source,
    sourceId: f.sourceId,
    name: f.name,
    brand: f.brand,
    basisUnit: f.basisUnit,
    per100: NUTRIENT_KEYS.map((k) => [k, fixed(f.per100[k])]),
    // Servings by label: their order on screen isn't nutrition data.
    servings: [...f.servings].map((s) => [s.label, fixed(s.amount)]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ...(f.own ? { own: [f.own.barcode, f.own.dataType] } : {}),
  });
}

/** "rev_" and 24 hex characters of the canonical form's SHA-256. */
export const revisionOf = (f: RevisionInput) => `rev_${createHash("sha256").update(canonicalRevision(f)).digest("hex").slice(0, 24)}`;

export const REVISION_PATTERN = /^rev_[0-9a-f]{24}$/;
