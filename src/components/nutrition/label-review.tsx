"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, newIdempotencyKey, SAVE_TIMEOUT_MS, saveFailureMessage } from "@/lib/client/api";
import { holdBackUnsupported, type LabelExtraction } from "@/lib/label-extraction";
import { MISSING_LABEL, READ_LABEL, type LabelSource } from "@/lib/processing";
import {
  acceptOffered, applyCorrectionDraft, BASIS_LABELS, buildReviewDraft, correctionDraftFromReview, correctionOrigin, fieldOrigin, identityText, labelSideOf, missingBadge, offeredAgrees, readsNameAndBrand, flagTargets, isManualColumn, manualBases, NUTRIENT_LABELS, NUTRIENT_UNITS, ORIGIN_LABELS, originRows, reviewFlags, savePreview, servingOrigin, validateReview,
  type BasisUnit, type FieldOrigin, type IdentityResult, type OriginRow, type ReviewDraft, type ReviewField, type UsableBasis,
} from "@/lib/label-review";
import { compareWithRecord, type CompareField, type ComparedValue, type Comparison } from "@/lib/food/compare";
import { barcodeDraftKey, CANT_VERIFY_TEXT, clearDraft, emptyDraft, isPersons, loadDraft, ORIGIN_TEXT, recordKey, saveDraft, UNSUPPORTED_NUTRIENTS_TEXT, withoutBasis, type CorrectionDraft, type ValueOrigin } from "@/lib/food/correction-draft";
import { providerName } from "@/lib/food/correction";
import { ORIGIN_NOT_RECORDED_TEXT } from "@/lib/food-provenance";
import { fmtG, fmtKcal, MEAL_LABELS, NUTRIENT_KEYS, round, scaleNutrients, type MealType, type NutrientKey, type Nutrients } from "@/lib/nutrition";
import type { FoodDto } from "@/lib/server/foods/service";
import { buttonClass, Button, Card, cx, ErrorText, Field, Input, Select } from "@/components/ui";

const ORIGIN_STYLES: Record<FieldOrigin, string> = {
  ai: "bg-surface-2 text-muted",
  corrected: "bg-up/15 text-up",
  entered: "bg-up/15 text-up",
  cleared: "bg-warn/12 text-warn",
  missing: "bg-surface-2 text-muted",
  unreadable: "bg-warn/12 text-warn",
  needs_value: "bg-warn/12 text-warn",
};

/** Where this review's values were read (RC-07), so a filled-in value says it truly: "Read by AI" only for the provider. */
const ReadLabel = createContext<LabelSource>("provider");
/**
 * CR-0023 (F4): whether this review corrects a provider's record. A value's origin is then said in the owner's words
 * (Recognized from image / Entered manually / Recognized, then edited / Not available); a plain scan keeps its own.
 */
const Correcting = createContext(false);

/**
 * CR-0023 (F4): a provider's record being corrected from its label. Loaded and checked on the server (scan/page.tsx);
 * the date, meal and servings are where the corrected food is headed once it's saved.
 */
export interface ReviewCorrection {
  record: FoodDto;
  date: string;
  meal: MealType;
  /** The number of servings chosen before the correction, carried to the amount step. Null: that step starts at 1. */
  qty: string | null;
  /** Back to the meal the food was being added to. */
  addHref: string;
  /** The manual form for the same record, which opens with this correction's draft. */
  manualHref: string;
  /** Whether the original photo shows the record's barcode (F-c9). */
  identity: IdentityResult;
}

/** CR-0024: a new food for a barcode no provider knows (scan/page.tsx): saved with that barcode, for this day and meal. */
export interface ReviewNewFood { barcode: string; date: string; meal: MealType; addHref: string; manualHref: string }

function OriginBadge({ field, testId, readsThisField = true }: { field: ReviewField | FieldOrigin; testId?: string; readsThisField?: boolean }) {
  const source = useContext(ReadLabel);
  const correcting = useContext(Correcting);
  const origin = typeof field === "string" ? field : fieldOrigin(field);
  // BUG-01: a value text recognition didn't find is "Couldn't read" (GR-0008), never "Not on label"; a field it never reads
  // claims nothing (missingBadge).
  const text = correcting ? ORIGIN_TEXT[correctionOrigin(origin)]
    : origin === "ai" ? READ_LABEL[source]
    : origin === "missing" ? (typeof field === "string" ? MISSING_LABEL[source].badge : missingBadge(field, source, readsThisField))
    : ORIGIN_LABELS[origin];
  return <span data-testid={testId} data-origin={origin} data-value-origin={correcting ? correctionOrigin(origin) : undefined} className={cx("rounded-full px-2 py-0.5 text-xs font-medium", !correcting && "whitespace-nowrap", ORIGIN_STYLES[origin])}>{text}</span>;
}

/** CR-0023 (F-c7): a name or brand in a correction. It's the record's until the person changes it; never "recognized". */
function RecordBadge({ origin, testId }: { origin: ValueOrigin; testId?: string }) {
  return <span data-testid={testId} data-origin={origin === "record" ? "record" : origin === "manual" ? "entered" : "missing"} data-value-origin={origin} className={cx("rounded-full px-2 py-0.5 text-xs font-medium", origin === "manual" ? "bg-up/15 text-up" : "bg-surface-2 text-muted")}>{ORIGIN_TEXT[origin]}</span>;
}

function Evidence({ field }: { field: ReviewField }) {
  const source = useContext(ReadLabel);
  // Image import (2026-11-10): text recognition's text is shown only beside a value it read. For a value it couldn't
  // read, its text is a misreading ("230" for "23g"), so only the reason is shown. The AI reader's and a PDF's own text
  // are what's printed, so they stay.
  const showPrinted = field.printed && (source !== "server" || field.status === "read");
  return (
    <>
      {showPrinted && <span className="mt-1 block text-xs text-muted">Label says: {field.printed}</span>}
      {field.note && <span className="mt-1 block text-xs text-warn">{field.note}</span>}
    </>
  );
}

/**
 * CR-0023 (F-c11, F4): what the photo read, beside a value that is the person's. A value they typed before the photo
 * is never replaced by the reading: it's offered here, and used only if they press the button. A value they changed
 * after it was recognized keeps the recognized value in view.
 */
