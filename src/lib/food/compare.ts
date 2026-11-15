/**
 * CR-0023 (F3): a label's values beside a provider record's values, on one basis, or not at all. Pure.
 *
 * The record states its values per 100 g or per 100 ml. A label states them per serving, per 100 g or per 100 ml. They
 * are put side by side only when that can be done by arithmetic alone:
 *  - a per-100 g column beside a record measured in g (the same for ml): the record's per-100 values, as they are;
 *  - a per-serving column whose serving size is in the record's unit: the record's per-100 values × size ÷ 100;
 *  - anything else (the label in ml and the record in g, or the reverse; a per-serving column with no serving size in
 *    g or ml): not comparable. No number for the record, no difference, and the reason in words.
 * Grams are never converted to millilitres, as density isn't known. A value either side doesn't have is null, never 0.
 * A gap that the label's own rounding explains is "same", never a difference. How many servings a person eats changes
 * nothing here: that amount is chosen when the food is logged.
 */
import { NUTRIENT_KEYS, round, type NutrientKey, type Nutrients } from "@/lib/nutrition";

export type CompareUnit = "G" | "ML";
export type LabelBasis = "per_serving" | "per_100g" | "per_100ml";
export type CompareState =
  /** Both have it, and they agree once the label's rounding is allowed for. */
  | "same"
  /** Both have it, and they disagree by more than the label's rounding. */
  | "differs"
  /** The label has it; the record doesn't. */
  | "label_only"
  /** The record has it; the label doesn't (yet). */
  | "record_only"
  /** The two can't be put on one basis. No record number is given. */
  | "not_comparable"
  | "both_missing";
export const COMPARE_FIELDS = ["servingSize", "servingsPerContainer", ...NUTRIENT_KEYS] as const;
export type CompareField = (typeof COMPARE_FIELDS)[number];

/** A number as the label gives it: its value, and how many decimals it was printed (or typed) with. */
export interface LabelNumber { value: number; decimals: number }

export interface LabelSide {
  /** What the column being saved states its values for. */
  basis: LabelBasis;
  /** One serving in g or ml, only as the label states it. Null when it doesn't: never guessed. */
  servingAmount: LabelNumber | null;
  servingUnit: CompareUnit | null;
  servingsPerContainer: LabelNumber | null;
  values: Record<NutrientKey, LabelNumber | null>;
}

export interface RecordSide {
  basisUnit: CompareUnit;
  per100: Nutrients;
  servings: readonly { label: string; amount: number; isDefault?: boolean }[];
}

export interface ComparedValue {
  /** The label's own number, whatever the state. */
  label: number | null;
  /** The record's number on the label's basis. Always null when the two can't be compared. */
  record: number | null;
  /** The basis both numbers are on, in words. Null when they can't be compared. */
  basis: string | null;
  state: CompareState;
  /** Label minus record, only when they differ. */
  difference: number | null;
  /** Same, but not the identical number: the gap is within the label's rounding. */
  rounded: boolean;
}

export interface ContainerTotals {
  servings: number;
  /** The container's size (serving × servings), in `unit`. Null when the serving size isn't known in g or ml. */
  amount: number | null;
  unit: CompareUnit | null;
  /** The label's values for the whole container: derived, serving × servings. Null when they can't be derived. */
  label: Nutrients | null;
  /** The record's values for its own container. Only when the record has a container serving in the same unit. */
  record: Nutrients | null;
  recordAmount: number | null;
}

export interface Comparison {
  /** Why the nutrition values can't be compared, in words. Null when they can. */
  notComparable: string | null;
  /** "the record, per 100 g" or "the record, for 112 g". Null when not comparable. */
  basis: string | null;
  fields: Record<CompareField, ComparedValue>;
  /** Null when the label gives no servings per container. */
  container: ContainerTotals | null;
}

const unitText = (u: CompareUnit) => (u === "ML" ? "ml" : "g");
const EPSILON = 1e-9;

/**
 * A number as typed or read, with its printed precision: "170" is 170 to 0 decimals, "2.5" is 2.5 to 1. A decimal comma
 * is accepted, as labels print them. Anything else (empty, text, "1,200", a negative) is null: never 0.
 */
export function labelNumber(input: string | number | null | undefined): LabelNumber | null {
  if (input == null) return null;
  const text = String(input).trim();
  if (text === "" || /^\d+,\d{3}$/.test(text)) return null;
  const m = /^(\d*)(?:[.,](\d+))?$/.exec(text);
  if (!m || (m[1] === "" && m[2] === undefined)) return null;
  const value = Number(`${m[1] || "0"}${m[2] !== undefined ? `.${m[2]}` : ""}`);
  return Number.isFinite(value) ? { value, decimals: m[2]?.length ?? 0 } : null;
}

/**
 * How far a record's number may sit from a label's and still be the same value, rounded as labels round: calories
 * within 0.5 of the printed number; grams within half of the last decimal place printed ("6" covers 5.5 to 6.5, "2.5"
 * covers 2.45 to 2.55).
 */
export function roundingTolerance(field: CompareField, label: LabelNumber): number {
  return field === "kcal" ? 0.5 : 0.5 / 10 ** label.decimals;
}

/** The record's own serving: its first named one. Null when it only states "100 g" (or ml), as that isn't a serving. */
export function recordOwnServing(record: RecordSide): { label: string; amount: number } | null {
  return record.servings.find((s) => s.isDefault && s.amount !== 100) ?? record.servings.find((s) => s.amount !== 100 && !isContainerServing(s)) ?? null;
}

