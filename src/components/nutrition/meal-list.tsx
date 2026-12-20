"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, parseNum, SAVE_TIMEOUT_MS } from "@/lib/client/api";
import { missingText, recordOrigin, SOURCE_NOT_AVAILABLE } from "@/lib/food-provenance";
import { entryAmountText, FLOZ_SERVING_ID, fmtG, fmtKcal, isFlozServing, isOzServing, isUnitServingId, MEAL_LABELS, OZ_SERVING_ID, type MealType, type NutrientTotals } from "@/lib/nutrition";
import { Button, Card, cx, ErrorText } from "@/components/ui";
import { PlusIcon } from "@/components/icons";
import { Sheet } from "./sheet";
import { PortionEditor, type ServingChoice } from "./portion-editor";
import type { EntryDto } from "@/lib/server/nutrition/entries";
import type { FoodDto } from "@/lib/server/foods/service";

export interface MealGroup {
  mealType: MealType;
  entries: EntryDto[];
  totals: NutrientTotals;
}

export function MealList({ meals, date, today }: { meals: MealGroup[]; date: string; today: string }) {
  const [editing, setEditing] = useState<EntryDto | null>(null);
  const [deleting, setDeleting] = useState<EntryDto | null>(null);
  // One row open at a time: opening another closes the last, and scrolling the page closes it (product review).
  const [openRow, setOpenRow] = useState<string | null>(null);
  useEffect(() => {
    if (openRow === null) return;
    // Only a real scroll of the page closes it: iOS can send scroll events that don't move it (the toolbar settling).
    const from = window.scrollY;
    const close = () => { if (Math.abs(window.scrollY - from) > 10) setOpenRow(null); };
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [openRow]);
  return (
    <div className="space-y-3">
      {meals.map((m) => {
        // A total that's missing some foods' values is marked, as in the day's summary, which explains the mark.
        const mark = (k: "kcal" | "protein" | "carbs" | "fat") => (m.totals.incomplete.includes(k) ? "*" : "");
        return (
        <Card key={m.mealType} className="overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
            <div>
              <h3 className="font-bold">{MEAL_LABELS[m.mealType]}</h3>
              <p className="num text-xs text-muted" data-testid={`meal-total-${m.mealType}`}>
                {m.entries.length ? <>{fmtKcal(m.totals.kcal)}{mark("kcal")} kcal · P {fmtG(m.totals.protein)}{mark("protein")} · C {fmtG(m.totals.carbs)}{mark("carbs")} · F {fmtG(m.totals.fat)}{mark("fat")}</> : "Nothing logged"}
              </p>
            </div>
            {/* Today isn't put in the address: left open past midnight, Add food would stay on a day nobody chose. */}
            <Link href={`/nutrition/add?${new URLSearchParams({ ...(date === today ? {} : { date }), meal: m.mealType })}`} aria-label={`Add food to ${MEAL_LABELS[m.mealType]}`}
              className="grid h-9 w-9 place-items-center rounded-full bg-accent text-accent-fg">
              <PlusIcon width={18} height={18} />
            </Link>
          </div>
          {m.entries.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {m.entries.map((e) => (
                <SwipeRow key={e.id} name={e.foodName} open={openRow === e.id} onOpenChange={(o) => setOpenRow(o ? e.id : null)}
                  onTap={() => setEditing(e)} onEdit={() => { setOpenRow(null); setEditing(e); }} onDelete={() => { setOpenRow(null); setDeleting(e); }}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{e.foodName}{e.brand && <span className="text-muted"> · {e.brand}</span>}</span>
                    {missingText(e.nutrients) && <span className="block text-[11px] text-down" data-testid="entry-missing">{missingText(e.nutrients)}</span>}
                    {/* CR-0018 P2: how many servings, of what size, the total, and one serving's calories, each distinct. */}
                    <span className="num block truncate text-xs text-muted" data-testid="entry-amount">{entryAmountText(e)}</span>
                    <span className="num block truncate text-xs text-muted">P {fmtG(e.nutrients.protein)} · C {fmtG(e.nutrients.carbs)} · F {fmtG(e.nutrients.fat)}</span>
                  </span>
                  <span className="num shrink-0 text-sm font-semibold" data-testid="entry-kcal">{fmtKcal(e.nutrients.kcal)}<span className="text-xs font-normal text-muted"> kcal</span></span>
                </SwipeRow>
              ))}
            </ul>
          )}
        </Card>
        );
      })}
      {editing && <EntryEditor entry={editing} onClose={() => setEditing(null)} onDelete={(e) => { setEditing(null); setDeleting(e); }} />}
      {deleting && <DeleteEntry entry={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

/** How far a row slides to show its two actions, in px. */
const ACTIONS_WIDTH = 152;

/**
 * CR-0018 P3: a diary row that slides left to show Edit and Delete. Tapping it still opens the entry. A swipe only
 * reveals the actions; Delete always asks first. A vertical scroll never becomes a swipe: the row lets the browser
 * pan vertically (touch-action: pan-y), and a drag is taken as horizontal only once it has moved mostly sideways.
 * While the row is closed its actions are hidden (not focusable, not announced, not clickable), so nothing hidden can be
 * pressed by accident. Without swiping, the same actions are one tap (or Enter) away: the row opens the entry, which
 * edits it and has Delete, with the same confirmation.
 */
function SwipeRow({ name, open, onOpenChange, onTap, onEdit, onDelete, children }: {
  name: string; open: boolean; onOpenChange: (open: boolean) => void; onTap: () => void; onEdit: () => void; onDelete: () => void; children: React.ReactNode;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; axis: "x" | "y" | null; from: number; at: number | null } | null>(null);
  const swiped = useRef(false);
  const offset = drag ?? (open ? -ACTIONS_WIDTH : 0);

  const end = (e: React.PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== e.pointerId || g.axis !== "x") { setDrag(null); return; }
    // The finger's last position, kept with the gesture: a quick flick can end before the screen has redrawn, so the
    // drawn position (state) can still be the start (CR-0018, found with WebKit's fast events: the row stayed shut).
    const at = g.at ?? g.from;
    // Opened past half its width (or a clear flick left from closed), it stays open; otherwise it closes.
    onOpenChange(at < -ACTIONS_WIDTH / 2);
    setDrag(null);
  };
  return (
    <li className="relative overflow-hidden" data-testid="entry-row" data-open={open}>
      {/* Hidden (visibility), not just covered, while the row is closed: not focusable, not announced, not clickable. */}
      <div className={cx("absolute inset-y-0 right-0 flex", !open && drag === null && "invisible")} style={{ width: ACTIONS_WIDTH }} data-testid="entry-actions">
        <button type="button" className="flex-1 bg-surface-2 text-sm font-medium text-accent-ink" onClick={onEdit} aria-label={`Edit ${name}`} data-testid="entry-swipe-edit">Edit</button>
        <button type="button" className="flex-1 bg-down text-sm font-medium text-white" onClick={onDelete} aria-label={`Delete ${name}`} data-testid="entry-swipe-delete">Delete</button>
      </div>
      <button type="button"
        className={cx("relative flex w-full items-center justify-between gap-3 bg-surface px-4 py-2.5 text-left hover:bg-surface-2", drag === null && "transition-transform duration-150")}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, from: open ? -ACTIONS_WIDTH : 0, at: null };
          swiped.current = false;
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId) return;
          const dx = e.clientX - g.x, dy = e.clientY - g.y;
          if (g.axis === null) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
            g.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? "x" : "y";
            // Any drag, sideways or a scroll, isn't a tap: the click that may follow it opens nothing.
            swiped.current = true;
            if (g.axis === "x") e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (g.axis !== "x") return;
          g.at = Math.min(0, Math.max(-ACTIONS_WIDTH - 24, g.from + dx));
          setDrag(g.at);
        }}
        onPointerUp={end}
        onPointerCancel={() => { gesture.current = null; setDrag(null); }}
        onClick={() => {
          // The click that ends a swipe isn't a tap; a tap on an open row closes it first.
          if (swiped.current) { swiped.current = false; return; }
          if (open) { onOpenChange(false); return; }
          onTap();
        }}
        onKeyDown={(e) => { if (e.key === "Escape" && open) onOpenChange(false); }}
        data-testid="entry-open">
        {children}
      </button>
    </li>
  );
}

