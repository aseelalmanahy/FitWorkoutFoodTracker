import { describe, expect, it } from "vitest";
import {
  acceptRecognized, CANT_VERIFY_TEXT, clearDraft, emptyDraft, formFromDraft, formMark, formMarkText, hiddenFromForm, isEmptyDraft, isPersons, loadDraft, mergeField, mergeRecognized,
  ORIGIN_TEXT, parseCarriedQuantity, parseRecordKey, recordKey, RECORD_UNCHANGED_TEXT, reviveDraft, saveDraft, typeInForm, typeValue, UNSUPPORTED_NUTRIENTS_TEXT, withoutBasis, type CorrectionDraft,
} from "./correction-draft";
import { prefillFrom } from "./own-version";
import { REALGOOD_RECORD } from "./cr23-fixtures";

const KEY = recordKey(REALGOOD_RECORD);
const start = () => emptyDraft(KEY);
/** A stand-in for sessionStorage. */
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
};
const blocked = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => { throw new Error("SecurityError"); } };

describe("CR-0023: which record a draft is for", () => {
  it("is keyed by source and source id", () => {
    expect(KEY).toBe("OPEN_FOOD_FACTS:0850036168058");
    expect(parseRecordKey(KEY)).toEqual({ source: "OPEN_FOOD_FACTS", sourceId: "0850036168058" });
    expect(parseRecordKey("USDA:171705")).toEqual({ source: "USDA", sourceId: "171705" });
  });
  it.each(["", "CUSTOM:1", "OPEN_FOOD_FACTS:", "OPEN_FOOD_FACTS:abc", "USDA:1; drop", "usda:1", "USDA:123456789012345678901", "OPEN_FOOD_FACTS:1:2", null, undefined, 5, ["USDA:1"]])("refuses %j", (raw) => {
    expect(parseRecordKey(raw)).toBeNull();
  });
});

describe("CR-0023: the words for where a value came from", () => {
  it("are the owner's five, and a record's", () => {
    expect(ORIGIN_TEXT).toEqual({
      recognized: "Recognized from image", manual: "Entered manually", edited: "Recognized, then edited", unavailable: "Not available", unrecorded: "Origin not recorded", record: "From the record",
    });
    expect(RECORD_UNCHANGED_TEXT).toBe("From the record, unchanged");
  });
  it("never say a value is verified, checked or right", () => {
    for (const text of [...Object.values(ORIGIN_TEXT), RECORD_UNCHANGED_TEXT, UNSUPPORTED_NUTRIENTS_TEXT]) expect(text).not.toMatch(/verified|accurate|confirmed|correct\b|guarantee/i);
    expect(CANT_VERIFY_TEXT).toBe("The app can't verify a label. A photo shows what was printed on one package; it doesn't prove the values are right.");
    expect(CANT_VERIFY_TEXT).not.toMatch(/\bverified\b/i);
  });
});

describe("CR-0023 F-c11: a value the person types", () => {
  it("is manual, with nothing recognized beside it", () => {
    const d = typeValue(start(), "per_serving.kcal", "175");
    expect(d.fields["per_serving.kcal"]).toEqual({ value: "175", origin: "manual", recognized: null });
    expect(isPersons(d.fields["per_serving.kcal"])).toBe(true);
  });
  it("typing nothing where nothing was is no entry at all (missing, never 0)", () => {
    expect(isEmptyDraft(typeValue(start(), "per_serving.fiber", ""))).toBe(true);
    expect(isEmptyDraft(typeValue(typeValue(start(), "per_serving.fiber", "2"), "per_serving.fiber", "  "))).toBe(true);
  });
  it("changes a recognized value into an edited one, keeping what was recognized; putting it back undoes that", () => {
    const read = mergeRecognized(start(), { "per_serving.kcal": "170" });
    const edited = typeValue(read, "per_serving.kcal", "175");
    expect(edited.fields["per_serving.kcal"]).toEqual({ value: "175", origin: "edited", recognized: "170" });
    expect(typeValue(edited, "per_serving.kcal", "170.0").fields["per_serving.kcal"]).toMatchObject({ origin: "recognized", recognized: "170" });
  });
  it("a recognized value the person removes stays known as removed, with what was recognized", () => {
    const d = typeValue(mergeRecognized(start(), { "per_serving.fat": "6" }), "per_serving.fat", "");
    expect(d.fields["per_serving.fat"]).toEqual({ value: "", origin: "edited", recognized: "6" });
  });
  it("doesn't change the draft it was given", () => {
    const before = start();
    typeValue(before, "name", "Mine");
    expect(before.fields).toEqual({});
  });
});

