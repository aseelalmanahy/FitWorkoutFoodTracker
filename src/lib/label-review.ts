/**
 * The rules for reviewing a scanned label before it's saved as a food. Pure functions, so every rule
 * can be tested without a browser. A person's confirmed values are what get saved. Nothing here fills
 * in a missing value, guesses a serving weight, or converts between grams and millilitres.
 */
import { checkLabelExtraction, isGramUnit, isKcalUnit, metricServing, type LabelColumn, type LabelExtraction, type LabelFlag } from "./label-extraction";
import { NUTRIENT_KEYS, round, scaleNutrients, type NutrientKey, type Nutrients } from "./nutrition";
import { customFoodSchema } from "./validation";
import { MISSING_LABEL, type LabelSource } from "./processing";
import { labelNumber, type LabelSide } from "./food/compare";
import { sameGtin } from "./food/gtin";
import { DRAFT_BASES, isPersons, mergeField, nutrientId, type CorrectionDraft, type DraftBasis, type DraftFieldId, type DraftValue, type RecordRef, type ValueOrigin } from "./food/correction-draft";

export type ColumnBasis = LabelColumn["basis"];
export type UsableBasis = Exclude<ColumnBasis, "other">;
export type BasisUnit = "G" | "ML";
export type FieldStatus = LabelExtraction["productName"]["status"] | "manual";

/** One value in the form. `value` is what the person sees and edits. `initial` is what the scan gave. */
export interface ReviewField {
  value: string;
  initial: string;
  status: FieldStatus;
  /** The exact text on the label, shown as evidence. */
  printed: string | null;
  /** Why a value printed on the label wasn't filled in, or why it can't be read. */
  note: string | null;
  /**
   * CR-0023 (F-c11), correcting a product only: what the photo read for a field the person had already typed. It's
   * offered beside their value and never put in its place; `initial` stays empty, so the value reads as theirs.
   */
  offered?: string | null;
}

export interface ColumnDraft {
  basis: ColumnBasis;
  printedHeading: string | null;
  nutrients: Record<NutrientKey, ReviewField>;
}

export interface ReviewDraft {
  name: ReviewField;
  brand: ReviewField;
  servingLabel: string;
  servingAmount: ReviewField;
  servingUnit: BasisUnit | "";
  initialServingUnit: BasisUnit | "";
  /**
   * Can be corrected, which also settles any warning about it. CR-0023 (F-c15): when given, it's saved as the food's
   * "1 container" serving, as the manual form has done since CR-0018 (it used to be read, shown and dropped).
   */
  servingsPerContainer: ReviewField;
  /** One for each column on the label, in the same order, followed by one for manual entry. */
  columns: ColumnDraft[];
  active: number;
}

export const NUTRIENT_LABELS: Record<NutrientKey, string> = { kcal: "Calories", protein: "Protein", carbs: "Carbohydrate", fat: "Fat", fiber: "Fiber" };
export const NUTRIENT_UNITS: Record<NutrientKey, string> = { kcal: "kcal", protein: "g", carbs: "g", fat: "g", fiber: "g" };
export const BASIS_LABELS: Record<ColumnBasis, string> = { per_serving: "Per serving", per_100g: "Per 100 g", per_100ml: "Per 100 ml", other: "Other" };

const blankField = (): ReviewField => ({ value: "", initial: "", status: "manual", printed: null, note: null });

function textField(field: LabelExtraction["productName"]): ReviewField {
  const value = field.status === "read" ? (field.value ?? "") : "";
  return { value, initial: value, status: field.status, printed: field.printed, note: field.reason };
}

function nutrientField(key: NutrientKey, field: LabelColumn[NutrientKey]): ReviewField {
  const base = { status: field.status, printed: field.printed, note: field.reason };
  if (field.status !== "read") return { value: "", initial: "", ...base };
  const unit = field.unit;
  if (key === "kcal" ? !isKcalUnit(unit) : !isGramUnit(unit)) {
    const wanted = NUTRIENT_UNITS[key];
    return { value: "", initial: "", ...base, note: `Printed as "${field.printed}", not in ${wanted}. It wasn't converted, so enter the ${wanted} value if you can confirm it.` };
  }
  if (field.value === null) return { value: "", initial: "", ...base, note: `Printed as "${field.printed}", which isn't an exact number. Enter a value only if you can confirm one.` };
  if (field.value < 0) return { value: "", initial: "", ...base, note: `Read as ${field.value}, which can't be right.` };
  const value = String(field.value);
  return { value, initial: value, ...base };
}

