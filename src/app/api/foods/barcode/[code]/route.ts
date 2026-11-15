import { route, HttpError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import { DEMO_FOOD_ID_PREFIX, foodToDto, ownBarcodeForms, resolveExternalFood, toHttpError } from "@/lib/server/foods/service";
import { decideAmong, ownFirst, resolveBarcode, resolverV2Enabled } from "@/lib/server/foods/resolver";

/**
 * Barcode lookup: the person's own foods with this barcode, and Open Food Facts'. One is chosen only when it's the only
 * one (or they agree); otherwise all are offered and the person chooses (CR-0018).
 *
 * V2.6.1, behind FOOD_RESOLVER_V2=1 until reviewed: the unified resolver. A retail code's check digit is validated
 * first (a mistyped or misread code is never looked up); the local catalog is checked before the provider; several
 * different foods for one code are all returned and none is chosen; a stale copy is offered only marked stale.
 * The answer keeps `food` (null when the person must choose) and adds `foods`, `candidates` and `conflict`.
 */
export const GET = route<{ code: string }>(async (_req, { user, params }) => {
  if (resolverV2Enabled()) {
    const r = await resolveBarcode(user.id, params.code);
    if (r.status === "invalid") throw new HttpError(400, r.message, { reason: `gtin_${r.reason}` });
    if (r.status === "not_found") {
      // The provider's own answer, exactly as the legacy lookup gives it: 404 unknown, 429 the person's limit (with
      // Retry-After), 502 a bad answer, 503 unavailable, 504 a timeout (CR-0014).
      if (r.failure) throw toHttpError(r.failure);
      throw new HttpError(404, "Food not found");
    }
    return { food: r.chosen, foods: r.foods, candidates: r.candidates, conflict: r.conflict, providerError: r.providerError };
  }
  if (!/^\d{6,14}$/.test(params.code)) throw new HttpError(400, "Barcode must be 6–14 digits");
  // BUG-02: never a seeded demo food, as in search. CR-0020 (D1): the person's food is found whichever form of the
  // code it was saved with (a package prints 12 digits, Open Food Facts keys the product by 13), as in the V2 resolver.
  const own = ownFirst((await prisma.food.findMany({ where: { userId: user.id, source: "CUSTOM", barcode: { in: ownBarcodeForms(params.code) }, NOT: { sourceId: { startsWith: DEMO_FOOD_ID_PREFIX } } }, include: { servings: true }, orderBy: { updatedAt: "desc" } })).map(foodToDto));
  if (own.length === 0) return { food: foodToDto(await resolveExternalFood("OPEN_FOOD_FACTS", params.code, user.id)) };
  // CR-0018 (reconciliation): the person's own food (a corrected version, say) used to be chosen silently. Now, when the
  // provider also has a record for the code that differs, or the person has several, all are offered, labelled, and
  // none is chosen. The provider's answer only adds a choice: if it can't be reached, the person's food is still found.
  let provider = null;
  try { provider = foodToDto(await resolveExternalFood("OPEN_FOOD_FACTS", params.code, user.id)); } catch { /* unknown or unreachable */ }
  // The same rule as the unified resolver (decideAmong), so the two routes can't drift apart.
  const { distinct, conflict } = decideAmong([...own, ...(provider ? [provider] : [])]);
  return conflict ? { food: null, foods: distinct, conflict: true } : { food: distinct[0] };
});
