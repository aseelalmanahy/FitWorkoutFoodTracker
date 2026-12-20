"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, newIdempotencyKey, parseNum, SAVE_TIMEOUT_MS, saveFailureMessage } from "@/lib/client/api";
import { describeFoodChange } from "@/lib/food/food-change";
import { hasNoNutrition, missingText, ORIGIN_NOT_RECORDED_TEXT, recordOrigin, staleNotice, type RecordSource } from "@/lib/food-provenance";
import { fmtG, fmtKcal, isUnitServingId, MEAL_LABELS, NUTRIENT_KEYS, relativeDayLabel, round, scaleNutrients, type MealType, type Nutrients } from "@/lib/nutrition";
import { customPreview, enteredIssues, formFromCustom, isPackagedRecord, keptFromRecord, NUTRIENT_FIELDS, prefillFrom, recordIssues, recordServing, withServingSize, type NutrientField, type OwnVersionForm } from "@/lib/food/own-version";
import { describeIssue, hasSevere } from "@/lib/food/consistency";
import { correctionOf, offProductUrl } from "@/lib/food/correction";
import {
  CANT_VERIFY_TEXT, CHECKED_AGAINST_LABEL_TEXT, clearDraft, emptyDraft, FORM_FIELD_IDS, formFromDraft, formMark, formMarkText, hiddenFromForm, loadDraft, parseCarriedQuantity, barcodeDraftKey, PHOTO_OPTION_TEXT, recordKey, saveDraft, typeInForm, unitInForm,
  type CorrectionDraft, type FormMark,
} from "@/lib/food/correction-draft";
import { Button, buttonClass, Card, ErrorText, Field, Input, Select, Textarea, cx } from "@/components/ui";
import { Sheet } from "./sheet";
import { PortionEditor } from "./portion-editor";
import { BarcodeScan } from "./barcode-scan";
import { BarcodeIcon, LabelIcon, SearchIcon } from "@/components/icons";
import type { FoodDto, SearchItem, SearchResponse } from "@/lib/server/foods/service";
import { MIN_EXTERNAL_QUERY_LENGTH, MIN_QUERY_LENGTH, SEARCH_PAUSE_MS, SOURCE_LABEL, SOURCE_NOTE, covers, isCurrent, localTestNotice, requestKey, searchPath, searchView, type Filter } from "@/lib/food-search-view";

function Per100({ item }: { item: Pick<SearchItem, "per100" | "basisUnit"> }) {
  const n = item.per100;
  const u = item.basisUnit === "ML" ? "ml" : "g";
  return (
    <span className="num">
      per 100 {u}: {fmtKcal(n.kcal)} kcal · P {fmtG(n.protein)} · C {fmtG(n.carbs)} · F {fmtG(n.fat)}
    </span>
  );
}

/** Where a record came from, and what it doesn't report. Shown wherever a record can be chosen. */
function RecordFacts({ food }: { food: { source: RecordSource; dataType: string | null; per100: Nutrients } }) {
  const missing = missingText(food.per100);
  const inconsistent = hasSevere(recordIssues(food));
  return (
    <>
      <span className="mt-1 block text-[11px] text-muted" data-testid="food-source" data-source={food.source}>{recordOrigin(food).badge}</span>
      {missing && <span className="mt-0.5 block text-[11px] text-down" data-testid="food-missing">{missing}</span>}
      {inconsistent && <span className="mt-0.5 block text-[11px] text-down" data-testid="food-inconsistent-badge">Values contradict each other</span>}
    </>
  );
}

/** The link to the label photo for a record being corrected (CR-0023, F2): the record, and where the food is headed. */
const scanHref = (food: Pick<FoodDto, "source" | "sourceId">, date: string, meal: MealType, qty: string | null) =>
  `/nutrition/scan?${new URLSearchParams({ correct: recordKey(food), date, meal, ...(qty ? { qty } : {}) })}`;