function countField(field: LabelExtraction["servingsPerContainer"]): ReviewField {
  const base = { status: field.status, printed: field.printed, note: field.reason };
  if (field.status !== "read" || field.value === null || field.value < 0) return { value: "", initial: "", ...base };
  const value = String(field.value);
  return { value, initial: value, ...base };
}

function columnDraft(col: LabelColumn): ColumnDraft {
  const nutrients = {} as Record<NutrientKey, ReviewField>;
  for (const k of NUTRIENT_KEYS) nutrients[k] = nutrientField(k, col[k]);
  return { basis: col.basis, printedHeading: col.printedHeading, nutrients };
}

const manualColumn = (): ColumnDraft => {
  const nutrients = {} as Record<NutrientKey, ReviewField>;
  for (const k of NUTRIENT_KEYS) nutrients[k] = blankField();
  return { basis: "per_serving", printedHeading: null, nutrients };
};

export function buildReviewDraft(e: LabelExtraction): ReviewDraft {
  const serving = e.servingSize;
  const metric = metricServing(serving);
  const amount = metric ? String(metric.amount) : "";
  const servingUnit = metric?.basis ?? "";
  const columns = [...e.columns.map(columnDraft), manualColumn()];
  const firstUsable = columns.findIndex((c) => c.basis !== "other");
  return {
    name: textField(e.productName),
    brand: textField(e.brand),
    // A metric amount is shown separately, so naming it again would read "30 g (30 g)" once saved.
    servingLabel: serving.status === "read" && !metric && serving.printed ? serving.printed.slice(0, 80) : "1 serving",
    servingAmount: {
      value: amount,
      initial: amount,
      status: serving.status,
      printed: serving.printed,
      note: serving.status === "unreadable"
        ? serving.reason
        : serving.status === "read" && !metric
          ? `"${serving.printed}" isn't a gram or millilitre amount, so its weight or volume must be entered. It won't be guessed.`
          : null,
    },
    servingUnit,
    initialServingUnit: servingUnit,
    servingsPerContainer: countField(e.servingsPerContainer),
    columns,
    active: firstUsable,
  };
}

const MANUAL_BASES: UsableBasis[] = ["per_serving", "per_100g", "per_100ml"];
export const manualBases = () => MANUAL_BASES;
export const isManualColumn = (draft: ReviewDraft, index: number) => index === draft.columns.length - 1;

// ─── Numbers ────────────────────────────────────────────────────────────────

export type ParsedNumber = { kind: "empty" } | { kind: "number"; value: number } | { kind: "invalid"; message: string };

/**
 * Strict on purpose. An empty field is empty, never 0, and "1,200" is refused rather than read as
 * either 1.2 or 1200. A decimal comma such as "12,5" is accepted, because labels print them.
 */
export function parseReviewNumber(input: string): ParsedNumber {
  const text = input.trim();
  if (text === "") return { kind: "empty" };
  if (/^\d+,\d{3}$/.test(text)) return { kind: "invalid", message: "Write this without a comma, such as 1200 or 1.2" };
  if (!/^\d+(?:[.,]\d+)?$/.test(text) && !/^[.,]\d+$/.test(text)) return { kind: "invalid", message: "Enter a number, such as 12.5" };
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? { kind: "number", value } : { kind: "invalid", message: "Enter a number, such as 12.5" };
}

// ─── Where each value came from ─────────────────────────────────────────────

export type FieldOrigin =
  /** As the scan read it, not yet confirmed. */
  | "ai"
  /** The person changed what the scan read. */
  | "corrected"
  /** The scan had no value, and the person supplied one. */
  | "entered"
  /** The person removed what the scan read. */
  | "cleared"
  /** The label doesn't report it. */
  | "missing"
  /** It's on the label but couldn't be read. */
  | "unreadable"
  /** It's printed, but not as a usable value. */
  | "needs_value";

