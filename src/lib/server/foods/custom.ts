import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type Food, type FoodServing } from "@prisma/client";
import { prisma } from "../db";
import { idempotencyConflict, idempotentId, isUniqueViolation } from "../idempotency";
import { dec, DEMO_FOOD_ID_PREFIX, foodToDto, isTrustedFood, type FoodDto } from "./service";
import type { CustomFoodInput, CustomFoodUpdate } from "@/lib/validation";
import { customServingLabel } from "@/lib/nutrition";
import { correctionDataType } from "@/lib/food/correction";
import { HttpError, notFound } from "../api";

const sameDecimal = (a: Prisma.Decimal | null, b: Prisma.Decimal | null) => (a === null || b === null ? a === b : a.equals(b));

type FoodValues = Pick<Food, "name" | "brand" | "barcode" | "basisUnit" | "kcalPer100" | "proteinPer100" | "carbsPer100" | "fatPer100" | "fiberPer100" | "dataType">;

/** CR-0018 P1: the whole package as a serving, when the label's servings per container were given. */
export const CONTAINER_LABEL = "1 container";
export function containerAmount(servingAmount: number, servingsPerContainer: number | null | undefined): Prisma.Decimal | null {
  return servingsPerContainer == null ? null : new Prisma.Decimal(servingAmount).times(servingsPerContainer).toDecimalPlaces(3);
}

function sameFood(food: Food & { servings: FoodServing[] }, values: FoodValues, servingLabel: string, servingAmount: Prisma.Decimal, container: { label: string; amount: Prisma.Decimal } | null) {
  const serving = food.servings.find((s) => s.isDefault);
  const theirs = food.servings.find((s) => !s.isDefault && s.label.startsWith(`${CONTAINER_LABEL} (`));
  const sameContainer = container === null ? !theirs : !!theirs && theirs.label === container.label && theirs.amount.equals(container.amount);
  return sameContainer && food.dataType === values.dataType && food.name === values.name && food.brand === values.brand && food.barcode === values.barcode && food.basisUnit === values.basisUnit
    && sameDecimal(food.kcalPer100, values.kcalPer100) && sameDecimal(food.proteinPer100, values.proteinPer100) && sameDecimal(food.carbsPer100, values.carbsPer100)
    && sameDecimal(food.fatPer100, values.fatPer100) && sameDecimal(food.fiberPer100, values.fiberPer100)
    && serving?.label === servingLabel && serving.amount.equals(servingAmount);
}

/** The stored values for label values given per serving: per 100 g/ml, 3 decimals, as the columns hold them. */
function valuesFrom(input: Omit<CustomFoodInput, "correctionOf">, dataType: string): FoodValues {
  const k = 100 / input.servingAmount;
  const per = (v: number | null | undefined) => (v == null ? null : dec(Math.round(v * k * 1000) / 1000));
  return {
    name: input.name,
    brand: input.brand ?? null,
    barcode: input.barcode ?? null,
    basisUnit: input.basisUnit,
    kcalPer100: per(input.perServing.kcal),
    proteinPer100: per(input.perServing.protein),
    carbsPer100: per(input.perServing.carbs),
    fatPer100: per(input.perServing.fat),
    fiberPer100: per(input.perServing.fiber),
    dataType,
  };
}

/** Create a custom food from label values (per serving), stored per 100 g/ml. */
export async function createCustomFood(userId: string, input: CustomFoodInput, idempotencyKey: string | null): Promise<FoodDto> {
  const u = input.basisUnit === "ML" ? "ml" : "g";
  // CR-0018 (product review): a food is labelled as a version of a provider's record only when the server finds that
  // record, as the configured provider produced it. The browser can't label any food "a version of USDA #x".
  if (input.correctionOf) {
    const record = await prisma.food.findUnique({ where: { source_sourceId: { source: input.correctionOf.source, sourceId: input.correctionOf.sourceId } } });
    if (!record || record.userId !== null || !isTrustedFood(record)) throw new HttpError(400, "That record couldn't be found to make your version of it. Search for it again.", { reason: "correction_target" });
  }
  const values: FoodValues = valuesFrom(input, input.correctionOf ? correctionDataType(input.correctionOf) : "Custom");
  const servingLabel = customServingLabel(input.servingLabel, input.servingAmount, u);
  // As the column stores it, Decimal(9,3), so a retry of the same request compares equal.
  const servingAmount = new Prisma.Decimal(input.servingAmount).toDecimalPlaces(3);
  const wholeAmount = containerAmount(input.servingAmount, input.servingsPerContainer);
  // A container of exactly one serving adds no serving (it would repeat the default), and a retry compares with that.
  const container = wholeAmount && !wholeAmount.equals(servingAmount) ? { label: customServingLabel(CONTAINER_LABEL, wholeAmount.toNumber(), u), amount: wholeAmount } : null;
  const sourceId = idempotencyKey ? idempotentId("food", userId, idempotencyKey) : randomUUID();

  const earlierAttempt = async (): Promise<FoodDto | null> => {
    const food = await prisma.food.findUnique({ where: { source_sourceId: { source: "CUSTOM", sourceId } }, include: { servings: true } });
    if (!food || food.userId !== userId) return null;
    if (!sameFood(food, values, servingLabel, servingAmount, container)) throw idempotencyConflict();
    return foodToDto(food);
  };

  if (idempotencyKey) {
    const earlier = await earlierAttempt();
    if (earlier) return earlier;
  }
  try {
    const food = await prisma.food.create({
      data: {
        source: "CUSTOM",
        sourceId,
        userId,
        ...values,
        servings: {
          create: [
            { label: servingLabel, amount: servingAmount, isDefault: true, position: 0 },
            ...(container ? [{ label: container.label, amount: container.amount, position: 1 }] : []),
            ...(input.servingAmount !== 100 ? [{ label: `100 ${u}`, amount: new Prisma.Decimal(100), position: 2 }] : []),
          ],
        },
      },
      include: { servings: true },
    });
    return foodToDto(food);
  } catch (err) {
    // Two attempts raced, and the database let one through. This is the other.
    if (idempotencyKey && isUniqueViolation(err)) {
      const earlier = await earlierAttempt();
      if (earlier) return earlier;
    }
    throw err;
  }
}

