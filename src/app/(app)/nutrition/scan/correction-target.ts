import "server-only";
import { prisma } from "@/lib/server/db";
import { foodToDto, isTrustedFood, type FoodDto } from "@/lib/server/foods/service";
import { isPackagedRecord } from "@/lib/food/own-version";
import { parseRecordKey } from "@/lib/food/correction-draft";

/**
 * CR-0023 (F4): the provider record a label photo is to correct, from the scan page's `correct=<SOURCE>:<sourceId>`.
 *
 * Loaded here, on the server, under the save's own trust rule (createCustomFood in src/lib/server/foods/custom.ts), so
 * the page can never show, or start a correction of, a record the save would then refuse:
 *  - found by source and source id, in the strict form `correctionOf` accepts;
 *  - a shared provider row (no owner): never a person's own food;
 *  - produced by the provider configured right now (`isTrustedFood`), not by a test stand-in or another endpoint;
 *  - and, for a label photo, a packaged product (`isPackagedRecord`): a generic USDA food has no package to photograph.
 * Null for anything else. Nothing is fetched from a provider, and nothing is written: the row is only read. The save
 * checks the record again when the person presses Save.
 */
export async function loadCorrectionTarget(raw: unknown): Promise<FoodDto | null> {
  const ref = parseRecordKey(raw);
  if (!ref) return null;
  const record = await prisma.food.findUnique({ where: { source_sourceId: { source: ref.source, sourceId: ref.sourceId } }, include: { servings: true } });
  if (!record || record.userId !== null || !isTrustedFood(record)) return null;
  const food = foodToDto(record);
  return isPackagedRecord(food) ? food : null;
}