const sameText = (a: string, b: string) => a.trim() === b.trim();
function sameValue(a: string, b: string) {
  const [x, y] = [parseReviewNumber(a), parseReviewNumber(b)];
  return x.kind === "number" && y.kind === "number" ? x.value === y.value : sameText(a, b);
}

export function fieldOrigin(field: ReviewField): FieldOrigin {
  if (field.value.trim() === "") {
    if (field.initial.trim() !== "") return "cleared";
    if (field.status === "unreadable") return "unreadable";
    return field.status === "read" ? "needs_value" : "missing";
  }
  if (field.initial.trim() === "") return "entered";
  return sameValue(field.value, field.initial) ? "ai" : "corrected";
}

/**
 * The badge on an empty field the reader left (BUG-01, L4 of the 2026-11-10 audit), said truly. A field the reader
 * looked for and didn't find gets its reader's wording ("Couldn't read" from a photo). A field it never looks for (the
 * "enter the values myself" column, and the product name and brand, which text recognition and a PDF's text don't
 * read) claims nothing: "Enter from the label".
 */
export const NOT_READ_BADGE = "Enter from the label";
export function missingBadge(field: Pick<ReviewField, "status">, source: LabelSource, readsThisField = true): string {
  return field.status === "manual" || !readsThisField ? NOT_READ_BADGE : MISSING_LABEL[source].badge;
}
/** Only the AI provider reads a product's name and brand; text recognition and a PDF's text leave them to the person. */
export const readsNameAndBrand = (source: LabelSource) => source === "provider";

/** A serving is the amount and its unit together, so changing only the unit is a correction too. */
export function servingOrigin(draft: ReviewDraft): FieldOrigin {
  const origin = fieldOrigin(draft.servingAmount);
  return origin === "ai" && draft.servingUnit !== draft.initialServingUnit ? "corrected" : origin;
}

export const ORIGIN_LABELS: Record<FieldOrigin, string> = {
  ai: "Read by AI",
  corrected: "Corrected by you",
  entered: "Entered by you",
  cleared: "Removed by you",
  missing: "Not on label",
  unreadable: "Couldn't read",
  needs_value: "Needs a value",
};

// ─── Validation ─────────────────────────────────────────────────────────────

export type FoodPayload = ReturnType<typeof customFoodSchema.parse>;

export interface ReviewProblem { field: string; message: string }

export interface ReviewValidation {
  problems: ReviewProblem[];
  /** What would be sent to POST /api/foods, or null while anything is unresolved. */
  payload: FoodPayload | null;
  /** What the server would store, or null while anything is unresolved. */
  per100: Nutrients | null;
}

const REQUIRED: NutrientKey[] = ["kcal", "protein", "carbs", "fat"];

function missingMessage(key: NutrientKey, field: ReviewField, source: LabelSource): string {
  const name = NUTRIENT_LABELS[key];
  switch (fieldOrigin(field)) {
    case "unreadable": return `${name} couldn't be read. Enter it from the package, or this food can't be saved.`;
    case "needs_value": return `${name} needs a value in ${NUTRIENT_UNITS[key]}. Enter it from the package, or this food can't be saved.`;
    case "cleared": return `${name} is empty. Enter a value, using 0 only if the label says 0.`;
    default: return field.status === "manual"
      ? `Enter ${name.toLowerCase()} from the label, using 0 only if the label says 0.`
      : source === "provider"
        ? `${name} isn't on the label. Enter it from the package if you can confirm it, or this food can't be saved. Don't enter 0 unless the label says 0.`
        : `${name} ${MISSING_LABEL[source].sentence}. If the label shows it, enter it from the package, or this food can't be saved. Don't enter 0 unless the label says 0.`;
  }
}

const requiredBasisUnit = (basis: ColumnBasis): BasisUnit | null => (basis === "per_100g" ? "G" : basis === "per_100ml" ? "ML" : null);

/** CR-0023 (F4): what a correction's save carries beside the label's values: the record it corrects, and its barcode. */
export interface ReviewExtras {
  correctionOf?: RecordRef | null;
  barcode?: string | null;
}

/** The fewest and most servings per container the food API accepts (validation.ts). */
const [MIN_SERVINGS, MAX_SERVINGS] = [0.1, 1000];

