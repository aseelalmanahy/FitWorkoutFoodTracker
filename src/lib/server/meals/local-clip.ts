import "server-only";
import path from "node:path";
import type { LabelImage } from "@/lib/server/labels/extractor";
import type { MEAL_CATEGORIES } from "@/lib/meal-identification";
import type { MealIdentifier } from "./identifier";
import SPEC from "./local-model.json";
import { localMealModelProblem } from "./local-model-files";

export { localMealModelProblem };

/**
 * Meal-photo suggestions on this server, with no paid service and no network request (AI-02): CLIP ViT-B/32 (MIT),
 * at a pinned revision, from the Git-ignored .cache/models folder (scripts/meal-model-fetch.cjs), its files checked
 * against their recorded SHA-256 before first use. Enabled by MEAL_RECOGNITION=local.
 *
 * It compares the whole photo with a fixed list of dishes and foods, so it names one main dish, as "possible", with
 * the closest alternatives in its note; other foods on the plate aren't listed. It says nothing about amounts or
 * nutrition, which the person chooses from the food database, as with any suggestion. Measured in the app on 35 labelled
 * Wikimedia Commons photos (local-clip.test.ts): the right food first in 23 (66%), among the three named in 30 (86%),
 * about 0.1 s a photo on this machine. One, a small steak on a large plate, was taken for no food at all.
 */
export const LOCAL_MEAL_ID = `local:clip-vit-base-patch32@${SPEC.revision.slice(0, 7)}`;

// The Food-101 dishes and everyday foods, with the category the review screen shows. Names avoid amount words
// ("cupcakes", not "cup cakes"), which the meal schema rejects.
type MealCategory = (typeof MEAL_CATEGORIES)[number];
const FOODS: [string, MealCategory][] = [
  ["apple pie", "dessert"], ["baby back ribs", "meat"], ["baklava", "dessert"], ["beef carpaccio", "meat"], ["beef tartare", "meat"],
  ["beet salad", "vegetable"], ["beignets", "dessert"], ["bibimbap", "mixed_dish"], ["bread pudding", "dessert"], ["breakfast burrito", "mixed_dish"],
  ["bruschetta", "grain"], ["caesar salad", "mixed_dish"], ["cannoli", "dessert"], ["caprese salad", "mixed_dish"], ["carrot cake", "dessert"],
  ["ceviche", "fish"], ["cheesecake", "dessert"], ["cheese plate", "dairy"], ["chicken curry", "mixed_dish"], ["chicken quesadilla", "mixed_dish"],
  ["chicken wings", "meat"], ["chocolate cake", "dessert"], ["chocolate mousse", "dessert"], ["churros", "dessert"], ["clam chowder", "mixed_dish"],
  ["club sandwich", "mixed_dish"], ["crab cakes", "fish"], ["creme brulee", "dessert"], ["croque madame", "mixed_dish"], ["cupcakes", "dessert"],
  ["deviled eggs", "egg"], ["donuts", "dessert"], ["dumplings", "mixed_dish"], ["edamame", "legume"], ["eggs benedict", "egg"],
  ["escargots", "other"], ["falafel", "legume"], ["filet mignon", "meat"], ["fish and chips", "mixed_dish"], ["foie gras", "meat"],
  ["french fries", "vegetable"], ["french onion soup", "mixed_dish"], ["french toast", "grain"], ["fried calamari", "fish"], ["fried rice", "grain"],
  ["frozen yogurt", "dessert"], ["garlic bread", "grain"], ["gnocchi", "grain"], ["greek salad", "mixed_dish"], ["grilled cheese sandwich", "mixed_dish"],
  ["grilled salmon", "fish"], ["guacamole", "sauce"], ["gyoza", "mixed_dish"], ["hamburger", "mixed_dish"], ["hot and sour soup", "mixed_dish"],
  ["hot dog", "mixed_dish"], ["huevos rancheros", "egg"], ["hummus", "legume"], ["ice cream", "dessert"], ["lasagna", "mixed_dish"],
  ["lobster bisque", "mixed_dish"], ["lobster roll sandwich", "mixed_dish"], ["macaroni and cheese", "mixed_dish"], ["macarons", "dessert"], ["miso soup", "mixed_dish"],
  ["mussels", "fish"], ["nachos", "mixed_dish"], ["omelette", "egg"], ["onion rings", "vegetable"], ["oysters", "fish"],
  ["pad thai", "mixed_dish"], ["paella", "mixed_dish"], ["pancakes", "grain"], ["panna cotta", "dessert"], ["peking duck", "meat"],
  ["pho", "mixed_dish"], ["pizza", "mixed_dish"], ["pork chop", "meat"], ["poutine", "mixed_dish"], ["prime rib", "meat"],
  ["pulled pork sandwich", "mixed_dish"], ["ramen", "mixed_dish"], ["ravioli", "grain"], ["red velvet cake", "dessert"], ["risotto", "grain"],
  ["samosa", "mixed_dish"], ["sashimi", "fish"], ["scallops", "fish"], ["seaweed salad", "vegetable"], ["shrimp and grits", "mixed_dish"],
  ["spaghetti bolognese", "mixed_dish"], ["spaghetti carbonara", "mixed_dish"], ["spring rolls", "mixed_dish"], ["steak", "meat"], ["strawberry shortcake", "dessert"],
  ["sushi", "fish"], ["tacos", "mixed_dish"], ["takoyaki", "mixed_dish"], ["tiramisu", "dessert"], ["tuna tartare", "fish"], ["waffles", "grain"],
  ["apple", "fruit"], ["banana", "fruit"], ["orange", "fruit"], ["grapes", "fruit"], ["strawberries", "fruit"], ["broccoli", "vegetable"],
  ["carrots", "vegetable"], ["green salad", "vegetable"], ["white rice", "grain"], ["bread", "grain"], ["boiled eggs", "egg"],
  ["chicken breast", "meat"], ["oatmeal", "grain"], ["yogurt", "dairy"], ["spaghetti", "grain"],
];
// Things a photo might show instead of food, so "no food here" can be said rather than a dish forced.
const NOT_FOOD = ["a document or receipt", "a person's face", "a pet", "a landscape", "a room", "an empty plate", "a screenshot"];
/**
 * MEAL-AI-01 to 03 (reviews GR-0007 to GR-0009): what a photo shows when it isn't a meal to name. The first pass ranks
 * dishes exactly as before (LABELS); a second pass asks the same photo against the same choices plus these kinds, and
 * the photo is a meal only if the second pass's first choice is a dish or a meal in a container. No photo is singled
 * out: these are kinds of things, and their words were chosen on the development photos (see the evaluation notes in
 * docs/qa-evidence/CR-0010/).
 */
