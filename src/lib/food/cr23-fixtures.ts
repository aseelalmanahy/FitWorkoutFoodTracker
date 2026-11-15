/**
 * CR-0023: recorded real data, for unit tests only. Copied by hand from the evidence files named beside each one, so the
 * tests need no file outside `src`. Nothing here is made up, and the owner's photos themselves are never committed.
 */
import type { LabelExtraction } from "@/lib/label-extraction";
import type { FoodDto } from "@/lib/server/foods/service";

/**
 * The Open Food Facts record for the owner's product (Realgood chicken strips, barcode 00850036168058), exactly as the
 * app returned it: docs/qa-evidence/CR-0023/before/food-barcode-response.json, `body.food`.
 */
export const REALGOOD_RECORD: FoodDto = {
  id: "cmwcbq1f80015vu5g4w18pgll",
  source: "OPEN_FOOD_FACTS",
  sourceId: "0850036168058",
  name: "Lightly Breaded Chicken Breast Strips",
  brand: "Realgood Foods Co.",
  barcode: "0850036168058",
  dataType: "Packaged",
  basisUnit: "G",
  per100: { kcal: 160.714, protein: 20.283, carbs: 4.409, fat: 6.173, fiber: 0.882 },
  servings: [
    { id: "cmwcbq1fa0017vu5g8z9w8xai", label: "1 serving · 1 portion (113.398 g)", amount: 113.398, isDefault: true },
    { id: "cmwcbq1fb0019vu5gv9tekszu", label: "100 g", amount: 100, isDefault: false },
  ],
  isCustom: false,
  complete: true,
  revision: "rev_2ba7b7f370864f467207cc7f",
  fetchedAt: "2026-11-11T16:18:49.650Z",
  stale: false,
  origin: "world.openfoodfacts.org",
};

/**
 * What the owner's package prints, as recorded in docs/qa-evidence/CR-0023/trace/label-owner-pipeline.json
 * (`printedValues`) and docs/qa-evidence/CR-0023/trace/food-ui-before.md: "Serving size 4oz (112g)", "5 servings per
 * container", "Calories 170", "Total Fat 6g", "Total Carbohydrate 5g", "Dietary Fiber 1g", "Protein 23g".
 */
export const REALGOOD_PRINTED = { servingAmount: "112", servingUnit: "G", servingsPerContainer: "5", kcal: "170", protein: "23", carbs: "5", fat: "6", fiber: "1" } as const;

const absent = { status: "absent", value: null, printed: null, reason: null } as const;
const absentNutrient = { status: "absent", value: null, unit: null, printed: null, reason: null } as const;

/**
 * What text recognition read from the owner's whole-package photo (1500 × 1500), after the values the label doesn't
 * support are held back: docs/qa-evidence/CR-0023/trace/label-owner-pipeline.json, `result.afterHoldBack`. The serving
 * size wasn't read; everything else was. Text recognition never reads a name or a brand.
 */
export const REALGOOD_READ_WHOLE_PACKAGE: LabelExtraction = {
  isNutritionLabel: true,
  productName: absent,
  brand: absent,
  servingSize: { status: "unreadable", amount: null, unit: null, printed: "doz (1 129)", reason: "The amount and unit of a serving couldn't be read with certainty." },
  servingsPerContainer: { status: "read", value: 5, printed: "5 servings per container", reason: null },
  columns: [{
    basis: "per_serving",
    printedHeading: null,
    kcal: { status: "read", value: 170, unit: "kcal", printed: "Calories 170", reason: null },
    protein: { status: "read", value: 23, unit: "g", printed: "23g", reason: null },
    carbs: { status: "read", value: 5, unit: "g", printed: "5g", reason: null },
    fat: { status: "read", value: 6, unit: "g", printed: "6g", reason: null },
    fiber: { status: "read", value: 1, unit: "g", printed: "1g", reason: null },
  }],
};

/**
 * What it read from the same label cropped small (252 × 476): docs/qa-evidence/CR-0023/trace/label-owner-cropped.json,
 * `result`. Two values read, one not certain, two not found, and no serving size.
 */
export const REALGOOD_READ_CROPPED: LabelExtraction = {
  isNutritionLabel: true,
  productName: absent,
  brand: absent,
  servingSize: { status: "unreadable", amount: null, unit: null, printed: "doz (1129)", reason: "The amount and unit of a serving couldn't be read with certainty." },
  servingsPerContainer: { status: "read", value: 5, printed: "5 servings per container", reason: null },
  columns: [{
    basis: "per_serving",
    printedHeading: null,
    kcal: { status: "read", value: 170, unit: "kcal", printed: "Calories 170", reason: null },
    protein: { status: "read", value: 23, unit: "g", printed: "23g", reason: null },
    carbs: { status: "unreadable", value: null, unit: null, printed: "5g", reason: "Read differently in different attempts, or only once, so it isn't certain. Please check the label." },
    fat: absentNutrient,
    fiber: absentNutrient,
  }],
};
