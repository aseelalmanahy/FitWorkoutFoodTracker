/**
 * CR-0018 P1: a person's own version of a food, made from a provider's record when the record doesn't match the
 * package in hand (a different serving, size or recipe). Pure: what the form is prefilled with, and what will be saved.
 */
import { parseNum } from "@/lib/client/api";
import { displayServingLabel, NUTRIENT_KEYS, round, scaleNutrients, type Nutrients } from "@/lib/nutrition";
import type { FoodDto } from "@/lib/server/foods/service";
import { consistencyIssues, hasSevere, type ConsistencyIssue } from "./consistency";

export type OwnVersionForm = {
  name: string; brand: string; barcode: string; basisUnit: "G" | "ML"; servingLabel: string; servingAmount: string;
  kcal: string; protein: string; carbs: string; fat: string; fiber: string; perContainer: string;
};

/** A number for a form field: up to 1 decimal, with no trailing zeros; empty when the value isn't known. */
const field = (v: number | null) => (v == null || !Number.isFinite(v) ? "" : String(round(v, 1)));
/** A serving's name without its amount ("1 serving · 1 serving (85 g)" → "1 serving"): the amount is its own field. */
export const servingName = (label: string) => displayServingLabel(label).replace(/\s*\([\d.,]+\s*(?:g|ml)\)\s*$/i, "").trim() || "1 serving";

/**
 * What's prefilled from a provider's record. Every value is the record's own (its per-100 values at its serving
 * size); a value it doesn't report is left empty, never 0. Nothing is saved until the person presses Save.
 */
export function prefillFrom(food: FoodDto): OwnVersionForm {
  const { label, amount, per } = recordServing(food);
  const code = food.barcode ?? (food.source === "OPEN_FOOD_FACTS" && /^\d{6,14}$/.test(food.sourceId) ? food.sourceId : "");
  // CR-0018 (reconciliation): only trustworthy values are filled in. When the record's calories and macros contradict
  // each other (Labne: 7 kcal with 20 g of fat per 100 g), which of them is wrong can't be known, so none of the four is
  // filled in; the record's values stay shown beside the form, marked as contradicting each other.
  const untrusted = hasSevere(recordIssues(food));
  const value = (v: number | null) => (untrusted ? "" : field(v));
  // Product review: a record known to contradict itself can't vouch for its fibre either (a 0 may mean "not entered").
  return {
    name: food.name.slice(0, 120), brand: (food.brand ?? "").slice(0, 80), barcode: code, basisUnit: food.basisUnit,
    servingLabel: label.slice(0, 80), servingAmount: field(amount),
    kcal: value(per.kcal), protein: value(per.protein), carbs: value(per.carbs), fat: value(per.fat), fiber: value(per.fiber), perContainer: "",
  };
}

/** The record's own serving (its first named one, else 100 g/ml) and its values for it, as the record states them. */
export function recordServing(food: Pick<FoodDto, "servings" | "per100" | "basisUnit">) {
  const serving = food.servings.find((x) => x.isDefault && x.amount !== 100) ?? food.servings.find((x) => x.amount !== 100) ?? null;
  const amount = serving?.amount ?? 100;
  return { label: serving ? servingName(serving.label) : `100 ${food.basisUnit === "ML" ? "ml" : "g"}`, amount, per: scaleNutrients(food.per100, amount, 3) };
}

/** Contradictions in a record's own values, checked per 100 g/ml (where providers state them). */
export const recordIssues = (food: Pick<FoodDto, "per100">): ConsistencyIssue[] => consistencyIssues(food.per100);

/** Contradictions in what the person has entered, for their serving. */
export function enteredIssues(v: Pick<OwnVersionForm, "servingAmount" | "kcal" | "protein" | "carbs" | "fat" | "fiber">): ConsistencyIssue[] {
  const amount = parseNum(v.servingAmount);
  if (!(amount > 0)) return [];
  const num = (s: string) => { const n = s.trim() ? parseNum(s) : NaN; return Number.isFinite(n) && n >= 0 ? n : null; };
  return consistencyIssues({ kcal: num(v.kcal), protein: num(v.protein), carbs: num(v.carbs), fat: num(v.fat), fiber: num(v.fiber) }, { notes: true });
}