export function FoodSearch({ date, today, initialMeal, embedded, labelScanning = false, openFood = null, correctFood = null, carriedQuantity = null, openProblem = null, createBarcode = null, photoIdentification = null }: {
  date: string;
  /** Offer identifying foods in a photo, for this day. Its meal is filled in only if it was asked for, or chosen here. */
  photoIdentification?: { mealAsked: boolean } | null;
  /** Whether the deferred label reader is set up here (CR-0014: its links are hidden otherwise). */
  labelScanning?: boolean;
  today: string;
  initialMeal: MealType;
  /** Inside another page, starting from a name a person confirmed. The amount must then be typed. */
  embedded?: { initialQuery: string; onLogged: (meal: MealType, food: FoodDto) => void };
  /** CR-0023 (F-c3): a food the page was asked to open the amount step for (`open=`), loaded and checked on the server. */
  openFood?: FoodDto | null;
  /** CR-0023 (F-c3): a provider's record to open the manual correction for (`correct=`), loaded and checked on the server. */
  correctFood?: FoodDto | null;
  /** CR-0023 (F-c3): the number of servings chosen before the correction (`qty=`), checked on the server. */
  carriedQuantity?: string | null;
  /** CR-0023: why a food or record the page was asked for couldn't be opened. */
  openProblem?: string | null;
  /** CR-0024: a barcode no provider knows, whose new food's manual form to open (`create=`), checked on the server. */
  createBarcode?: string | null;
}) {
  const [q, setQ] = useState(embedded?.initialQuery ?? "");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [data, setData] = useState<SearchResponse | null>(null);
  const [recent, setRecent] = useState<FoodDto[] | null>(null);
  // The last failed request, kept with its query and sources so it's never shown against a different one.
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  // Errors from choosing a food, separate from the search's own state.
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [selected, setSelected] = useState<FoodDto | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [scanning, setScanning] = useState(false);
  // A barcode from the scanner, for a food the person then creates: it's never put in the search box.
  const [createCode, setCreateCode] = useState<string | null>(null);
  // CR-0018 P1: a provider's record the person's own version starts from, when its values don't match their package.
  const [createFrom, setCreateFrom] = useState<FoodDto | null>(null);
  // CR-0018 (reconciliation): the person's own food being edited, and a provider record being reported.
  const [editingFood, setEditingFood] = useState<FoodDto | null>(null);
  const [reporting, setReporting] = useState<FoodDto | null>(null);
  const [savedOnly, setSavedOnly] = useState<string | null>(null);
  // CR-0020 (D3): the person's own food they just deleted, by name.
  const [deleted, setDeleted] = useState<string | null>(null);
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [mealChosen, setMealChosen] = useState(photoIdentification?.mealAsked ?? false);
  const [added, setAdded] = useState<{ name: string; kcal: number | null; meal: MealType }[]>([]);
  // CR-0023 (F-c3, owner F-4): the number of servings chosen on a record's sheet before correcting it, and the food whose
  // amount step then opens with it. The person can still change it there; nothing is logged until they press Add.
  const [correctionQuantity, setCorrectionQuantity] = useState<string | null>(null);
  const [sheetQuantity, setSheetQuantity] = useState<{ id: string; qty: string } | null>(null);
  const reqId = useRef(0);
  const picking = useRef(false);
  // A result is disabled while its record loads, which drops focus before the sheet opens, so it's remembered here.
  const pickedRow = useRef<HTMLElement | null>(null);
  // Another sheet opened while a chosen result was loading is the person's later choice, so the result doesn't replace it.
  const sheetOpen = useRef(false);
  useEffect(() => { sheetOpen.current = Boolean(selected || scanning || creating || editingFood || reporting); });

  useEffect(() => {
    api<{ foods: FoodDto[] }>("GET", "/api/foods/recent").then((r) => setRecent(r.foods)).catch(() => setRecent([]));
  }, []);

  // Only the chosen filter's sources are searched (see sourcesFor). An answer that already covers the filter,
  // such as All sources narrowed to one source, is reused without asking again.
  const search = useCallback(async (term: string, f: Filter) => {
    const id = ++reqId.current; // a later request always wins, whatever order the answers arrive in
    const t = term.trim();
    if (t.length < MIN_QUERY_LENGTH) return;
    try {
      const r = await api<SearchResponse>("GET", searchPath(t, f));
      if (id === reqId.current) { setData(r); setFailure(null); }
    } catch (e) {
      if (id === reqId.current) setFailure({ key: requestKey(t, f), message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    if (q.trim().length < MIN_QUERY_LENGTH) {
      reqId.current++; // drop any answer still on its way
      setFailure(null);
      return;
    }
    if (covers(data, q, filter)) return;
    // A moment after the last keystroke, so a word being typed doesn't spend provider searches on its first letters
    // (Open Food Facts allows each person 4 a minute; owner, 2026-11-16: half a second used them up mid-word).
    const t = setTimeout(() => search(q, filter), SEARCH_PAUSE_MS);
    return () => clearTimeout(t);
  }, [q, filter, data, search]);

  // A source that answered "searching faster than allowed" is asked again once its wait is over, so its results
  // arrive by themselves instead of the person having to retype. Only for the query still in the box.
  useEffect(() => {
    if (!isCurrent(data, q)) return;
    const wait = Math.max(0, ...data.errors.filter((e) => e.kind === "user_rate_limited").map((e) => e.retryAfterSec ?? 0));
    if (!wait) return;
    const t = setTimeout(() => search(q, filter), Math.min(wait, 60) * 1000 + 250);
    return () => clearTimeout(t);
  }, [data, q, filter, search]);

  // A new query makes an earlier choice's error irrelevant.
  useEffect(() => { setError(null); }, [q]);

  // CR-0023 (F-c3): what the address asked for, once, after the page is live (so a sheet is never part of the server's
  // HTML). `open` is the amount step for a food (after "Save and log it" on the label page); `correct` is the manual
  // correction of a record (from "Enter manually" there). Nothing is logged or saved by arriving here: the person still
  // presses Add or Save. The one-time parameters are then dropped, so a reload doesn't reopen the sheet.
  useEffect(() => {
    if (embedded || (!openFood && !correctFood && !openProblem && !createBarcode)) return;
    if (openFood && hasNoNutrition(openFood.per100)) setError(`${openFood.name} has no nutrition data to log.`);
    else if (openFood) { setSheetQuantity(carriedQuantity ? { id: openFood.id, qty: carriedQuantity } : null); setSelected(openFood); }
    else if (correctFood) { setCorrectionQuantity(carriedQuantity); setCreateFrom(correctFood); setCreating(true); }
    else if (createBarcode) { setCreateCode(createBarcode); setCreating(true); }
    else setError(openProblem);
    try {
      const url = new URL(window.location.href);
      for (const k of ["open", "correct", "qty", "create"]) url.searchParams.delete(k);
      window.history.replaceState(window.history.state, "", url);
    } catch { /* the address stays as it was */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for what the page was opened with
  }, []);

  async function pick(item: SearchItem) {
    if (picking.current) return; // a slower answer must not replace the record chosen later
    picking.current = true;
    pickedRow.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError(null);
    setResolving(item.key);
    try {
      const r = item.foodId && item.source === "CUSTOM"
        ? await api<{ food: FoodDto }>("GET", `/api/foods/${item.foodId}`)
        : await api<{ food: FoodDto }>("POST", "/api/foods/resolve", { source: item.source, sourceId: item.sourceId });
      if (sheetOpen.current) return;
      if (hasNoNutrition(r.food.per100)) setError(`${r.food.name} has no nutrition data to log.`);
      else setSelected(r.food);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      picking.current = false;
      setResolving(null);
    }
  }

  /** The person's own foods in the results on screen, after making or editing one. No provider is searched. */
  function refreshOwn() {
    const shown = data;
    if (!shown || !shown.sources.includes("CUSTOM")) return;
    api<SearchResponse>("GET", searchPath(shown.query, "CUSTOM"))
      .then((r) => setData((d) => (d === shown ? { ...d, results: { ...d.results, CUSTOM: r.results.CUSTOM } } : d)))
      .catch(() => { /* the results stay as they were */ });
  }

  useEffect(() => {
    if (selected || resolving || !pickedRow.current?.isConnected) return;
    pickedRow.current.focus({ preventScroll: true });
    pickedRow.current = null;
  }, [selected, resolving]);

  const view = searchView({ query: q, filter, data, failure });
  const testNotice = data && view.state !== "idle" ? localTestNotice(data.localTestSources ?? []) : null;

  return (
    <div>
      <div className={embedded ? "pb-3" : "sticky top-0 z-20 -mx-4 bg-bg/95 px-4 pt-4 pb-3 backdrop-blur-xl"}>
        {!embedded && (
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold">Add food</h1>
              <p className="text-xs text-muted">{relativeDayLabel(date, today)} · {MEAL_LABELS[meal]}</p>
            </div>
            <Link href={date === today ? "/nutrition" : `/nutrition?date=${date}`} className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-fg shadow-sm" data-testid="add-food-done">Done</Link>
          </div>
        )}
        {/* CR-0033 (owner): search at the top, large and marked with an icon; scanning sits in the thumb's reach, at the bottom. */}
        <div className="relative">
          <SearchIcon width={20} height={20} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <Input type="search" placeholder="Search food by name, brand or barcode" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!embedded} aria-label="Search foods" data-testid="food-search-input" className="h-12! pl-11! text-base!" />
        </div>
        {/* Owner request: no source filter bar; every search covers all sources. Custom food stays one tap away. */}
        <div className="mt-2.5 flex">
          <button type="button" onClick={() => setCreating(true)} className="h-11 shrink-0 rounded-full bg-surface-2 px-4 text-sm font-medium text-accent-ink" data-testid="custom-food-open">+ Custom food</button>
        </div>
        {testNotice && <p className="mt-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted" data-testid="food-test-data">{testNotice}</p>}
      </div>

      {deleted && (
        <Card className="mb-3 p-3 text-sm" role="status" data-testid="food-deleted">
          <p className="font-semibold">Deleted “{deleted}” from your foods</p>
          <p className="text-xs text-muted">Entries already in your diary keep the values they were logged with.</p>
        </Card>
      )}
      {savedOnly && (
        <Card className="mb-3 border-up/30 bg-up/8 p-3 text-sm" role="status" data-testid="food-saved-only">
          <p className="font-semibold text-up">Saved “{savedOnly}” to your foods</p>
          <p className="text-xs text-muted">It isn&apos;t logged. Search for it, or scan its barcode, when you eat it.</p>
        </Card>
      )}
      {added.length > 0 && (
        <Card className="mb-3 border-up/30 bg-up/8 p-3 text-sm" role="status">
          <p className="font-semibold text-up">Added {added.length} item{added.length > 1 ? "s" : ""}</p>
          <p className="num text-xs text-muted">{added.map((a) => `${a.name} (${fmtKcal(a.kcal)} kcal, ${MEAL_LABELS[a.meal]})`).join(" · ")}</p>
        </Card>
      )}
      <ErrorText>{error}</ErrorText>

      {view.state === "idle" ? (
        <section>
          <h2 className="mt-2 mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Recent</h2>
          {recent === null ? <p className="text-sm text-muted">Loading…</p> : recent.length === 0 ? (
            <p className="text-sm text-muted">Search for a food to get started. Foods you log will show here for quick re-logging.</p>
          ) : (
            <Card className="divide-y divide-line">
              {recent.map((f) => (
                <button key={f.id} type="button" disabled={hasNoNutrition(f.per100)} onClick={() => setSelected(f)} className="block w-full px-4 py-3 text-left hover:bg-surface-2 disabled:opacity-50" data-testid="recent-food">
                  <span className="block font-medium">{f.name}{f.brand && <span className="text-muted"> · {f.brand}</span>}</span>
                  <span className="text-xs text-muted"><Per100 item={f} /></span>
                  <RecordFacts food={f} />
                </button>
              ))}
            </Card>
          )}
        </section>
      ) : (
        <>
          <div aria-live="polite" className="sr-only">
            {view.state === "loading" ? "Searching" : view.state === "results" ? `${view.total} found` : view.state === "empty" ? view.title : view.state === "failed" ? "Search failed" : ""}
          </div>
          {view.state === "loading" && <p className="py-3 text-sm text-muted" data-testid="food-searching">Searching…</p>}
          {view.state === "failed" && (
            <Card className="p-6 text-center" data-testid="food-search-failed">
              <p className="font-semibold">Search failed</p>
              <p className="mt-1 text-sm text-down">{view.message}</p>
              <Button variant="secondary" className="mt-3" onClick={() => { setFailure(null); void search(q, filter); }}>Try again</Button>
            </Card>
          )}
          {(view.state === "results" || view.state === "empty") && view.unavailable.map((e) => (
            <p key={e.source} className="mb-2 rounded-xl bg-down/10 px-3 py-2 text-xs text-down" data-testid="food-source-error" data-kind={e.kind}>
              {e.kind === "user_rate_limited"
                ? `${SOURCE_LABEL[e.source]} (${SOURCE_NOTE[e.source]}): too many searches this minute. It will search again by itself${e.retryAfterSec ? ` in about ${Math.min(e.retryAfterSec, 60)} seconds` : " shortly"}.`
                : `${SOURCE_LABEL[e.source]} (${SOURCE_NOTE[e.source]}) couldn't be searched: ${e.message}`}
            </p>
          ))}
          {/* An answer that came back without a source isn't asked again by itself, so it can be asked for here. */}
          {(view.state === "results" || view.state === "empty") && view.unavailable.some((e) => e.kind !== "user_rate_limited") && (
            <Button variant="secondary" size="sm" className="mb-3" disabled={retrying} data-testid="food-source-retry"
              onClick={async () => { setRetrying(true); await search(q, filter); setRetrying(false); }}>{retrying ? "Searching…" : "Search again"}</Button>
          )}
          {view.state === "empty" && (
            <Card className="p-6 text-center" data-testid="food-empty" data-kind={view.kind}>
              <p className="font-semibold">{view.title}</p>
              <p className="mt-1 text-sm text-muted">
                {view.kind === "unavailable" ? "This doesn't mean there are no matches. Try again shortly, or log a recent or custom food."
                  : view.kind === "partly" ? "The sources that answered have no matches, and the others couldn't be searched. Try again shortly."
                  : [
                    view.elsewhere.length ? `Found in ${view.elsewhere.map((x) => `${SOURCE_LABEL[x.source]} (${x.count})`).join(" and ")}.` : "",
                    view.tooShortForProviders ? `Type ${MIN_EXTERNAL_QUERY_LENGTH} or more characters to search USDA and packaged foods too.`
                      : view.unsearched.length ? `${view.unsearched.map((s) => SOURCE_LABEL[s]).join(" and ")} ${view.unsearched.length > 1 ? "weren't" : "wasn't"} searched.` : "",
                    !view.elsewhere.length && !view.unsearched.length ? "Try a simpler or different word, check the spelling, or create a custom food." : "",
                  ].filter(Boolean).join(" ")}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {filter !== "ALL" && <Button onClick={() => setFilter("ALL")}>Show all sources</Button>}
                <Button variant="secondary" onClick={() => setCreating(true)}>Create custom food</Button>
              </div>
            </Card>
          )}
          {view.state === "results" && data && view.sections.map((s) => data.results[s].length > 0 && (
            <section key={s} className="mb-4">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{SOURCE_LABEL[s]}</h2>
                <span className="text-[11px] text-muted">{SOURCE_NOTE[s]}</span>
              </div>
              {/* CR-0015: the provider couldn't be searched; these are only the records saved here earlier. */}
              {s !== "CUSTOM" && data.localFallback?.includes(s) && (
                <p className="mb-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted" data-testid="food-local-fallback">Saved earlier in this app. {SOURCE_LABEL[s]} couldn&apos;t be searched just now, so these aren&apos;t every match.</p>
              )}
              <Card className="divide-y divide-line">
                {data.results[s].map((item) => {
                  const def = item.servings[0];
                  const defN = def ? scaleNutrients(item.per100, def.amount) : null;
                  // An Open Food Facts search hit is only a preview: the full product may still have nutrition data.
                  const checkDetails = !item.hasNutrition && item.source === "OPEN_FOOD_FACTS";
                  return (
                    <button key={item.key} type="button" disabled={(!item.hasNutrition && !checkDetails) || resolving !== null} onClick={() => pick(item)}
                      className="block w-full px-4 py-3 text-left hover:bg-surface-2 disabled:opacity-50" data-testid="food-result">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-medium leading-snug">{item.name}</span>
                          {item.brand && <span className="block text-xs text-muted">{item.brand}</span>}
                          {item.stale && <span className="block text-[11px] text-down" data-testid="food-result-stale">May be out of date</span>}
                        </span>
                        {resolving === item.key ? <span className="text-xs text-muted">Loading…</span> :
                          checkDetails ? <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">Tap for details</span> :
                          !item.hasNutrition ? <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">No nutrition data</span> :
                          !item.complete ? <span className="shrink-0 rounded-full bg-down/10 px-2 py-0.5 text-[11px] text-down">Incomplete</span> : null}
                      </span>
                      <span className="mt-1 block text-xs text-muted"><Per100 item={item} /></span>
                      {def && def.amount !== 100 && defN && (
                        <span className="num block text-xs text-muted">{def.label}: {fmtKcal(defN.kcal)} kcal</span>
                      )}
                      {checkDetails ? <span className="mt-1 block text-[11px] text-muted" data-testid="food-source" data-source={item.source}>{recordOrigin(item).badge}</span> : <RecordFacts food={item} />}
                    </button>
                  );
                })}
              </Card>
            </section>
          ))}
          {/* Owner, 2026-11-16: a barcode always finds the exact product; a typed name depends on how it was listed. */}
          {data && !data.barcode && data.sources.includes("OPEN_FOOD_FACTS") && (view.state === "results" || (view.state === "empty" && view.kind === "no_match")) && (
            <p className="mb-4 mt-1 text-center text-xs text-muted" data-testid="food-scan-hint">
              Not finding a packaged food?{" "}
              <button type="button" className="font-medium text-accent-ink underline underline-offset-2" onClick={() => setScanning(true)} data-testid="food-scan-hint-button">Scan its barcode</button>.
              {" "}After one scan, typing its name finds it too.
            </p>
          )}
        </>
      )}

      {selected && (
        <AddSheet key={selected.id} food={selected} date={date} meal={meal} requireQuantity={Boolean(embedded)} onClose={() => setSelected(null)}
          labelScanning={labelScanning && !embedded} initialQuantity={sheetQuantity?.id === selected.id ? sheetQuantity.qty : null}
          onCorrect={(qty) => { setCorrectionQuantity(qty); setCreateFrom(selected); setSelected(null); setCreating(true); }}
          onReport={() => { setReporting(selected); setSelected(null); }}
          onEdit={() => { setEditingFood(selected); setSelected(null); }}
          onAdded={(name, kcal, m) => { if (embedded) { embedded.onLogged(m, selected); return; } setAdded((a) => [...a, { name, kcal, meal: m }]); setMeal(m); setMealChosen(true); setSelected(null); setRecent((r) => (r && !r.some((x) => x.id === selected.id) ? [selected, ...r] : r)); }} />
      )}
      {scanning && (
        <Sheet open title="Scan barcode" onClose={() => setScanning(false)}>
          <BarcodeScan labelScanning={labelScanning} labelHref={`/nutrition/scan?${new URLSearchParams({ date, meal })}`} photoHref={labelScanning && !embedded ? (code) => `/nutrition/scan?${new URLSearchParams({ barcode: code, date, meal })}` : undefined} onClose={() => setScanning(false)} onConfirm={(f) => { setScanning(false); setSelected(f); }} onCreate={(code) => { setScanning(false); setCreateCode(code); setCreating(true); }} onSearch={(query) => { setScanning(false); setQ(query); }} />
        </Sheet>
      )}
      {(creating || editingFood) && (
        <CustomFoodSheet mode={editingFood ? { kind: "edit", food: editingFood } : createFrom ? { kind: "correct", from: createFrom } : { kind: "new", initialName: createCode ?? q.trim() }}
          context={{ date, meal, qty: correctionQuantity, labelScanning: labelScanning && !embedded }}
          onClose={() => { setCreating(false); setCreateCode(null); setCreateFrom(null); setEditingFood(null); setCorrectionQuantity(null); }}
          onCreated={(f, log) => {
            setCreating(false); setCreateCode(null); setSavedOnly(log ? null : f.name);
            // CR-0023 (F-c3): the corrected food's amount step opens with the servings chosen before the correction.
            setSheetQuantity(log && createFrom && correctionQuantity ? { id: f.id, qty: correctionQuantity } : null);
            setCreateFrom(null); setCorrectionQuantity(null);
            if (log) setSelected(f);
            refreshOwn();
          }}
          onEdited={(f) => { setEditingFood(null); setRecent((r) => r?.map((x) => (x.id === f.id ? f : x)) ?? r); setSelected(f); refreshOwn(); }}
          onDeleted={(f) => {
            setEditingFood(null);
            setRecent((r) => r?.filter((x) => x.id !== f.id) ?? r);
            setData((d) => (d ? { ...d, results: { ...d.results, CUSTOM: d.results.CUSTOM.filter((x) => x.foodId !== f.id) } } : d));
            setSavedOnly(null);
            setDeleted(f.name);
          }} />
      )}
      {reporting && <ReportSheet food={reporting} onClose={() => setReporting(null)} />}
      {!embedded && (
        <>
          {/* Room so the last results aren't hidden behind the bar. */}
          <div aria-hidden className="h-24 lg:hidden" />
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-xl lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none" data-testid="add-food-actions">
            <div className="mx-auto flex max-w-xl gap-2 md:max-w-3xl">
              <Button size="lg" className="flex-1" onClick={() => setScanning(true)} data-testid="scan-barcode"><BarcodeIcon width={20} height={20} aria-hidden />Scan barcode</Button>
              {labelScanning && <Link href={`/nutrition/scan?${new URLSearchParams({ date, meal })}`} className={buttonClass("secondary", "lg", "flex-1")} data-testid="scan-label"><LabelIcon width={20} height={20} aria-hidden />Scan label</Link>}
            </div>
          </div>
          {photoIdentification && <div className="mt-2 text-center"><Link href={`/nutrition/meal?${new URLSearchParams({ date, ...(mealChosen ? { meal } : {}) })}`} className={buttonClass("secondary")} data-testid="identify-photo">Identify foods in a photo</Link></div>}
        </>
      )}
    </div>
  );
}

function AddSheet({ food: opened, date, meal, requireQuantity, onClose, onAdded, onCorrect, onReport, onEdit, labelScanning = false, initialQuantity = null }: {
  food: FoodDto; date: string; meal: MealType; requireQuantity: boolean; onClose: () => void; onAdded: (name: string, kcal: number | null, meal: MealType) => void;
  /**
   * CR-0018: a provider record's nutrition is wrong, or not the package's: the person's own corrected version, prefilled.
   * CR-0023: called with the number of servings chosen here (null when the amount isn't a number of servings).
   */
  onCorrect?: (servings: string | null) => void;
  /** CR-0023 (F2): whether a label reader is set up here, so a packaged record's label can be photographed. */
  labelScanning?: boolean;
  /** CR-0023 (F-c3): a number of servings carried here from a correction, in place of the usual 1. */
  initialQuantity?: string | null;
  /** CR-0018: report a provider record's nutrition as wrong. */
  onReport?: () => void;
  /** CR-0018: edit the person's own food. */
  onEdit?: () => void;
}) {
  const [incorrectOpen, setIncorrectOpen] = useState(false);
  // V2.6.1: the food as shown. A refusal because it changed since it was opened swaps in its current values here.
  const [food, setFood] = useState(opened);
  const [changed, setChanged] = useState<string[] | null>(null);
  const def = food.servings.find((s) => s.isDefault) ?? food.servings[0];
  const [servingId, setServingId] = useState<string | null>(def?.id ?? null);
  // With requireQuantity nothing is filled in, so an amount is always the person's own.
  const [quantity, setQuantity] = useState(requireQuantity ? "" : def ? initialQuantity ?? "1" : "100");
  const [mealType, setMealType] = useState<MealType>(meal);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One per opening of this sheet: retrying can't log twice, and opening it again is a new, deliberate entry.
  const [idempotencyKey] = useState(newIdempotencyKey);
  const saving = useRef(false);

  async function add() {
    if (saving.current) return; // two clicks can land before the button is disabled
    const q = parseNum(quantity);
    if (!(q > 0)) return setError("Quantity must be greater than 0.");
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ entry: { nutrients: { kcal: number | null } } }>("POST", "/api/nutrition/entries", { date, mealType, foodId: food.id, servingId, quantity: q, ...(food.revision ? { expectedRevision: food.revision } : {}) }, { idempotencyKey, timeoutMs: SAVE_TIMEOUT_MS }); // V2.6.1: bound to the values shown
      onAdded(food.name, r.entry.nutrients.kcal, mealType);
    } catch (e) {
      const details = e instanceof ApiError ? (e.details as { reason?: string; food?: FoodDto } | undefined) : undefined;
      // CR-0014: a removed serving reloads in place too (it used to leave the gone serving on screen with an error).
      const current = e instanceof ApiError && e.status === 409
        ? details?.reason === "food_changed" ? details.food ?? null
          : details?.reason === "serving_removed" ? await api<{ food: FoodDto }>("GET", `/api/foods/${food.id}`).then((r) => r.food).catch(() => null)
          : null
        : null;
      if (current) {
        // Nothing was saved. Show the food as it is now, say what changed, keep the meal and amount, and wait for Add.
        const { changes, servingGone } = describeFoodChange(food, current, servingId);
        setFood(current);
        if (current.basisUnit !== food.basisUnit && (servingGone || servingId === null)) {
          // Grams are never read as millilitres, so the amount is asked for again.
          setServingId(null);
          setQuantity("");
        } else if (servingGone) {
          // The amount they chose stays the same, now in grams (or ml), rather than the number becoming grams.
          const was = food.servings.find((x) => x.id === servingId);
          setServingId(null);
          if (was && parseNum(quantity) > 0) setQuantity(String(Math.round(was.amount * parseNum(quantity) * 100) / 100));
        }
        setChanged(changes.length ? changes : ["Its details were updated."]);
        setError(null);
      } else {
        setError(saveFailureMessage(e));
      }
      saving.current = false;
      setBusy(false);
    }
  }

  const missing = missingText(food.per100);
  const sourceNote = food.source === "USDA" ? `USDA FoodData Central #${food.sourceId}` : food.source === "OPEN_FOOD_FACTS" ? `Open Food Facts · ${food.sourceId}` : "Custom food";
  // CR-0023 (F-c3, owner F-4): the amount chosen here goes with a correction only when it's a number of servings (a
  // named serving is chosen). Grams, ounces and the plain "100 g" aren't servings of the corrected food, so they aren't
  // carried, and the corrected food's amount step starts at 1.
  const chosen = food.servings.find((s) => s.id === servingId);
  const amount = parseNum(quantity);
  const servingsChosen = chosen && !isUnitServingId(servingId) && chosen.label !== `100 ${food.basisUnit === "ML" ? "ml" : "g"}` && amount > 0 ? parseCarriedQuantity(String(round(amount, 2))) : null;
  // CR-0023 (F2, F-c6): the label can be photographed only for a packaged product, and only where a reader is set up.
  // A generic USDA food has no package, and a server with no reader has nothing to read with: manual entry alone, as before.
  const photoHref = labelScanning && !requireQuantity && onCorrect && food.source !== "CUSTOM" && isPackagedRecord(food) ? scanHref(food, date, mealType, servingsChosen) : null;
  return (
    <Sheet open title={food.name} locked={busy} onClose={onClose}>
      <p className="-mt-2 text-xs text-muted">{food.brand ? `${food.brand} · ` : ""}{sourceNote}{food.dataType && food.source === "USDA" ? ` · ${food.dataType}` : ""}</p>
      {/* CR-0023 (F6): the person's own food says, in one added sentence, that how its values were entered isn't recorded. */}
      <p className="mb-3 mt-1 text-xs text-muted" data-testid="food-provenance">{recordOrigin(food).detail}{food.source === "CUSTOM" ? ` ${ORIGIN_NOT_RECORDED_TEXT}` : ""}{missing ? ` ${missing}` : ""}</p>
      {staleNotice(food) && <p role="note" className="mb-3 rounded-lg border border-warn/60 p-2.5 text-xs" data-testid="food-stale">{staleNotice(food)}</p>}
      {/* CR-0018: values that contradict each other (Labne: 7 kcal with 20 g of fat per 100 g) are said plainly, never hidden. */}
      {hasSevere(recordIssues(food)) && (
        <p role="note" className="mb-3 rounded-lg border border-down/60 p-2.5 text-xs text-down" data-testid="food-inconsistent">
          {describeIssue(recordIssues(food).find((i) => i.level === "severe")!, `per 100 ${food.basisUnit === "ML" ? "ml" : "g"}`)}{food.source !== "CUSTOM" ? " “Nutrition incorrect?” below lets you make your own version, or report it." : ""}
        </p>
      )}
      {changed && (
        <div role="status" className="mb-3 rounded-lg border border-warn/60 p-3 text-sm" data-testid="food-changed">
          <p className="font-medium">This food&apos;s details were updated since you opened it. Nothing was added.</p>
          <ul className="mt-1 list-disc pl-5 text-xs">{changed.map((c) => <li key={c}>{c}</li>)}</ul>
          <p className="mt-1 text-xs text-muted">Check the updated serving and values below, then add it.</p>
        </div>
      )}
      <fieldset disabled={busy} className="min-w-0">
        <PortionEditor per100={food.per100} basisUnit={food.basisUnit} servings={food.servings} servingId={servingId} quantity={quantity} mealType={mealType}
          onChange={(p) => {
            if (p.servingId !== undefined) setServingId(p.servingId);
            if (p.quantity !== undefined) setQuantity(p.quantity);
            if (p.mealType) setMealType(p.mealType);
          }} />
      </fieldset>
      <div className="mt-3"><ErrorText>{error}</ErrorText></div>
      <Button size="lg" className="mt-3 w-full" onClick={add} disabled={busy || (requireQuantity && !(parseNum(quantity) > 0))}>{busy ? "Adding…" : `Add to ${MEAL_LABELS[mealType]}`}</Button>
      {food.source !== "CUSTOM" && (onCorrect || onReport) && (
        // CR-0018: a provider's record can be wrong (Labne), or not match the package in hand (a different size or
        // recipe). The person can make their own corrected version, or report it; the record and the diary never change.
        <div className="mt-3">
          <button type="button" className="w-full text-center text-sm font-medium text-accent-ink underline" onClick={() => setIncorrectOpen((o) => !o)} disabled={busy} aria-expanded={incorrectOpen} data-testid="food-incorrect">
            Nutrition incorrect?
          </button>
          {incorrectOpen && (
            <div className="mt-2 space-y-2 rounded-xl border border-line p-3 text-sm" data-testid="food-incorrect-panel">
              {food.source === "OPEN_FOOD_FACTS" ? (
                <p className="text-xs text-muted">This record is from Open Food Facts, where anyone can add products, and it can&apos;t be changed here. Compare it with your package&apos;s label: you can make your own corrected version (private, yours), or report it.</p>
              ) : (
                // Product review: a USDA food is a generic average; your own food differing doesn't make it wrong.
                <p className="text-xs text-muted">USDA values are averages for a generic food, and they can&apos;t be changed here. If yours differs (a brand, a recipe), make your own version (private, yours).</p>
              )}
              {photoHref && onCorrect ? (
                // CR-0023 (F2, F-c10, owner F-1): two EQUAL options, the same button side by side (stacked on a phone).
                // Neither is the default: the reader finds some of a label's values, rarely all, and the screen says so.
                // What the photo option does is said directly under it, so it's never read as describing manual entry.
                <div className="grid gap-2 sm:grid-cols-2 sm:items-start" data-testid="food-correct-options">
                  <div className="flex flex-col gap-1">
                    <Link href={photoHref} className={buttonClass("primary", "md", "w-full")} onClick={(e) => { if (busy) e.preventDefault(); }} data-testid="food-correct-photo">Photograph nutrition label</Link>
                    <p className="text-xs text-muted" data-testid="food-correct-photo-note">{PHOTO_OPTION_TEXT}</p>
                  </div>
                  <Button className="w-full" onClick={() => onCorrect(servingsChosen)} data-testid="food-create-corrected">Enter manually</Button>
                </div>
              ) : onCorrect && (
                // A generic USDA food keeps its own wording (product review, CR-0018): it has no package to be corrected from.
                <Button className="w-full" onClick={() => onCorrect(servingsChosen)} data-testid="food-create-corrected">{isPackagedRecord(food) ? "Enter manually" : "Make my own version"}</Button>
              )}
              {onReport && (food.source === "OPEN_FOOD_FACTS" || hasSevere(recordIssues(food))) && <Button variant="secondary" className="w-full" onClick={onReport} data-testid="food-report">Report it</Button>}
            </div>
          )}
        </div>
      )}
      {food.source === "CUSTOM" && onEdit && !food.sourceId.startsWith("demo-food-") && (
        <Button variant="secondary" className="mt-3 w-full" onClick={onEdit} disabled={busy} data-testid="food-edit">Edit this food</Button>
      )}
    </Sheet>
  );
}

/** What the food form is for: a new food, a corrected version of a provider's record, or editing the person's own food. */
type FoodFormMode = { kind: "new"; initialName: string } | { kind: "correct"; from: FoodDto } | { kind: "edit"; food: FoodDto };

const blankForm = (initialName: string): OwnVersionForm => ({ name: /^\d+$/.test(initialName) ? "" : initialName, brand: "", barcode: /^\d{6,14}$/.test(initialName) ? initialName : "", basisUnit: "G", servingLabel: "1 serving", servingAmount: "", kcal: "", protein: "", carbs: "", fat: "", fiber: "", perContainer: "" });
/** A new food's form opens in the unit its draft's serving size has: a label read as 250 ml opens as millilitres. */
const blankForNewCode = (code: string, draft: CorrectionDraft | null): OwnVersionForm => ({ ...blankForm(code), basisUnit: draft?.fields.servingUnit?.value === "ML" ? "ML" : "G" });
const sourceTitle = (f: Pick<FoodDto, "source" | "sourceId">) => (f.source === "USDA" ? `USDA FoodData Central #${f.sourceId}` : f.source === "OPEN_FOOD_FACTS" ? `Open Food Facts · ${f.sourceId}` : "your food");

/** The fields of the food form that carry a mark saying where their value came from (CR-0023, F-c12). */
type MarkedField = keyof typeof FORM_FIELD_IDS;
const NUTRIENT_ROWS: readonly [NutrientField, string][] = [["kcal", "kcal"], ["protein", "Prot g"], ["carbs", "Carb g"], ["fat", "Fat g"], ["fiber", "Fiber g"]];
const MARK_STYLE: Record<FormMark, string> = { record: "text-warn", manual: "text-up", edited: "text-up", recognized: "text-muted", unrecorded: "text-muted", unavailable: "text-muted", empty: "text-muted" };

function CustomFoodSheet({ mode, context, onClose, onCreated, onEdited, onDeleted }: {
  mode: FoodFormMode;
  /** CR-0023: where a correction is headed (the day, the meal, the servings chosen), and whether a label can be photographed here. */
  context: { date: string; meal: MealType; qty: string | null; labelScanning: boolean };
  onClose: () => void; onCreated: (f: FoodDto, log: boolean) => void; onEdited: (f: FoodDto) => void; onDeleted: (f: FoodDto) => void;
}) {
  const from = mode.kind === "correct" ? mode.from : null;
  // Editing: the version being edited, whose revision the save is bound to (reloaded if it changed elsewhere).
  const [base, setBase] = useState<FoodDto | null>(mode.kind === "edit" ? mode.food : null);
  const [prefilled] = useState(() => (from ? prefillFrom(from) : null));
  // CR-0023 (F5, F-c11): a correction's draft, shared with the label-photo review of the same record, so switching
  // between the two loses nothing. It holds only what the person typed or a photo read, never the record's own values.
  // Where this tab's storage is blocked, the form works the same, without the carry-over.
  // CR-0024: a new food for a barcode no provider knows shares its draft with that barcode's label review.
  const newCode = mode.kind === "new" && /^\d{6,14}$/.test(mode.initialName) ? mode.initialName : null;
  const draftKey = from ? recordKey(from) : newCode ? barcodeDraftKey(newCode) : null;
  const [draft, setDraft] = useState<CorrectionDraft | null>(() => (draftKey ? loadDraft(draftKey) ?? emptyDraft(draftKey) : null));
  const [opened] = useState(() => (prefilled ? formFromDraft(prefilled, draft) : null));
  const [v, setV] = useState<OwnVersionForm>(() => (mode.kind === "correct" ? opened?.form ?? prefillFrom(mode.from) : mode.kind === "edit" ? formFromCustom(mode.food) : newCode ? formFromDraft(blankForNewCode(newCode, draft), draft).form : blankForm(mode.initialName)));
  // CR-0020 (D2): editing, the values shown are the food's, for its own serving size. A new size makes them not apply,
  // as for a corrected version: each one the person hasn't typed is cleared, and comes back if the size is changed back.
  const editBaseline = useMemo(() => (mode.kind === "edit" && base ? formFromCustom(base) : null), [mode.kind, base]);
  // CR-0020 (D3): deleting the person's own food asks first.
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [idempotencyKey] = useState(newIdempotencyKey);
  const saving = useRef(false);
  // The nutrients the person has typed themselves (product review): only those survive a change of serving size.
  // CR-0023: a correction's draft values (typed earlier, or read from a photo) count too: they aren't the record's.
  const [typed, setTyped] = useState<ReadonlySet<NutrientField>>(() => opened?.typed ?? (newCode ? formFromDraft(blankForNewCode(newCode, draft), draft).typed : new Set()));
  // CR-0023 (F-c12): the fields changed in this form, so an untouched value never passes as the person's.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  // A severe contradiction in what's entered needs the person's say-so (it's flagged, never refused): bound to the values.
  const [confirmedFor, setConfirmedFor] = useState<string | null>(null);
  // CR-0023 (F-c12): a correction is saved only after the person says they checked every value. Bound to the values, so
  // any change asks again.
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setTouched((t) => new Set(t).add(k));
    if (draftKey && k !== "basisUnit") {
      setDraft((d) => {
        const next = typeInForm(d ?? emptyDraft(draftKey), k, value, v.basisUnit);
        saveDraft(next); // kept for the photo review of the same record; fails soft
        return next;
      });
    }
    if (draftKey && k === "basisUnit") {
      setDraft((d) => {
        const next = unitInForm(d ?? emptyDraft(draftKey), value as "G" | "ML");
        saveDraft(next);
        return next;
      });
    }
    if (k === "servingAmount") { setV((x) => withServingSize(x, value, prefilled ?? editBaseline, typed)); return; }
    if ((NUTRIENT_FIELDS as readonly string[]).includes(k)) setTyped((t) => new Set(t).add(k as NutrientField));
    setV((x) => ({ ...x, [k]: value }));
  };
  // Cancelling a correction clears its draft, as saving does. Going to the label photo doesn't: that's the same correction.
  const close = () => { if (draftKey) clearDraft(draftKey); onClose(); };

  const u = v.basisUnit === "ML" ? "ml" : "g";
  const issues = enteredIssues(v);
  const severe = hasSevere(issues);
  const issuesKey = `${v.servingAmount}|${v.kcal}|${v.protein}|${v.carbs}|${v.fat}`;
  const confirmed = !severe || confirmedFor === issuesKey;
  const valuesKey = JSON.stringify(v);
  const checked = mode.kind !== "correct" || checkedFor === valuesKey;
  const packaged = from !== null && isPackagedRecord(from);
  /** Where a field's value came from (CR-0023, F-c12): shown for a correction and for an edit, never for a new food. */
  const baseline = prefilled ?? editBaseline;
  const markOf = (k: MarkedField): FormMark | null => (mode.kind === "new" ? null : formMark({ mode: mode.kind, value: v[k], baseline: baseline?.[k] ?? "", entry: draft?.fields[FORM_FIELD_IDS[k]], touched: touched.has(k) }));
  const mark = (k: MarkedField) => {
    const m = markOf(k);
    return m && <span className={cx("mt-0.5 block text-[11px] leading-tight", MARK_STYLE[m])} data-testid={`custom-origin-${k}`} data-origin={m}>{formMarkText(m)}</span>;
  };

  async function save(log: boolean) {
    if (saving.current) return; // two clicks can land before the button is disabled
    setError(null);
    const n = (s: string) => parseNum(s);
    const nums = { servingAmount: n(v.servingAmount), kcal: n(v.kcal), protein: n(v.protein), carbs: n(v.carbs), fat: n(v.fat) };
    if (!v.name.trim()) return setError("Name is required.");
    if (Object.values(nums).some((x) => !Number.isFinite(x) || x < 0) || !(nums.servingAmount > 0)) return setError("Enter serving size, calories, protein, carbs and fat (0 is allowed).");
    // A2 (audit, 2026-11-10): fibre typed as "abc" became NaN, which JSON sends as null, so it was saved as "not
    // reported" without a word. It's optional, but what's typed must be a number.
    const fiber = v.fiber.trim() ? n(v.fiber) : null;
    if (fiber !== null && (!Number.isFinite(fiber) || fiber < 0)) return setError("Fiber must be a number (0 or more), or left empty if the label doesn't show it.");
    const perContainer = v.perContainer.trim() ? n(v.perContainer) : null;
    if (perContainer !== null && !(Number.isFinite(perContainer) && perContainer > 0)) return setError("Servings per container must be a number greater than 0, or left empty.");
    if (!confirmed) return setError("These values contradict each other. Check them against the label, then confirm below if the label really says this.");
    if (!checked) return setError("Tick the box below to say you checked every value, then save.");
    const body = {
      name: v.name.trim(), brand: v.brand.trim() || null, barcode: v.barcode.trim() || null, basisUnit: v.basisUnit,
      servingLabel: v.servingLabel.trim() || "1 serving", servingAmount: nums.servingAmount,
      perServing: { kcal: nums.kcal, protein: nums.protein, carbs: nums.carbs, fat: nums.fat, fiber },
      servingsPerContainer: perContainer,
    };
    saving.current = true;
    setBusy(true);
    try {
      if (base) {
        const r = await api<{ food: FoodDto }>("PATCH", `/api/foods/${base.id}`, { ...body, expectedRevision: base.revision }, { timeoutMs: SAVE_TIMEOUT_MS });
        onEdited(r.food);
        return;
      }
      const r = await api<{ food: FoodDto }>("POST", "/api/foods", {
        ...body, ...(perContainer === null ? { servingsPerContainer: undefined } : {}),
        ...(from && from.source !== "CUSTOM" ? { correctionOf: { source: from.source, sourceId: from.sourceId } } : {}),
      }, { idempotencyKey, timeoutMs: SAVE_TIMEOUT_MS });
      if (draftKey) clearDraft(draftKey); // CR-0023: saved, so nothing of the correction is left behind
      onCreated(r.food, log);
    } catch (e) {
      const details = e instanceof ApiError ? (e.details as { reason?: string; food?: FoodDto } | undefined) : undefined;
      if (base && e instanceof ApiError && e.status === 409 && details?.reason === "food_changed" && details.food) {
        // Changed elsewhere since it was opened: shown as it is now, and nothing was saved. The next save is bound to it.
        setBase(details.food);
        setV(formFromCustom(details.food));
        setTyped(new Set());
        setTouched(new Set());
        setNotice("This food was changed elsewhere since you opened it, so nothing was saved. Its current values are shown; make your change again.");
      } else setError(saveFailureMessage(e));
      saving.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!base || saving.current) return;
    setError(null);
    saving.current = true;
    setBusy(true);
    try {
      await api("DELETE", `/api/foods/${base.id}`, undefined, { timeoutMs: SAVE_TIMEOUT_MS });
      onDeleted(base);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) { onDeleted(base); return; } // already gone: deleted elsewhere
      setError(saveFailureMessage(e));
      saving.current = false;
      setBusy(false);
    }
  }

  const preview = customPreview(v);
  const changed = prefilled ? (Object.keys(prefilled) as (keyof typeof prefilled)[]).filter((k) => k !== "perContainer" && String(prefilled[k]) !== String(v[k])) : [];
  const line = (x: Nutrients) => `${fmtKcal(x.kcal)} kcal · P ${fmtG(x.protein)} g · C ${fmtG(x.carbs)} g · F ${fmtG(x.fat)} g`;
  const kept = keptFromRecord(v, prefilled, typed);
  const sizeDiffers = prefilled !== null && parseNum(v.servingAmount) !== parseNum(prefilled.servingAmount);
  const editCleared = editBaseline !== null && parseNum(v.servingAmount) !== parseNum(editBaseline.servingAmount) && NUTRIENT_FIELDS.some((k) => !typed.has(k) && editBaseline[k] !== "");
  const NAMES: Record<string, string> = { name: "name", brand: "brand", barcode: "barcode", basisUnit: "unit", servingLabel: "serving name", servingAmount: "serving size", kcal: "calories", protein: "protein", carbs: "carbs", fat: "fat", fiber: "fiber" };
  // The record's own values, as it states them (even ones not filled in because they contradict each other).
  const record = from ? recordServing(from) : null;
  const recordProblems = from ? recordIssues(from) : [];
  const untrusted = hasSevere(recordProblems);
  const ref = (k: NutrientField) => { const x = record?.per[k]; return x == null ? "not reported" : `${fmtG(x)}${k === "kcal" ? " kcal" : " g"}`; };
  const title = mode.kind === "correct" ? "Your corrected version" : mode.kind === "edit" ? "Edit food" : "Custom food";
  return (
    <Sheet open title={title} locked={busy} onClose={close}>
      {from && context.labelScanning && packaged && (
        // CR-0023 (F5, owner F-1): the other, equal way to make this correction. What's been entered here goes with it.
        <div className="-mt-2 mb-3 space-y-1.5 rounded-lg border border-line p-2.5 text-xs" data-testid="custom-photo-panel">
          <Link href={scanHref(from, context.date, context.meal, context.qty)} className={buttonClass("secondary", "md", "w-full")} onClick={(e) => { if (busy) e.preventDefault(); }} data-testid="custom-photo-instead">Photograph nutrition label instead</Link>
          <p className="text-muted">{PHOTO_OPTION_TEXT} What you&apos;ve entered here is kept, and a value you typed is never replaced by what the photo reads.</p>
        </div>
      )}
      {newCode && context.labelScanning && (
        // CR-0024: the other, equal way to make this new food. What's been entered here goes with it.
        <div className="-mt-2 mb-3 space-y-1.5 rounded-lg border border-line p-2.5 text-xs" data-testid="custom-photo-panel">
          <Link href={`/nutrition/scan?${new URLSearchParams({ barcode: newCode, date: context.date, meal: context.meal })}`} className={buttonClass("secondary", "md", "w-full")} onClick={(e) => { if (busy) e.preventDefault(); }} data-testid="custom-photo-instead">Photograph nutrition label instead</Link>
          <p className="text-muted">{PHOTO_OPTION_TEXT} What you&apos;ve entered here is kept, and a value you typed is never replaced by what the photo reads.</p>
        </div>
      )}
      {from ? (
        <div className={cx("mb-3 space-y-1 rounded-lg border border-line p-2.5 text-xs", !(context.labelScanning && packaged) && "-mt-2")} data-testid="food-create-prefill">
          <p>Filled in from {sourceTitle(from)}{record ? `: ${record.label} = ${fmtG(record.amount)} ${u}${!untrusted && prefilled?.kcal ? `, ${prefilled.kcal} kcal` : ""}` : ""}.</p>
          {untrusted && (
            <p className="text-down" data-testid="food-create-untrusted">
              {describeIssue(recordProblems.find((i) => i.level === "severe")!, `per 100 ${u}`)} So none of its nutrition values were filled in: enter them from your package&apos;s label.
            </p>
          )}
          <p className="text-muted">Check each value against your package&apos;s label, per serving, and change what differs. Values the record doesn&apos;t have are left empty. Saving makes your own private, corrected version; the {from.source === "USDA" ? "USDA" : "Open Food Facts"} record and anything already logged aren&apos;t changed.</p>
          {changed.length > 0 && <p className="text-up" data-testid="food-create-changed">Changed from the record: {changed.map((k) => NAMES[k]).join(", ")}.</p>}
          {kept.length > 0 && <p className="text-warn" data-testid="food-create-kept">Still the record&apos;s values, not your label&apos;s: {kept.map((k) => NAMES[k]).join(", ")}. Check them against your package before saving.</p>}
          {/* CR-0023 (F-c11): per-100 values from the photo review can't go into per-serving boxes without converting them. They're kept, not shown. */}
          {hiddenFromForm(draft).length > 0 && <p className="text-muted" data-testid="custom-draft-hidden">Your photo review also holds per-100 values. This form takes values per serving, so they aren&apos;t shown here. They&apos;re kept for the photo review, and nothing was converted.</p>}
        </div>
      ) : mode.kind === "edit" ? (
        <p className="-mt-2 mb-3 text-xs text-muted" data-testid="food-edit-note">
          Your own food{base && correctionOf(base.dataType) ? ` (${recordOrigin(base).badge})` : ""}. Entries already in your diary keep the values they were logged with; only what you log from now on uses the new values. {ORIGIN_NOT_RECORDED_TEXT}
        </p>
      ) : (
        <p className="-mt-2 mb-3 text-xs text-muted">Enter values per serving as printed on the label.</p>
      )}
      {notice && <p role="status" className="mb-3 rounded-lg border border-warn/60 p-2.5 text-xs" data-testid="food-edit-reloaded">{notice}</p>}
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {/* CR-0023 (F-c12): each field's mark sits outside its label, so the fields keep their names. A new food has none. */}
        <div><Field label="Name"><Input value={v.name} onChange={set("name")} /></Field>{mark("name")}</div>
        <div className="grid grid-cols-2 gap-2">
          <div><Field label="Brand" hint="Optional"><Input value={v.brand} onChange={set("brand")} /></Field>{mark("brand")}</div>
          <div><Field label="Barcode" hint="Optional"><Input inputMode="numeric" value={v.barcode} onChange={set("barcode")} /></Field>{mark("barcode")}</div>
        </div>
        {/* A correction or an edit gives the serving's name its own line, so the size has room for its mark. */}
        <div className={mode.kind === "new" ? "grid grid-cols-[2fr_1fr_1fr] gap-2" : "grid grid-cols-2 gap-2"}>
          <div className={mode.kind === "new" ? undefined : "col-span-2"}><Field label="Serving name"><Input value={v.servingLabel} onChange={set("servingLabel")} /></Field>{mark("servingLabel")}</div>
          <div><Field label={`Size (${u})`}><Input inputMode="decimal" value={v.servingAmount} onChange={set("servingAmount")} /></Field>{mark("servingAmount")}</div>
          {/* A food's values are per 100 of its unit, so the unit of an existing food (or a record's) isn't switched. */}
          <Field label="Unit"><Select value={v.basisUnit} onChange={set("basisUnit")} disabled={mode.kind !== "new"}><option value="G">g</option><option value="ML">ml</option></Select></Field>
        </div>
        <p className="text-xs font-medium">Per serving{v.servingAmount ? ` (${v.servingAmount} ${u})` : ""}, as printed</p>
        {editCleared && (
          <p className="text-xs text-warn" data-testid="food-edit-cleared">
            The serving size changed from {editBaseline?.servingAmount} {u}, so the values for that size don&apos;t apply: the ones you haven&apos;t typed were cleared. Enter each one for {v.servingAmount || "the new size"} {v.servingAmount ? u : ""} from your label.
          </p>
        )}
        {record && (
          // The record's own values stay in view as a reference, whatever is typed below.
          <p className="num text-xs text-muted" data-testid="food-create-reference">
            The record, per {fmtG(record.amount)} {u}: {ref("kcal")} · protein {ref("protein")} · carbs {ref("carbs")} · fat {ref("fat")} · fiber {ref("fiber")}.{untrusted ? " These contradict each other." : ""}
            {sizeDiffers && <span className="block text-warn" data-testid="food-create-cleared">Your serving size differs from the record&apos;s, so its values don&apos;t apply: enter each one from your label.</span>}
          </p>
        )}
        {mode.kind === "new" ? (
          <div className="grid grid-cols-5 gap-2">
            <Field label="kcal"><Input inputMode="decimal" value={v.kcal} onChange={set("kcal")} data-testid="custom-kcal" /></Field>
            <Field label="Prot g"><Input inputMode="decimal" value={v.protein} onChange={set("protein")} data-testid="custom-protein" /></Field>
            <Field label="Carb g"><Input inputMode="decimal" value={v.carbs} onChange={set("carbs")} data-testid="custom-carbs" /></Field>
            <Field label="Fat g"><Input inputMode="decimal" value={v.fat} onChange={set("fat")} data-testid="custom-fat" /></Field>
            <Field label="Fiber g"><Input inputMode="decimal" value={v.fiber} placeholder="—" onChange={set("fiber")} data-testid="custom-fiber" /></Field>
          </div>
        ) : (
          // CR-0023 (F5, F-c12): a correction or an edit shows one value per line, each with where it came from beside it:
          // the record's until changed ("From the record, unchanged"), then the person's ("Entered manually"). Five boxes
          // in a row have no room for that on a phone.
          <div className="space-y-2" data-testid="custom-value-rows">
            {NUTRIENT_ROWS.map(([k, label]) => (
              <div key={k} className="grid grid-cols-[3.75rem_minmax(0,6.5rem)_minmax(0,1fr)] items-center gap-2">
                <label htmlFor={`custom-${k}`} className="text-sm font-medium">{label}</label>
                <Input id={`custom-${k}`} inputMode="decimal" value={v[k]} placeholder={k === "fiber" ? "—" : undefined} onChange={set(k)} data-testid={`custom-${k}`} />
                {mark(k)}
              </div>
            ))}
          </div>
        )}
        <div><Field label="Servings per container" hint="Optional, from the label. Adds “1 container” as a serving."><Input inputMode="decimal" value={v.perContainer} onChange={set("perContainer")} data-testid="custom-per-container" /></Field>{mark("perContainer")}</div>
        {/* CR-0018: what will be saved, live: one serving, per 100 and the whole container, from the per-100 values as stored. */}
        <div className="num rounded-2xl bg-surface-2 p-3 text-xs" data-testid="custom-preview">
          {preview ? (
            <>
              <p data-testid="custom-preview-serving"><span className="text-muted">One serving ({fmtG(preview.amount)} {u}):</span> {line(preview.one)}</p>
              <p className="mt-1" data-testid="custom-preview-100"><span className="text-muted">Per 100 {u}:</span> {line(preview.per100)}</p>
              {preview.whole && <p className="mt-1" data-testid="custom-preview-container"><span className="text-muted">Whole container ({fmtG(preview.whole.count)} servings = {fmtG(preview.whole.amount)} {u}):</span> {line(preview.whole.n)}</p>}
              {NUTRIENT_KEYS.some((k) => k !== "fiber" && preview.one[k] === null) && <p className="mt-1 text-down">A value shown as “—” hasn&apos;t been entered. It must be filled in (0 if the label says 0).</p>}
            </>
          ) : <p className="text-muted">Enter the serving size to see what will be saved.</p>}
        </div>
        {/* CR-0018: a contradiction in what's entered is flagged, never refused: a severe one needs a tick, a note doesn't. */}
        {issues.map((i) => (
          <div key={i.kind} className={cx("rounded-lg border p-2.5 text-xs", i.level === "severe" ? "border-down/60 text-down" : "border-line text-muted")} data-testid={i.level === "severe" ? "custom-inconsistent" : "custom-note"}>
            <p>{describeIssue(i, `per serving (${v.servingAmount} ${u})`)}</p>
            {i.level === "severe" && (
              <label className="mt-1.5 flex items-start gap-2 text-fg">
                <input type="checkbox" className="mt-0.5" checked={confirmedFor === issuesKey} onChange={(e) => setConfirmedFor(e.target.checked ? issuesKey : null)} data-testid="custom-confirm-inconsistent" />
                <span>I&apos;ve checked: the label really says this.</span>
              </label>
            )}
          </div>
        ))}
      </fieldset>
      <div className="mt-3"><ErrorText>{error}</ErrorText></div>
      {mode.kind === "edit" ? (
        <>
          <Button size="lg" className="mt-3 w-full" onClick={() => save(false)} disabled={busy || !confirmed} data-testid="custom-save-edit">{busy ? "Saving…" : "Save changes"}</Button>
          {/* CR-0020 (D3, F-05): the person's own food can be deleted, after a confirmation. Their diary keeps every entry. */}
          {confirmDelete ? (
            <div className="mt-3 rounded-lg border border-down/60 p-2.5 text-sm" role="alertdialog" aria-label="Delete this food?" data-testid="custom-delete-panel">
              <p className="font-medium">Delete “{base?.name ?? v.name}” from your foods?</p>
              <p className="mt-1 text-xs text-muted">It won&apos;t be offered in search, Recent or a barcode scan any more. Entries already in your diary stay, with the values they were logged with. This can&apos;t be undone.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={busy} data-testid="custom-delete-cancel">Keep it</Button>
                <Button variant="danger" onClick={remove} disabled={busy} data-testid="custom-delete-confirm">{busy ? "Deleting…" : "Delete"}</Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" className="mt-2 w-full text-down" onClick={() => setConfirmDelete(true)} disabled={busy} data-testid="custom-delete">Delete this food</Button>
          )}
        </>
      ) : (
        <>
          {mode.kind === "correct" && (
            // CR-0023 (F-c12, F5): a correction needs the person's own say-so, whichever way its values were entered, and
            // the form says plainly what that does and doesn't establish. A generic USDA food has no package or label.
            <div className="mt-3 space-y-2 rounded-lg border border-line p-2.5" data-testid="custom-confirm-panel">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={checkedFor === valuesKey} disabled={busy} onChange={(e) => setCheckedFor(e.target.checked ? valuesKey : null)} data-testid="custom-confirm-checked" />
                <span>{packaged ? CHECKED_AGAINST_LABEL_TEXT : "I checked every value: these are the values for my food."}</span>
              </label>
              <p className="text-xs text-muted" data-testid="custom-cant-verify">{packaged ? CANT_VERIFY_TEXT : "The app can't verify these values. No one has independently checked them."}</p>
            </div>
          )}
          {/* Making a food and logging it are separate: it can be saved for later, or saved and then logged with an amount. */}
          <Button size="lg" className="mt-3 w-full" onClick={() => save(true)} disabled={busy || !confirmed || !checked} data-testid="custom-save-log">{busy ? "Saving…" : "Save and log it"}</Button>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => save(false)} disabled={busy || !confirmed || !checked} data-testid="custom-save-only">Save to my foods only</Button>
        </>
      )}
    </Sheet>
  );
}

