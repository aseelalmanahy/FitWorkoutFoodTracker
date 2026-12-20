/**
 * CR-0023 (F-c11, owner F-1): one correction draft per provider record, shared by the two ways of correcting it (reading
 * the label from a photo, and entering the values by hand), so that switching between them loses nothing.
 *
 * The draft holds only what the person or a photo supplied: each field's value and where it came from. A value the
 * record supplies is never stored here; each editor shows the record's values itself, marked as the record's.
 *
 * Rules (the pure core, below):
 *  - a recognized value NEVER overwrites a value the person typed: it is kept beside it, to be offered;
 *  - a value the person changed after it was recognized keeps the recognized value beside it;
 *  - a new photo replaces only what an earlier photo supplied and the person never touched;
 *  - saving or cancelling clears the draft.
 *
 * Nothing here is saved to the server, and none of it is stored with the food (owner decision F-2: how each value was
 * entered isn't recorded anywhere). The draft lives in this browser tab's sessionStorage and goes with the tab; where
 * that storage is blocked (private mode), both editors still work, without carrying values between them.
 */
import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrition";
import { parseNum } from "@/lib/client/api";
import { NUTRIENT_FIELDS, withServingSize, type NutrientField, type OwnVersionForm } from "./own-version";

// ─── What a value's origin is called ─────────────────────────────────────────

/** Where a value on a correction screen came from. Five are the owner's list; "record" is a prefilled record value. */
export type ValueOrigin = "recognized" | "manual" | "edited" | "unavailable" | "unrecorded" | "record";

/** The owner's wording, exactly. None of these says a value is right: a photo shows only what one package printed. */
export const ORIGIN_TEXT: Record<ValueOrigin, string> = {
  recognized: "Recognized from image",
  manual: "Entered manually",
  edited: "Recognized, then edited",
  unavailable: "Not available",
  unrecorded: "Origin not recorded",
  record: "From the record",
};
/** In the manual form, a prefilled value the person hasn't changed (F-c12): it must not pass as theirs. */
export const RECORD_UNCHANGED_TEXT = "From the record, unchanged";

/** F4 / F5: said on both correction screens, word for word. */
export const CANT_VERIFY_TEXT = "The app can't verify a label. A photo shows what was printed on one package; it doesn't prove the values are right.";
/** F-c13 (owner F-6): the label's other lines have nowhere to go yet, and the screen says so. */
export const UNSUPPORTED_NUTRIENTS_TEXT = "This app stores calories, protein, carbs, fat and fiber. Other lines on your label (sodium, saturated fat, sugars…) aren't stored yet.";
/** F-c10 (owner F-1): under the photo option. The reader finds some values, rarely all. */
export const PHOTO_OPTION_TEXT = "Reads what it can from the label; you fill in and check the rest.";
/** F-c12: the manual form's required tick, for a packaged product. */
export const CHECKED_AGAINST_LABEL_TEXT = "I checked every value against my package's label.";

// ─── Which record ────────────────────────────────────────────────────────────

export type RecordRef = { source: "OPEN_FOOD_FACTS" | "USDA"; sourceId: string };
const RECORD_KEY = /^(OPEN_FOOD_FACTS|USDA):(\d{1,20})$/;

/** "OPEN_FOOD_FACTS:0850036168058": the draft's key, and the `correct` parameter of the add and scan pages. */
export const recordKey = (f: { source: string; sourceId: string }) => `${f.source}:${f.sourceId}`;

/**
 * CR-0024: the draft of a NEW food for a barcode no provider knows, shared by its label review and its manual form.
 * Only a draft key: never a record, so it is never accepted as `correctionOf` (parseRecordKey refuses it).
 */
export const barcodeDraftKey = (code: string) => `BARCODE:${code}`;
const DRAFT_KEY = /^(?:(?:OPEN_FOOD_FACTS|USDA):\d{1,20}|BARCODE:\d{6,14})$/;

/** The same strict form the save's `correctionOf` accepts (validation.ts). Anything else is null. */
export function parseRecordKey(raw: unknown): RecordRef | null {
  const m = typeof raw === "string" ? RECORD_KEY.exec(raw) : null;
  return m ? { source: m[1] as RecordRef["source"], sourceId: m[2] } : null;
}

// ─── The draft ───────────────────────────────────────────────────────────────

