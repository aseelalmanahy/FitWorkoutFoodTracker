/**
 * CR-0018 (reconciliation): does a food's nutrition contradict itself? Open Food Facts' "Labne Kefir Cheese"
 * (0603608000931) lists 6.667 kcal per 100 g with 20 g of fat, which alone usually supplies about 180. Open Food Facts
 * flags it too ("energy-value-in-kcal-does-not-match-value-computed-from-other-nutrients"). This finds such
 * contradictions so they're shown, never hidden, and never "corrected" by the app: it only says the values can't all
 * be right.
 *
 * Severe (shown wherever the record is): calories below what protein and fat alone must supply. Carbohydrate isn't
 * counted: sugar alcohols (EU rules give erythritol 0 kcal/g), allulose and fibre are carbohydrate on many correct
 * labels and supply almost nothing, so a sweetener or a "keto" bar isn't flagged. Protein and fat are each reduced by
 * 0.5 g (labels round to the gram), and calories may be half of what's left, less 10 kcal. It runs only when calories,
 * protein and fat are all reported: a missing value is never read as 0.
 *
 * Note (only where a person is entering values, as a typo check): calories far above what everything listed supplies.
 * Alcohol and unlisted ingredients make that legitimate, so it's never shown on a provider's record.
 *
 * Impossible weights (more than 100 g of nutrients per 100 g) are already refused by `implausibleNutrients`; not here.
 * Atwater factors are averages, so the message says "about", never "at least". Nothing here estimates a value.
 */
import type { Nutrients } from "@/lib/nutrition";

export type ConsistencyIssue =
  | { level: "severe"; kind: "energy-too-low"; kcal: number; about: number }
  | { level: "note"; kind: "energy-too-high"; kcal: number; about: number };

const r = (v: number) => Math.round(v);

/** The contradictions in `n`, the nutrients of some amount of a food. Empty when nothing contradicts. */
export function consistencyIssues(n: Nutrients, { notes = false }: { notes?: boolean } = {}): ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = [];
  if (n.kcal != null && n.protein != null && n.fat != null) {
    const minimum = 4 * Math.max(n.protein - 0.5, 0) + 9 * Math.max(n.fat - 0.5, 0);
    if (n.kcal < minimum * 0.5 - 10) issues.push({ level: "severe", kind: "energy-too-low", kcal: n.kcal, about: r(4 * n.protein + 9 * n.fat) });
  }
  if (notes && n.kcal != null && n.protein != null && n.carbs != null && n.fat != null) {
    const most = 4 * (n.protein + 0.5) + 4 * (n.carbs + 0.5) + 9 * (n.fat + 0.5);
    if (n.kcal > most * 1.6 + 40) issues.push({ level: "note", kind: "energy-too-high", kcal: n.kcal, about: r(4 * n.protein + 4 * n.carbs + 9 * n.fat) });
  }
  return issues;
}

export const hasSevere = (issues: ConsistencyIssue[]) => issues.some((i) => i.level === "severe");

/** In words, for the amount checked ("per 100 g", "per serving (30 g)"). */
export function describeIssue(i: ConsistencyIssue, per: string): string {
  if (i.kind === "energy-too-low") return `${per[0].toUpperCase()}${per.slice(1)} this lists ${r(i.kcal)} kcal, but its protein and fat alone usually supply about ${i.about}. One of these is probably wrong: check the package.`;
  return `Calories (${r(i.kcal)} kcal ${per}) are well above what the listed protein, carbs and fat usually supply (about ${i.about}). That can be right (alcohol, or something the label doesn't list), so check it against the label.`;
}