/** CR-0018 P3: deleting from the diary row asks first, and says exactly what will go. */
function DeleteEntry({ entry, onClose }: { entry: EntryDto; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  async function remove() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      // Already gone means an earlier attempt worked and its answer was lost.
      await api("DELETE", `/api/nutrition/entries/${entry.id}`, undefined, { timeoutMs: SAVE_TIMEOUT_MS }).catch((e) => { if (!(e instanceof ApiError && e.status === 404)) throw e; });
      onClose();
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet open title="Delete this entry?" locked={busy} onClose={onClose}>
      <p className="text-sm" data-testid="entry-delete-what">
        <strong>{entry.foodName}</strong>{entry.brand ? ` · ${entry.brand}` : ""}, {entryAmountText(entry)}, {fmtKcal(entry.nutrients.kcal)} kcal, from {MEAL_LABELS[entry.mealType]}.
      </p>
      <p className="mt-1 text-xs text-muted">It&apos;s removed from this day&apos;s diary. The food itself stays in your foods.</p>
      <div className="mt-3"><ErrorText>{error}</ErrorText></div>
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy} data-testid="entry-delete-cancel">Cancel</Button>
        <Button variant="danger" className="flex-1" onClick={remove} disabled={busy} data-testid="entry-delete-confirm">{busy ? "Deleting…" : "Delete"}</Button>
      </div>
    </Sheet>
  );
}

