"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { FULL_CROP, sniffFileKind } from "@/lib/label-image";
import { createStableReader, productCode } from "@/lib/barcode";
import { getBarcodeDetector, detectInImage } from "@/lib/client/barcode-detect";
import { hasNoNutrition, missingText, recordOrigin, staleNotice } from "@/lib/food-provenance";
import { fmtG, fmtKcal } from "@/lib/nutrition";
import { consistencyIssues, describeIssue } from "@/lib/food/consistency";
import type { FoodDto, SearchResponse } from "@/lib/server/foods/service";
import { localTestNotice, MIN_EXTERNAL_QUERY_LENGTH, searchPath } from "@/lib/food-search-view";
import { isSameRecord, packageQuery, rankCandidates, type Candidate } from "@/lib/package-match";
import Link from "next/link";
import { Button, buttonClass, Card, ErrorText, Field, Input } from "@/components/ui";
import { PHOTO_OPTION_TEXT } from "@/lib/food/correction-draft";

type Matches = { state: "searching" } | { state: "done"; query: string; items: Candidate[]; testNotice: string | null; errors: string[] };

type Phase =
  | { kind: "camera" }
  | { kind: "looking"; code: string }
  | { kind: "found"; code: string; food: FoodDto; fromWords?: string[] }
  /** V2.6.1: several different foods carry this barcode (the person's own and a provider's, say): they choose. */
  | { kind: "choose"; code: string; foods: FoodDto[] }
  | { kind: "unknown"; code: string }
  | { kind: "reading" }
  | { kind: "words"; lines: string[] }
  | { kind: "resolving"; lines: string[]; name: string }
  | { kind: "manual" };

const CAMERA_HELP: Record<string, string> = {
  NotAllowedError: "Camera access was refused. You can allow it in the browser's settings for this site, or type the barcode below.",
  NotFoundError: "No camera was found. Type the barcode below instead.",
  NotReadableError: "The camera is in use by another app. Close it, or type the barcode below.",
  OverconstrainedError: "That camera couldn't be started. Try another, or type the barcode below.",
};

/**
 * Phase 2: scan a package's barcode with the camera (or a photo, or by typing it), look it up with the app's
 * existing barcode lookup, and show what was found for the person to confirm. Frames never leave the device; only
 * the digits are sent. Nothing is logged here: a confirmed product goes to the usual amount-and-meal sheet.
 *
 * Phase 4: a photo of a package with no readable barcode is read for its words, on this app's server. Those words
 * (brand and name) are then searched once with the usual food search, Open Food Facts, USDA and the person's own foods,
 * and the closest records are offered, each with its source. Nothing is logged until the person confirms one and
 * chooses an amount. Its words never become values: a record's nutrition is the provider's, as it came. The person can
 * edit the words and search again, open the full search, scan the label, or create a food.
 */
