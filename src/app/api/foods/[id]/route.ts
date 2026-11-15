import { route, notFound, parseBody } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import { DEMO_FOOD_ID_PREFIX, foodToDto, getVisibleFood, isTrustedFood } from "@/lib/server/foods/service";
import { updateCustomFood } from "@/lib/server/foods/custom";
import { customFoodUpdateSchema } from "@/lib/validation";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  const food = await getVisibleFood(user.id, params.id);
  // External rows not produced by the configured provider are not served as provider data.
  if (!food || !isTrustedFood(food)) throw notFound("Food");
  return { food: foodToDto(food) };
});

/**
 * Delete a custom food. Logged entries keep their nutrition snapshot (foodId → NULL). CR-0020: never a seeded demo food,
 * which can't be edited either (the demo account's records are protected).
 */
export const DELETE = route<{ id: string }>(async (_req, { user, params }) => {
  const food = await prisma.food.findFirst({ where: { id: params.id, userId: user.id, source: "CUSTOM", NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } } } });
  if (!food) throw notFound("Food");
  await prisma.food.delete({ where: { id: food.id } });
  return { ok: true };
});

/**
 * CR-0018 (reconciliation): edit the person's own food. Their diary keeps what was logged; the provider's records can't
 * be edited (only their own CUSTOM foods are found here).
 */
export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const input = await parseBody(req, customFoodUpdateSchema);
  return { food: await updateCustomFood(user.id, params.id, input) };
});
