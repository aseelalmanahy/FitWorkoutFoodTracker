import { HttpError, route } from "@/lib/server/api";
import { withValidatedImage } from "@/lib/server/images/upload";
import { runProviderRequest } from "@/lib/server/labels/extractor";
import { checkLabelScanBudget, reserveLabelScan, type ScanBudget } from "@/lib/server/labels/limits";
import { LabelExtractionError } from "@/lib/server/labels/extractor";
import { readPlanImage, type PlanImageRead } from "@/lib/server/labels/local-ocr";

function assertBudget(budget: ScanBudget) {
  if (!budget.allowed) throw new HttpError(429, "You've reached today's limit for reading images. Try again later, or type the plan in.", undefined, { "Retry-After": String(budget.retryAfterSec) });
}

/**
 * Phase 3: the text of one image of a workout plan (a photo, a screenshot, or a scanned PDF page drawn in the
 * browser), read on this server with no paid service and no network request. The image arrives as the raw request
 * body, goes through the upload's validation and limits, is held only in memory, and is released when the request
 * ends. Only text comes back; the browser turns it into a draft. Counts against the same daily allowance as label
 * scans, as it's the same work.
 *
 * CR-0023 (W1, U-c2): the image is read more than once and the readings are compared (`readPlanImage`). The answer is
 * `{ text }` alone when nothing is doubted. Otherwise `{ text, doubts }`: a value the readings disagree on is marked
 * in the text itself, so the review leaves it empty whatever becomes of `doubts`, which only says why, by the text's
 * line. Still one request an image, one reservation, and nothing stored. The package-photo route (api/foods/photo-text)
 * keeps `recognizePlanText`, unchanged.
 */
export const POST = route(async (req, { user }) => {
  assertBudget(checkLabelScanBudget(user.id));
  return withValidatedImage(req, user.id, async ({ image, holdSlot }) => {
    assertBudget(reserveLabelScan(user.id));
    try {
      const read = (await runProviderRequest((signal) => readPlanImage(image.sanitized, signal), { onSettled: holdSlot(), timeoutMs: 45_000 })) as PlanImageRead;
      return { text: String(read.text), ...(read.doubts?.length ? { doubts: read.doubts } : {}) };
    } catch (err) {
      const code = err instanceof LabelExtractionError ? err.code : "unavailable";
      console.error(`Plan image reading failed: ${code}`);
      throw new HttpError(code === "timeout" ? 504 : 503, "The image couldn't be read just now. Try again, or type the plan in.", undefined, { "Retry-After": "30" });
    }
  });
});
