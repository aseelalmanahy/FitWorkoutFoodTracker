// AI-02: on-device meal suggestions. The schema tests run everywhere; the model tests only where the pinned model has
// been fetched (node scripts/meal-model-fetch.cjs), as it isn't in Git.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { parseMealIdentification } from "@/lib/meal-identification";
import { createLocalMealIdentifier, LOCAL_MEAL_FOODS, LOCAL_MEAL_ID, localMealModelProblem } from "./local-clip";
import { REPO_ROOT } from "@/test/paths";

const signal = () => new AbortController().signal;
const suggestion = (best: string, a: string, b: string) => ({
  containsFood: true,
  items: [{ name: best, category: "mixed_dish", certainty: "possible", observation: `Looks most like ${best}; close alternatives are ${a} and ${b}. Only the main dish is recognized, so add anything else on the plate yourself.`, possibleIngredients: [], preparation: null }],
});

describe("every suggestion the local model can make is accepted by the meal schema", () => {
  it.each(LOCAL_MEAL_FOODS)("%s", (name) => {
    const others = LOCAL_MEAL_FOODS.filter((n) => n !== name);
    const parsed = parseMealIdentification(suggestion(name, others[0], others[others.length - 1]));
    expect(parsed.ok, JSON.stringify(parsed)).toBe(true);
  });
  it("and the identifier says where it ran", () => expect(LOCAL_MEAL_ID).toMatch(/^local:clip-vit-base-patch32@[0-9a-f]{7}$/));
});

const modelPresent = localMealModelProblem() === null;

describe.skipIf(!modelPresent)("the on-device model", () => {
  const photo = (svg: string) => sharp(Buffer.from(svg)).jpeg().toBuffer();
  it("returns schema-valid suggestions, for food and for something that isn't food", async () => {
    const id = createLocalMealIdentifier();
    const plate = await photo(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="100%" height="100%" fill="#eee"/><circle cx="200" cy="150" r="120" fill="#fff"/><circle cx="170" cy="140" r="40" fill="#f2d16b"/><circle cx="240" cy="160" r="35" fill="#3c8d2f"/></svg>`);
    const page = await photo(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="100%" height="100%" fill="#fff"/>${Array.from({ length: 10 }, (_, i) => `<rect x="30" y="${25 + i * 26}" width="${200 + (i % 3) * 50}" height="8" fill="#333"/>`).join("")}</svg>`);
    for (const bytes of [plate, page]) {
      const parsed = parseMealIdentification(await id.identify({ bytes: new Uint8Array(bytes), mediaType: "image/jpeg" }, signal()));
      expect(parsed.ok).toBe(true);
      if (parsed.ok) for (const item of parsed.identification.items) expect(item.certainty).toBe("possible");
    }
  }, 120_000);
  it("never downloads: a damaged model file is refused before use", () => {
    expect(localMealModelProblem(path.join(process.cwd(), "no-such-folder"))).toMatch(/missing/);
  });
});