/**
 * CR-0018 (reconciliation): reporting a provider record's nutrition as wrong, through the app's own feedback (reviewed
 * by the app's team; nothing is sent anywhere else). It changes nothing for the person, and says so: only the source can
 * fix the record. It carries only the record's public facts (source, code, name, values, the check that fired), never
 * anything from the diary, and is tagged "Food data:" so it's told apart from app bugs. Product review: beta only.
 */
function ReportSheet({ food, onClose }: { food: FoodDto; onClose: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const u = food.basisUnit === "ML" ? "ml" : "g";
  const issues = recordIssues(food).filter((i) => i.level === "severe");
  const p = food.per100;
  const shown = `per 100 ${u}: ${fmtKcal(p.kcal)} kcal, protein ${fmtG(p.protein)} g, carbs ${fmtG(p.carbs)} g, fat ${fmtG(p.fat)} g, fiber ${fmtG(p.fiber)} g`;
  const context = `${food.name}${food.brand ? ` (${food.brand})` : ""}, ${sourceTitle(food)}. Shown ${shown}.${issues.length ? ` App's check: ${describeIssue(issues[0], `per 100 ${u}`)}` : ""}`;
  const offPage = offProductUrl(food);
  // Two quick taps can both land before the button is disabled: only the first sends a report.
  const sending = useRef(false);
  async function send() {
    if (text.trim().length < 10) return setError("Say what's wrong in a few words (at least 10 characters), for example what the label says.");
    if (sending.current || sent) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/feedback", { category: "BUG", description: `Food data: nutrition incorrect. ${context} What's wrong: ${text.trim()}`.slice(0, 2000), route: "/nutrition/add" }, { timeoutMs: SAVE_TIMEOUT_MS });
      setSent(true);
    } catch (e) {
      setError(saveFailureMessage(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet open title="Report incorrect nutrition" locked={busy} onClose={onClose}>
      <p className="-mt-2 mb-2 text-sm" data-testid="food-report-effect">
        This tells the app&apos;s team. It won&apos;t change the record{offPage ? <>: to fix it for everyone, <a href={offPage} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-ink underline" data-testid="food-report-off">edit it on Open Food Facts</a> (an outside site; you need an account there, and the app picks up changes within about 30 days)</> : ""}. To log the right values now, make your own version.
      </p>
      <p className="mb-3 text-xs text-muted" data-testid="food-report-context">What&apos;s sent: {context}</p>
      {sent ? (
        <div role="status" className="space-y-2 text-sm" data-testid="food-report-sent">
          <p className="font-semibold text-up">Sent. Thank you.</p>
          <p className="text-muted">It goes to the app&apos;s review list, with the food and the values above, and nothing from your diary. Your diary and your foods aren&apos;t changed.</p>
        </div>
      ) : (
        <>
          <Field label="What's wrong?" hint="For example, what your package's label says. Don't include personal details.">
            <Textarea rows={3} maxLength={1200} value={text} onChange={(e) => setText(e.target.value)} data-testid="food-report-text" />
          </Field>
          <div className="mt-2"><ErrorText>{error}</ErrorText></div>
          <Button size="lg" className="mt-3 w-full" onClick={send} disabled={busy} data-testid="food-report-send">{busy ? "Sending…" : "Send report"}</Button>
        </>
      )}
    </Sheet>
  );
}