function Recognized({ field, id, unit, onUse, origin = fieldOrigin(field), agrees = offeredAgrees(field) }: {
  field: ReviewField; id: string; unit: string; onUse: () => void;
  /** For the serving, which is an amount and its unit together: its origin, and whether the reading agrees, count both. */
  origin?: FieldOrigin; agrees?: boolean;
}) {
  if (field.offered) {
    // The photo read exactly what the person typed: nothing to choose between, so no swap is offered.
    if (agrees) return <span className="mt-1 block text-xs text-muted" data-testid={`offered-${id}`}>The photo reads the same: {field.offered}{unit}.</span>;
    return (
      <span className="mt-1 block text-xs text-muted" data-testid={`offered-${id}`}>
        The photo reads {field.offered}{unit}. Your value is kept.{" "}
        <button type="button" className="font-medium text-accent-ink underline" onClick={onUse} data-testid={`use-offered-${id}`}>Use {field.offered}{unit}</button>
      </span>
    );
  }
  if (origin === "corrected" || origin === "cleared") return <span className="mt-1 block text-xs text-muted" data-testid={`recognized-${id}`}>The photo read {field.initial}{unit}.{origin === "cleared" ? " You removed it." : ""}</span>;
  return null;
}

export function LabelImage({ preparedUrl, originalUrl }: { preparedUrl: string; originalUrl: string | null }) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [fullSize, setFullSize] = useState(false);
  return (
    <div className="sticky top-0 z-10 space-y-2 bg-[var(--bg)] py-2 md:top-4">
      <div className="max-h-[35vh] overflow-auto rounded-lg border border-line md:max-h-[75vh]">
        {/* eslint-disable-next-line @next/next/no-img-element -- the user's own file, held only in this browser */}
        <img data-testid="review-image" src={showOriginal && originalUrl ? originalUrl : preparedUrl} alt="The label you scanned" className={fullSize ? "block max-w-none" : "block w-full"} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => setFullSize((v) => !v)}>{fullSize ? "Fit to width" : "Zoom to full size"}</Button>
        {originalUrl && <Button type="button" size="sm" variant="secondary" onClick={() => setShowOriginal((v) => !v)}>{showOriginal ? "Show scanned image" : "Show original photo"}</Button>}
      </div>
    </div>
  );
}

/** CR-0023 (F4): what the saved confirmation of a correction adds: how each value was entered, and the way back to the meal. */
interface SavedCorrection { rows: OriginRow[]; record: FoodDto; addHref: string; logHref: string; meal: MealType }

