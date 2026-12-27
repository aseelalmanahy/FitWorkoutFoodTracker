/**
 * What this server offers. The first production release is workout-only (owner directive, 2026-12-26): Food/Nutrition
 * is frozen, and its pages, APIs and food-database calls don't exist on a real deployment. Its code, tables and records
 * stay, and so does everything a person may do with their own stored data (export and deletion).
 *
 * Closed by default: a production server has nutrition only if it's a designated test database or the review database,
 * on this machine. No setting turns it on anywhere else, so releasing it takes a reviewed change to this file.
 * RELEASE_SCOPE=workout-only gives a development or test server the production behaviour, and can only remove.
 *
 * A pure function of the environment, as the middleware uses it too.
 */
import { isLocalReviewServer, isLocalTestServer } from "./production-config";

type Env = Record<string, string | undefined>;

export function nutritionEnabled(env: Env = process.env): boolean {
  if (env.RELEASE_SCOPE) return false;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test" || isLocalTestServer(env) || isLocalReviewServer(env);
}

const AREAS = ["/nutrition", "/api/nutrition", "/api/foods"];

/** Whether an address belongs to Food/Nutrition. Decoded and lower-cased first, so no other spelling of it gets by. */
export function isNutritionPath(pathname: string): boolean {
  let path = pathname;
  try { path = decodeURIComponent(pathname); } catch { /* not a valid encoding: compared as it came */ }
  path = path.toLowerCase().replace(/\/{2,}/g, "/");
  return AREAS.some((area) => path === area || path.startsWith(`${area}/`));
}