/**
 * `source`: who read the label, so a value left empty is described truly (BUG-01). The AI provider by default.
 * `extras` (CR-0023): only when a provider's record is being corrected.
 */
export function validateReview(draft: ReviewDraft, source: LabelSource = "provider", extras: ReviewExtras = {}): ReviewValidation {
  const problems: ReviewProblem[] = [];
  const problem = (field: string, message: string) => problems.push({ field, message });
  const column = draft.columns[draft.active];

  if (!column) problem("column", "Choose the nutrition column to save, or enter the values yourself.");
  else if (column.basis === "other") problem("column", "This column isn't per serving, per 100 g or per 100 ml, so it can't be saved. Choose another, or enter the values yourself.");

  if (draft.name.value.trim() === "") problem("name", "Enter the product name.");

  const amount = parseReviewNumber(draft.servingAmount.value);
  if (amount.kind === "empty") {
    problem("servingAmount", draft.servingAmount.status === "read"
      ? `Enter how many grams or millilitres a serving ("${draft.servingAmount.printed}") is. It won't be guessed.`
      : `Enter the size of a serving in grams or millilitres. It ${source === "provider" ? "isn't on the label" : MISSING_LABEL[source].sentence}, so it won't be guessed.`);
  } else if (amount.kind === "invalid") {
    problem("servingAmount", `Serving size: ${amount.message}.`);
  } else if (amount.value <= 0) {
    problem("servingAmount", "A serving must be more than 0.");
  }
  if (draft.servingUnit === "") problem("servingUnit", "Choose whether the serving is measured in grams or millilitres.");
  if (draft.servingLabel.trim() === "") problem("servingLabel", "Enter a name for the serving, such as 1 cup.");
  const servings = parseReviewNumber(draft.servingsPerContainer.value);
  if (servings.kind === "invalid") problem("servingsPerContainer", `Servings per container: ${servings.message}.`);
  // CR-0023 (F-c15): it's saved now, so it must be a count the food API accepts. Empty is fine: nothing is assumed.
  else if (servings.kind === "number" && (servings.value < MIN_SERVINGS || servings.value > MAX_SERVINGS)) {
    problem("servingsPerContainer", `Servings per container must be between ${MIN_SERVINGS} and ${MAX_SERVINGS}. Leave it empty if the label doesn't show it.`);
  }

  // A per-100 g value can't apply to a serving in ml, or the reverse, as density isn't known.
  const needed = column ? requiredBasisUnit(column.basis) : null;
  if (needed && draft.servingUnit !== "" && draft.servingUnit !== needed) {
    const [have, want] = needed === "G" ? ["ml", "g"] : ["g", "ml"];
    problem("servingUnit", `This column is per 100 ${want}, but the serving is in ${have}. They can't be converted without knowing the density. Enter the serving in ${want}, or use another column.`);
  }

  const values = {} as Nutrients;
  if (column) {
    for (const key of NUTRIENT_KEYS) {
      const field = column.nutrients[key];
      const parsed = parseReviewNumber(field.value);
      values[key] = parsed.kind === "number" ? parsed.value : null;
      if (parsed.kind === "invalid") problem(key, `${NUTRIENT_LABELS[key]}: ${parsed.message}.`);
      else if (parsed.kind === "empty" && REQUIRED.includes(key)) problem(key, missingMessage(key, field, source));
    }
  }

  if (problems.length > 0 || amount.kind !== "number" || !column || draft.servingUnit === "") return { problems, payload: null, per100: null };

  // The API takes per-serving values and stores per-100. More decimals are kept here so that a
  // small serving doesn't lose accuracy on the way back: 0.08 g in 1 g would store 8, not 8.3.
  const perServing = needed ? scaleNutrients(values, amount.value, 6) : values;
  const candidate = {
    name: draft.name.value.trim(),
    brand: draft.brand.value.trim() || null,
    basisUnit: draft.servingUnit,
    servingLabel: draft.servingLabel.trim(),
    servingAmount: amount.value,
    perServing: { kcal: perServing.kcal, protein: perServing.protein, carbs: perServing.carbs, fat: perServing.fat, fiber: perServing.fiber },
    // CR-0023 (F-c15): the label's servings per container, when given, become the food's "1 container" serving. Left
    // out when empty, so nothing is assumed about a package the label doesn't describe.
    ...(servings.kind === "number" ? { servingsPerContainer: servings.value } : {}),
    // CR-0023 (F4): a correction names the record it corrects (the server checks that record exists) and its barcode.
    ...(extras.correctionOf ? { correctionOf: extras.correctionOf } : {}),
    ...(extras.barcode ? { barcode: extras.barcode } : {}),
  };

  // The same rules the server enforces, so an answer here is the answer there.
  const parsed = customFoodSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      const key = path.startsWith("perServing.") ? path.slice("perServing.".length) : path;
      // The whole-container limit (5000 g or ml) is the server's own message, shown as it is, with the way out.
      problems.push({ field: key, message: key === "servingsPerContainer" ? `${issue.message} Or leave servings per container empty to save without a “1 container” serving.` : issue.message });
    }
    return { problems, payload: null, per100: null };
  }
  return { problems, payload: parsed.data, per100: needed ? values : scaleNutrients(values, 10_000 / amount.value, 6) };
}