export type DraftOrigin = "manual" | "recognized" | "edited";
export type DraftBasis = "per_serving" | "per_100g" | "per_100ml";
export const DRAFT_BASES: readonly DraftBasis[] = ["per_serving", "per_100g", "per_100ml"];
export type DraftNutrientId = `${DraftBasis}.${NutrientKey}`;
export type DraftFieldId = "name" | "brand" | "barcode" | "servingLabel" | "servingAmount" | "servingUnit" | "servingsPerContainer" | DraftNutrientId;

export const nutrientId = (basis: DraftBasis, key: NutrientKey): DraftNutrientId => `${basis}.${key}`;
const FIELD_IDS: ReadonlySet<string> = new Set<DraftFieldId>([
  "name", "brand", "barcode", "servingLabel", "servingAmount", "servingUnit", "servingsPerContainer",
  ...DRAFT_BASES.flatMap((b) => NUTRIENT_KEYS.map((k) => nutrientId(b, k))),
]);

export interface DraftValue {
  /** What the field holds now. May be empty when the person removed a recognized value. */
  value: string;
  origin: DraftOrigin;
  /** What a photo read for this field, kept beside a value the person typed or changed. Null when no photo read it. */
  recognized: string | null;
}

export interface CorrectionDraft {
  version: 1;
  /** `recordKey` of the provider record being corrected. */
  record: string;
  fields: Partial<Record<DraftFieldId, DraftValue>>;
}

export const emptyDraft = (record: string): CorrectionDraft => ({ version: 1, record, fields: {} });
export const isEmptyDraft = (draft: CorrectionDraft | null) => draft === null || Object.keys(draft.fields).length === 0;

/** Two numbers written differently ("170" and "170.0") are the same value; anything else is compared as text. */
function sameValue(a: string, b: string): boolean {
  const [x, y] = [a.trim(), b.trim()];
  if (x === y) return true;
  const number = /^\d*(?:[.,]\d+)?$/;
  return x !== "" && y !== "" && number.test(x) && number.test(y) && Number(x.replace(",", ".")) === Number(y.replace(",", "."));
}

const without = (draft: CorrectionDraft, id: DraftFieldId): CorrectionDraft => {
  if (!(id in draft.fields)) return draft;
  const fields = { ...draft.fields };
  delete fields[id];
  return { ...draft, fields };
};
const withField = (draft: CorrectionDraft, id: DraftFieldId, value: DraftValue): CorrectionDraft => ({ ...draft, fields: { ...draft.fields, [id]: value } });

/** Whether an entry holds a value the person supplied: something they typed, or a recognized value they changed. */
export const isPersons = (entry: DraftValue | undefined): entry is DraftValue => entry !== undefined && entry.origin !== "recognized" && entry.value.trim() !== "";

/**
 * The person typed `value` into a field. A recognized value they change becomes "edited", with what was recognized
 * kept; putting it back makes it recognized again. A value typed where nothing was recognized is "manual", and stays
 * manual whatever a photo reads later.
 */
export function typeValue(draft: CorrectionDraft, id: DraftFieldId, value: string): CorrectionDraft {
  const existing = draft.fields[id];
  if (existing && existing.origin !== "manual" && existing.recognized !== null) {
    return withField(draft, id, { value, origin: sameValue(value, existing.recognized) ? "recognized" : "edited", recognized: existing.recognized });
  }
  const offered = existing?.recognized ?? null;
  if (value.trim() === "" && offered === null) return without(draft, id);
  return withField(draft, id, { value, origin: "manual", recognized: offered });
}

/** One field after a photo was read. `reading` is what the photo gave for it, or null when it gave nothing. */
export function mergeField(existing: DraftValue | undefined, reading: string | null): DraftValue | undefined {
  const read = reading !== null && reading.trim() !== "" ? reading.trim() : null;
  if (isPersons(existing)) {
    // The person's value stays. The photo's reading is kept beside it, never put in its place.
    if (read === null) return { value: existing.value, origin: "manual", recognized: null };
    // A value changed after an earlier photo stays "edited" against this one, unless this photo reads exactly it.
    if (existing.origin === "edited") return { value: existing.value, origin: sameValue(existing.value, read) ? "recognized" : "edited", recognized: read };
    return { value: existing.value, origin: "manual", recognized: read };
  }
  // Nothing of the person's here: an earlier photo's untouched value, or an emptied field, gives way to this reading.
  return read === null ? undefined : { value: read, origin: "recognized", recognized: read };
}

/**
 * A photo was read. For every field the reader looks for, its reading (or null) is merged in: a value the person typed
 * is never overwritten, and the reading is offered beside it. Fields not named in `readings` are left alone.
 */