/**
 * CR-0018 (reconciliation): edit the person's own food in place. Diary entries keep the nutrition they were logged with
 * (each holds its own copy of the serving and per-100 values), so history doesn't change; only what's logged from now on
 * uses the new values. Bound to the revision the person was shown: a change made elsewhere since is refused, with the
 * food as it is now. The row is locked for the edit, so two edits can't interleave. Its unit (g or ml) can't change, as
 * every value is per 100 of it: a different unit is a different food.
 */
export async function updateCustomFood(userId: string, id: string, input: CustomFoodUpdate): Promise<FoodDto> {
  const u = input.basisUnit === "ML" ? "ml" : "g";
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Food" WHERE id = ${id} AND "userId" = ${userId} AND source = 'CUSTOM' FOR UPDATE`;
    if (!locked.length) throw notFound("Food");
    const food = await tx.food.findUniqueOrThrow({ where: { id }, include: { servings: true } });
    // BUG-02: a seeded demo food is never the person's to edit, as in search.
    if (food.sourceId.startsWith(DEMO_FOOD_ID_PREFIX)) throw notFound("Food");
    if (input.basisUnit !== food.basisUnit) {
      throw new HttpError(400, `This food is measured in ${food.basisUnit === "ML" ? "ml" : "g"}, and that can't be changed. Make a new food for ${u}.`);
    }
    // The record a version was made from stays its record: it's where the food came from, whatever its barcode is
    // later (independent test, bug 4: create and edit disagreed, and an edit that changed nothing dropped the link).
    const values = valuesFrom(input, food.dataType ?? "Custom");
    const servingLabel = customServingLabel(input.servingLabel, input.servingAmount, u);
    const servingAmount = new Prisma.Decimal(input.servingAmount).toDecimalPlaces(3);
    const whole = containerAmount(input.servingAmount, input.servingsPerContainer);
    const current = foodToDto(food);
    if (current.revision !== input.expectedRevision) {
      // A retried edit whose answer was lost: what it asked for is already stored, so it succeeded.
      const container = whole && !whole.equals(servingAmount) ? { label: customServingLabel(CONTAINER_LABEL, whole.toNumber(), u), amount: whole } : null;
      if (sameFood(food, values, servingLabel, servingAmount, container)) return current;
      throw new HttpError(409, "This food was changed since you opened it, so nothing was saved. Check its values, then save again.", { reason: "food_changed", food: current });
    }
    await tx.food.update({ where: { id }, data: values });
    // A food's serving labels are unique, so what goes is removed first, and the container's old label is freed before
    // the default can take it ("1 container (500 g)", or "100 g", may be the new serving).
    const box = food.servings.find((s) => !s.isDefault && s.label.startsWith(`${CONTAINER_LABEL} (`)) ?? null;
    const boxLabel = whole && !whole.equals(servingAmount) ? customServingLabel(CONTAINER_LABEL, whole.toNumber(), u) : null;
    if (box && boxLabel === null) await tx.foodServing.delete({ where: { id: box.id } });
    else if (box) await tx.foodServing.update({ where: { id: box.id }, data: { label: `replacing ${box.id}` } });
    const hundred = food.servings.find((s) => !s.isDefault && s.label === `100 ${u}`) ?? null;
    if (input.servingAmount === 100 && hundred) await tx.foodServing.delete({ where: { id: hundred.id } });
    const def = food.servings.find((s) => s.isDefault) ?? null;
    if (def) await tx.foodServing.update({ where: { id: def.id }, data: { label: servingLabel, amount: servingAmount, position: 0 } });
    else await tx.foodServing.create({ data: { foodId: id, label: servingLabel, amount: servingAmount, isDefault: true, position: 0 } });
    // The container and "100 g" servings follow the new serving, in place where they exist (their ids stay).
    if (whole && boxLabel !== null) {
      if (box) await tx.foodServing.update({ where: { id: box.id }, data: { label: boxLabel, amount: whole, position: 1 } });
      else await tx.foodServing.create({ data: { foodId: id, label: boxLabel, amount: whole, position: 1 } });
    }
    if (input.servingAmount !== 100 && !hundred) await tx.foodServing.create({ data: { foodId: id, label: `100 ${u}`, amount: new Prisma.Decimal(100), position: 2 } });
    return foodToDto(await tx.food.findUniqueOrThrow({ where: { id }, include: { servings: true } }));
  });
}