// ─── Warnings ───────────────────────────────────────────────────────────────

function readValue(field: ReviewField, unit: string, original?: LabelColumn[NutrientKey]) {
  const parsed = parseReviewNumber(field.value);
  if (parsed.kind !== "number") return { status: "absent", value: null, unit: null, printed: null, reason: null } as const;
  // A value left as scanned is judged against the label text. A corrected one is the person's own.
  const printed = fieldOrigin(field) === "ai" && field.printed ? field.printed : String(parsed.value);
  return { status: "read", value: parsed.value, unit: fieldOrigin(field) === "ai" && original ? original.unit : unit, printed, reason: null } as const;
}

/**
 * The scan's checks, run again on the values as they stand now, so a correction can clear a warning
 * and create one. Columns other than the one being edited are judged as the scan read them.
 */
export function reviewFlags(draft: ReviewDraft, e: LabelExtraction): LabelFlag[] {
  const column = draft.columns[draft.active];
  const columns = [...e.columns];
  if (column) {
    const original = e.columns[draft.active];
    const edited = { basis: column.basis, printedHeading: column.printedHeading } as LabelColumn;
    for (const k of NUTRIENT_KEYS) {
      const field = column.nutrients[k];
      // Left empty, it's judged as the scan read it. Removed by the person, it has nothing to judge.
      if (field.value.trim() === "" && field.initial.trim() === "" && original) edited[k] = original[k];
      else edited[k] = readValue(field, NUTRIENT_UNITS[k], original?.[k]);
    }
    columns[draft.active] = edited;
  }

  const amount = parseReviewNumber(draft.servingAmount.value);
  const servingEdited = amount.kind === "number" && draft.servingUnit !== "" && (!sameValue(draft.servingAmount.value, draft.servingAmount.initial) || draft.servingUnit !== draft.initialServingUnit);
  const servingSize: LabelExtraction["servingSize"] = servingEdited
    ? { status: "read", amount: amount.value, unit: draft.servingUnit === "ML" ? "ml" : "g", printed: `${amount.value} ${draft.servingUnit === "ML" ? "ml" : "g"}`, reason: null }
    : e.servingSize;

  const count = draft.servingsPerContainer;
  const countValue = parseReviewNumber(count.value);
  const servingsPerContainer: LabelExtraction["servingsPerContainer"] = fieldOrigin(count) === "ai" || (count.value.trim() === "" && count.initial.trim() === "")
    ? e.servingsPerContainer
    : countValue.kind === "number"
      ? { status: "read", value: countValue.value, printed: String(countValue.value), reason: null }
      : { status: "absent", value: null, printed: null, reason: null };

  return checkLabelExtraction({ ...e, servingSize, servingsPerContainer, columns });
}

/** Whether a warning is about the given field of the column being edited. */
export const flagTargets = (flag: LabelFlag, active: number, key: NutrientKey) => flag.field === `columns[${active}].${key}`;

export interface SavePreview {
  serving: Nutrients;
  per100: Nutrients;
  unit: "g" | "ml";
  amount: number;
  label: string;
  /** CR-0023 (F-c15): the "1 container" serving that will be saved with the food. Null when no servings were given. */
  whole: { servings: number; amount: number; values: Nutrients } | null;
}