export function mergeRecognized(draft: CorrectionDraft, readings: Partial<Record<DraftFieldId, string | null>>): CorrectionDraft {
  const fields = { ...draft.fields };
  for (const [id, reading] of Object.entries(readings) as [DraftFieldId, string | null][]) {
    const merged = mergeField(fields[id], reading);
    if (merged) fields[id] = merged;
    else delete fields[id];
  }
  return { ...draft, fields };
}

/** The person chose the photo's reading over what they had typed. */
export function acceptRecognized(draft: CorrectionDraft, id: DraftFieldId): CorrectionDraft {
  const existing = draft.fields[id];
  if (!existing || existing.recognized === null) return draft;
  return withField(draft, id, { value: existing.recognized, origin: "recognized", recognized: existing.recognized });
}

// ─── The manual form ─────────────────────────────────────────────────────────

type FormField = Exclude<keyof OwnVersionForm, "basisUnit">;
/** The manual form takes its values per serving, so its nutrients are the draft's per-serving ones. */
export const FORM_FIELD_IDS: Record<FormField, DraftFieldId> = {
  name: "name", brand: "brand", barcode: "barcode", servingLabel: "servingLabel", servingAmount: "servingAmount", perContainer: "servingsPerContainer",
  kcal: "per_serving.kcal", protein: "per_serving.protein", carbs: "per_serving.carbs", fat: "per_serving.fat", fiber: "per_serving.fiber",
};
export const FORM_FIELDS = Object.keys(FORM_FIELD_IDS) as FormField[];

/**
 * The manual form as it opens: the record's values (`prefilled`), with everything the draft holds laid over them.
 * A serving size is taken from the draft only when it's in the form's own unit: grams are never read as millilitres.
 * `typed` is the nutrients that came from the draft, which a change of serving size must not clear (they aren't the
 * record's). Once the serving size differs from the record's, the record's own per-serving values don't apply, exactly as
 * when the person types a new size.
 */
export function formFromDraft(prefilled: OwnVersionForm, draft: CorrectionDraft | null): { form: OwnVersionForm; typed: Set<NutrientField> } {
  const form: OwnVersionForm = { ...prefilled };
  const typed = new Set<NutrientField>();
  if (!draft) return { form, typed };
  for (const k of FORM_FIELDS) {
    const entry = draft.fields[FORM_FIELD_IDS[k]];
    if (!entry) continue;
    if (k === "servingAmount" && draft.fields.servingUnit?.value !== prefilled.basisUnit) continue;
    form[k] = entry.value;
    if ((NUTRIENT_FIELDS as readonly string[]).includes(k)) typed.add(k as NutrientField);
  }
  return { form: withServingSize(form, form.servingAmount, prefilled, typed), typed };
}

/** A change in the manual form, written to the draft. A serving size carries the form's unit with it. */
export function typeInForm(draft: CorrectionDraft, field: FormField, value: string, basisUnit: "G" | "ML"): CorrectionDraft {
  const next = typeValue(draft, FORM_FIELD_IDS[field], value);
  if (field !== "servingAmount") return next;
  // The unit only travels with the amount (it has no origin of its own), so the other editor never reads grams as millilitres.
  return next.fields.servingAmount ? withField(next, "servingUnit", { value: basisUnit, origin: "manual", recognized: next.fields.servingUnit?.recognized ?? null }) : without(next, "servingUnit");
}

/** The unit changed in the manual form: the serving size already typed is now in it. Without a size there's no unit to keep. */
export function unitInForm(draft: CorrectionDraft, basisUnit: "G" | "ML"): CorrectionDraft {
  return draft.fields.servingAmount ? withField(draft, "servingUnit", { value: basisUnit, origin: "manual", recognized: draft.fields.servingUnit?.recognized ?? null }) : draft;
}

/** Per-100 values a photo review left in the draft, which the per-serving manual form can't show. Never converted. */
export function hiddenFromForm(draft: CorrectionDraft | null): DraftBasis[] {
  if (!draft) return [];
  return DRAFT_BASES.filter((b) => b !== "per_serving" && NUTRIENT_KEYS.some((k) => isPersons(draft.fields[nutrientId(b, k)])));
}

export type FormMark = ValueOrigin | "empty";

/**
 * The mark beside a field of the manual form (F-c12). Correcting a record: a prefilled value says it's the record's
 * until the person changes it, so nothing untouched passes as theirs. Editing a food they already own: how its values
 * were first entered was never recorded, and the form says that rather than guess.
 */