export const NON_MEAL_KINDS = {
  /** Sealed product packaging, including a package printed with a picture of food, which isn't a meal. */
  packaging: ["a food package", "a box or bag of packaged food", "a package with a picture of food printed on it"],
  /** Nutrition labels, ingredient lists and barcodes. */
  label: ["a nutrition facts label", "the printed text on a food package", "a product label", "a barcode"],
  /** Menus, and food printed in an advertisement, a poster or a book, rather than photographed on a table. */
  printed: ["a restaurant menu", "a printed advertisement or poster with food", "a page of a cookbook or magazine"],
  /** Things and places that aren't food. */
  scene: ["a vehicle", "a bicycle", "a plant or flower", "a building or a shop", "a drawing or an illustration", "an object", "supermarket shelves with products"],
} as const;
/** A genuine meal that a container is part of: these count as food, so a lunch box isn't rejected for its box (MEAL-AI-02). */
export const MEAL_IN_CONTAINER = ["a lunch box with food in it", "a tray with a meal on it", "a takeaway container with food in it", "an airline meal"];
/** Kept for existing callers: every packaging and label choice. */
export const PACKAGING = [...NON_MEAL_KINDS.packaging, ...NON_MEAL_KINDS.label];
export const LOCAL_MEAL_FOODS = FOODS.map(([name]) => name);

/**
 * MEAL-AI-03: when the first pass's best dish has less than this probability, no dish is named: the person is told the
 * meal couldn't be identified and adds the foods. Chosen on the development photos only (CR-0010), never on the
 * independent validation set: there, at 0.2, wrong dish names fell from 10 to 6 and right ones from 23 to 21, and
 * non-meals named as a dish from 14 to 9, while 24 of 65 meals were left for the person (0.25 left 30 of 65).
 */
export const DISH_MIN_PROBABILITY = 0.2;