/** Exactly what will be saved, in both forms, for the person to confirm. */
export function savePreview(validation: ReviewValidation): SavePreview | null {
  const { payload, per100 } = validation;
  if (!payload || !per100) return null;
  const servings = payload.servingsPerContainer ?? null;
  const wholeAmount = servings === null ? null : round(payload.servingAmount * servings, 3);
  return {
    serving: scaleNutrients(per100, payload.servingAmount),
    per100: scaleNutrients(per100, 100),
    unit: payload.basisUnit === "ML" ? "ml" : "g",
    amount: payload.servingAmount,
    label: payload.servingLabel,
    // Derived: one serving × the label's servings per container, as the server stores it (custom.ts).
    whole: servings === null || wholeAmount === null ? null : { servings, amount: wholeAmount, values: scaleNutrients(per100, wholeAmount) },
  };
}

// ─── CR-0023: correcting a provider's record from its label ─────────────────

/**
 * The origin of a value in a correction, in the owner's words (correction-draft.ts): recognized from the image, entered
 * manually, recognized then edited, or not available. A recognized value the person removed counts as edited, with what
 * was recognized still shown. Nothing here says a value is right.
 */
export function correctionOrigin(origin: FieldOrigin): ValueOrigin {
  switch (origin) {
    case "ai": return "recognized";
    case "entered": return "manual";
    case "corrected": case "cleared": return "edited";
    default: return "unavailable";
  }
}

/** The column being saved, as compare.ts takes it. Null while no usable column is chosen. */
export function labelSideOf(draft: ReviewDraft): LabelSide | null {
  const column = draft.columns[draft.active];
  if (!column || column.basis === "other") return null;
  const values = {} as LabelSide["values"];
  for (const k of NUTRIENT_KEYS) values[k] = labelNumber(column.nutrients[k].value);
  return {
    basis: column.basis,
    servingAmount: labelNumber(draft.servingAmount.value),
    servingUnit: draft.servingUnit === "" ? null : draft.servingUnit,
    servingsPerContainer: labelNumber(draft.servingsPerContainer.value),
    values,
  };
}

/** A field of the review as the shared draft keeps it. Null when it holds nothing and nothing was read for it. */
function fieldToDraft(field: ReviewField): DraftValue | null {
  switch (fieldOrigin(field)) {
    case "ai": return { value: field.value.trim(), origin: "recognized", recognized: field.initial };
    case "corrected": return { value: field.value, origin: "edited", recognized: field.initial };
    case "cleared": return { value: "", origin: "edited", recognized: field.initial };
    case "entered": return { value: field.value, origin: "manual", recognized: field.offered ?? null };
    default: return field.offered ? { value: "", origin: "manual", recognized: field.offered } : null;
  }
}

/**
 * One field of a fresh reading with the draft's entry laid over it. A value the person typed is never overwritten by
 * the reading: it stays, and the reading is offered beside it (`offered`). A value they changed after an earlier photo
 * stays too, shown against this reading. Anything else is this photo's own reading, untouched.
 */
function overlay(field: ReviewField, entry: DraftValue | undefined): ReviewField {
  const merged = mergeField(entry, field.initial.trim() === "" ? null : field.initial);
  if (!merged || merged.origin === "recognized") return field;
  if (merged.origin === "manual") return { ...field, value: merged.value, initial: "", offered: merged.recognized };
  return { ...field, value: merged.value, initial: merged.recognized ?? "" };
}

const hasPersons = (stored: CorrectionDraft, basis: DraftBasis) => NUTRIENT_KEYS.some((k) => isPersons(stored.fields[nutrientId(basis, k)]));
const usableBasis = (basis: ColumnBasis): basis is DraftBasis => basis !== "other";

/**
 * CR-0023 (F4, F-c7, F-c11): the review of a label photo, when it corrects a provider's record.
 *  - The product's name and brand come from the record (text recognition never reads them, and what an AI reader read
 *    is not used here): they're the record's until the person changes them, never "recognized".
 *  - Nothing else from the record is put into the label's values: only what the photo read, and what the person typed.
 *  - What the person typed earlier (in either editor) is laid over the reading, by `overlay`'s rule.
 * Per-serving values typed by hand go to the label's per-serving column; where the label has no column on their basis,
 * they go to the "enter the values myself" column, which takes that basis.
 */
