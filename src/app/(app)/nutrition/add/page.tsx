import { requireNutrition } from "@/lib/server/require-nutrition";
import { requireProfile } from "@/lib/server/profile";
import { localToday } from "@/lib/server/nutrition/targets";
import { addDays, isIsoDate, MEAL_TYPES, type MealType } from "@/lib/nutrition";
import { isLabelScanningConfigured } from "@/lib/server/labels/extractor";
import { isMealIdentificationConfigured } from "@/lib/server/meals/identifier";
import { prisma } from "@/lib/server/db";
import { foodToDto, getVisibleFood, isTrustedFood, type FoodDto } from "@/lib/server/foods/service";
import { parseCarriedQuantity, parseRecordKey } from "@/lib/food/correction-draft";
import { FoodSearch } from "@/components/nutrition/food-search";
import { Page } from "@/components/page";
import { NewDayRefresh } from "@/components/new-day-refresh";

export const metadata = { title: "Add food" };

type Asked = { date?: string | string[]; meal?: string | string[]; open?: string | string[]; correct?: string | string[]; qty?: string | string[]; create?: string | string[] };

/**
 * CR-0023 (F-c3): `open=<foodId>`, the food whose amount step to open (after "Save and log it" on the label page). Only a
 * food this person may see: their own, or a provider's record as the configured provider produced it, exactly as
 * GET /api/foods/[id] serves it. Anything else is null, and the page says it couldn't be opened.
 */
async function loadOpenFood(userId: string, raw: unknown): Promise<FoodDto | null> {
  if (typeof raw !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(raw)) return null;
  const food = await getVisibleFood(userId, raw);
  return food && isTrustedFood(food) ? foodToDto(food) : null;
}

/**
 * CR-0023 (F-c3): `correct=<SOURCE>:<sourceId>`, the provider record whose manual correction to open (from "Enter
 * manually" on the label page). Found under the save's own rule (createCustomFood in custom.ts): by source and source id,
 * a shared provider row (no owner), as the configured provider produced it. The save checks it again.
 */
async function loadCorrectionRecord(raw: unknown): Promise<FoodDto | null> {
  const ref = parseRecordKey(raw);
  if (!ref) return null;
  const record = await prisma.food.findUnique({ where: { source_sourceId: { source: ref.source, sourceId: ref.sourceId } }, include: { servings: true } });
  return record && record.userId === null && isTrustedFood(record) ? foodToDto(record) : null;
}

export default async function AddFoodPage({ searchParams }: { searchParams: Promise<Asked> }) {
  requireNutrition();
  const { user, profile } = await requireProfile();
  const today = localToday(profile.timezone);
  const sp = await searchParams;
  const date = typeof sp.date === "string" && isIsoDate(sp.date) && sp.date <= addDays(today, 1) ? sp.date : today;
  const meal = typeof sp.meal === "string" && (MEAL_TYPES as readonly string[]).includes(sp.meal) ? (sp.meal as MealType) : "BREAKFAST";
  // CR-0023 (F-c3): each of these is checked here, on the server, like the date and the meal. Nothing is logged or saved
  // by an address: `open` only opens the amount step, and `correct` only opens the form. The person presses Add or Save.
  const openFood = sp.open !== undefined ? await loadOpenFood(user.id, sp.open) : null;
  const correctFood = sp.open === undefined && sp.correct !== undefined ? await loadCorrectionRecord(sp.correct) : null;
  // CR-0024: `create=<barcode>`, the manual form of a new food for a barcode no provider knows. It only opens the form.
  const createBarcode = sp.open === undefined && sp.correct === undefined && typeof sp.create === "string" && /^\d{6,14}$/.test(sp.create) ? sp.create : null;
  const openProblem = sp.open !== undefined && !openFood ? "That food couldn't be opened. Search for it below, or scan its barcode."
    : sp.open === undefined && sp.correct !== undefined && !correctFood ? "That product's record couldn't be found to correct. Search for it below, or scan its barcode again."
    : null;
  return (
    <Page width="medium">
      <NewDayRefresh today={today} timeZone={profile.timezone} />
      <FoodSearch date={date} today={today} initialMeal={meal} labelScanning={isLabelScanningConfigured()} openFood={openFood} correctFood={correctFood} carriedQuantity={parseCarriedQuantity(sp.qty)} openProblem={openProblem} createBarcode={createBarcode} photoIdentification={isMealIdentificationConfigured() ? { mealAsked: sp.meal === meal } : null} />
    </Page>
  );
}
