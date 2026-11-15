import { describe, expect, it } from "vitest";
import { barcodeDraftKey, clearDraft, emptyDraft, loadDraft, parseRecordKey, saveDraft, typeValue } from "./correction-draft";

// CR-0024: a new food for an unknown barcode shares one draft between its label review and its manual form.
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe("CR-0024: the draft of a new food, keyed by its barcode", () => {
  it("is kept and read back for a barcode of 6 to 14 digits", () => {
    const storage = memory();
    const key = barcodeDraftKey("0073497602460");
    expect(saveDraft(typeValue(emptyDraft(key), "per_serving.kcal", "130"), storage)).toBe(true);
    expect(loadDraft(key, storage)?.fields["per_serving.kcal"]).toMatchObject({ value: "130", origin: "manual" });
    clearDraft(key, storage);
    expect(loadDraft(key, storage)).toBeNull();
  });
  it("refuses any other key", () => {
    const storage = memory();
    for (const key of ["BARCODE:12345", "BARCODE:123456789012345", "BARCODE:00734976024a0", "SOMETHING:0073497602460"]) {
      expect(saveDraft(typeValue(emptyDraft(key), "per_serving.kcal", "130"), storage)).toBe(false);
      expect(loadDraft(key, storage)).toBeNull();
    }
  });
  it("is never a record to correct", () => {
    expect(parseRecordKey(barcodeDraftKey("0073497602460"))).toBeNull();
  });
});
