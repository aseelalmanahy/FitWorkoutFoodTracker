import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { LabelScanner } from "@/components/nutrition/label-scanner";
import { labelProcessing } from "@/lib/server/labels/extractor";
import { requireProfile } from "@/lib/server/profile";
import { localToday } from "@/lib/server/nutrition/targets";
import { addDays, isIsoDate, MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/nutrition";
import { parseCarriedQuantity, recordKey } from "@/lib/food/correction-draft";
import { providerName } from "@/lib/food/correction";
import { staleNotice } from "@/lib/food-provenance";
import { loadCorrectionTarget } from "./correction-target";

// Where scans are read is this server's setting at run time, so the page is never built ahead.
export const dynamic = "force-dynamic";

export const metadata = { title: "Scan a label" };

type Asked = { barcode?: string | string[]; correct?: string | string[]; date?: string | string[]; meal?: string | string[]; qty?: string | string[] };

export default async function ScanLabelPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const sp = await searchParams;
  // CR-0024: a new food for a barcode no provider knows (from "Create my own food" on the barcode scanner): the label
  // photo, then the same review and the same two saves as a correction, with the barcode, the day and the meal kept.
  if (sp.correct === undefined && typeof sp.barcode === "string" && /^\d{6,14}$/.test(sp.barcode)) {
    const { profile } = await requireProfile();
    const today = localToday(profile.timezone);
    const date = typeof sp.date === "string" && isIsoDate(sp.date) && sp.date <= addDays(today, 1) ? sp.date : today;
    const meal = typeof sp.meal === "string" && (MEAL_TYPES as readonly string[]).includes(sp.meal) ? (sp.meal as MealType) : "BREAKFAST";
    const barcode = sp.barcode;
    const addHref = `/nutrition/add?${new URLSearchParams({ date, meal })}`;
    const manualHref = `/nutrition/add?${new URLSearchParams({ date, meal, create: barcode })}`;
    const processing = labelProcessing();
    return (
      <>
        <PageHeader title="Create a food from its label" subtitle="The app reads what it can from your photo. You fill in and check the rest." back={addHref} wrapTitle />
        <Card className="mb-4 space-y-1 p-4" data-testid="new-food-product">
          <p className="text-xs text-muted">No product with this barcode was found</p>
          <p className="num font-semibold" data-testid="new-food-barcode">Barcode {barcode}</p>
          <p className="pt-1 text-xs text-muted">Saving makes your own private food with this barcode, for {MEAL_LABELS[meal]}. Nothing is added to your diary until you press Add.</p>
        </Card>
        {processing ? (
          <LabelScanner processing={processing} newFood={{ barcode, date, meal, addHref, manualHref }} />
        ) : (
          <Card className="space-y-3 p-4" data-testid="new-food-no-reader">
            <p className="font-medium" role="status">Label reading isn&apos;t set up on this server.</p>
            <ButtonLink href={manualHref} data-testid="new-food-enter-manually">Enter manually</ButtonLink>
          </Card>
        )}
      </>
    );
  }

  // Without `correct`, this is the plain scan it has always been: nothing below applies.
  if (sp.correct === undefined) {
    // From Add food, the day and meal it was opened for are kept. Opened by itself, it has neither, as before.
    const { profile } = await requireProfile();
    const today = localToday(profile.timezone);
    const destination = typeof sp.date === "string" && isIsoDate(sp.date) && sp.date <= addDays(today, 1) && typeof sp.meal === "string" && (MEAL_TYPES as readonly string[]).includes(sp.meal)
      ? { date: sp.date, meal: sp.meal as MealType } : null;
    return (
      <>
        <PageHeader title="Scan a label" subtitle="The app reads what's printed. You check every value." back={destination ? `/nutrition/add?${new URLSearchParams(destination)}` : "/nutrition"} />
        <LabelScanner processing={labelProcessing()} destination={destination} />
      </>
    );
  }

  // CR-0023 (F4, F-c3): correcting a provider's record from its label. Everything the address carries is checked here,
  // on the server, as the add page checks its date and meal: the day and meal the food is headed for, the number of
  // servings chosen before the correction, and the record itself (correction-target.ts).
  const { profile } = await requireProfile();
  const today = localToday(profile.timezone);
  const date = typeof sp.date === "string" && isIsoDate(sp.date) && sp.date <= addDays(today, 1) ? sp.date : today;
  const meal = typeof sp.meal === "string" && (MEAL_TYPES as readonly string[]).includes(sp.meal) ? (sp.meal as MealType) : "BREAKFAST";
  const qty = parseCarriedQuantity(sp.qty);
  const addHref = `/nutrition/add?${new URLSearchParams({ date, meal })}`;
  const record = await loadCorrectionTarget(sp.correct);

  if (!record) {
    return (
      <>
        <PageHeader title="Correct this product from its label" back={addHref} wrapTitle />
        <Card className="space-y-3 p-4" data-testid="correction-not-found">
          <p className="font-medium" role="status">That product couldn&apos;t be found to correct from its label.</p>
          <p className="text-sm text-muted">It may no longer be available, or it isn&apos;t a packaged product. Nothing was changed. Go back to Add food, find the product again, and open “Nutrition incorrect?” from there.</p>
          <ButtonLink href={addHref} data-testid="correction-back-to-add">Back to Add food</ButtonLink>
        </Card>
      </>
    );
  }

  const processing = labelProcessing();
  const manualHref = `/nutrition/add?${new URLSearchParams({ date, meal, correct: recordKey(record), ...(qty ? { qty } : {}) })}`;
  const provider = providerName(record.source === "USDA" ? "USDA" : "OPEN_FOOD_FACTS");
  return (
    <>
      <PageHeader title="Correct this product from its label" subtitle="The app reads what it can from your photo. You fill in and check the rest." back={addHref} wrapTitle />
      <Card className="mb-4 space-y-1 p-4" data-testid="correction-product">
        <p className="text-xs text-muted">The record you&apos;re correcting</p>
        <p className="font-semibold [overflow-wrap:anywhere]" data-testid="correction-product-name">{record.name}</p>
        {record.brand && <p className="text-sm [overflow-wrap:anywhere]">{record.brand}</p>}
        <p className="num text-xs text-muted" data-testid="correction-product-source">{provider} · {record.sourceId}</p>
        {/* CR-0014: a record its provider couldn't refresh says so here too, as it's what the label is compared with. */}
        {staleNotice(record) && <p role="note" className="rounded-lg border border-warn/60 p-2.5 text-xs" data-testid="correction-product-stale">{staleNotice(record)}</p>}
        <p className="pt-1 text-xs text-muted">Saving makes your own private version, for {MEAL_LABELS[meal]}. The {provider} record and anything already in your diary aren&apos;t changed.</p>
      </Card>
      {processing ? (
        <LabelScanner processing={processing} correction={{ record, date, meal, qty, addHref, manualHref }} />
      ) : (
        // A server with no label reader (reached by its address: no screen links here then): the manual form is the way.
        <Card className="space-y-3 p-4" data-testid="correction-no-reader">
          <p className="font-medium" role="status">Label reading isn&apos;t set up on this server.</p>
          <p className="text-sm text-muted">You can still correct this product by entering the values from its label yourself.</p>
          <ButtonLink href={manualHref} data-testid="correction-enter-manually">Enter manually</ButtonLink>
        </Card>
      )}
    </>
  );
}
