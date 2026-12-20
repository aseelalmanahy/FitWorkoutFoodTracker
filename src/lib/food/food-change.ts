/**
 * V2.6.1 (product review): when a save is refused because the food changed since it was opened (409 food_changed),
 * the dialog shows the current values in place and says, in plain words, what changed. Nothing is saved until the
 * person taps Add again; a value that's now missing is said to be "not reported", never carried over from before.
 */
import { isUnitServingId, NUTRIENT_KEYS, NUTRIENT_LABELS_SHORT, type Nutrients } from "@/lib/nutrition";

interface FoodView {
  name: string;
  basisUnit: "G" | "ML";
  per100: Nutrients;
  servings: { id: string; label: string; amount: number }[];
}

const fmt = (v: number | null, unit: string) => (v === null ? "not reported" : `${Number(v.toFixed(3))} ${unit}`);

/** Plain-words changes between what was shown and what the food is now, for the serving the person chose. */
export function describeFoodChange(before: FoodView, after: FoodView, servingId: string | null): { changes: string[]; servingGone: boolean } {
  const u = after.basisUnit === "ML" ? "ml" : "g";
  const changes: string[] = [];
  if (before.name !== after.name) changes.push(`Name: was "${before.name}", now "${after.name}".`);
  if (before.basisUnit !== after.basisUnit) changes.push(`It's now measured in ${u}.`);
  let servingGone = false;
  if (isUnitServingId(servingId)) {
    // Ounces are a unit, not one of the food's servings: still offered unless the food is now measured the other way.
    if (before.basisUnit !== after.basisUnit) { servingGone = true; changes.push("The unit you chose is no longer offered: enter the amount again."); }
  } else if (servingId) {
    const was = before.servings.find((s) => s.id === servingId);
    const now = after.servings.find((s) => s.id === servingId);
    if (!now) { servingGone = true; changes.push(`The serving you chose${was ? ` (${was.label})` : ""} is no longer offered: choose another.`); }
    else if (was && was.amount !== now.amount) changes.push(`${now.label}: was ${fmt(was.amount, u)}, now ${fmt(now.amount, u)}.`);
  }
  for (const k of NUTRIENT_KEYS) {
    const a = before.per100[k], b = after.per100[k];
    if (a !== b) changes.push(`${NUTRIENT_LABELS_SHORT[k][0].toUpperCase()}${NUTRIENT_LABELS_SHORT[k].slice(1)} per 100 ${u}: was ${fmt(a, k === "kcal" ? "kcal" : "g")}, now ${fmt(b, k === "kcal" ? "kcal" : "g")}.`);
  }
  return { changes, servingGone };
}
