import "server-only";
import { Prisma, type FoodEntry, type FoodSource, type Profile } from "@prisma/client";
import { prisma } from "../db";
import { HttpError, notFound } from "../api";
import { idempotencyConflict, idempotentId, isUniqueViolation } from "../idempotency";
import { dec, foodToDto, getLoggableFood, getVisibleFood, isTrustedFood, per100Of, toNum } from "../foods/service";
import {
  addDays, dateRange, entryNutrients, isUnitServingId, macroAgainstTarget, MAX_ENTRY_AMOUNT, fromIsoDate, MEAL_TYPES, OZ_SERVING_ID, progress, remaining, round, sumNutrients, summarizePeriod, unitServingFor,
  targetForDate, toIsoDate, type DaySummary, type MealType, type Nutrients,
} from "@/lib/nutrition";
import { getTargets, localToday } from "./targets";

export interface EntryDto {
  id: string;
  date: string;
  mealType: MealType;
  foodId: string | null;
  /** Where the record came from. Null when it has since been deleted: the entry keeps its own values. */
  foodSource: FoodSource | null;
  foodName: string;
  brand: string | null;
  basisUnit: "G" | "ML";
  servingLabel: string;
  servingAmount: number;
  quantity: number;
  /** Total consumed amount in g/ml. */
  amount: number;
  per100: Nutrients;
  nutrients: Nutrients;
  createdAt: string;
  /** V2.6.1: this entry's edit version; an edit can be bound to it, so an older tab can't overwrite a newer edit. */
  version: string;
}

const WITH_SOURCE = { food: { select: { source: true } } } as const;
type EntryWithSource = FoodEntry & { food: { source: FoodSource } | null };

export function entryToDto(e: EntryWithSource): EntryDto {
  const servingAmount = Number(e.servingAmount), quantity = Number(e.quantity);
  return {
    id: e.id, date: toIsoDate(e.date), mealType: e.mealType, foodId: e.foodId, foodSource: e.food?.source ?? null, foodName: e.foodName, brand: e.brand, basisUnit: e.basisUnit,
    servingLabel: e.servingLabel, servingAmount, quantity, amount: round(servingAmount * quantity, 2),
    per100: per100Of(e),
    nutrients: { kcal: toNum(e.kcal), protein: toNum(e.protein), carbs: toNum(e.carbs), fat: toNum(e.fat), fiber: toNum(e.fiber) },
    createdAt: e.createdAt.toISOString(),
    version: e.updatedAt.toISOString(),
  };
}

/** Accept dates from the distant past up to tomorrow (covers time-zone edges). */
export function assertLoggableDate(date: string, profile: Profile) {
  if (date < "2000-01-01" || date > addDays(localToday(profile.timezone), 1)) throw new HttpError(400, "Date is out of range");
}

const nutrientData = (n: Nutrients) => ({ kcal: dec(n.kcal), protein: dec(n.protein), carbs: dec(n.carbs), fat: dec(n.fat), fiber: dec(n.fiber) });
/** The quantity as the database stores it (Decimal(8,3)), so the stored amount and its nutrients always agree (A5). */
export const storedQuantity = (q: number) => {
  const stored = new Prisma.Decimal(q).toDecimalPlaces(3).toNumber();
  // Saved as 0, it would be an entry for nothing, with 0 calories.
  if (stored <= 0) throw new HttpError(400, "That amount is too small to save. Enter at least 0.001, or use a smaller unit.");
  return stored;
};

/** Raw-amount logging: a 1 g (or 1 ml) "serving" with quantity = amount. */
const rawServing = (unit: "G" | "ML") => ({ label: unit === "ML" ? "ml" : "g", amount: 1 });

/** UI-12: ounces, only for a food measured by weight; CR-0018: fluid ounces, only for one measured by volume. */
function unitServing(id: string, unit: "G" | "ML") {
  const s = unitServingFor(id, unit);
  if (!s) {
    throw new HttpError(400, id === OZ_SERVING_ID
      ? "Ounces measure weight, and this food is measured in ml. Enter ml, fluid ounces or a serving."
      : "Fluid ounces measure volume, and this food is measured in grams. Enter grams, ounces or a serving.");
  }
  return s;
}