describe("CR-0023 F-c11: a recognized value NEVER overwrites a value the person typed", () => {
  it("the typed value stays, marked manual, with the photo's reading offered beside it", () => {
    const typed = typeValue(start(), "per_serving.kcal", "175");
    const merged = mergeRecognized(typed, { "per_serving.kcal": "170", "per_serving.protein": "23" });
    expect(merged.fields["per_serving.kcal"]).toEqual({ value: "175", origin: "manual", recognized: "170" });
    expect(merged.fields["per_serving.protein"]).toEqual({ value: "23", origin: "recognized", recognized: "23" });
  });
  it("holds whatever the photo reads, and however many photos are read", () => {
    let d = typeValue(start(), "per_serving.kcal", "175");
    for (const reading of ["170", "0", "9999", null, "175"]) {
      d = mergeRecognized(d, { "per_serving.kcal": reading });
      expect(d.fields["per_serving.kcal"]?.value).toBe("175");
      expect(d.fields["per_serving.kcal"]?.origin).toBe("manual");
    }
  });
  it("the person can take the photo's reading instead, and only then does it replace theirs", () => {
    const merged = mergeRecognized(typeValue(start(), "per_serving.kcal", "175"), { "per_serving.kcal": "170" });
    expect(acceptRecognized(merged, "per_serving.kcal").fields["per_serving.kcal"]).toEqual({ value: "170", origin: "recognized", recognized: "170" });
    expect(acceptRecognized(start(), "per_serving.kcal")).toEqual(start()); // nothing offered, nothing changes
  });
  it("a value the person changed after one photo survives the next photo too", () => {
    const edited = typeValue(mergeRecognized(start(), { "per_serving.kcal": "180" }), "per_serving.kcal", "170");
    expect(mergeRecognized(edited, { "per_serving.kcal": "180" }).fields["per_serving.kcal"]).toEqual({ value: "170", origin: "edited", recognized: "180" });
    expect(mergeRecognized(edited, { "per_serving.kcal": "170" }).fields["per_serving.kcal"]).toEqual({ value: "170", origin: "recognized", recognized: "170" });
    // A photo that reads nothing for it: the value is the person's alone.
    expect(mergeRecognized(edited, { "per_serving.kcal": null }).fields["per_serving.kcal"]).toEqual({ value: "170", origin: "manual", recognized: null });
  });
  it("a new photo replaces only what an earlier photo supplied and the person never touched", () => {
    const first = mergeRecognized(start(), { "per_serving.kcal": "170", "per_serving.fat": "6" });
    const second = mergeRecognized(first, { "per_serving.kcal": "160", "per_serving.fat": null });
    expect(second.fields["per_serving.kcal"]).toEqual({ value: "160", origin: "recognized", recognized: "160" });
    expect(second.fields["per_serving.fat"]).toBeUndefined(); // not read this time: empty, never 0, and not the old photo's
  });
  it("nothing read is nothing: no entry, never an empty or zero value", () => {
    expect(mergeField(undefined, null)).toBeUndefined();
    expect(mergeField(undefined, "  ")).toBeUndefined();
    expect(mergeField(undefined, "0")).toEqual({ value: "0", origin: "recognized", recognized: "0" }); // a 0 that was read is a reading
  });
  it("the values of one basis can be dropped whole, leaving the rest (the review's manual column, moved to another basis)", () => {
    const d = typeValue(typeValue(typeValue(start(), "per_serving.kcal", "170"), "per_100g.kcal", "152"), "name", "Mine");
    const dropped = withoutBasis(d, "per_serving");
    expect(dropped.fields["per_serving.kcal"]).toBeUndefined();
    expect(dropped.fields["per_100g.kcal"]).toEqual(d.fields["per_100g.kcal"]);
    expect(dropped.fields.name).toEqual(d.fields.name);
    expect(d.fields["per_serving.kcal"]).toBeDefined(); // the draft it was given isn't changed
  });
  it("leaves fields the reader doesn't look for alone", () => {
    const d = typeValue(typeValue(start(), "barcode", "0850036168058"), "per_100g.kcal", "152");
    const merged = mergeRecognized(d, { "per_serving.kcal": "170" });
    expect(merged.fields.barcode).toEqual(d.fields.barcode);
    expect(merged.fields["per_100g.kcal"]).toEqual(d.fields["per_100g.kcal"]);
  });
});