export function BarcodeScan({ onConfirm, onCreate, onSearch, onClose, labelScanning = false, labelHref = "/nutrition/scan", photoHref }: { onConfirm: (food: FoodDto) => void; onCreate: (code: string) => void; onSearch: (query: string) => void; onClose: () => void; labelScanning?: boolean; /** The label page, with the day and meal the food is for. */ labelHref?: string; /** CR-0024: the label-photo page for a new food with this barcode, where a reader is set up. */ photoHref?: (code: string) => string }) {
  // CR-0024: after "Create my own food" for an unknown barcode, the two equal ways to enter its nutrition.
  const [newChoice, setNewChoice] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "camera" });
  const [message, setMessage] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [engine, setEngine] = useState<string | null>(null);
  // CR-0018 P6: the camera's picture is showing (until then, it's starting or waiting for the person's permission).
  const [live, setLive] = useState(false);
  // Product review: the camera stops while the page is hidden (another app, the lock screen), so the phone's camera
  // indicator goes off, and starts again when the person comes back.
  const [pageHidden, setPageHidden] = useState(false);
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  const [matches, setMatches] = useState<Matches | null>(null);
  const searchId = useRef(0);
  // CR-0014: only the latest lookup is shown. A slower answer for an earlier code (typed twice, or a scan and then a
  // typed code) must not replace the product for the code looked up last.
  const lookupId = useRef(0);
  const choosing = useRef(false);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };

  async function lookUp(code: string) {
    const id = ++lookupId.current;
    stop();
    setMessage(null);
    setPhase({ kind: "looking", code });
    try {
      const r = await api<{ food: FoodDto | null; foods?: FoodDto[]; conflict?: boolean }>("GET", `/api/foods/barcode/${code}`);
      if (id !== lookupId.current) return;
      // V2.6.1 (FOOD_RESOLVER_V2): no food is chosen for the person when several differ, or the only one is stale.
      if (r.food) setPhase({ kind: "found", code, food: r.food });
      else if (r.foods?.length) setPhase({ kind: "choose", code, foods: r.foods });
      else setPhase({ kind: "unknown", code });
    } catch (e) {
      if (id !== lookupId.current) return;
      if (e instanceof ApiError && e.status === 404) setPhase({ kind: "unknown", code });
      else { setMessage(e instanceof ApiError ? e.message : "The lookup failed. Try again."); setPhase({ kind: "manual" }); }
    }
  }

  // The camera, while scanning: the chosen one, or the back one by default.
  useEffect(() => {
    if (phase.kind !== "camera" || pageHidden) return;
    let stopped = false;
    setLive(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setMessage("This browser can't use the camera here. Type the barcode below, or choose a photo."); setPhase({ kind: "manual" }); return; }
      try {
        const detector = await getBarcodeDetector();
        setEngine(detector.native ? "this browser's barcode reader" : "the app's barcode reader");
        // NUT-SCAN-1: ask for a full-HD picture. Without a size, Safari on iPhone gives 640x480, where a barcode has to
        // fill about a quarter of the frame (held ~10 cm away) to be read, closer than a Pro iPhone's back camera can
        // focus. At 1920x1080 it's read at a tenth of the frame, 25-30 cm away, in focus. "ideal" never refuses a camera.
        stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (stopped) { stop(); return; }
        const v = video.current!;
        v.srcObject = stream.current;
        await v.play();
        if (!stopped) setLive(true);
        const read = createStableReader();
        const tick = async () => {
          if (stopped) return;
          try {
            if (v.readyState >= 2) {
              const found = (await detector.detect(v))[0];
              const code = read(found?.rawValue ?? null, found?.format);
              if (code) { await lookUp(code); return; }
            }
          } catch { /* a frame that can't be read is skipped */ }
          timer = setTimeout(tick, 200);
        };
        tick();
      } catch (e) {
        // WT-06: a camera that fails after the person has moved on (a typed code looked up, or the sheet closed)
        // mustn't pull them back, and its notice mustn't replace a message about what they just typed.
        if (stopped) return;
        const name = (e as { name?: string }).name ?? "";
        const help = CAMERA_HELP[name] ?? "The camera couldn't be started. Type the barcode below, or choose a photo.";
        setMessage((current) => current ?? help);
        setPhase({ kind: "manual" });
      }
    })();
    return () => { stopped = true; if (timer) clearTimeout(timer); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind, pageHidden]);

  useEffect(() => () => stop(), []);

  /** One search of the approved sources, for words the person can see; a later search replaces an earlier one. */
  async function findMatches(q: string, lines: string[]) {
    const id = ++searchId.current;
    if (q.trim().length < MIN_EXTERNAL_QUERY_LENGTH) { setMatches(null); return; }
    setMatches({ state: "searching" });
    try {
      const r = await api<SearchResponse>("GET", searchPath(q, "ALL"));
      if (id === searchId.current) setMatches({ state: "done", query: q.trim(), items: rankCandidates(r, lines, q), testNotice: localTestNotice(r.localTestSources ?? []), errors: r.errors.map((e) => e.message) });
    } catch (e) {
      if (id === searchId.current) setMatches({ state: "done", query: q.trim(), items: [], testNotice: null, errors: [e instanceof ApiError ? e.message : "The search failed. Try again."] });
    }
  }

  /** The record behind a candidate, cached as structured food, for the person to confirm. Nothing is logged here. */
  async function choose(c: Candidate, lines: string[]) {
    // One choice at a time: a second tap while the first loads is ignored, so the product shown is the one tapped.
    if (choosing.current) return;
    choosing.current = true;
    setMessage(null);
    setPhase({ kind: "resolving", lines, name: c.name });
    try {
      const { food } = c.foodId && c.source === "CUSTOM"
        ? await api<{ food: FoodDto }>("GET", `/api/foods/${c.foodId}`)
        : await api<{ food: FoodDto }>("POST", "/api/foods/resolve", { source: c.source, sourceId: c.sourceId });
      if (!isSameRecord(c, food)) throw new Error("mismatch");
      setPhase({ kind: "found", code: "", food, fromWords: lines });
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "That record couldn't be loaded. Choose another, or search by name.");
      setPhase({ kind: "words", lines });
    } finally {
      choosing.current = false;
    }
  }

  /** The photo as the reader takes it: a large one, or a HEIC this browser can open, becomes a smaller JPEG first. */
  async function readable(file: File): Promise<{ blob: Blob; type: string }> {
    const asIs = { blob: file, type: file.type || "image/jpeg" };
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const { prepare } = await import("./label-scanner");
      const ready = await prepare({ file, url, kind: sniffFileKind(new Uint8Array(await file.slice(0, 32).arrayBuffer())), image, width: image.naturalWidth, height: image.naturalHeight }, FULL_CROP);
      if ("error" in ready) return asIs;
      URL.revokeObjectURL(ready.url);
      return { blob: ready.blob, type: ready.blob.type };
    } catch {
      return asIs; // the server says what's wrong with it
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function fromPhoto(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    const id = ++lookupId.current; // a code typed or scanned while the photo is read replaces it
    try {
      const found = (await detectInImage(file).catch(() => [])).map((d) => productCode(d.rawValue, d.format)).find(Boolean);
      if (id !== lookupId.current) return;
      if (found) { await lookUp(found); return; }
      // No barcode: the package's words, read on this app's server, for the person to choose a search from.
      stop();
      setPhase({ kind: "reading" });
      const { blob, type } = await readable(file);
      const res = await fetch("/api/foods/photo-text", { method: "POST", headers: { "Content-Type": type }, body: blob, credentials: "same-origin" });
      const body = await res.json().catch(() => ({}));
      if (id !== lookupId.current) return;
      if (!res.ok) { setMessage(body.error ?? "The photo couldn't be read. Search by name instead."); setPhase({ kind: "manual" }); return; }
      const lines: string[] = Array.isArray(body.lines) ? body.lines : [];
      const first = packageQuery(lines);
      setQuery(first);
      setPhase({ kind: "words", lines });
      if (lines.length) await findMatches(first, lines);
    } catch {
      if (id !== lookupId.current) return;
      setMessage("That photo couldn't be read. Try another, or type the barcode.");
      setPhase({ kind: "manual" });
    }
  }

  function submitTyped(e: React.FormEvent) {
    e.preventDefault();
    const code = productCode(typed);
    if (!code) { setMessage("That isn't a valid product barcode. Check the digits under the bars (8, 12, 13 or 14 of them)."); return; }
    lookUp(code);
  }

  // Typing the code, or choosing a photo: under the camera while it runs, and on its own when the camera can't be used.
  // The photo input itself is one element that stays put (below), so a photo chosen while the camera is failing isn't lost
  // when the form moves from the camera view to the sheet; each place has a label for it.
  const photoId = useId();
  const typedEntry = (
    <form onSubmit={submitTyped} className="space-y-2">
      <Field label="Or type the barcode">
        <Input inputMode="numeric" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="e.g. 3017620425035" data-testid="barcode-typed" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" data-testid="barcode-lookup">Look up</Button>
        <label htmlFor={photoId} className="inline-flex h-8 cursor-pointer items-center rounded-lg bg-surface-2 px-3 text-sm font-medium">
          Choose a photo of the package
        </label>
        {phase.kind === "manual" && <Button variant="secondary" size="sm" onClick={() => { setMessage(null); setPhase({ kind: "camera" }); }}>Try the camera again</Button>}
      </div>
    </form>
  );

  return (
    <div className="space-y-4" data-testid="barcode-scan">
      {(phase.kind === "camera" || phase.kind === "manual") && (
        <input id={photoId} type="file" accept="image/*" className="sr-only" onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = ""; }} data-testid="barcode-photo" />
      )}
      {phase.kind === "camera" && (
        // CR-0018 P6: the camera fills the screen, as phone scanners do, inside the device's safe area (the notch and the
        // home indicator), with a box to aim at, a close control always in reach, and typing the code below it. The
        // reading is CR-0014's, unchanged: the same reader, the same stable-read check, the same lookup.
        <>
        {/* Behind the full-screen camera, in the sheet itself: what's happening, for a screen reader and if it's closed. */}
        <p className="text-sm text-muted" data-testid="barcode-camera-open">The camera is open full screen. Close it with × to come back here.</p>
        <div className="camera-fullscreen fixed inset-0 z-[60] flex flex-col bg-black" data-testid="barcode-fullscreen">
          <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover" data-testid="barcode-video" />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] h-[24vh] max-h-56 w-[84vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]" data-testid="barcode-guide" />
          <div className="relative flex items-center justify-between gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white">
            <p className="text-base font-semibold drop-shadow">Scan barcode</p>
            <button type="button" onClick={onClose} aria-label="Close the scanner" className="grid h-11 w-11 place-items-center rounded-full bg-black/60 text-2xl leading-none text-white" data-testid="barcode-close">×</button>
          </div>
          <p role="status" className="absolute inset-x-4 top-[calc(38%+min(12vh,7rem)+0.75rem)] text-center text-sm text-white drop-shadow" data-testid="barcode-camera-state">
            {live ? "Hold the barcode inside the box, steady, about 25 cm away (closer is blurry), until it's read." : "Starting the camera… If you're asked, allow camera access."}
          </p>
          <div className="relative mt-auto max-h-[45dvh] space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <p className="text-xs text-muted">It&apos;s read on this device{engine ? `, by ${engine}` : ""}; the picture isn&apos;t sent or kept.</p>
            <ErrorText>{message}</ErrorText>
            {/* CR-0032 (owner): the live scanner only scans. Typing the code or choosing a photo stays where the camera
                can't be used (the "manual" view below). */}
          </div>
        </div>
        </>
      )}

      {phase.kind === "looking" && <p role="status" data-testid="barcode-looking">Looking up {phase.code}…</p>}

      {phase.kind === "found" && (
        <Card className="space-y-2 p-4" data-testid="barcode-found">
          <p className="text-sm text-muted" data-testid="found-how">{phase.fromWords ? "Is this your product? Matched by the words on your photo: check it against the package." : `Is this your product? Barcode ${phase.code}`}</p>
          <p className="text-lg font-semibold">{phase.food.name}</p>
          {phase.food.brand && <p className="text-sm">{phase.food.brand}</p>}
          <p className="text-[11px] text-muted" data-testid="barcode-source">{recordOrigin(phase.food).badge}</p>
          <p className="num text-sm">per 100 {phase.food.basisUnit === "ML" ? "ml" : "g"}: {fmtKcal(phase.food.per100.kcal)} kcal · P {fmtG(phase.food.per100.protein)} · C {fmtG(phase.food.per100.carbs)} · F {fmtG(phase.food.per100.fat)}</p>
          {missingText(phase.food.per100) && <p className="text-[11px] text-down">{missingText(phase.food.per100)}</p>}
          {/* CR-0018: values that contradict each other are said before the person chooses it. */}
          {consistencyIssues(phase.food.per100).filter((i) => i.level === "severe").slice(0, 1).map((i) => (
            <p key={i.kind} role="note" className="rounded-lg border border-down/60 p-2.5 text-xs text-down" data-testid="barcode-inconsistent">
              {describeIssue(i, `per 100 ${phase.food.basisUnit === "ML" ? "ml" : "g"}`)} After choosing it, “Nutrition incorrect?” lets you make your own version, or report it.
            </p>
          ))}
          {staleNotice(phase.food) && <p role="note" className="rounded-lg border border-warn/60 p-2.5 text-xs" data-testid="barcode-stale">{staleNotice(phase.food)}</p>}
          {hasNoNutrition(phase.food.per100)
            ? <p className="text-sm text-down" data-testid="barcode-no-nutrition">This record has no nutrition values, so it can&apos;t be logged. You can create your own food with this barcode.</p>
            : <Button onClick={() => onConfirm(phase.food)} data-testid="barcode-confirm">Yes, choose an amount</Button>}
          <div className="flex flex-wrap gap-2">
            {phase.fromWords
              ? <Button variant="secondary" size="sm" onClick={() => setPhase({ kind: "words", lines: phase.fromWords! })} data-testid="found-back">No, show the other matches</Button>
              : <Button variant="secondary" size="sm" onClick={() => setPhase({ kind: "camera" })}>No, scan again</Button>}
            <Button variant="ghost" size="sm" onClick={() => onCreate(phase.code)}>Create my own food</Button>
          </div>
        </Card>
      )}

      {phase.kind === "choose" && (
        <Card className="space-y-2 p-4" data-testid="barcode-choose">
          <p className="font-semibold">{phase.foods.length > 1 ? `${phase.foods.length} different records carry barcode ${phase.code}.` : `Barcode ${phase.code}: this record may be out of date.`}</p>
          <p className="text-sm text-muted">Nothing is chosen for you. Pick the one that matches your package, or create your own food.</p>
          <ul className="space-y-2">
            {phase.foods.map((f) => (
              <li key={f.id}>
                {/* CR-0014: wraps, so a long name never hides the source and kcal on a phone. */}
                <button type="button" className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-left" data-testid="barcode-choice" onClick={() => setPhase({ kind: "found", code: phase.code, food: f })}>
                  <span className="block font-medium">{f.name}{f.brand ? <span className="font-normal text-muted"> · {f.brand}</span> : null}</span>
                  <span className="num block text-xs text-muted">{recordOrigin(f).badge} · per 100 {f.basisUnit === "ML" ? "ml" : "g"}: {fmtKcal(f.per100.kcal)} kcal · P {fmtG(f.per100.protein)} · C {fmtG(f.per100.carbs)} · F {fmtG(f.per100.fat)}</span>
                  {f.stale && <span className="block text-xs text-down">May be out of date</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPhase({ kind: "camera" })}>Scan again</Button>
            <Button variant="ghost" size="sm" onClick={() => onCreate(phase.code)}>Create my own food</Button>
          </div>
        </Card>
      )}

      {phase.kind === "unknown" && (
        <Card className="space-y-2 p-4" data-testid="barcode-unknown">
          <p className="font-semibold">No product with barcode {phase.code} was found.</p>
          <p className="text-sm text-muted">Nothing has been guessed. You can create your own food with this barcode, from the label, or search by name.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => (photoHref ? setNewChoice(true) : onCreate(phase.code))} aria-expanded={photoHref ? newChoice : undefined} data-testid="barcode-create">Create my own food</Button>
            <Button variant="secondary" size="sm" onClick={() => setPhase({ kind: "camera" })}>Scan again</Button>
          </div>
          {/* CR-0024 (owner F-1): two options of equal standing; the barcode and the meal go with either. */}
          {photoHref && newChoice && (
            <div className="space-y-1.5 border-t border-line pt-3" data-testid="barcode-create-choice">
              <p className="text-sm font-medium">Enter its nutrition from the label:</p>
              <Link href={photoHref(phase.code)} className={buttonClass("primary", "md", "w-full")} data-testid="barcode-create-photo">Photograph nutrition label</Link>
              <p className="text-xs text-muted">{PHOTO_OPTION_TEXT}</p>
              <Button className="w-full" onClick={() => onCreate(phase.code)} data-testid="barcode-create-manual">Enter manually</Button>
            </div>
          )}
        </Card>
      )}

      {phase.kind === "reading" && <p role="status" data-testid="package-reading">Reading the words on the package…</p>}
      {phase.kind === "resolving" && <p role="status" data-testid="package-resolving">Loading {phase.name}…</p>}

      {phase.kind === "words" && (
        <Card className="space-y-3 p-4" data-testid="package-words">
          {phase.lines.length === 0 ? (
            <p className="text-sm">No barcode and no clear words could be read from that photo. Search by name{labelScanning ? ", scan the nutrition label," : ""} or create your own food.</p>
          ) : (
            <>
              <p className="text-sm text-muted">No barcode was found. These words were read from the package. They were searched for below; tap others to change the search.</p>
              <div className="flex flex-wrap gap-1.5">
                {phase.lines.map((l) => (
                  <button key={l} type="button" className="rounded-full bg-surface-2 px-3 py-1 text-sm" data-testid="package-word"
                    onClick={() => setQuery((q) => (q.toLowerCase().includes(l.toLowerCase()) ? q : `${q} ${l}`.trim()).slice(0, 60))}>{l}</button>
                ))}
              </div>
            </>
          )}
          <Field label="Search for">
            <Input value={query} maxLength={60} onChange={(e) => setQuery(e.target.value)} data-testid="package-query" />
          </Field>
          {matches?.state === "searching" && <p role="status" className="text-sm" data-testid="package-searching">Searching for matching products…</p>}
          {matches?.state === "done" && (
            <div className="space-y-1.5" data-testid="package-matches">
              {matches.testNotice && <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs" data-testid="package-test-notice">{matches.testNotice}</p>}
              {matches.errors.map((e) => <p key={e} className="text-xs text-down">{e}</p>)}
              {matches.items.length === 0
                ? <p className="text-sm" data-testid="package-no-match">No product matched “{matches.query}”. Change the words{labelScanning ? ", scan the nutrition label," : ""} or create your own food.</p>
                : <p className="text-sm font-medium">Possible matches for “{matches.query}”. Choose yours to check it:</p>}
              <ul className="space-y-1.5">
                {matches.items.map((c) => (
                  <li key={c.key}>
                    <button type="button" disabled={!c.hasNutrition} onClick={() => choose(c, phase.lines)} data-testid="package-candidate" data-source={c.source}
                      className="w-full rounded-xl border border-line px-3 py-2 text-left disabled:opacity-60">
                      <span className="block font-medium">{c.name}</span>
                      {c.brand && <span className="block text-xs">{c.brand}</span>}
                      <span className="block text-[11px] text-muted">{recordOrigin(c).badge}{c.hasNutrition ? "" : " · no nutrition data, so it can't be logged"}</span>
                      {c.hasNutrition && <span className="num block text-xs text-muted">per 100 {c.basisUnit === "ML" ? "ml" : "g"}: {fmtKcal(c.per100.kcal)} kcal · P {fmtG(c.per100.protein)} · C {fmtG(c.per100.carbs)} · F {fmtG(c.per100.fat)}</span>}
                      {c.hasNutrition && missingText(c.per100) && <span className="block text-[11px] text-down" data-testid="package-candidate-missing">{missingText(c.per100)}</span>}
                      <span className="block text-[11px] text-muted" data-testid="package-candidate-why">{c.partial ? "Partial match: check it against the package. " : ""}Shares: {c.matched.join(", ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={query.trim().length < MIN_EXTERNAL_QUERY_LENGTH || matches?.state === "searching"} onClick={() => findMatches(query, phase.lines)} data-testid="package-search">Search</Button>
            <Button variant="secondary" size="sm" disabled={query.trim().length < 2} onClick={() => onSearch(query.trim())} data-testid="package-full-search">Open in food search</Button>
            {labelScanning && <a className="inline-flex h-8 items-center rounded-lg bg-surface-2 px-3 text-sm font-medium" href={labelHref} data-testid="package-label-scan">Scan the nutrition label</a>}
            <Button variant="ghost" size="sm" onClick={() => onCreate("")} data-testid="package-create">Create my own food</Button>
          </div>
          <p className="text-xs text-muted">The photo was read and released; it isn&apos;t kept. Results come from USDA and Open Food Facts, each with its source.</p>
        </Card>
      )}

      {phase.kind !== "camera" && <ErrorText>{message}</ErrorText>}

      {phase.kind === "manual" && typedEntry}
      {/* WT-08: the sheet's own Close (in its header) closes the scanner; unmounting stops the camera. */}
    </div>
  );
}