async function servingFor(food: { id: string; basisUnit: "G" | "ML" }, servingId: string | null) {
  if (servingId === null) return rawServing(food.basisUnit);
  if (isUnitServingId(servingId)) return unitServing(servingId, food.basisUnit);
  const s = await prisma.foodServing.findUnique({ where: { id: servingId } });
  // A serving the provider stopped offering is removed on refresh: tell the client to re-select.
  if (!s) throw new HttpError(409, "This serving size is no longer available. Choose another serving or enter grams.", { reason: "serving_removed" });
  if (s.foodId !== food.id) throw new HttpError(400, "Serving does not belong to this food");
  return { label: s.label, amount: Number(s.amount) };
}

/** Keeps a single entry physically sensible and inside DECIMAL precision. */
function assertEntryAmount(servingAmount: number, quantity: number, unit: "G" | "ML") {
  // A positive quantity below the stored precision (0.0004) would be kept as 0: an entry of nothing, counted as a logged day.
  if (!(quantity > 0)) throw new HttpError(400, "Quantity must be at least 0.001");
  if (servingAmount * quantity > MAX_ENTRY_AMOUNT) {
    throw new HttpError(400, `An entry can't exceed ${MAX_ENTRY_AMOUNT.toLocaleString("en-US")} ${unit === "ML" ? "ml" : "g"}`);
  }
}

type NewEntry = { date: string; mealType: MealType; foodId: string; servingId: string | null; quantity: number; expectedRevision?: string };

/** The row an earlier attempt with this key saved, if any. It must be the same request, or it's refused. */
async function earlierAttempt(userId: string, id: string, input: NewEntry): Promise<EntryDto | null> {
  const entry = await prisma.foodEntry.findFirst({ where: { id, userId }, include: WITH_SOURCE });
  if (!entry) return null;
  const serving = input.servingId === null ? rawServing(entry.basisUnit) : isUnitServingId(input.servingId) ? unitServingFor(input.servingId, entry.basisUnit) : await prisma.foodServing.findUnique({ where: { id: input.servingId } }).then((s) => (s?.foodId === input.foodId ? { label: s.label, amount: Number(s.amount) } : null));
  const same = toIsoDate(entry.date) === input.date && entry.mealType === input.mealType && entry.foodId === input.foodId
    && entry.quantity.equals(new Prisma.Decimal(input.quantity).toDecimalPlaces(3))
    && serving?.label === entry.servingLabel && serving.amount === Number(entry.servingAmount);
  if (!same) throw idempotencyConflict();
  return entryToDto(entry);
}

export async function createEntry(userId: string, profile: Profile, input: NewEntry, idempotencyKey: string | null = null) {
  // With a key, the entry's id comes from it, so the primary key refuses a second row.
  const id = idempotencyKey ? idempotentId("entry", userId, idempotencyKey) : undefined;
  // Checked first, as a retry's answer can't depend on a date limit or food that has since changed.
  if (id) {
    const earlier = await earlierAttempt(userId, id, input);
    if (earlier) return earlier;
  }
  assertLoggableDate(input.date, profile);
  const food = await getLoggableFood(userId, input.foodId);
  if (!food) throw notFound("Food");
  // V2.6.1 scenarios 1 and 2: a provider refresh changed this food (a serving's amount, or its nutrients) after the
  // person opened it. The save is refused rather than logging values they never saw; the answer carries the food as
  // it is now, for them to check. (Until FoodRevision exists, the cached row is updated in place: see revision.ts.)
  if (input.expectedRevision) {
    const current = foodToDto(food);
    if (current.revision !== input.expectedRevision) {
      throw new HttpError(409, "This food's details changed since you opened it. Check the serving and values, then add it again.", { reason: "food_changed", food: current });
    }
  }
  const serving = await servingFor(food, input.servingId);
  // A5 (audit, 2026-11-10): the quantity is stored with 3 decimals (Decimal(8,3)), so it's rounded to that before the
  // nutrients are worked out: 0.3333 of a 300 g serving was stored as 0.333 (99.9 g) with the nutrients of 99.99 g.
  const quantity = storedQuantity(input.quantity);
  assertEntryAmount(serving.amount, quantity, food.basisUnit);
  const per100 = per100Of(food);
  const nutrients = entryNutrients(per100, serving.amount, quantity);
  const data = {
    ...(id ? { id } : {}),
    userId, date: fromIsoDate(input.date), mealType: input.mealType, foodId: food.id, foodName: food.name, brand: food.brand, basisUnit: food.basisUnit,
    kcalPer100: food.kcalPer100, proteinPer100: food.proteinPer100, carbsPer100: food.carbsPer100, fatPer100: food.fatPer100, fiberPer100: food.fiberPer100,
    servingLabel: serving.label, servingAmount: new Prisma.Decimal(serving.amount), quantity: new Prisma.Decimal(quantity),
    ...nutrientData(nutrients),
  };
  try {
    return entryToDto(await prisma.foodEntry.create({ data, include: WITH_SOURCE }));
  } catch (err) {
    // Two attempts raced, and the database let one through. This is the other.
    if (id && isUniqueViolation(err)) {
      const earlier = await earlierAttempt(userId, id, input);
      if (earlier) return earlier;
    }
    throw err;
  }
}