describe("CR-0023 F5: the manual form starts from the draft", () => {
  const prefilled = prefillFrom(REALGOOD_RECORD);

  it("with no draft, it is the record's own values", () => {
    expect(prefilled).toMatchObject({ servingAmount: "113.4", kcal: "182.2", protein: "23", carbs: "5", fat: "7", fiber: "1" });
    expect(formFromDraft(prefilled, null)).toEqual({ form: prefilled, typed: new Set() });
    expect(formFromDraft(prefilled, start()).form).toEqual(prefilled);
  });

  it("a typed value is laid over the record's, and survives as typed", () => {
    const { form, typed } = formFromDraft(prefilled, typeInForm(start(), "kcal", "170", "G"));
    expect(form.kcal).toBe("170");
    expect(form.protein).toBe("23"); // still the record's
    expect([...typed]).toEqual(["kcal"]);
  });

  it("a serving size from the draft makes the record's per-serving values not apply: they're cleared, not kept as the new size's", () => {
    let d = typeInForm(start(), "servingAmount", "112", "G");
    d = typeInForm(d, "kcal", "170", "G");
    expect(d.fields.servingUnit).toMatchObject({ value: "G" });
    const { form } = formFromDraft(prefilled, d);
    expect(form).toMatchObject({ servingAmount: "112", kcal: "170", protein: "", carbs: "", fat: "", fiber: "" });
  });

  it("values a photo read arrive with the draft, and a serving in the other unit is never taken", () => {
    const fromPhoto = mergeRecognized(start(), { servingAmount: "250", servingUnit: "ML", "per_serving.kcal": "170", "per_serving.protein": "23", servingsPerContainer: "5" });
    const { form } = formFromDraft(prefilled, fromPhoto);
    expect(form.servingAmount).toBe("113.4"); // 250 ml isn't 250 g
    expect(form).toMatchObject({ kcal: "170", protein: "23", perContainer: "5" });
  });

  it("per-100 values from a photo review aren't put into per-serving boxes, and aren't lost", () => {
    const d = typeValue(start(), "per_100g.kcal", "152");
    expect(formFromDraft(prefilled, d).form.kcal).toBe("182.2");
    expect(hiddenFromForm(d)).toEqual(["per_100g"]);
    expect(hiddenFromForm(typeInForm(start(), "kcal", "170", "G"))).toEqual([]);
    expect(hiddenFromForm(null)).toEqual([]);
  });

  it("clearing the serving size drops its unit with it", () => {
    const d = typeInForm(typeInForm(start(), "servingAmount", "112", "G"), "servingAmount", "", "G");
    expect(d.fields.servingAmount).toBeUndefined();
    expect(d.fields.servingUnit).toBeUndefined();
  });
});

describe("CR-0023 F-c11: switching editors loses nothing", () => {
  it("typed by hand, then a photo is read, then back to the form: the typed value is there throughout", () => {
    const prefilled = prefillFrom(REALGOOD_RECORD);
    const store = memory();
    // 1. The manual form: calories typed.
    let draft: CorrectionDraft = typeInForm(start(), "kcal", "175", "G");
    expect(saveDraft(draft, store)).toBe(true);
    // 2. The photo editor opens on the same record and reads 170.
    draft = mergeRecognized(loadDraft(KEY, store)!, { "per_serving.kcal": "170", "per_serving.protein": "23", servingsPerContainer: "5" });
    expect(draft.fields["per_serving.kcal"]).toEqual({ value: "175", origin: "manual", recognized: "170" });
    saveDraft(draft, store);
    // 3. Back to the manual form.
    const back = formFromDraft(prefilled, loadDraft(KEY, store));
    expect(back.form.kcal).toBe("175");
    expect(back.form.protein).toBe("23");
    expect(back.form.perContainer).toBe("5");
  });
});

describe("CR-0023 F-c12: the mark beside a value in the manual form", () => {
  it("a prefilled value is the record's until it's changed, and never passes as the person's", () => {
    expect(formMark({ mode: "correct", value: "182.2", baseline: "182.2", touched: false })).toBe("record");
    expect(formMarkText("record")).toBe("From the record, unchanged");
    const typed = typeValue(start(), "per_serving.kcal", "170").fields["per_serving.kcal"];
    expect(formMark({ mode: "correct", value: "170", baseline: "182.2", entry: typed, touched: true })).toBe("manual");
    expect(formMarkText("manual")).toBe("Entered manually");
  });
  it("a value carried from a photo says so", () => {
    const read = mergeRecognized(start(), { "per_serving.kcal": "170" });
    expect(formMark({ mode: "correct", value: "170", baseline: "182.2", entry: read.fields["per_serving.kcal"], touched: false })).toBe("recognized");
    const edited = typeValue(read, "per_serving.kcal", "172").fields["per_serving.kcal"];
    expect(formMarkText(formMark({ mode: "correct", value: "172", baseline: "182.2", entry: edited, touched: true }))).toBe("Recognized, then edited");
  });
  it("an empty box is empty: no origin is claimed for nothing", () => {
    expect(formMark({ mode: "correct", value: "", baseline: "", touched: false })).toBe("empty");
    expect(formMark({ mode: "edit", value: " ", baseline: "5", touched: true })).toBe("empty");
  });
  it("editing a food the person already owns: how it was entered was never recorded, until they change it", () => {
    expect(formMark({ mode: "edit", value: "60", baseline: "60", touched: false })).toBe("unrecorded");
    expect(formMarkText("unrecorded")).toBe("Origin not recorded");
    expect(formMark({ mode: "edit", value: "65", baseline: "60", touched: true })).toBe("manual");
  });
});