/** The whole package as a serving, as this app names it ("1 container (560 g)"). Provider records rarely have one. */
const isContainerServing = (s: { label: string }) => /^1 container \(/i.test(s.label);
export function recordContainer(record: RecordSide): { label: string; amount: number } | null {
  return record.servings.find(isContainerServing) ?? null;
}

function judge(field: CompareField, label: LabelNumber | null, record: number | null, basis: string): ComparedValue {
  const base = { label: label?.value ?? null, record, basis, difference: null, rounded: false };
  if (label === null && record === null) return { ...base, state: "both_missing" };
  if (label === null) return { ...base, state: "record_only" };
  if (record === null) return { ...base, state: "label_only" };
  const gap = Math.abs(label.value - record);
  if (gap <= roundingTolerance(field, label) + EPSILON) return { ...base, state: "same", rounded: gap > EPSILON };
  return { ...base, state: "differs", difference: round(label.value - record, 3) };
}

const apart = (label: LabelNumber | null): ComparedValue => ({ label: label?.value ?? null, record: null, basis: null, state: "not_comparable", difference: null, rounded: false });

/** Scaled like every other amount here, to 3 decimals. Null stays null. */
function scaled(per100: Nutrients, amount: number): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) out[k] = per100[k] == null ? null : round((per100[k]! * amount) / 100, 3);
  return out;
}

/**
 * The basis the nutrition values are compared on, or why there isn't one. The basis follows the label's column: a
 * per-100 column never needs a serving size, and a per-serving column is never scaled to a serving the label didn't give.
 */
function nutrientBasis(label: LabelSide, record: RecordSide): { values: Nutrients; text: string } | { reason: string } {
  const ru = unitText(record.basisUnit);
  if (label.basis === "per_100g" || label.basis === "per_100ml") {
    const column: CompareUnit = label.basis === "per_100ml" ? "ML" : "G";
    if (column !== record.basisUnit) {
      return { reason: `Your label's column is per 100 ${unitText(column)}, but the record is measured in ${ru}. Grams and millilitres aren't converted into each other, so the two can't be compared.` };
    }
    return { values: scaled(record.per100, 100), text: `the record, per 100 ${ru}` };
  }
  if (label.servingAmount === null || !(label.servingAmount.value > 0) || label.servingUnit === null) {
    return { reason: `Your label's values are per serving, and the serving's size in ${ru} isn't filled in. The record's values are per 100 ${ru}, so they can't be put beside your label's until the serving size is entered. It won't be guessed.` };
  }
  if (label.servingUnit !== record.basisUnit) {
    return { reason: `Your label's serving is in ${unitText(label.servingUnit)}, but the record is measured in ${ru}. Grams and millilitres aren't converted into each other, so the two can't be compared.` };
  }
  return { values: scaled(record.per100, label.servingAmount.value), text: `the record, for ${fmt(label.servingAmount.value)} ${ru}` };
}

const fmt = (v: number) => String(round(v, 3));

/** The label's column beside the record, field by field. See the rules at the top of this file. */
export function compareWithRecord(label: LabelSide, record: RecordSide): Comparison {
  const fields = {} as Record<CompareField, ComparedValue>;

  // The serving itself: the label's beside the record's own, only in the same unit (an amount with no unit, or in the
  // other unit, is never compared).
  const own = recordOwnServing(record);
  if (label.servingAmount !== null && label.servingUnit !== record.basisUnit) fields.servingSize = apart(label.servingAmount);
  else fields.servingSize = judge("servingSize", label.servingAmount, own?.amount ?? null, `one serving, in ${unitText(record.basisUnit)}`);

  // Servings per container: the record has a count only when it has a container serving of its own.
  const box = recordContainer(record);
  const recordCount = box && own && own.amount > 0 ? round(box.amount / own.amount, 3) : null;
  fields.servingsPerContainer = judge("servingsPerContainer", label.servingsPerContainer, recordCount, "servings per container");

  const basis = nutrientBasis(label, record);
  for (const k of NUTRIENT_KEYS) fields[k] = "reason" in basis ? apart(label.values[k]) : judge(k, label.values[k], basis.values[k], basis.text);

  return {
    notComparable: "reason" in basis ? basis.reason : null,
    basis: "reason" in basis ? null : basis.text,
    fields,
    container: containerTotals(label, record, box),
  };
}

/**
 * The whole container, when the label gives its servings: the label's total is derived (serving × servings), and said
 * to be. The record's total is given only when the record has its own container serving in the same unit.
 */
function containerTotals(label: LabelSide, record: RecordSide, box: { amount: number } | null): ContainerTotals | null {
  const count = label.servingsPerContainer;
  if (count === null || !(count.value > 0)) return null;
  const size = label.servingAmount !== null && label.servingAmount.value > 0 && label.servingUnit !== null ? label.servingAmount.value : null;
  const amount = size === null ? null : round(size * count.value, 3);
  const unit = size === null ? null : label.servingUnit;

  let totals: Nutrients | null = null;
  if (label.basis === "per_serving") {
    totals = {} as Nutrients;
    for (const k of NUTRIENT_KEYS) totals[k] = label.values[k] === null ? null : round(label.values[k]!.value * count.value, 3);
  } else if (amount !== null && unit === (label.basis === "per_100ml" ? "ML" : "G")) {
    // A per-100 column: its values for the container's size, only when the serving is in the column's own unit.
    totals = {} as Nutrients;
    for (const k of NUTRIENT_KEYS) totals[k] = label.values[k] === null ? null : round((label.values[k]!.value * amount) / 100, 3);
  }

  const labelUnit: CompareUnit | null = label.basis === "per_100g" ? "G" : label.basis === "per_100ml" ? "ML" : label.servingUnit;
  const recordHasOwn = box !== null && labelUnit === record.basisUnit;
  return { servings: count.value, amount, unit, label: totals, record: recordHasOwn ? scaled(record.per100, box.amount) : null, recordAmount: recordHasOwn ? box.amount : null };
}