/** V2.6.1 scenario 7: the edit was made on an older copy of the entry (another tab or device saved first). */
const staleEdit = (current: EntryDto) => new HttpError(409, "This entry was changed in another tab or on another device since you opened it. Check its current values, then edit it again.", { reason: "stale_edit", entry: current });

export async function updateEntry(
  userId: string, profile: Profile, id: string,
  input: { mealType?: MealType; date?: string; servingId?: string | null; quantity?: number; expectedVersion?: string; expectedRevision?: string },
) {
  const entry = await prisma.foodEntry.findFirst({ where: { id, userId } });
  if (!entry) throw notFound("Food entry");
  if (input.date) assertLoggableDate(input.date, profile);

  let servingLabel = entry.servingLabel;
  let servingAmount = Number(entry.servingAmount);
  if (input.servingId !== undefined) {
    if (input.servingId === null) {
      ({ label: servingLabel, amount: servingAmount } = rawServing(entry.basisUnit));
    } else if (isUnitServingId(input.servingId)) {
      ({ label: servingLabel, amount: servingAmount } = unitServing(input.servingId, entry.basisUnit));
    } else {
      if (!entry.foodId) throw new HttpError(400, "The original food was deleted; only quantity can be changed");
      const food = await getVisibleFood(userId, entry.foodId);
      if (!food || !isTrustedFood(food)) throw new HttpError(409, "This food's data is no longer current; change the quantity or grams instead");
      // Grams are never read as millilitres: the entry's values are per 100 of the unit it was logged in.
      if (food.basisUnit !== entry.basisUnit) throw new HttpError(409, "This food is now measured in a different unit, so its servings don't fit this entry. Change the quantity instead");
      // CR-0014: the person chose from this food's serving list as it was when they opened the entry. If it has
      // changed since (a provider refresh), nothing is saved and the current list goes back to be chosen from again.
      if (input.expectedRevision) {
        const current = foodToDto(food);
        if (current.revision !== input.expectedRevision) {
          throw new HttpError(409, "This food's servings were updated since you opened this entry. Nothing was saved. Check the serving, then save again.", { reason: "food_changed", food: current });
        }
      }
      ({ label: servingLabel, amount: servingAmount } = await servingFor({ id: entry.foodId, basisUnit: entry.basisUnit }, input.servingId));
      // An older client (no revision) sends the serving it shows even when only the quantity changed, so the same
      // serving keeps the grams it was logged with; a refresh's new amount never slips into an edit unseen (V2.6.1).
      // With a revision, the serving is used at the amount the person saw and chose (CR-0014: keeping the old grams
      // then saved a different amount from the one shown).
      if (!input.expectedRevision && servingLabel === entry.servingLabel) servingAmount = Number(entry.servingAmount);
    }
  }
  const quantity = input.quantity !== undefined ? storedQuantity(input.quantity) : Number(entry.quantity);
  assertEntryAmount(servingAmount, quantity, entry.basisUnit);
  // Recomputed from the entry's own per-100 snapshot so edits are exact; but an edit of only the meal or date changes
  // no amount, so the stored nutrients are kept exactly as they are (A5: they used to be recomputed).
  const amountChanged = input.quantity !== undefined || input.servingId !== undefined;
  const nutrients = entryNutrients(per100Of(entry), servingAmount, quantity);
  const data = {
    ...(input.mealType ? { mealType: input.mealType } : {}),
    ...(input.date ? { date: fromIsoDate(input.date) } : {}),
    ...(amountChanged ? { servingLabel, servingAmount: new Prisma.Decimal(servingAmount), quantity: new Prisma.Decimal(quantity), ...nutrientData(nutrients) } : {}),
  };
  if (input.expectedVersion) {
    // An edit retried after its answer was lost finds the entry already as requested: that's success, not someone
    // else's change (product review of V2.6.1). Edits carry no idempotency key, so this is how a retry is recognized.
    const applied = (e: typeof entry) => (!input.mealType || e.mealType === input.mealType) && (!input.date || toIsoDate(e.date) === input.date)
      && (!amountChanged || (e.servingLabel === servingLabel && Number(e.servingAmount) === servingAmount && Number(e.quantity) === quantity));
    const current = async () => (await prisma.foodEntry.findFirst({ where: { id: entry.id, userId }, include: WITH_SOURCE }))!;
    if (entry.updatedAt.toISOString() !== input.expectedVersion) {
      const now = await current();
      if (applied(now)) return entryToDto(now);
      throw staleEdit(entryToDto(now));
    }
    // Atomic: the row is changed only if it's still the version read, so two tabs saving at once can't both win.
    const { count } = await prisma.foodEntry.updateMany({ where: { id: entry.id, userId, updatedAt: entry.updatedAt }, data });
    const now = await current();
    if (count === 0 && !applied(now)) throw staleEdit(entryToDto(now));
    return entryToDto(now);
  }
  const updated = await prisma.foodEntry.update({ where: { id: entry.id }, data, include: WITH_SOURCE });
  return entryToDto(updated);
}

