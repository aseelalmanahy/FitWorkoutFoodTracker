import "server-only";
import { notFound } from "next/navigation";
import { nutritionEnabled } from "./release-scope";

/** First line of every Food/Nutrition page: "not found" in a workout-only release, even if the middleware is bypassed. */
export function requireNutrition() {
  if (!nutritionEnabled()) notFound();
}