/**
 * GR-0011: the dishes after the first are offered too, as choices, when at least this likely. On V3 (now development
 * data) the right dish was second in 9 of the 24 wrong first names; nothing is chosen for the person.
 */
export const ALTERNATIVE_MIN_PROBABILITY = 0.05;
/**
 * GR-0011: a second food on the plate (MEAL-AI-04, mixed meals). The model names one dish for the whole photo, so the
 * photo is also read in five overlapping parts (its four corners and its centre, each 60% of each side); a dish that is
 * the clear first choice of a part, at least this likely, and isn't already among the photo's own choices, is offered
 * as another food, up to two. Chosen on V3, now development data (GR-0011): at 0.5, 2 of 105 meals got another food,
 * both doubtful; at 0.3, 11 did, with french fries beside fish and chips, rice beside a curry, oysters in a bento, and
 * also wrong ones (peking duck beside ramen, lobster bisque beside paella). They are offered, never chosen.
 */
export const PART_MIN_PROBABILITY = 0.3;
const MAX_EXTRA_FOODS = 2;

type Classifier = (image: unknown, labels: string[], options: { hypothesis_template: string }) => Promise<{ label: string; score: number }[]>;
type Raw = { width: number; height: number; crop(box: [number, number, number, number]): Promise<Raw> };
let ready: Promise<{ classify: Classifier; RawImage: { fromBlob(b: Blob): Promise<Raw> } }> | null = null;

function load() {
  ready ??= (async () => {
    const problem = localMealModelProblem();
    if (problem) throw new Error(problem);
    const { env, pipeline, RawImage } = await import("@huggingface/transformers");
    env.cacheDir = path.join(process.cwd(), ".cache", "models");
    env.allowRemoteModels = false; // never a download at run time
    const classify = (await pipeline("zero-shot-image-classification", SPEC.model, { revision: SPEC.revision, dtype: SPEC.dtype as "q8" })) as unknown as Classifier;
    return { classify, RawImage: RawImage as unknown as { fromBlob(b: Blob): Promise<Raw> } };
  })().catch((err) => { ready = null; throw err; });
  return ready;
}

const LABELS = [...FOODS.map(([name]) => `${name}, a type of food`), ...NOT_FOOD];
const NON_MEAL = (Object.entries(NON_MEAL_KINDS) as [keyof typeof NON_MEAL_KINDS, readonly string[]][]).flatMap(([kind, labels]) => labels.map((label) => [label, kind] as const));
const SECOND_PASS = [...LABELS, ...NON_MEAL.map(([label]) => label), ...MEAL_IN_CONTAINER];
const dishOf = (label: string) => label.replace(/, a type of food$/, "");

/** What the photo is taken to be: classification (meal or not, and what kind) apart from identification (which dish). */
export type MealPhotoReading = {
  kind: "meal" | "meal_in_container" | "not_food" | keyof typeof NON_MEAL_KINDS;
  /** The dish named, or null: not a meal, or abstained because no dish was likely enough. */
  dish: string | null;
  abstained: boolean;
  /** For evaluation: the first pass's best three dishes and their probabilities, and the second pass's first choice. */
  ranked: { dish: string; p: number }[];
  secondPass: string;
  /** GR-0011: other foods, each the clear first choice of part of the photo (mixed meals). Empty unless a dish is named. */
  extras: { dish: string; p: number }[];
  /** For evaluation: each part's first dish and its probability (empty unless a dish is named). */
  parts: { dish: string; p: number }[];
};

/** The four corners and the centre, each 60% of each side. */
const PARTS: [number, number][] = [[0, 0], [0.4, 0], [0, 0.4], [0.4, 0.4], [0.2, 0.2]];
async function partsOf(raw: Raw, classify: Classifier, exclude: string[], signal: AbortSignal): Promise<{ extras: { dish: string; p: number }[]; parts: { dish: string; p: number }[] }> {
  const found = new Map<string, number>();
  const parts: { dish: string; p: number }[] = [];
  for (const [fx, fy] of PARTS) {
    const x0 = Math.round(raw.width * fx), y0 = Math.round(raw.height * fy);
    const part = await raw.crop([x0, y0, Math.min(raw.width - 1, x0 + Math.round(raw.width * 0.6) - 1), Math.min(raw.height - 1, y0 + Math.round(raw.height * 0.6) - 1)]);
    const result = await classify(part, LABELS, { hypothesis_template: "a photo of {}." });
    if (signal.aborted) throw new Error("aborted");
    const top = result[0];
    parts.push({ dish: NOT_FOOD.includes(top.label) ? top.label : dishOf(top.label), p: top.score });
    if (NOT_FOOD.includes(top.label) || top.score < PART_MIN_PROBABILITY) continue;
    const dish = dishOf(top.label);
    if (exclude.includes(dish)) continue;
    found.set(dish, Math.max(found.get(dish) ?? 0, top.score));
  }
  return { extras: [...found].map(([dish, p]) => ({ dish, p })).sort((a, b) => b.p - a.p).slice(0, MAX_EXTRA_FOODS), parts };
}