/** The serving choices for an entry: the food's current servings, plus the entry's own serving if the food no longer has it. */
function servingChoices(base: EntryDto, food: FoodDto | null): { list: ServingChoice[]; selected: string | null } {
  const isRaw = base.servingAmount === 1 && (base.servingLabel === "g" || base.servingLabel === "ml");
  const isOz = isOzServing(base.servingLabel, base.servingAmount) || isFlozServing(base.servingLabel, base.servingAmount);
  const current: ServingChoice = { id: isRaw ? null : isOz ? (base.basisUnit === "ML" ? FLOZ_SERVING_ID : OZ_SERVING_ID) : "__current", label: base.servingLabel, amount: base.servingAmount };
  if (!food) return { list: isRaw ? [] : [current], selected: current.id };
  // A food refreshed into the other unit (g to ml) has no serving that fits what was logged.
  const servings = food.basisUnit === base.basisUnit ? food.servings : [];
  const match = servings.find((s) => s.label === base.servingLabel && s.amount === base.servingAmount);
  const list: ServingChoice[] = servings.map((s) => ({ id: s.id, label: s.label, amount: s.amount }));
  if (!match && !isRaw && !isOz) {
    // CR-0014: a refresh changed this serving's amount. Both are offered, and they must not look the same.
    const u = base.basisUnit === "ML" ? "ml" : "g";
    list.push(servings.some((s) => s.label === base.servingLabel) ? { ...current, label: `${base.servingLabel} (as logged: ${fmtG(base.servingAmount)} ${u})` } : current);
  }
  return { list, selected: match ? match.id : current.id };
}