export async function deleteEntry(userId: string, id: string) {
  const { count } = await prisma.foodEntry.deleteMany({ where: { id, userId } });
  if (count === 0) throw notFound("Food entry");
}

export async function daySummary(userId: string, profile: Profile, date: string) {
  const [rows, targets] = await Promise.all([
    prisma.foodEntry.findMany({ where: { userId, date: fromIsoDate(date) }, orderBy: { createdAt: "asc" }, include: WITH_SOURCE }),
    getTargets(userId),
  ]);
  const entries = rows.map(entryToDto);
  const target = targetForDate(targets, date);
  const meals = MEAL_TYPES.map((mealType) => {
    const list = entries.filter((e) => e.mealType === mealType);
    return { mealType, entries: list, totals: sumNutrients(list.map((e) => e.nutrients)) };
  });
  const totals = sumNutrients(entries.map((e) => e.nutrients));
  return {
    date,
    today: localToday(profile.timezone),
    target,
    totals,
    meals,
    calories: target ? { ...remaining(target.kcal, totals.kcal), ...progress(totals.kcal, target.kcal) } : null,
    macros: target
      ? {
          protein: macroAgainstTarget(target.proteinG, totals.protein),
          carbs: macroAgainstTarget(target.carbsG, totals.carbs),
          fat: macroAgainstTarget(target.fatG, totals.fat),
        }
      : null,
  };
}

/** Per-day totals for `days` days ending on `end` (inclusive), with each day's historical target. */
export async function history(userId: string, profile: Profile, end: string, days: number) {
  const start = addDays(end, -(days - 1));
  const [groups, targets] = await Promise.all([
    prisma.foodEntry.groupBy({
      by: ["date"],
      where: { userId, date: { gte: fromIsoDate(start), lte: fromIsoDate(end) } },
      _sum: { kcal: true, protein: true, carbs: true, fat: true, fiber: true },
      _count: { _all: true, kcal: true, protein: true, carbs: true, fat: true, fiber: true },
    }),
    getTargets(userId),
  ]);
  const byDate = new Map(groups.map((g) => [toIsoDate(g.date), g]));
  const list: DaySummary[] = dateRange(start, days).map((date) => {
    const g = byDate.get(date);
    const n = g?._count._all ?? 0;
    const incomplete = g ? (["kcal", "protein", "carbs", "fat", "fiber"] as const).filter((k) => g._count[k] < n) : [];
    // Entries with none reporting it is unknown. No entries at all is 0.
    const total = (k: "kcal" | "protein" | "carbs" | "fat" | "fiber") => (g && g._count[k] === 0 ? null : round(Number(g?._sum[k] ?? 0), 2));
    return {
      date,
      entries: n,
      target: targetForDate(targets, date),
      totals: { kcal: total("kcal"), protein: total("protein"), carbs: total("carbs"), fat: total("fat"), fiber: total("fiber"), incomplete: [...incomplete] },
    };
  });
  return { start, end, today: localToday(profile.timezone), days: list, summary: summarizePeriod(list) };
}