describe("CR-0023: the draft in this tab's storage fails soft", () => {
  const draft = typeValue(start(), "per_serving.kcal", "175");

  it("is kept per record, and read back exactly", () => {
    const store = memory();
    expect(saveDraft(draft, store)).toBe(true);
    expect([...store.data.keys()]).toEqual(["fit:correction-draft:v1:OPEN_FOOD_FACTS:0850036168058"]);
    expect(loadDraft(KEY, store)).toEqual(draft);
    expect(loadDraft("USDA:171705", store)).toBeNull(); // another record's draft is another draft
  });

  it("saving or cancelling clears it; an emptied draft leaves nothing behind", () => {
    const store = memory();
    saveDraft(draft, store);
    clearDraft(KEY, store);
    expect(loadDraft(KEY, store)).toBeNull();
    saveDraft(draft, store);
    saveDraft(typeValue(draft, "per_serving.kcal", ""), store);
    expect(store.data.size).toBe(0);
  });

  it("blocked storage (private mode): nothing throws, nothing is carried, and the editors carry on", () => {
    expect(saveDraft(draft, blocked)).toBe(false);
    expect(loadDraft(KEY, blocked)).toBeNull();
    expect(() => clearDraft(KEY, blocked)).not.toThrow();
    expect(saveDraft(draft, null)).toBe(false);
    expect(loadDraft(KEY, null)).toBeNull();
    expect(() => clearDraft(KEY, null)).not.toThrow();
    // No window here (as on the server): the default storage is simply absent.
    expect(loadDraft(KEY)).toBeNull();
    expect(saveDraft(draft)).toBe(false);
  });

  it("what's read back is checked: a damaged or foreign entry is dropped, never trusted", () => {
    const store = memory();
    store.setItem("fit:correction-draft:v1:" + KEY, "{not json");
    expect(loadDraft(KEY, store)).toBeNull();
    expect(reviveDraft({ version: 2, record: KEY, fields: {} }, KEY)).toBeNull();
    expect(reviveDraft({ version: 1, record: "USDA:1", fields: {} }, KEY)).toBeNull();
    expect(reviveDraft("x", KEY)).toBeNull();
    const revived = reviveDraft({ version: 1, record: KEY, fields: {
      "per_serving.kcal": { value: "175", origin: "manual", recognized: null },
      "per_serving.fat": { value: "6", origin: "verified", recognized: null },      // not an origin this app has
      "per_serving.carbs": { value: 5, origin: "manual", recognized: null },         // not text
      "per_serving.protein": { value: "23", origin: "recognized", recognized: null }, // recognized, but from what?
      "sodium": { value: "310", origin: "manual", recognized: null },                // not a field this app stores
      name: { value: "x".repeat(201), origin: "manual", recognized: null },
    } }, KEY);
    expect(revived?.fields).toEqual({ "per_serving.kcal": { value: "175", origin: "manual", recognized: null } });
  });

  it("a key that isn't a record's is never read or written", () => {
    const store = memory();
    expect(saveDraft({ version: 1, record: "anything", fields: draft.fields }, store)).toBe(false);
    expect(store.data.size).toBe(0);
    expect(loadDraft("anything", store)).toBeNull();
  });
});

describe("CR-0023 F-c3: the quantity carried to the log step", () => {
  it.each(["1", "2", "0.5", "2.25", "5000"])("%s servings is carried", (raw) => expect(parseCarriedQuantity(raw)).toBe(raw));
  it.each(["", "0", "0.00", "-1", "abc", "1e3", "5001", "12345", "1.234", "1,5", " 2", null, undefined, 2, ["2"]])("%j isn't", (raw) => expect(parseCarriedQuantity(raw)).toBeNull());
});