export function applyCorrectionDraft(fresh: ReviewDraft, stored: CorrectionDraft | null, record: { name: string; brand: string }): ReviewDraft {
  const fields = stored?.fields ?? {};
  const fromRecord = (value: string, entry: DraftValue | undefined): ReviewField => ({ value: isPersons(entry) ? entry.value : value, initial: "", status: "manual", printed: null, note: null });
  const servingAmount = overlay(fresh.servingAmount, fields.servingAmount);
  const unit = fields.servingUnit?.value;
  const last = fresh.columns.length - 1;
  const covered = new Set(fresh.columns.slice(0, last).map((c) => c.basis));
  const manualBasis = (stored && DRAFT_BASES.find((b) => !covered.has(b) && hasPersons(stored, b))) || "per_serving";
  return {
    ...fresh,
    name: fromRecord(record.name, fields.name),
    brand: fromRecord(record.brand, fields.brand),
    servingLabel: isPersons(fields.servingLabel) ? fields.servingLabel.value : fresh.servingLabel,
    servingAmount,
    // The person's own serving keeps the unit they gave it. The photo's reading keeps the photo's.
    servingUnit: servingAmount !== fresh.servingAmount && (unit === "G" || unit === "ML") ? unit : fresh.servingUnit,
    servingsPerContainer: overlay(fresh.servingsPerContainer, fields.servingsPerContainer),
    columns: fresh.columns.map((column, i) => {
      const basis = i === last ? manualBasis : column.basis;
      // The manual column repeats nothing a label column already shows.
      if (!usableBasis(basis) || (i === last && covered.has(basis))) return column;
      const nutrients = {} as Record<NutrientKey, ReviewField>;
      for (const k of NUTRIENT_KEYS) nutrients[k] = overlay(column.nutrients[k], fields[nutrientId(basis, k)]);
      return { ...column, basis, nutrients };
    }),
  };
}

/**
 * The shared draft after a change in the review: every field the review shows, as it stands now, and everything it
 * doesn't show (a barcode typed in the manual form, values on a basis this label has no column for) left as it was.
 * `defaults` are the name, brand and serving name the review started with, so only a change to them is kept as typed.
 */
export function correctionDraftFromReview(review: ReviewDraft, previous: CorrectionDraft, defaults: { name: string; brand: string; servingLabel: string }): CorrectionDraft {
  const fields = { ...previous.fields };
  const put = (id: DraftFieldId, value: DraftValue | null) => { if (value) fields[id] = value; else delete fields[id]; };
  const typed = (value: string, standard: string): DraftValue | null => (value.trim() !== "" && value.trim() !== standard.trim() ? { value, origin: "manual", recognized: null } : null);
  put("name", typed(review.name.value, defaults.name));
  put("brand", typed(review.brand.value, defaults.brand));
  put("servingLabel", typed(review.servingLabel, defaults.servingLabel));
  const amount = fieldToDraft(review.servingAmount);
  put("servingAmount", amount);
  // The unit travels with the amount, so the other editor never reads grams as millilitres.
  put("servingUnit", amount && amount.value.trim() !== "" && review.servingUnit !== "" ? { value: review.servingUnit, origin: "manual", recognized: review.initialServingUnit || null } : null);
  put("servingsPerContainer", fieldToDraft(review.servingsPerContainer));
  for (const basis of DRAFT_BASES) {
    // The column being saved speaks first for its basis, then the label's columns in order, then the manual one.
    const group = review.columns.map((column, i) => ({ column, i })).filter(({ column }) => column.basis === basis).sort((a, b) => Number(b.i === review.active) - Number(a.i === review.active));
    if (group.length === 0) continue;
    for (const k of NUTRIENT_KEYS) {
      const all = group.map(({ column }) => fieldToDraft(column.nutrients[k]));
      put(nutrientId(basis, k), all.find((v) => v !== null && isPersons(v)) ?? all.find((v) => v !== null) ?? null);
    }
  }
  return { ...previous, fields };
}

/** The person takes the photo's reading in place of what they typed. Only ever by their own choice. */
export function acceptOffered(field: ReviewField): ReviewField {
  return field.offered ? { ...field, value: field.offered, initial: field.offered, offered: null } : field;
}