function SavedFood({ food, logHref, onScanAnother, correction = null, back = null }: { food: FoodDto; /** Add food, for the day and meal it was scanned for. */ logHref: string; onScanAnother: () => void; correction?: SavedCorrection | null; back?: { addHref: string; logHref: string; meal: MealType } | null }) {
  const serving = food.servings.find((s) => s.isDefault) ?? food.servings[0];
  const unit = food.basisUnit === "ML" ? "ml" : "g";
  const perServing = serving ? scaleNutrients(food.per100, serving.amount) : null;
  const row = (values: Nutrients, key: NutrientKey) => {
    const value = values[key];
    if (value == null) return "Not reported";
    return key === "kcal" ? `${fmtKcal(value)} kcal` : `${fmtG(value)} g`;
  };
  return (
    <div className="space-y-4" data-testid="saved-food">
      <Card className="border-up/40 p-4">
        <p className="font-medium" role="status">{correction ? `Saved to My foods, as your corrected version of ${providerName(correction.record.source === "USDA" ? "USDA" : "OPEN_FOOD_FACTS")} ${correction.record.sourceId}. It hasn't been added to your diary.` : "Saved to My foods. It hasn't been added to your diary."}</p>
        {/* CR-0023 (F6): how each value was entered is stored nowhere, for a scanned food as for any other, and this says so. */}
        <p className="mt-1 text-xs text-muted" data-testid="saved-provenance">You confirmed these values against the label. That records your check, not independent verification. It appears as one of your foods from now on{correction ? ", and the record you corrected isn't changed" : ""}. {ORIGIN_NOT_RECORDED_TEXT}</p>
        <p className="mt-1 text-lg font-semibold" data-testid="saved-name">{food.name}</p>
        {food.brand && <p className="text-sm text-muted">{food.brand}</p>}
      </Card>
      <Card className="p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 font-normal">Saved nutrition</th>
              {serving && perServing && <th className="py-1 text-right font-normal">{serving.label}</th>}
              <th className="py-1 text-right font-normal">Per 100 {unit}</th>
            </tr>
          </thead>
          <tbody>
            {NUTRIENT_KEYS.map((key) => (
              <tr key={key}>
                <td className="py-1 text-muted">{NUTRIENT_LABELS[key]}</td>
                {perServing && <td className="py-1 text-right">{row(perServing, key)}</td>}
                <td className="py-1 text-right" data-testid={`saved-per100-${key}`}>{row(food.per100, key)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {correction && (
        // CR-0023 (F4, F-c2): how each value was entered, shown here while this page is open. It isn't stored with the food
        // (owner decision F-2), so it can't be shown again later, and the card says so.
        <Card className="p-4" data-testid="saved-origins">
          <h3 className="mb-2 font-medium">How each value was entered</h3>
          <table className="w-full text-sm">
            <tbody>
              {correction.rows.map((r) => (
                <tr key={r.key} className="align-top">
                  <td className="py-1 pr-2 text-muted">{r.label}</td>
                  <td className="py-1 pr-2 [overflow-wrap:anywhere]">{r.value}</td>
                  <td className="py-1 text-right text-xs" data-testid={`saved-origin-${r.key}`} data-value-origin={r.origin}>{ORIGIN_TEXT[r.origin]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted" data-testid="saved-origins-note">Shown now only. {ORIGIN_NOT_RECORDED_TEXT} {CANT_VERIFY_TEXT}</p>
        </Card>
      )}
      {correction ? (
        <div className="flex flex-wrap gap-2">
          <Link href={correction.addHref} className={buttonClass("primary")} data-testid="saved-back-to-meal">Back to {MEAL_LABELS[correction.meal]}</Link>
          <Link href={correction.logHref} className={buttonClass("secondary")} data-testid="saved-log-now">Log it now</Link>
          <Link href="/nutrition" className={buttonClass("secondary")}>Back to nutrition</Link>
        </div>
      ) : back ? (
        // CR-0024: a new food keeps the meal it was being added to.
        <div className="flex flex-wrap gap-2">
          <Link href={back.addHref} className={buttonClass("primary")} data-testid="saved-back-to-meal">Back to {MEAL_LABELS[back.meal]}</Link>
          <Link href={back.logHref} className={buttonClass("secondary")} data-testid="saved-log-now">Log it now</Link>
          <Link href="/nutrition" className={buttonClass("secondary")}>Back to nutrition</Link>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link href={logHref} className={buttonClass("primary")} data-testid="saved-add">Add to diary</Link>
          <Button variant="secondary" onClick={onScanAnother}>Scan another label</Button>
          <Link href="/nutrition" className={buttonClass("secondary")}>Back to nutrition</Link>
        </div>
      )}
    </div>
  );
}

// ─── CR-0023 (F3, F4): the label beside the record ──────────────────────────

const UNITS: Record<CompareField, string> = { servingSize: "", servingsPerContainer: "", kcal: " kcal", protein: " g", carbs: " g", fat: " g", fiber: " g" };
/** Calories as whole numbers; grams to one decimal (two for a gap smaller than that). A missing value is never 0. */
const shown = (field: CompareField, value: number) => (field === "kcal" ? fmtKcal(value) : Math.abs(value) < 0.1 && value !== 0 ? String(round(value, 2)) : fmtG(value));

/** The record's value on the label's basis, or why there isn't one. Never a number when the two can't be compared. */
function RecordCell({ field, value, unit }: { field: CompareField; value: ComparedValue; unit: string }) {
  if (value.state === "not_comparable") return <span className="text-muted">—</span>;
  if (value.record === null) return <span className="text-muted">Not in the record</span>;
  return <span className="num">{shown(field, value.record)}{unit}</span>;
}

/** The difference, in words. A gap the label's rounding explains is "same", never a difference (F3). */
function DifferenceCell({ field, value, unit }: { field: CompareField; value: ComparedValue; unit: string }) {
  switch (value.state) {
    case "same": return <span className="text-muted">{value.rounded ? "Same after rounding" : "Same"}</span>;
    case "differs": return <span className="num font-medium text-warn">{value.difference! > 0 ? "+" : "−"}{shown(field, Math.abs(value.difference!))}{unit}</span>;
    case "label_only": return <span className="text-muted">Only on your label</span>;
    case "record_only": return <span className="text-muted">Your label is empty</span>;
    case "not_comparable": return <span className="text-muted">Can&apos;t be compared</span>;
    default: return <span className="text-muted">—</span>;
  }
}

function CompareRow({ field, title, comparison, unit, children }: { field: CompareField; title: string; comparison: Comparison | null; unit: string; children: React.ReactNode }) {
  const value = comparison?.fields[field] ?? null;
  return (
    <tr className={cx("align-top", value?.state === "differs" && "bg-warn/12")} data-testid={`compare-${field}`} data-state={value?.state ?? "none"}>
      <td className="py-2 pr-2">
        <span className="mb-1 block text-sm font-medium">{title}</span>
        {children}
      </td>
      {/* On a phone the table's heading scrolls away under the photo, so each row names its two numbers again (for the eye
          only: the column headings already name them for a screen reader). */}
      <td className="py-2 pr-2 text-xs sm:pt-8">
        <span aria-hidden className="block h-6 text-[11px] leading-5 text-muted sm:hidden">The record</span>
        <span data-testid={`compare-record-${field}`}>{value ? <RecordCell field={field} value={value} unit={unit} /> : <span className="text-muted">—</span>}</span>
      </td>
      <td className="py-2 text-xs sm:pt-8">
        <span aria-hidden className="block h-6 text-[11px] leading-5 text-muted sm:hidden">Difference</span>
        <span data-testid={`compare-difference-${field}`}>{value ? <DifferenceCell field={field} value={value} unit={unit} /> : <span className="text-muted">—</span>}</span>
      </td>
    </tr>
  );
}

export function LabelReview({ extraction: read, notice, source, rescanNote, preparedUrl, originalUrl, rescanLabel = "Scan this image again", onRescan, onScanAnother, onSavingChange, correction = null, newFood = null, destination = null }: {
  extraction: LabelExtraction;
  notice: string;
  /** Where these values were read: the provider, this server, or a PDF's own text (RC-07). */
  source: LabelSource;
  /** Where scanning again would read the image; null when scanning isn't set up. */
  rescanNote: string | null;
  preparedUrl: string;
  /** The photo before it was cropped or scaled, when that differs. */
  originalUrl: string | null;
  rescanLabel?: string;
  onRescan: () => void;
  onScanAnother: () => void;
  /** So the page around this can stop someone leaving in the middle of a save. */
  onSavingChange?: (saving: boolean) => void;
  /** CR-0023 (F4): the provider's record this label corrects. Null for a plain scan, which behaves as it always has. */
  correction?: ReviewCorrection | null;
  /** CR-0024: a new food for a barcode no provider knows. Null otherwise. */
  newFood?: ReviewNewFood | null;
  /** A plain scan opened from Add food: the day and meal its food is for. */
  destination?: { date: string; meal: MealType } | null;
}) {
  const router = useRouter();
  // Only values the label supports are filled in, whichever reader produced them (see holdBackUnsupported).
  const extraction = useMemo(() => holdBackUnsupported(read), [read]);
  // CR-0023 (F-c7): the record's name and brand, as the save accepts them. Nothing else of the record enters the form.
  const record = correction?.record ?? null;
  const recordText = useMemo(() => (record ? { name: record.name.slice(0, 120), brand: (record.brand ?? "").slice(0, 80) } : null), [record]);
  const recordCode = record ? record.barcode ?? (record.source === "OPEN_FOOD_FACTS" && /^\d{6,14}$/.test(record.sourceId) ? record.sourceId : null) : null;
  const draftKey = record ? recordKey(record) : newFood ? barcodeDraftKey(newFood.barcode) : null;
  // CR-0024: a new food has no record: nothing stands for its name and brand but what the person types.
  const noRecordText = useMemo(() => ({ name: "", brand: "" }), []);
  const baseText = recordText ?? (newFood ? noRecordText : null);
  // CR-0023 (F-c11): the correction's draft, shared with the manual form. What the person typed there is laid over this
  // reading and never overwritten by it. Kept in a ref: the form below is the working copy, written back after each change.
  const stored = useRef<CorrectionDraft | null>(null);
  const cleared = useRef(false);
  const [draft, setDraftState] = useState<ReviewDraft>(() => {
    const fresh = buildReviewDraft(extraction);
    if (!draftKey || !baseText) return fresh;
    stored.current = loadDraft(draftKey) ?? emptyDraft(draftKey);
    const merged = applyCorrectionDraft(fresh, stored.current, baseText);
    if (record) return merged;
    // CR-0024: a new food's name and brand are the reading's until the person types their own.
    const typedHere = stored.current.fields;
    return { ...merged, name: isPersons(typedHere.name) ? merged.name : fresh.name, brand: isPersons(typedHere.brand) ? merged.brand : fresh.brand };
  });
  const [freshServingLabel] = useState(() => buildReviewDraft(extraction).servingLabel);
  const [confirmedValues, setConfirmedValues] = useState(false);
  const [confirmedWarnings, setConfirmedWarnings] = useState(false);
  const [confirmedIdentity, setConfirmedIdentity] = useState(false);
  const [saving, setSaving] = useState(false);
  // CR-0023: saved, and on the way to the amount step for the saved food: where that step is, so it can still be reached
  // by hand if the page doesn't change on its own.
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const leaving = leavingTo !== null;
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<FoodDto | null>(null);
  const submitted = useRef(false);
  // One per review: retrying a save can't create a second food.
  const [idempotencyKey] = useState(newIdempotencyKey);

  // CR-0023 (F4): a correction's save names the record it corrects and carries its barcode (a barcode the person typed in
  // the manual form, if they did). Both are checked by the server; neither says anything about how a value was entered.
  // A barcode typed in the manual form is used only when it's one the save accepts; otherwise the record's own.
  const [typedBarcode] = useState(() => { const code = stored.current?.fields.barcode?.value.trim() ?? ""; return /^\d{6,14}$/.test(code) ? code : null; });
  const savedBarcode = typedBarcode ?? recordCode;
  const extras = useMemo(() => (record && record.source !== "CUSTOM" ? { correctionOf: { source: record.source, sourceId: record.sourceId }, barcode: savedBarcode } : newFood ? { barcode: typedBarcode ?? newFood.barcode } : {}), [record, savedBarcode, newFood, typedBarcode]);
  const validation = useMemo(() => validateReview(draft, source, extras), [draft, source, extras]);
  const flags = useMemo(() => reviewFlags(draft, extraction), [draft, extraction]);
  const preview = useMemo(() => savePreview(validation), [validation]);
  const side = useMemo(() => (record ? labelSideOf(draft) : null), [record, draft]);
  const comparison = useMemo(() => (record && side ? compareWithRecord(side, record) : null), [record, side]);
  const problemFor = (field: string) => validation.problems.find((p) => p.field === field)?.message;
  const per100Unit = draft.columns[draft.active]?.basis === "per_100g" ? "g" : draft.columns[draft.active]?.basis === "per_100ml" ? "ml" : null;

  // CR-0023 (F-c11): after every change the draft is written back for the manual form, until it's saved or cancelled.
  useEffect(() => {
    if (!draftKey || !baseText || !stored.current || cleared.current) return;
    stored.current = correctionDraftFromReview(draft, stored.current, { ...baseText, servingLabel: freshServingLabel });
    saveDraft(stored.current); // fails soft where this tab's storage is blocked
  }, [draft, draftKey, baseText, freshServingLabel]);

  /** Any change needs confirming again, as the person agreed to the values they saw. */
  const setDraft = (update: (current: ReviewDraft) => ReviewDraft) => {
    if (submitted.current) return; // what's on screen must stay what was sent
    setDraftState(update);
    setConfirmedValues(false);
    setConfirmedWarnings(false);
    setSaveError(null);
  };
  const setNutrient = (key: NutrientKey, value: string) => setDraft((d) => ({
    ...d,
    columns: d.columns.map((c, i) => (i === d.active ? { ...c, nutrients: { ...c.nutrients, [key]: { ...c.nutrients[key], value } } } : c)),
  }));
  const takeNutrientReading = (key: NutrientKey) => setDraft((d) => ({
    ...d,
    columns: d.columns.map((c, i) => (i === d.active ? { ...c, nutrients: { ...c.nutrients, [key]: acceptOffered(c.nutrients[key]) } } : c)),
  }));
  const setBasis = (basis: UsableBasis) => {
    // CR-0023: the manual column's values move to the basis the person says they're on, and aren't left under the old one.
    const old = draft.columns[draft.active]?.basis;
    if (stored.current && old && old !== "other" && old !== basis && !draft.columns.some((c, i) => i !== draft.active && c.basis === old)) stored.current = withoutBasis(stored.current, old);
    setDraft((d) => ({ ...d, columns: d.columns.map((c, i) => (i === d.active ? { ...c, basis } : c)) }));
  };

  const column = draft.columns[draft.active];
  const manual = isManualColumn(draft, draft.active);
  // CR-0023 (F-c9): a photo showing another product's barcode needs the person's own say-so that it's the same product.
  const identityDiffers = correction?.identity.state === "different";
  const canSave = validation.payload !== null && confirmedValues && (flags.length === 0 || confirmedWarnings) && (!identityDiffers || confirmedIdentity) && !saving && !leaving;
  const logHref = (food: FoodDto) => (correction ? `/nutrition/add?${new URLSearchParams({ date: correction.date, meal: correction.meal, open: food.id, ...(correction.qty ? { qty: correction.qty } : {}) })}` : newFood ? `/nutrition/add?${new URLSearchParams({ date: newFood.date, meal: newFood.meal, open: food.id })}` : `/nutrition/add?${new URLSearchParams({ ...(destination ? { date: destination.date, meal: destination.meal } : {}), open: food.id })}`);

  /** `log` (a correction only): after the save, go on to the amount step for the saved food. Saving never logs anything. */
  const save = async (log = false) => {
    if (!canSave || submitted.current || !validation.payload) return; // a second click can't send a second request
    submitted.current = true;
    setSaving(true);
    onSavingChange?.(true);
    setSaveError(null);
    try {
      const { food } = await api<{ food: FoodDto }>("POST", "/api/foods", validation.payload, { idempotencyKey, timeoutMs: SAVE_TIMEOUT_MS });
      // CR-0023 (F-c11): saved, so nothing of the correction is left behind in this tab.
      if (draftKey) { cleared.current = true; clearDraft(draftKey); }
      if ((correction || newFood) && log) {
        // CR-0023 (F-c3, owner F-4): the amount step for the saved food, in the same day and meal, with the servings chosen
        // before the correction. Nothing is in the diary until the person presses Add there.
        setLeavingTo(logHref(food));
        router.push(logHref(food));
        return;
      }
      setSaved(food);
    } catch (err) {
      submitted.current = false;
      setSaveError(saveFailureMessage(err));
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  if (saved) {
    return <SavedFood food={saved} logHref={logHref(saved)} onScanAnother={onScanAnother} back={newFood ? { addHref: newFood.addHref, logHref: logHref(saved), meal: newFood.meal } : null} correction={correction && recordText ? { rows: originRows(draft, recordText), record: correction.record, addHref: correction.addHref, logHref: logHref(saved), meal: correction.meal } : null} />;
  }

  const textOrigin = (value: string, standard: string): ValueOrigin => (value.trim() === "" ? "unavailable" : value.trim() === standard.trim() ? "record" : "manual");
  const servingField = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-2">
        <Input data-testid="input-serving-amount" aria-label="Serving size" inputMode="decimal" value={draft.servingAmount.value} aria-invalid={Boolean(problemFor("servingAmount"))} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingAmount: { ...d.servingAmount, value } })); }} />
        <Select data-testid="input-serving-unit" aria-label="Serving unit" value={draft.servingUnit} onChange={(e) => { const value = e.target.value as BasisUnit | ""; setDraft((d) => ({ ...d, servingUnit: value })); }}>
          <option value="">Choose</option>
          <option value="G">g</option>
          <option value="ML">ml</option>
        </Select>
      </div>
      <span className="mt-1 flex flex-wrap items-center gap-2"><OriginBadge field={servingOrigin(draft)} testId="origin-serving" /></span>
      <Recognized field={draft.servingAmount} id="serving" unit={draft.initialServingUnit === "ML" ? " ml" : draft.initialServingUnit === "G" ? " g" : ""}
        origin={servingOrigin(draft)} agrees={offeredAgrees(draft.servingAmount) && draft.servingUnit === draft.initialServingUnit}
        onUse={() => setDraft((d) => ({ ...d, servingAmount: acceptOffered(d.servingAmount), servingUnit: d.initialServingUnit || d.servingUnit }))} />
      <Evidence field={draft.servingAmount} />
      {problemFor("servingAmount") && <span className="mt-1 block text-xs text-down">{problemFor("servingAmount")}</span>}
      {problemFor("servingUnit") && <span className="mt-1 block text-xs text-down" data-testid="serving-unit-problem">{problemFor("servingUnit")}</span>}
      {per100Unit && draft.servingAmount.value.trim() === "" && (
        <Button type="button" size="sm" variant="secondary" className="mt-1" onClick={() => setDraft((d) => ({
          ...d,
          servingLabel: `100 ${per100Unit}`,
          servingAmount: { ...d.servingAmount, value: "100" },
          servingUnit: per100Unit === "ml" ? "ML" : "G",
        }))}>Use 100 {per100Unit} as the serving</Button>
      )}
    </>
  );

  return (
    <ReadLabel.Provider value={source}>
    <Correcting.Provider value={correction !== null || newFood !== null}>
    <div className="grid gap-4 md:relative md:left-1/2 md:w-[min(calc(100vw-2rem),64rem)] md:-translate-x-1/2 md:grid-cols-2 md:items-start">
      <LabelImage preparedUrl={preparedUrl} originalUrl={originalUrl} />

      <div className="min-w-0 space-y-4" data-testid="scan-result">
        <Card className="border-warn/60 p-4">
          <p className="font-medium text-warn" role="status">{notice}</p>
          <p className="mt-1 text-sm text-muted">Nothing has been saved. Compare each value with the label, and correct anything that&apos;s wrong.</p>
        </Card>

        {correction && (
          // CR-0023 (F-c9): whether the same barcode is in the picture. It's about the package only, never the values.
          <Card className={cx("p-4 text-sm", identityDiffers && "border-warn/60")} data-testid="identity-result" data-identity={correction.identity.state}>
            <p role="status">{identityText(correction.identity)}</p>
          </Card>
        )}

        <fieldset disabled={saving || leaving} className="min-w-0 space-y-4" data-testid="review-form">
        <Card className="space-y-3 p-4">
          <Field label="Product name" error={problemFor("name")}>
            <Input data-testid="input-name" value={draft.name.value} maxLength={200} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, name: { ...d.name, value } })); }} />
            <span className="mt-1 flex flex-wrap items-center gap-2">{recordText ? <RecordBadge origin={textOrigin(draft.name.value, recordText.name)} testId="origin-name" /> : <OriginBadge field={draft.name} testId="origin-name" readsThisField={readsNameAndBrand(source)} />}</span>
            <Evidence field={draft.name} />
          </Field>
          <Field label="Brand" hint="Optional" error={problemFor("brand")}>
            <Input data-testid="input-brand" value={draft.brand.value} maxLength={200} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, brand: { ...d.brand, value } })); }} />
            <span className="mt-1 flex flex-wrap items-center gap-2">{recordText ? <RecordBadge origin={textOrigin(draft.brand.value, recordText.brand)} testId="origin-brand" /> : <OriginBadge field={draft.brand} readsThisField={readsNameAndBrand(source)} />}</span>
            <Evidence field={draft.brand} />
          </Field>
        </Card>

        {correction ? (
          // CR-0023 (F4): in a correction the serving's size and the container's servings sit in the comparison table below.
          <Card className="space-y-3 p-4">
            <Field label="Serving name" hint="Such as 1 cup or 2 biscuits" error={problemFor("servingLabel")}>
              <Input data-testid="input-serving-label" value={draft.servingLabel} maxLength={80} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingLabel: value })); }} />
            </Field>
          </Card>
        ) : (
        <Card className="space-y-3 p-4">
          <h3 className="font-medium">Serving</h3>
          <Field label="Serving name" hint="Such as 1 cup or 2 biscuits" error={problemFor("servingLabel")}>
            <Input data-testid="input-serving-label" value={draft.servingLabel} maxLength={80} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingLabel: value })); }} />
          </Field>
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <Field label="Serving size" error={problemFor("servingAmount")}>
              <Input data-testid="input-serving-amount" inputMode="decimal" value={draft.servingAmount.value} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingAmount: { ...d.servingAmount, value } })); }} />
            </Field>
            <Field label="Unit">
              <Select data-testid="input-serving-unit" value={draft.servingUnit} onChange={(e) => { const value = e.target.value as BasisUnit | ""; setDraft((d) => ({ ...d, servingUnit: value })); }}>
                <option value="">Choose</option>
                <option value="G">g</option>
                <option value="ML">ml</option>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2"><OriginBadge field={servingOrigin(draft)} testId="origin-serving" /></div>
          <Evidence field={draft.servingAmount} />
          {problemFor("servingUnit") && <p className="text-xs text-down" data-testid="serving-unit-problem">{problemFor("servingUnit")}</p>}
          {per100Unit && draft.servingAmount.value.trim() === "" && (
            <Button type="button" size="sm" variant="secondary" onClick={() => setDraft((d) => ({
              ...d,
              servingLabel: `100 ${per100Unit}`,
              servingAmount: { ...d.servingAmount, value: "100" },
              servingUnit: per100Unit === "ml" ? "ML" : "G",
            }))}>Use 100 {per100Unit} as the serving</Button>
          )}
          {/* CR-0023 (F-c15): it used to be read, shown and dropped ("It isn't saved with the food"). It's saved now, as the manual form saves it. */}
          <Field label="Servings per container" hint="Optional, from the label. Adds “1 container” as a serving." error={problemFor("servingsPerContainer")}>
            <Input data-testid="input-servings-per-container" inputMode="decimal" value={draft.servingsPerContainer.value} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingsPerContainer: { ...d.servingsPerContainer, value } })); }} />
            <span className="mt-1 flex flex-wrap items-center gap-2"><OriginBadge field={draft.servingsPerContainer} testId="origin-servings-per-container" /></span>
            <Evidence field={draft.servingsPerContainer} />
          </Field>
        </Card>
        )}

        <Card className="space-y-3 p-4">
          <h3 className="font-medium">Nutrition column to save</h3>
          <div role="radiogroup" aria-label="Nutrition column to save" className="space-y-2">
            {draft.columns.map((c, i) => {
              const isManual = isManualColumn(draft, i);
              const label = isManual ? "Enter the values myself" : `${BASIS_LABELS[c.basis]}${c.printedHeading ? ` (printed: ${c.printedHeading})` : ""}`;
              return (
                <label key={i} className={cx("flex items-start gap-2 rounded-lg border border-line p-2 text-sm", c.basis === "other" && "opacity-60")}>
                  <input type="radio" name="label-column" className="mt-1" disabled={c.basis === "other"} checked={draft.active === i} onChange={() => setDraft((d) => ({ ...d, active: i }))} />
                  <span>{label}{c.basis === "other" && !isManual ? " can't be saved directly" : ""}</span>
                </label>
              );
            })}
          </div>
          {problemFor("column") && <p className="text-xs text-down">{problemFor("column")}</p>}
          {manual && column && (
            <Field label="These values are">
              <Select data-testid="input-manual-basis" value={column.basis} onChange={(e) => setBasis(e.target.value as UsableBasis)}>
                {manualBases().map((basis) => <option key={basis} value={basis}>{BASIS_LABELS[basis]}</option>)}
              </Select>
            </Field>
          )}
          {/* CR-0023 (F-c11): values typed by hand on a basis this label has no column for wait in the manual column. */}
          {correction && !manual && draft.columns.length > 1 && NUTRIENT_KEYS.some((k) => draft.columns[draft.columns.length - 1].nutrients[k].value.trim() !== "") && (
            <p className="text-xs text-muted" data-testid="carried-in-manual-column">Values you entered by hand are under “Enter the values myself”: this label has no column on their basis, and they weren&apos;t converted.</p>
          )}
        </Card>

        {column && correction && (
          // CR-0023 (F3, F4): ONE table: the label's editable value with where it came from, the record's value on the same
          // basis, and the difference. No record number and no highlight where the two can't be compared, and the reason in
          // words. Nothing from the record is ever put into the label's column.
          <Card className="space-y-3 p-4" data-testid="comparison">
            <h3 className="font-medium">Your label beside the record</h3>
            {comparison?.notComparable
              ? <p className="rounded-lg bg-surface-2 p-2.5 text-xs" data-testid="comparison-not-comparable">{comparison.notComparable}</p>
              : comparison?.basis && <p className="text-xs text-muted" data-testid="comparison-basis">Nutrition is compared with {comparison.basis}. Calories within 0.5, and grams within the precision your label prints, count as the same.</p>}
            <table className="w-full table-fixed text-sm" data-testid="comparison-table">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="w-1/2 py-1 font-normal">Your label ({BASIS_LABELS[column.basis].toLowerCase()})</th>
                  <th className="py-1 pr-2 font-normal">The record</th>
                  <th className="py-1 font-normal">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <CompareRow field="servingSize" title="Serving size" comparison={comparison} unit={record?.basisUnit === "ML" ? " ml" : " g"}>{servingField}</CompareRow>
                <CompareRow field="servingsPerContainer" title="Servings per container" comparison={comparison} unit="">
                  <Input data-testid="input-servings-per-container" aria-label="Servings per container" inputMode="decimal" value={draft.servingsPerContainer.value} aria-invalid={Boolean(problemFor("servingsPerContainer"))} onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, servingsPerContainer: { ...d.servingsPerContainer, value } })); }} />
                  <span className="mt-1 flex flex-wrap items-center gap-2"><OriginBadge field={draft.servingsPerContainer} testId="origin-servings-per-container" /></span>
                  <Recognized field={draft.servingsPerContainer} id="servings-per-container" unit="" onUse={() => setDraft((d) => ({ ...d, servingsPerContainer: acceptOffered(d.servingsPerContainer) }))} />
                  <Evidence field={draft.servingsPerContainer} />
                  <span className="mt-1 block text-xs text-muted">Optional. Adds “1 container” as a serving.</span>
                  {problemFor("servingsPerContainer") && <span className="mt-1 block text-xs text-down">{problemFor("servingsPerContainer")}</span>}
                </CompareRow>
                {NUTRIENT_KEYS.map((key) => {
                  const field = column.nutrients[key];
                  const flagged = flags.filter((f) => flagTargets(f, draft.active, key));
                  return (
                    <CompareRow key={key} field={key} title={`${NUTRIENT_LABELS[key]} (${NUTRIENT_UNITS[key]})${key === "fiber" ? ", optional" : ""}`} comparison={comparison} unit={UNITS[key]}>
                      <Input data-testid={`input-${key}`} aria-label={NUTRIENT_LABELS[key]} inputMode="decimal" value={field.value} placeholder={fieldOrigin(field) === "missing" || fieldOrigin(field) === "unreadable" ? "Empty" : undefined} aria-invalid={flagged.length > 0 || Boolean(problemFor(key))} className={flagged.length > 0 ? "border-warn" : undefined} onChange={(e) => setNutrient(key, e.target.value)} />
                      <span className="mt-1 flex flex-wrap items-center gap-2"><OriginBadge field={field} testId={`origin-${key}`} /></span>
                      <Recognized field={field} id={key} unit={UNITS[key]} onUse={() => takeNutrientReading(key)} />
                      <Evidence field={field} />
                      {flagged.map((f, i) => <span key={i} data-testid={`flag-${key}`} className="mt-1 block text-xs text-warn">{f.message}</span>)}
                      {problemFor(key) && <span className="mt-1 block text-xs text-down">{problemFor(key)}</span>}
                    </CompareRow>
                  );
                })}
              </tbody>
            </table>
            {comparison?.container && (
              // The whole container: the label's total is derived, and said to be. The record's only when it has its own.
              <p className="num text-xs text-muted" data-testid="comparison-container">
                Whole container ({fmtG(comparison.container.servings)} servings{comparison.container.amount !== null && comparison.container.unit ? ` = ${fmtG(comparison.container.amount)} ${comparison.container.unit === "ML" ? "ml" : "g"}` : ""}), worked out from your label (one serving × servings):{" "}
                {comparison.container.label
                  ? `${NUTRIENT_KEYS.map((k) => { const v = comparison.container!.label![k]; return `${k === "kcal" && v !== null ? "" : `${NUTRIENT_LABELS[k].toLowerCase()} `}${v === null ? "not given" : k === "kcal" ? `${fmtKcal(v)} kcal` : `${fmtG(v)} g`}`; }).join(" · ")}.`
                  : "not worked out, as the serving isn't in this column's unit."}
                {comparison.container.record
                  ? ` The record's own container (${fmtG(comparison.container.recordAmount)} ${record?.basisUnit === "ML" ? "ml" : "g"}): ${fmtKcal(comparison.container.record.kcal)} kcal.`
                  : " The record states no container of its own."}
              </p>
            )}
            {/* F-c13 (owner F-6): the label's other lines have nowhere to go yet, and the review says so. */}
            <p className="text-xs text-muted" data-testid="unsupported-nutrients">{UNSUPPORTED_NUTRIENTS_TEXT}</p>
          </Card>
        )}

        {column && !correction && (
          <Card className="space-y-3 p-4" data-testid="nutrient-form">
            <h3 className="font-medium">{BASIS_LABELS[column.basis]}</h3>
            {NUTRIENT_KEYS.map((key) => {
              const field = column.nutrients[key];
              const flagged = flags.filter((f) => flagTargets(f, draft.active, key));
              return (
                <Field key={key} label={`${NUTRIENT_LABELS[key]} (${NUTRIENT_UNITS[key]})${key === "fiber" ? ", optional" : ""}`} error={problemFor(key)}>
                  <Input data-testid={`input-${key}`} inputMode="decimal" value={field.value} placeholder={fieldOrigin(field) === "missing" || fieldOrigin(field) === "unreadable" ? "Empty" : undefined} aria-invalid={flagged.length > 0} className={flagged.length > 0 ? "border-warn" : undefined} onChange={(e) => setNutrient(key, e.target.value)} />
                  <span className="mt-1 flex flex-wrap items-center gap-2"><OriginBadge field={field} testId={`origin-${key}`} /></span>
                  <Evidence field={field} />
                  {flagged.map((f, i) => <span key={i} data-testid={`flag-${key}`} className="mt-1 block text-xs text-warn">{f.message}</span>)}
                </Field>
              );
            })}
          </Card>
        )}

        {draft.columns.some((c, i) => i !== draft.active && !isManualColumn(draft, i)) && (
          <Card className="p-4" data-testid="other-columns">
            <h3 className="mb-2 font-medium">Other columns on this label</h3>
            {extraction.columns.map((c, i) => (i === draft.active ? null : (
              <dl key={i} className="mb-3 last:mb-0">
                <dt className="text-sm font-medium">{BASIS_LABELS[c.basis]}{c.printedHeading ? ` (printed: ${c.printedHeading})` : ""}</dt>
                {NUTRIENT_KEYS.map((key) => (
                  <dd key={key} className="flex justify-between gap-4 py-0.5 text-sm">
                    <span className="text-muted">{NUTRIENT_LABELS[key]}</span>
                    <span>{c[key].status === "read" ? c[key].printed : c[key].status === "absent" ? <span className="text-muted">{MISSING_LABEL[source].badge}</span> : <span className="text-warn">Couldn&apos;t read</span>}</span>
                  </dd>
                ))}
              </dl>
            )))}
          </Card>
        )}

        {flags.length > 0 && (
          <Card className="border-warn/60 p-4" data-testid="scan-flags">
            <h3 className="mb-2 font-medium">Check these</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {flags.map((flag, i) => <li key={i}>{flag.message}</li>)}
            </ul>
          </Card>
        )}

        {validation.problems.length > 0 && (
          <Card className="p-4" data-testid="save-blockers">
            <h3 className="mb-2 font-medium">Needed before saving</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {validation.problems.map((p, i) => <li key={i}>{p.message}</li>)}
            </ul>
          </Card>
        )}

        {preview && (
          <Card className="space-y-3 p-4" data-testid="save-preview">
            <h3 className="font-medium">This is what will be saved</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 font-normal"><span className="sr-only">Nutrient</span></th>
                  <th className="py-1 text-right font-normal">{preview.label} ({preview.amount} {preview.unit})</th>
                  <th className="py-1 text-right font-normal">Per 100 {preview.unit}</th>
                </tr>
              </thead>
              <tbody>
                {NUTRIENT_KEYS.map((key) => {
                  const show = (values: Nutrients) => (values[key] == null ? "Not reported" : key === "kcal" ? `${fmtKcal(values[key])} kcal` : `${fmtG(values[key])} g`);
                  return (
                    <tr key={key}>
                      <td className="py-1 text-muted">{NUTRIENT_LABELS[key]}</td>
                      <td className="py-1 text-right" data-testid={`preview-serving-${key}`}>{show(preview.serving)}</td>
                      <td className="py-1 text-right" data-testid={`preview-per100-${key}`}>{show(preview.per100)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {/* CR-0023 (F-c15): the container serving that will be saved with the food, when the label gives its servings. */}
            {preview.whole && <p className="num text-xs text-muted" data-testid="preview-container">Also saved as a serving: 1 container ({fmtG(preview.whole.servings)} servings = {fmtG(preview.whole.amount)} {preview.unit}), {fmtKcal(preview.whole.values.kcal)} kcal.</p>}
            <label className="flex items-start gap-2 text-sm">
              <input data-testid="confirm-values" type="checkbox" className="mt-1" checked={confirmedValues} onChange={(e) => setConfirmedValues(e.target.checked)} />
              <span>I compared these values with the label, and they&apos;re correct.</span>
            </label>
            {flags.length > 0 && (
              <label className="flex items-start gap-2 text-sm">
                <input data-testid="confirm-warnings" type="checkbox" className="mt-1" checked={confirmedWarnings} onChange={(e) => setConfirmedWarnings(e.target.checked)} />
                <span>I checked the warning{flags.length === 1 ? "" : "s"} above, and want to save anyway.</span>
              </label>
            )}
            {identityDiffers && (
              <label className="flex items-start gap-2 text-sm">
                <input data-testid="confirm-identity" type="checkbox" className="mt-1" checked={confirmedIdentity} onChange={(e) => setConfirmedIdentity(e.target.checked)} />
                <span>The photo shows a different barcode. I checked: this label is from the product I&apos;m correcting.</span>
              </label>
            )}
            {newFood && <p className="num text-xs text-muted" data-testid="preview-barcode">Saved with barcode {typedBarcode ?? newFood.barcode}, as your own private food.</p>}
            {/* CR-0023 (F4): what else the save carries: the record's barcode, and which record this corrects. */}
            {correction && savedBarcode && <p className="num text-xs text-muted" data-testid="preview-barcode">Saved with barcode {savedBarcode}, as your corrected version of {providerName(correction.record.source === "USDA" ? "USDA" : "OPEN_FOOD_FACTS")} {correction.record.sourceId}. That record isn&apos;t changed.</p>}
          </Card>
        )}
        </fieldset>

        {saving && <p className="text-sm text-muted" role="status" data-testid="saving-note">Saving these values. They can&apos;t be changed until this finishes.</p>}
        {leavingTo && <p className="text-sm text-muted" role="status" data-testid="leaving-note">Saved to My foods. Opening the amount step: nothing is in your diary until you press Add there. <Link href={leavingTo} className="font-medium text-accent-ink underline" data-testid="leaving-open">Open it now</Link></p>}
        <ErrorText>{saveError}</ErrorText>

        {correction ? (
          <>
            {/* CR-0023 (F4): fixed, word for word, and in view from the start (not only once every value is filled in).
                A tick records the person's own check, and nothing more. */}
            <p className="text-xs text-muted" data-testid="cant-verify">{CANT_VERIFY_TEXT}</p>
            {/* CR-0023 (F4, owner F-4): two saves. Neither creates a diary entry: "Save and log it" goes on to the amount step. */}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button data-testid="save-food-log" onClick={() => void save(true)} disabled={!canSave}>{saving ? "Saving…" : "Save and log it"}</Button>
              <Button data-testid="save-food" variant="secondary" onClick={() => void save(false)} disabled={!canSave}>{saving ? "Saving…" : "Save to My Foods only"}</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={saving || leaving} onClick={onRescan}>{rescanLabel}</Button>
              <Button variant="secondary" disabled={saving || leaving} onClick={onScanAnother} data-testid="correction-another-photo">Try another photo</Button>
              <Link href={correction.manualHref} className={buttonClass("secondary")} aria-disabled={saving || leaving} onClick={(e) => { if (saving || leaving) e.preventDefault(); }} data-testid="correction-enter-manually">Enter manually instead</Link>
              {/* Cancelling clears the correction's draft, as saving does (F-c11), and goes back to the meal. Nothing was saved. */}
              <Link href={correction.addHref} className={buttonClass("ghost")} aria-disabled={saving || leaving} data-testid="correction-cancel"
                onClick={(e) => { if (saving || leaving) { e.preventDefault(); return; } if (draftKey) { cleared.current = true; clearDraft(draftKey); } }}>Cancel</Link>
            </div>
            <p className="text-sm text-muted" data-testid="rescan-note">{rescanNote ? `${rescanNote} ` : ""}Saving doesn&apos;t add anything to your diary: “Save and log it” opens the amount step for {MEAL_LABELS[correction.meal]}, where you press Add. What you typed or changed here goes with you to “Enter manually instead”.</p>
          </>
        ) : newFood ? (
          <>
            <p className="text-xs text-muted" data-testid="cant-verify">{CANT_VERIFY_TEXT}</p>
            {/* CR-0024: the same two saves as a correction. Neither creates a diary entry: "Save and log it" goes on to the amount step. */}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button data-testid="save-food-log" onClick={() => void save(true)} disabled={!canSave}>{saving ? "Saving…" : "Save and log it"}</Button>
              <Button data-testid="save-food" variant="secondary" onClick={() => void save(false)} disabled={!canSave}>{saving ? "Saving…" : "Save to My Foods only"}</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={saving || leaving} onClick={onRescan}>{rescanLabel}</Button>
              <Button variant="secondary" disabled={saving || leaving} onClick={onScanAnother}>Try another photo</Button>
              <Link href={newFood.manualHref} className={buttonClass("secondary")} aria-disabled={saving || leaving} onClick={(e) => { if (saving || leaving) e.preventDefault(); }} data-testid="new-food-enter-manually">Enter manually instead</Link>
              <Link href={newFood.addHref} className={buttonClass("ghost")} aria-disabled={saving || leaving} data-testid="new-food-cancel"
                onClick={(e) => { if (saving || leaving) { e.preventDefault(); return; } if (draftKey) { cleared.current = true; clearDraft(draftKey); } }}>Cancel</Link>
            </div>
            <p className="text-sm text-muted" data-testid="rescan-note">{rescanNote ? `${rescanNote} ` : ""}Saving doesn&apos;t add anything to your diary: “Save and log it” opens the amount step for {MEAL_LABELS[newFood.meal]}, where you press Add.</p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button data-testid="save-food" onClick={() => void save()} disabled={!canSave}>{saving ? "Saving…" : "Save to My foods"}</Button>
              <Button variant="secondary" disabled={saving} onClick={onRescan}>{rescanLabel}</Button>
              <Button variant="secondary" disabled={saving} onClick={onScanAnother}>Scan another label</Button>
            </div>
            <p className="text-sm text-muted" data-testid="rescan-note">{rescanNote ? `${rescanNote} ` : ""}Saving doesn&apos;t add anything to your diary.</p>
          </>
        )}
      </div>
    </div>
    </Correcting.Provider>
    </ReadLabel.Provider>
  );
}
