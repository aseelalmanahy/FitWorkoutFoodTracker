import { requireNutrition } from "@/lib/server/require-nutrition";
import { requireProfile } from "@/lib/server/profile";
import { localToday } from "@/lib/server/nutrition/targets";
import { addDays, isIsoDate, MEAL_TYPES, relativeDayLabel, type MealType } from "@/lib/nutrition";
import { NewDayRefresh } from "@/components/new-day-refresh";
import { PageHeader } from "@/components/ui";
import { MealPhoto } from "@/components/nutrition/meal-photo";
import { mealProcessing } from "@/lib/server/meals/identifier";

export const metadata = { title: "Identify a meal" };

/** `date` and `meal`: the day and meal it was opened for from Add food. Without them, today, and the meal is asked. */
export default async function MealPhotoPage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; meal?: string | string[] }> }) {
  requireNutrition();
  const { profile } = await requireProfile();
  const today = localToday(profile.timezone);
  const sp = await searchParams;
  const date = typeof sp.date === "string" && isIsoDate(sp.date) && sp.date <= addDays(today, 1) ? sp.date : today;
  const meal = typeof sp.meal === "string" && (MEAL_TYPES as readonly string[]).includes(sp.meal) ? (sp.meal as MealType) : null;
  const processing = mealProcessing();
  return (
    <>
      <NewDayRefresh today={today} timeZone={profile.timezone} />
      <PageHeader title="Identify a meal" subtitle={processing === "server" ? "A model on this server suggests. You choose." : "AI suggests. You choose."} back={sp.date === date ? `/nutrition/add?${new URLSearchParams({ date, ...(meal ? { meal } : {}) })}` : "/nutrition"} />
      {date !== today && <p className="mb-3 text-sm font-medium" data-testid="meal-photo-day">Foods you add here go to {relativeDayLabel(date, today)}.</p>}
      <MealPhoto date={date} today={today} initialMeal={meal} processing={processing} />
    </>
  );
}