/**
 * Whether the photo read the very value the person had typed ("170" and "170.0" are one value). There's then nothing to
 * choose between, and the review says so instead of offering a swap. The value stays "entered manually": they typed it.
 */
export const offeredAgrees = (field: ReviewField): boolean => Boolean(field.offered) && sameValue(field.value, field.offered ?? "");

export interface OriginRow { key: string; label: string; value: string; origin: ValueOrigin }

/**
 * CR-0023 (F4): each value of a correction with how it was entered, for the review and the saved confirmation. It is
 * shown in this session only: none of it is stored with the food (owner decision F-2), and the confirmation says so.
 */
export function originRows(draft: ReviewDraft, record: { name: string; brand: string }): OriginRow[] {
  const column = draft.columns[draft.active];
  const unit = draft.servingUnit === "ML" ? "ml" : draft.servingUnit === "G" ? "g" : "";
  const text = (value: string, standard: string): ValueOrigin => (value.trim() === "" ? "unavailable" : value.trim() === standard.trim() ? "record" : "manual");
  const shown = (value: string, suffix: string) => (value.trim() === "" ? "Not given" : `${value.trim()}${suffix}`);
  const rows: OriginRow[] = [
    { key: "name", label: "Product name", value: shown(draft.name.value, ""), origin: text(draft.name.value, record.name) },
    { key: "brand", label: "Brand", value: shown(draft.brand.value, ""), origin: text(draft.brand.value, record.brand) },
    { key: "serving", label: "Serving size", value: shown(draft.servingAmount.value, unit ? ` ${unit}` : ""), origin: correctionOrigin(servingOrigin(draft)) },
    { key: "servings-per-container", label: "Servings per container", value: shown(draft.servingsPerContainer.value, ""), origin: correctionOrigin(fieldOrigin(draft.servingsPerContainer)) },
  ];
  if (column) for (const k of NUTRIENT_KEYS) rows.push({ key: k, label: NUTRIENT_LABELS[k], value: shown(column.nutrients[k].value, ` ${NUTRIENT_UNITS[k]}`), origin: correctionOrigin(fieldOrigin(column.nutrients[k])) });
  return rows;
}

// ─── CR-0023 (F-c9): is the label photo of the product being corrected? ─────

export type IdentityState =
  /** The photo is still being looked at. */
  | "checking"
  /** A barcode in the photo is the record's. */
  | "same"
  /** The photo shows a barcode, and none of them is the record's. */
  | "different"
  /** No barcode was found in the photo. */
  | "none"
  /** The photo couldn't be looked at for a barcode. */
  | "failed"
  /** The record has no barcode to compare with. */
  | "no_code";
export interface IdentityResult { state: IdentityState; codes: string[] }

/**
 * A small check with a low yield, as the barcode is often on another face of the package: the barcodes read from the
 * original photo, in the browser, beside the record's. Any one that matches is a match. It says only whether the same
 * barcode is in the picture. It never says the values are right, and it changes nothing else.
 */
export function judgeIdentity(recordCode: string | null, found: readonly string[]): IdentityResult {
  if (!recordCode) return { state: "no_code", codes: [] };
  if (found.length === 0) return { state: "none", codes: [] };
  return found.some((code) => code === recordCode || sameGtin(code, recordCode)) ? { state: "same", codes: [recordCode] } : { state: "different", codes: [...found] };
}

/** The identity result in words. The three outcomes are worded as the design fixes them (F-c9). */
export function identityText(result: IdentityResult): string {
  switch (result.state) {
    case "checking": return "Looking for a barcode in your photo…";
    case "same": return `This photo shows the same barcode as the product you scanned (${result.codes[0]}). That's about the package only: it doesn't check the values.`;
    case "different": return `This photo shows a different barcode: ${result.codes.join(", ")}. Check that this label is from the product you're correcting.`;
    case "none": return "There's no barcode in this photo, so the app can't tell it's the same product.";
    case "failed": return "The app couldn't look for a barcode in this photo, so it can't tell it's the same product.";
    case "no_code": return "This record has no barcode to compare with, so the app can't tell it's the same product.";
  }
}