function EntryEditor({ entry, onClose, onDelete }: { entry: EntryDto; onClose: () => void; onDelete: (entry: EntryDto) => void }) {
  const router = useRouter();
  // The entry as last read from the server. A refusal because it changed elsewhere swaps in its current values here
  // (CR-0014: the dialog kept its old version, so every later save was refused too).
  const [base, setBase] = useState(entry);
  const [food, setFood] = useState<FoodDto | null>(null);
  const [servings, setServings] = useState<ServingChoice[]>(() => servingChoices(entry, null).list);
  const [servingId, setServingId] = useState<string | null>(() => servingChoices(entry, null).selected);
  // The serving shown when the entry was opened (or reloaded): it's sent only if the person changes it.
  const shownServing = useRef<string | null>(servingChoices(entry, null).selected);
  const [quantity, setQuantity] = useState(String(entry.quantity));
  const [mealType, setMealType] = useState(entry.mealType);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  function showChoices(b: EntryDto, f: FoodDto | null) {
    const { list, selected } = servingChoices(b, f);
    setServings(list);
    setServingId(selected);
    shownServing.current = selected;
  }

  /** The food's servings arriving. A unit chosen while they loaded stays, as the amount was already turned into it. */
  function addChoices(b: EntryDto, f: FoodDto | null) {
    const { list, selected } = servingChoices(b, f);
    const before = shownServing.current;
    setServings(list);
    setServingId((now) => (now === before ? selected : now));
    shownServing.current = selected;
  }

  // The food's other servings, when the cached food still exists.
  async function loadFood(b: EntryDto): Promise<FoodDto | null> {
    if (!b.foodId) return null;
    try {
      return (await api<{ food: FoodDto }>("GET", `/api/foods/${b.foodId}`)).food;
    } catch {
      return null;
    }
  }
  useEffect(() => {
    let alive = true;
    loadFood(entry).then((f) => { if (alive) { setFood(f); addChoices(entry, f); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  async function save() {
    const q = parseNum(quantity);
    if (!(q > 0)) return setError("Quantity must be greater than 0.");
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    // Only a serving the person changed is sent; a food serving goes with the revision of the list it was chosen from.
    const servingChanged = servingId !== shownServing.current && servingId !== "__current";
    const foodServing = servingChanged && servingId !== null && !isUnitServingId(servingId);
    try {
      await api("PATCH", `/api/nutrition/entries/${base.id}`, {
        quantity: q,
        mealType,
        ...(servingChanged ? { servingId } : {}),
        ...(foodServing && food ? { expectedRevision: food.revision } : {}),
        // V2.6.1: bound to the version shown, so an older tab can't overwrite a newer edit.
        ...(base.version ? { expectedVersion: base.version } : {}),
      }, { timeoutMs: SAVE_TIMEOUT_MS });
      onClose();
      router.refresh();
    } catch (e) {
      const details = e instanceof ApiError ? (e.details as { reason?: string; entry?: EntryDto; food?: FoodDto } | undefined) : undefined;
      const u = base.basisUnit === "ML" ? "ml" : "g";
      if (e instanceof ApiError && e.status === 409 && details?.reason === "stale_edit" && details.entry) {
        // Changed in another tab or device: shown as it is now. Nothing was saved; the next save is bound to it.
        const now = details.entry;
        setBase(now);
        setQuantity(String(now.quantity));
        setMealType(now.mealType);
        showChoices(now, food);
        // Written as the diary writes it: "120 g", "2 oz = 56.7 g", or "1.5 × 1 cup (240 g) = 360 g · 180 kcal each".
        const amount = entryAmountText(now);
        setNotice([e.message, `Now: ${amount}, ${MEAL_LABELS[now.mealType]}.`]);
        router.refresh();
      } else if (e instanceof ApiError && e.status === 409 && (details?.reason === "food_changed" || details?.reason === "serving_removed")) {
        // The food's servings changed since this dialog opened: the current list, to choose from again. Nothing was saved.
        const f = details.food ?? await loadFood(base);
        const was = servings.find((s) => s.id === servingId);
        const now = f?.servings.find((s) => s.id === servingId);
        setFood(f);
        // Back to the entry as saved (its own serving and amount), so nothing half-changed is left to save by accident.
        showChoices(base, f);
        setQuantity(String(base.quantity));
        setNotice(["This food's servings were updated since you opened this entry. Nothing was saved.",
          !now ? `The serving you chose${was ? ` (${was.label})` : ""} is no longer offered. The entry keeps its logged serving until you choose another.`
            : was && was.amount !== now.amount ? `${now.label}: was ${fmtG(was.amount)} ${u}, now ${fmtG(now.amount)} ${u}.` : "Check the serving, then save again."]);
      } else {
        setError((e as Error).message);
      }
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet open title={base.foodName} locked={busy} onClose={onClose}>
      <p className="-mt-2 mb-3 text-xs text-muted" data-testid="entry-provenance" data-source={base.foodSource ?? "none"}>
        {base.foodSource ? `${recordOrigin({ source: base.foodSource }).badge}. ${recordOrigin({ source: base.foodSource }).detail}` : SOURCE_NOT_AVAILABLE}
      </p>
      {notice && (
        <div role="status" className="mb-3 rounded-lg border border-warn/60 p-3 text-sm" data-testid="entry-reloaded">
          <p className="font-medium">{notice[0]}</p>
          {notice.slice(1).map((n) => <p key={n} className="mt-1 text-xs">{n}</p>)}
        </div>
      )}
      <fieldset disabled={busy} className="min-w-0">
        <PortionEditor
          per100={base.per100}
          basisUnit={base.basisUnit}
          servings={servings}
          servingId={servingId}
          quantity={quantity}
          mealType={mealType}
          onChange={(p) => {
            if (p.servingId !== undefined) setServingId(p.servingId);
            if (p.quantity !== undefined) setQuantity(p.quantity);
            if (p.mealType) setMealType(p.mealType);
          }}
        />
      </fieldset>
      <div className="mt-4"><ErrorText>{error}</ErrorText></div>
      <div className="mt-3 flex gap-2">
        {/* The same confirmation as the row's Delete: it says exactly what will go (the browser's confirm() didn't, and some in-app browsers block it). */}
        <Button variant="danger" onClick={() => onDelete(base)} disabled={busy}>Delete</Button>
        <Button className="flex-1" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
      </div>
    </Sheet>
  );
}