/**
 * Editing the person's own food: its values exactly as stored (per serving, to 3 decimals, so saving untouched values
 * changes nothing), and the container's servings when it has one.
 */
export function formFromCustom(food: FoodDto): OwnVersionForm {
  const def = food.servings.find((x) => x.isDefault) ?? food.servings[0] ?? null;
  const amount = def?.amount ?? 100;
  const per = scaleNutrients(food.per100, amount, 3);
  const box = food.servings.find((x) => !x.isDefault && /^1 container \(/.test(x.label));
  const exact = (v: number | null) => (v == null ? "" : String(round(v, 3)));
  const u = food.basisUnit === "ML" ? "ml" : "g";
  const suffix = ` (${round(amount, 3)} ${u})`; // as customServingLabel stores it: "2/3 cup (87 g)"
  const name = def ? (def.label.endsWith(suffix) ? def.label.slice(0, -suffix.length) : def.label).trim() : `100 ${u}`;
  return {
    name: food.name, brand: food.brand ?? "", barcode: food.barcode ?? "", basisUnit: food.basisUnit,
    servingLabel: name || `${amount} ${u}`, servingAmount: String(round(amount, 3)),
    kcal: exact(per.kcal), protein: exact(per.protein), carbs: exact(per.carbs), fat: exact(per.fat), fiber: exact(per.fiber),
    perContainer: box ? String(round(box.amount / amount, 3)) : "",
  };
}

/**
 * What will be saved, as the server stores it (per 100, 3 decimals: custom.ts), then for one serving and for the whole
 * container when its servings are given. A value not entered stays missing, never 0.
 */
export function customPreview(v: Pick<OwnVersionForm, "servingAmount" | "perContainer" | "kcal" | "protein" | "carbs" | "fat" | "fiber">) {
  const amount = parseNum(v.servingAmount);
  if (!(amount > 0)) return null;
  const per100 = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    const raw = v[k].trim();
    const n = raw ? parseNum(raw) : NaN;
    per100[k] = raw && Number.isFinite(n) && n >= 0 ? round((n * 100) / amount, 3) : null;
  }
  const count = v.perContainer.trim() ? parseNum(v.perContainer) : NaN;
  const whole = Number.isFinite(count) && count > 0 ? round(amount * count, 3) : null;
  return { per100, one: scaleNutrients(per100, amount), amount, whole: whole === null ? null : { count, amount: whole, n: scaleNutrients(per100, whole) } };
}

export const NUTRIENT_FIELDS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
export type NutrientField = (typeof NUTRIENT_FIELDS)[number];

/**
 * Product review (CR-0018): the record's values are per its own serving. Once the serving size differs, a value the person
 * hasn't typed would be the record's 85 g figure stored as an 87 g one, a number from neither the record nor the package.
 * So every nutrient the person hasn't typed is cleared, to be entered from the label; back at the record's size, the
 * record's values return.
 */
export function withServingSize(v: OwnVersionForm, next: string, prefilled: OwnVersionForm | null, typed: ReadonlySet<NutrientField>): OwnVersionForm {
  const out: OwnVersionForm = { ...v, servingAmount: next };
  if (!prefilled) return out;
  const same = parseNum(next) === parseNum(prefilled.servingAmount);
  for (const k of NUTRIENT_FIELDS) if (!typed.has(k)) out[k] = same ? prefilled[k] : "";
  return out;
}

/** The nutrients still holding the record's own value (not typed by the person), to be checked against the label. */
export function keptFromRecord(v: OwnVersionForm, prefilled: OwnVersionForm | null, typed: ReadonlySet<NutrientField>): NutrientField[] {
  if (!prefilled) return [];
  return NUTRIENT_FIELDS.filter((k) => !typed.has(k) && v[k] !== "" && v[k] === prefilled[k]);
}

/** Packaged records only: a generic USDA food has no package to differ from. */
export const isPackagedRecord = (f: Pick<FoodDto, "source" | "dataType">) => f.source === "OPEN_FOOD_FACTS" || (f.source === "USDA" && /branded/i.test(f.dataType ?? ""));