export async function classifyMealPhoto(image: LabelImage, signal: AbortSignal): Promise<MealPhotoReading> {
  const { classify, RawImage } = await load();
  if (signal.aborted) throw new Error("aborted");
  const raw = await RawImage.fromBlob(new Blob([new Uint8Array(image.bytes)], { type: image.mediaType }));
  // The original ranking, unchanged: dishes and the original "not food" choices.
  const first = await classify(raw, LABELS, { hypothesis_template: "a photo of {}." });
  if (signal.aborted) throw new Error("aborted");
  const ranked = first.filter((r) => !NOT_FOOD.includes(r.label)).slice(0, 3).map((r) => ({ dish: dishOf(r.label), p: r.score }));
  if (NOT_FOOD.includes(first[0].label)) return { kind: "not_food", dish: null, abstained: false, ranked, secondPass: first[0].label, extras: [], parts: [] };
  const second = await classify(raw, SECOND_PASS, { hypothesis_template: "a photo of {}." });
  if (signal.aborted) throw new Error("aborted");
  const top = second[0].label;
  const nonMeal = NON_MEAL.find(([label]) => label === top);
  if (nonMeal) return { kind: nonMeal[1], dish: null, abstained: false, ranked, secondPass: top, extras: [], parts: [] };
  if (NOT_FOOD.includes(top)) return { kind: "not_food", dish: null, abstained: false, ranked, secondPass: top, extras: [], parts: [] };
  const kind = MEAL_IN_CONTAINER.includes(top) ? "meal_in_container" : "meal";
  // Identification: the best dish is named only if it's likely enough; otherwise the meal is left for the person.
  if (ranked[0].p < DISH_MIN_PROBABILITY) return { kind, dish: null, abstained: true, ranked, secondPass: top, extras: [], parts: [] };
  const { extras, parts } = await partsOf(raw as Raw, classify, ranked.map((r) => r.dish), signal);
  return { kind, dish: ranked[0].dish, abstained: false, ranked, secondPass: top, extras, parts };
}

export function createLocalMealIdentifier(): MealIdentifier {
  return {
    id: LOCAL_MEAL_ID,
    async identify(image: LabelImage, signal: AbortSignal): Promise<unknown> {
      const r = await classifyMealPhoto(image, signal);
      if (r.kind !== "meal" && r.kind !== "meal_in_container") return { containsFood: false, items: [] };
      // Abstained: a meal, but no dish likely enough to name. The review says so, and the person adds the foods.
      if (!r.dish) return { containsFood: true, items: [] };
      const categoryOf = (dish: string) => FOODS.find(([name]) => name === dish)?.[1] ?? "unknown";
      const alternatives = r.ranked.slice(1).filter((x) => x.p >= ALTERNATIVE_MIN_PROBABILITY).map((x) => x.dish);
      return {
        containsFood: true,
        items: [
          {
            name: r.dish,
            category: categoryOf(r.dish),
            certainty: "possible",
            observation: "The main dish the model sees, among the dishes it knows. It may be wrong, and it can't recognize every dish.",
            possibleIngredients: [],
            preparation: null,
            alternatives,
          },
          // Another food seen in part of the photo: offered on its own, never merged into the main dish.
          ...r.extras.map((x) => ({
            name: x.dish, category: categoryOf(x.dish), certainty: "possible" as const,
            observation: "Seen in part of the photo, so it may be another food on the plate. It may be wrong.",
            possibleIngredients: [], preparation: null, alternatives: [],
          })),
        ],
      };
    },
  };
}