export function formMark(o: { mode: "correct" | "edit"; value: string; baseline: string; entry?: DraftValue; touched: boolean }): FormMark {
  if (o.value.trim() === "") return "empty";
  if (o.mode === "edit") return o.touched ? "manual" : "unrecorded";
  if (o.entry && sameValue(o.entry.value, o.value)) return o.entry.origin;
  if (o.touched) return "manual";
  return sameValue(o.value, o.baseline) ? "record" : "manual";
}

export const formMarkText = (mark: FormMark): string => (mark === "empty" ? "Empty" : mark === "record" ? RECORD_UNCHANGED_TEXT : ORIGIN_TEXT[mark]);

// ─── The quantity carried to the log step ────────────────────────────────────

/** A number of servings as the amount sheet takes it (up to 5000, 2 decimals), or null. Used for the `qty` parameter. */
export function parseCarriedQuantity(raw: unknown): string | null {
  if (typeof raw !== "string" || !/^\d{1,4}(?:\.\d{1,2})?$/.test(raw)) return null;
  const n = parseNum(raw);
  return n > 0 && n <= 5000 ? raw : null;
}

// ─── sessionStorage, failing soft ────────────────────────────────────────────

const STORAGE_PREFIX = "fit:correction-draft:v1:";
const MAX_VALUE_LENGTH = 200;
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** This tab's sessionStorage, or null where it's missing or blocked (a server render, private mode, a locked-down browser). */
function tabStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

const cleanText = (v: unknown): string | null => (typeof v === "string" && v.length <= MAX_VALUE_LENGTH ? v : null);

/** A stored draft, checked field by field: anything that isn't exactly a draft for this record is dropped, never trusted. */
export function reviveDraft(raw: unknown, record: string): CorrectionDraft | null {
  if (raw === null || typeof raw !== "object") return null;
  const o = raw as { version?: unknown; record?: unknown; fields?: unknown };
  if (o.version !== 1 || o.record !== record || o.fields === null || typeof o.fields !== "object") return null;
  const draft = emptyDraft(record);
  for (const [id, entry] of Object.entries(o.fields as Record<string, unknown>)) {
    if (!FIELD_IDS.has(id) || entry === null || typeof entry !== "object") continue;
    const e = entry as { value?: unknown; origin?: unknown; recognized?: unknown };
    const value = cleanText(e.value);
    const recognized = e.recognized === null ? null : cleanText(e.recognized);
    if (value === null || (e.recognized !== null && recognized === null)) continue;
    if (e.origin !== "manual" && e.origin !== "recognized" && e.origin !== "edited") continue;
    if (e.origin !== "manual" && recognized === null) continue; // "recognized" and "edited" need what was recognized
    draft.fields[id as DraftFieldId] = { value, origin: e.origin, recognized };
  }
  return draft;
}

/** The draft for this record, or null when there's none, it can't be read, or storage is blocked. Never throws. */
export function loadDraft(record: string, storage: DraftStorage | null = tabStorage()): CorrectionDraft | null {
  if (!storage || !DRAFT_KEY.test(record)) return null;
  try {
    const text = storage.getItem(STORAGE_PREFIX + record);
    return text === null ? null : reviveDraft(JSON.parse(text), record);
  } catch {
    return null;
  }
}

/** Keeps the draft for the other editor. False when it couldn't be kept; the editor carries on regardless. Never throws. */
export function saveDraft(draft: CorrectionDraft, storage: DraftStorage | null = tabStorage()): boolean {
  if (!storage || !DRAFT_KEY.test(draft.record)) return false;
  try {
    if (isEmptyDraft(draft)) storage.removeItem(STORAGE_PREFIX + draft.record);
    else storage.setItem(STORAGE_PREFIX + draft.record, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** After saving, or cancelling: nothing of the correction is left behind. Never throws. */
export function clearDraft(record: string, storage: DraftStorage | null = tabStorage()): void {
  try {
    storage?.removeItem(STORAGE_PREFIX + record);
  } catch { /* blocked storage: there was nothing kept */ }
}

/**
 * The values of one basis, removed. For the review's "enter the values myself" column when the person says its values
 * are on another basis: they're kept under the new one, and not left behind under the old.
 */
export function withoutBasis(draft: CorrectionDraft, basis: DraftBasis): CorrectionDraft {
  const fields = { ...draft.fields };
  for (const k of NUTRIENT_KEYS) delete fields[nutrientId(basis, k)];
  return { ...draft, fields };
}