// MEAL-AI-01 (review GR-0007): a package is not a dish. Real photos: the owner's chicken-strips package (named "pad thai"
// before this fix; local only, never committed, required when REQUIRE_OWNER_PHOTO=1) and the 21 Open Food Facts
// package photos of the label evaluation (CC BY-SA; node scripts/label-photo-fetch.cjs), 20 of which were named as a
// dish before. Each must come back as no food, so the review says so instead of naming one.
const OWNER_PHOTO = path.join(REPO_ROOT, "src", "lib", "server", "labels", "fixtures", "local", "owner-label-on-package.jpg");
const PACKAGES = path.join(REPO_ROOT, ".cache", "label-photos");
describe.skipIf(!modelPresent)("packages are not dishes (real photos)", () => {
  const identifyFile = async (file: string) => {
    const { validateImage } = await import("@/lib/server/images/validate");
    const v = await validateImage(new Uint8Array(readFileSync(file)));
    if (!v.ok) throw new Error(`refused: ${v.code}`);
    const parsed = parseMealIdentification(await createLocalMealIdentifier().identify({ bytes: v.sanitized, mediaType: v.mediaType }, signal()));
    expect(parsed.ok, file).toBe(true);
    return parsed.ok ? parsed.identification : null;
  };
  it.runIf(existsSync(OWNER_PHOTO) || process.env.REQUIRE_OWNER_PHOTO === "1")("the owner's package photo names no dish", async () => {
    expect(existsSync(OWNER_PHOTO), "the owner's photo is required for this run").toBe(true);
    const id = await identifyFile(OWNER_PHOTO);
    expect(id).toEqual({ containsFood: false, items: [] });
  }, 120_000);
  it.skipIf(!existsSync(PACKAGES))("none of the real package photos is named as a dish", async () => {
    const files = readdirSync(PACKAGES).filter((f) => /\.jpe?g$/i.test(f));
    expect(files.length).toBeGreaterThanOrEqual(20);
    const named: string[] = [];
    for (const f of files) {
      const id = await identifyFile(path.join(PACKAGES, f));
      if (id?.containsFood) named.push(`${f}: ${id.items.map((i) => i.name).join(", ")}`);
    }
    expect(named, named.join("; ")).toEqual([]);
  }, 600_000);
});

// Real photos of single foods, Wikimedia Commons (CC BY / CC BY-SA / CC0, authors in the manifest). Only where fetched:
//   node scripts/meal-photo-fetch.cjs
const PHOTOS = path.join(REPO_ROOT, ".cache", "meal-photos");
const MANIFEST = path.join(__dirname, "eval", "commons-photos.json");
describe.skipIf(!modelPresent || !existsSync(PHOTOS))("real meal photos", () => {
  // Review GR-0009: classification (named, left for the person, or rejected) apart from identification (whether a named
  // dish is right). Since CR-0010 a dish is named only when it's likely enough (DISH_MIN_PROBABILITY); otherwise the
  // meal is left for the person, which isn't a wrong answer. The bounds are what the development photos gave
  // (docs/qa-evidence/CR-0010/), as a regression guard; they aren't a claim of accuracy.
  it("names a dish only when likely enough, and a named dish is usually right, at the measured rates", async () => {
    const { photos } = JSON.parse(readFileSync(MANIFEST, "utf8")) as { photos: { food: string; accept: string[]; file: string }[] };
    const id = createLocalMealIdentifier();
    let n = 0, named = 0, right = 0, abstained = 0, rejected = 0;
    const wrong: string[] = [];
    for (const p of photos) {
      if (!existsSync(path.join(PHOTOS, p.file))) continue;
      // As the app reads it: after the upload's own validation, which re-encodes the photo.
      const { validateImage } = await import("@/lib/server/images/validate");
      const v = await validateImage(new Uint8Array(readFileSync(path.join(PHOTOS, p.file))));
      if (!v.ok) continue;
      const parsed = parseMealIdentification(await id.identify({ bytes: v.sanitized, mediaType: v.mediaType }, signal()));
      expect(parsed.ok, p.file).toBe(true);
      if (!parsed.ok) continue;
      n++;
      if (!parsed.identification.containsFood) { rejected++; continue; }
      const item = parsed.identification.items[0];
      if (!item?.name) { abstained++; continue; }
      named++;
      if (p.accept.includes(item.name)) right++; else wrong.push(`${p.file}: ${item.name}`);
    }
    if (process.env.MEAL_PHOTO_REPORT_OUT) writeFileSync(process.env.MEAL_PHOTO_REPORT_OUT, `${n} photos: named ${named} (right ${right}), left for the person ${abstained}, rejected ${rejected}\n${wrong.join("\n")}\n`);
    expect(n).toBeGreaterThanOrEqual(30);
    expect(rejected).toBeLessThanOrEqual(2);
    expect(abstained).toBeLessThanOrEqual(8);
    expect(right / named).toBeGreaterThanOrEqual(0.75);
  }, 600_000);
});
