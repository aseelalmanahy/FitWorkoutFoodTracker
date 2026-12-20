"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { IMAGE_LIMITS } from "@/lib/image-limits";
import { productCode } from "@/lib/barcode";
import { getBarcodeDetector } from "@/lib/client/barcode-detect";
import { barcodeDraftKey, clearDraft, PHOTO_OPTION_TEXT, recordKey } from "@/lib/food/correction-draft";
import { judgeIdentity, type IdentityResult } from "@/lib/label-review";
import type { MealType } from "@/lib/nutrition";
import type { FoodDto } from "@/lib/server/foods/service";
import { describePreparation, FULL_CROP, isFullCrop, JPEG_QUALITY_STEPS, planPreparation, sniffFileKind, type CropShare, type FileKind } from "@/lib/label-image";
import type { LabelExtraction } from "@/lib/label-extraction";
import { LABEL_COPY, type ImageProcessing, type LabelSource } from "@/lib/processing";
import { browserPdfOptions, loadPdfLibrary } from "@/lib/client/pdf-browser";
import { checkPdfBlob, openPdf, type PdfSession } from "@/lib/pdf/document";
import type { LabelSection } from "@/lib/pdf/label-text";
import { PDF_MESSAGES, PdfError } from "@/lib/pdf/limits";
import { Button, buttonClass, Card, ErrorText } from "@/components/ui";
import { LabelReview } from "./label-review";
import { PdfPagePicker, type PdfPagePreview } from "./pdf-page-picker";

export const HEIC_HELP = "This browser can't open HEIC photos. Export the photo as JPEG, or set your iPhone camera to Most Compatible, then try again.";
export const OPEN_FAILED = "This file couldn't be opened as an image. Use a JPEG, PNG or WebP photo.";
const TOO_SMALL = `The selected area is too small to read. It needs at least ${IMAGE_LIMITS.minDimension} pixels on each side.`;
const TOO_LARGE = "This image can't be made small enough without losing quality. Crop closer to the label and try again.";
const TEXT_NOTICE = "Unverified. These values were read from the PDF's text, and may be wrong or in the wrong column. Check every value against the page before using it.";
const PDF_FAILED = "This PDF couldn't be read.";
export const PREPARE_FAILED = "This photo is too large for this device to prepare. Crop closer to the label, or use a smaller photo.";

export interface Opened { file: File; url: string; kind: FileKind; image: HTMLImageElement; width: number; height: number }
export interface Prepared { blob: Blob; url: string; width: number; height: number; description: string; suggestCrop: boolean; changed: boolean }
interface ScanResult { notice: string; extraction: LabelExtraction; source: LabelSource }

const canvasBlob = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** Draws only the selected pixels, at their final size. A canvas the size of a large photo can fail on phones. */
export async function prepare(opened: Opened, crop: CropShare): Promise<Prepared | { error: string }> {
  const plan = planPreparation({ kind: opened.kind, fileBytes: opened.file.size, imageWidth: opened.width, imageHeight: opened.height, crop });
  if (plan.action === "reject") return { error: TOO_SMALL };
  const description = describePreparation(plan, opened.width, opened.height);
  if (plan.action === "original") return { blob: opened.file.slice(0, opened.file.size, plan.mediaType), url: URL.createObjectURL(opened.file), width: plan.width, height: plan.height, description, suggestCrop: false, changed: false };

  const canvas = document.createElement("canvas");
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = canvas.getContext("2d");
  if (!context) return { error: PREPARE_FAILED };
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, plan.width, plan.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  // Browsers apply EXIF rotation when drawing an image element, but disagree on what a source
  // rectangle means on a rotated one. So the whole upright image is positioned instead, and the
  // canvas clips it to the crop, which needs no canvas larger than the result.
  const scale = plan.width / plan.source.width;
  context.drawImage(opened.image, -plan.source.x * scale, -plan.source.y * scale, opened.width * scale, opened.height * scale);
  // A canvas over a browser's limits can fail silently, leaving nothing but the white background.
  const sample = context.getImageData(Math.floor(plan.width / 2), Math.floor(plan.height / 2), 1, 1).data;
  if (sample[3] === 0) return { error: PREPARE_FAILED };

  for (const quality of JPEG_QUALITY_STEPS) {
    const blob = await canvasBlob(canvas, quality);
    if (!blob) return { error: PREPARE_FAILED };
    if (blob.size <= IMAGE_LIMITS.maxBytes) {
      return { blob, url: URL.createObjectURL(blob), width: plan.width, height: plan.height, description, suggestCrop: plan.suggestCrop, changed: true };
    }
  }
  return { error: TOO_LARGE };
}

function Cropper({ opened, crop, onChange }: { opened: Opened; crop: CropShare; onChange: (crop: CropShare) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const share = (e: ReactPointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  return (
    <div
      ref={area}
      data-testid="crop-area"
      className="relative touch-none select-none overflow-hidden rounded-lg"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = share(e); }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const p = share(e);
        const next = { x: Math.min(start.current.x, p.x), y: Math.min(start.current.y, p.y), width: Math.abs(p.x - start.current.x), height: Math.abs(p.y - start.current.y) };
        if (next.width > 0.01 && next.height > 0.01) onChange(next);
      }}
      onPointerUp={() => { start.current = null; }}
      onPointerCancel={() => { start.current = null; }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the user's own file */}
      <img src={opened.url} alt="Your photo" draggable={false} className="block w-full" />
      {!isFullCrop(crop) && (
        <div
          data-testid="crop-box"
          className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
          style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` }}
        />
      )}
    </div>
  );
}

type Stage = "pick" | "pdf" | "crop" | "review" | "scanning" | "result";
const canvasPng = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));

/**
 * CR-0023 (F4): a provider's record being corrected from its label. The record is loaded and checked on the server
 * (scan/page.tsx), as are the day, the meal and the number of servings the corrected food is headed for.
 */
export interface ScanCorrection {
  record: FoodDto;
  date: string;
  meal: MealType;
  qty: string | null;
  /** Back to the meal the food was being added to. */
  addHref: string;
  /** The manual form for the same record, which opens with this correction's draft. */
  manualHref: string;
}

/** CR-0024: a new food for a barcode no provider knows, made from its label. Checked on the server (scan/page.tsx). */
export interface ScanNewFood {
  barcode: string;
  date: string;
  meal: MealType;
  /** Back to the meal the food was being added to. */
  addHref: string;
  /** The manual form for the same new food, which opens with this barcode's draft. */
  manualHref: string;
}

const PDF_NOT_FOR_CORRECTION = "Choose a photo of the label (JPEG, PNG or WebP). A PDF can't be used to correct a product.";

/**
 * CR-0023 (F-c9): the product barcodes in the ORIGINAL photo (not the crop), found on this device by the reader the
 * barcode scanner already uses. Nothing about the photo leaves the page: only the digits come back. A whole-package photo
 * is tried reduced first (a very large canvas can fail on a phone), then at up to its own size, as bars are thin.
 */
async function barcodesIn(image: HTMLImageElement, width: number, height: number): Promise<string[]> {
  const detector = await getBarcodeDetector();
  const found = new Set<string>();
  for (const longest of [2000, 4000]) {
    const scale = Math.min(1, longest / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    try {
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const d of await detector.detect(canvas)) {
        const code = productCode(d.rawValue, d.format);
        if (code) found.add(code);
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (found.size > 0 || scale === 1) break;
  }
  return [...found];
}

/**
 * `processing`: where this server reads a scan (RC-07), or null when scanning isn't set up.
 * `correction` (CR-0023): the provider's record this label corrects. Without it, this is the plain scan it always was.
 */
export function LabelScanner({ processing, correction = null, newFood = null, destination = null }: { processing: ImageProcessing | null; /** A plain scan opened from Add food: the day and meal the food is for. */ destination?: { date: string; meal: MealType } | null; correction?: ScanCorrection | null; newFood?: ScanNewFood | null }) {
  const copy = processing ? LABEL_COPY[processing] : null;
  // CR-0023 (F-c9): the record's barcode, and whether the original photo shows it.
  const recordCode = correction ? correction.record.barcode ?? (correction.record.source === "OPEN_FOOD_FACTS" && /^\d{6,14}$/.test(correction.record.sourceId) ? correction.record.sourceId : null) : null;
  const [identity, setIdentity] = useState<IdentityResult>({ state: "checking", codes: [] });
  const identityRun = useRef(0);
  // NUT-AUD-O6: each file chosen gets a number; a slower, earlier one that finishes opening later is dropped, so it
  // can't replace the file chosen after it.
  const pickRun = useRef(0);
  // CR-0023 (F4): a label that wasn't read, in a correction: the way on is another photo, or the manual form. "photo":
  // this photo couldn't be read. "service": the reader couldn't be reached, or its daily limit is used up, which a
  // sharper photo wouldn't change, and the card doesn't pretend it would.
  const [unreadable, setUnreadable] = useState<"photo" | "service" | null>(null);
  const [stage, setStage] = useState<Stage>("pick");
  const [opened, setOpened] = useState<Opened | null>(null);
  const [crop, setCrop] = useState<CropShare>(FULL_CROP);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const scanning = useRef(false);
  const urls = useRef(new Set<string>());
  const fileInput = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<{ session: PdfSession; fileName: string } | null>(null);
  const [pdfPage, setPdfPage] = useState<number | null>(null);
  const [pdfPreview, setPdfPreview] = useState<(PdfPagePreview & { file: File; image: HTMLImageElement; width: number; height: number }) | null>(null);
  const pdfSession = useRef<PdfSession | null>(null);
  const leftPage = useRef(false);
  const [fromText, setFromText] = useState(false);

  const track = useCallback((url: string) => { urls.current.add(url); return url; }, []);
  useEffect(() => {
    const all = urls.current;
    leftPage.current = false;
    return () => {
      leftPage.current = true;
      for (const url of all) URL.revokeObjectURL(url);
      void pdfSession.current?.destroy(); // terminates its worker
    };
  }, []);

  const reset = () => {
    pickRun.current++;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current.clear();
    setOpened(null);
    setPrepared(null);
    setResult(null);
    setCrop(FULL_CROP);
    setStage("pick");
    void pdfSession.current?.destroy();
    pdfSession.current = null;
    setPdf(null);
    setPdfPage(null);
    setPdfPreview(null);
    setFromText(false);
    identityRun.current++; // an answer still on its way for the earlier photo is dropped
    setIdentity({ state: "checking", codes: [] });
    setUnreadable(null);
  };

  /** CR-0023 (F-c9): looks for the record's barcode in the photo as it was chosen. It changes nothing else, whatever it finds. */
  const checkIdentity = async (image: HTMLImageElement, width: number, height: number) => {
    const run = ++identityRun.current;
    if (!recordCode) { setIdentity(judgeIdentity(null, [])); return; }
    setIdentity({ state: "checking", codes: [] });
    try {
      const found = await barcodesIn(image, width, height);
      if (run === identityRun.current) setIdentity(judgeIdentity(recordCode, found));
    } catch {
      if (run === identityRun.current) setIdentity({ state: "failed", codes: [] });
    }
  };

  const openPdfFile = async (file: File, latest: () => boolean) => {
    setWorking(true);
    try {
      const rejection = await checkPdfBlob(file);
      if (!latest()) return;
      if (rejection) {
        setError(PDF_MESSAGES[rejection]);
        return;
      }
      const pdfjs = await loadPdfLibrary();
      const session = await openPdf(pdfjs, new Uint8Array(await file.arrayBuffer()), browserPdfOptions());
      if (leftPage.current || !latest()) {
        void session.destroy();
        return;
      }
      pdfSession.current = session;
      setPdf({ session, fileName: file.name });
      setStage("pdf");
    } catch (err) {
      if (latest()) setError(err instanceof PdfError ? err.message : PDF_FAILED);
    } finally {
      if (latest()) setWorking(false);
    }
  };

  /** Draws only the chosen page, then frees its canvas once it's an image. */
  const selectPdfPage = async (number: number) => {
    if (!pdf) return;
    setError(null);
    setPdfPage(number);
    setPdfPreview(null);
    setWorking(true);
    let canvas: HTMLCanvasElement | null = null;
    try {
      canvas = await pdf.session.renderPage(number, (width, height) => {
        const c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        return c;
      });
      const blob = await canvasPng(canvas);
      if (!blob) throw new PdfError("page_too_large");
      const file = new File([blob], `page-${number}.png`, { type: "image/png" });
      const url = track(URL.createObjectURL(file));
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new PdfError("malformed"));
        image.src = url;
      });
      setPdfPreview({ number, url, file, image, width: image.naturalWidth, height: image.naturalHeight });
    } catch (err) {
      setPdfPage(null);
      setError(err instanceof PdfError ? err.message : PDF_FAILED);
      // A timeout terminated the worker, so this document can't be used again.
      if (err instanceof PdfError && err.code === "timeout") {
        pdfSession.current = null;
        setPdf(null);
        setStage("pick");
      }
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      setWorking(false);
    }
  };

  const openedFromPreview = () => (pdfPreview ? { file: pdfPreview.file, url: pdfPreview.url, kind: "png" as const, image: pdfPreview.image, width: pdfPreview.width, height: pdfPreview.height } : null);

  /** From here a PDF page is an image like any other photo, with the same crop, checks and upload. */
  const usePdfPageImage = () => {
    const page = openedFromPreview();
    if (!page) return;
    setError(null);
    setFromText(false);
    setOpened(page);
    setCrop(FULL_CROP);
    setStage("crop");
  };

  const usePdfSection = async (section: LabelSection) => {
    const page = openedFromPreview();
    if (!page || !section.result.reliable) return;
    setError(null);
    setWorking(true);
    try {
      const next = await prepare(page, FULL_CROP);
      if ("error" in next) {
        setError(next.error);
        return;
      }
      track(next.url);
      setOpened(page);
      setCrop(FULL_CROP);
      setPrepared(next);
      setFromText(true);
      setResult({ notice: TEXT_NOTICE, extraction: section.result.extraction, source: "pdf-text" });
      setStage("result");
    } catch {
      setError(PREPARE_FAILED);
    } finally {
      setWorking(false);
    }
  };

  const backToPages = () => {
    setError(null);
    setResult(null);
    setPrepared(null);
    setOpened(null);
    setFromText(false);
    setStage("pdf");
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const run = pickRun.current;
    const latest = () => run === pickRun.current;
    setError(null);
    setWorking(false); // a file still opening when this one was chosen no longer counts
    const kind = sniffFileKind(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
    if (!latest()) return;
    if (kind === "pdf") {
      // CR-0023 (critique B2): a correction is made from a photo of the package only.
      if (correction) { setError(PDF_NOT_FOR_CORRECTION); return; }
      void openPdfFile(file, latest);
      return;
    }
    if (kind === "unknown") {
      setError(OPEN_FAILED);
      return;
    }
    const url = track(URL.createObjectURL(file));
    const image = new Image();
    image.onload = () => {
      if (!latest()) return;
      setOpened({ file, url, kind, image, width: image.naturalWidth, height: image.naturalHeight });
      setStage("crop");
      if (correction) void checkIdentity(image, image.naturalWidth, image.naturalHeight);
    };
    // Some browsers decode HEIC and some don't, so trying is the only reliable test.
    image.onerror = () => { if (latest()) setError(kind === "heic" ? HEIC_HELP : OPEN_FAILED); };
    image.src = url;
  };

  // On a slow connection a file can be chosen before this page becomes interactive, which would otherwise be lost.
  useEffect(() => {
    const input = fileInput.current;
    const early = input?.files?.[0];
    if (!input || !early) return;
    input.value = "";
    void pick(early);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only for a file chosen before the first render
  }, []);

  const onPrepare = async () => {
    if (!opened) return;
    const run = pickRun.current;
    setError(null);
    setWorking(true);
    try {
      const next = await prepare(opened, crop);
      if (run !== pickRun.current) { if (!("error" in next)) URL.revokeObjectURL(next.url); return; } // another photo was chosen meanwhile
      if ("error" in next) {
        setError(next.error);
        return;
      }
      track(next.url);
      setPrepared(next);
      setStage("review");
    } catch {
      if (run === pickRun.current) setError(PREPARE_FAILED);
    } finally {
      if (run === pickRun.current) setWorking(false);
    }
  };

  const onScan = async () => {
    if (!prepared || scanning.current) return; // two clicks can land before the button is disabled, and each scan can be billed
    scanning.current = true;
    setError(null);
    setUnreadable(null);
    setStage("scanning");
    try {
      const response = await fetch("/api/nutrition/label-scans", { method: "POST", headers: { "Content-Type": prepared.blob.type }, body: prepared.blob });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setError(body?.error ?? "The label couldn't be scanned. Try again later.");
        setUnreadable([429, 503, 504].includes(response.status) ? "service" : "photo");
        setStage("review");
        return;
      }
      // Where the server says it actually read this one, which may differ from what the page was told.
      setResult({ notice: body.notice, extraction: body.extraction, source: body.processing === "server" ? "server" : "provider" });
      setStage("result");
    } catch {
      setError("The label couldn't be scanned. Check your connection and try again.");
      setUnreadable("service");
      setStage("review");
    } finally {
      scanning.current = false;
    }
  };

  return (
    <div className="space-y-4">
      {stage === "pick" && !correction && (
        <Card className="p-4">
          <label className="block text-sm font-medium" htmlFor="label-photo">Photo or PDF of a nutrition label</label>
          <p className="mb-3 mt-1 text-sm text-muted">JPEG, PNG, WebP or PDF. For a photo, fill the frame with the label, in good light.</p>
          <input ref={fileInput} id="label-photo" type="file" disabled={working} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </Card>
      )}

      {stage === "pick" && newFood && (
        <div className="flex flex-wrap gap-2" data-testid="new-food-pick">
          <Link href={newFood.manualHref} className={buttonClass("secondary", "sm")} data-testid="new-food-enter-manually">Enter manually instead</Link>
          {/* Cancelling clears this new food's draft, as saving does. */}
          <Link href={newFood.addHref} className={buttonClass("ghost", "sm")} onClick={() => clearDraft(barcodeDraftKey(newFood.barcode))} data-testid="new-food-cancel">Cancel</Link>
        </div>
      )}

      {stage === "pick" && correction && (
        // CR-0023 (F4): the label of the product being corrected, from a photo only. Where it's read is said by the
        // reader's own sentence (processing.ts), before anything is sent.
        <Card className="space-y-3 p-4" data-testid="correction-pick">
          <div>
            <label className="block text-sm font-medium" htmlFor="label-photo">Photo of this product&apos;s nutrition label</label>
            <p className="mt-1 text-sm text-muted">JPEG, PNG or WebP. Fill the frame with the label, in good light. {PHOTO_OPTION_TEXT}</p>
          </div>
          <input ref={fileInput} id="label-photo" type="file" disabled={working} accept="image/jpeg,image/png,image/webp" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          {copy && <p className="text-xs text-muted" data-testid="correction-processing-note">{copy.beforeScan}</p>}
          <div className="flex flex-wrap gap-2">
            <Link href={correction.manualHref} className={buttonClass("secondary", "sm")} data-testid="correction-enter-manually">Enter manually instead</Link>
            {/* Cancelling clears the correction's draft, as saving does. */}
            <Link href={correction.addHref} className={buttonClass("ghost", "sm")} onClick={() => clearDraft(recordKey(correction.record))} data-testid="correction-cancel">Cancel</Link>
          </div>
        </Card>
      )}

      {working && stage === "pick" && <p className="text-sm text-muted" role="status" data-testid="pdf-reading">Reading the PDF on this device…</p>}

      {stage === "pdf" && pdf && (
        <PdfPagePicker
          fileName={pdf.fileName}
          session={pdf.session}
          selected={pdfPage}
          preview={pdfPreview}
          working={working}
          scanNote={copy?.pdfSection ?? null}
          onSelect={(number) => void selectPdfPage(number)}
          onUseSection={(section) => void usePdfSection(section)}
          onUseImage={usePdfPageImage}
          onChooseAnother={reset}
        />
      )}

      {pdf && pdfPage !== null && stage !== "pdf" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm" data-testid="pdf-source">
          <span>From page {pdfPage} of {pdf.session.pageCount} of <span className="font-medium">{pdf.fileName}</span></span>
          <Button size="sm" variant="secondary" disabled={saving || working || stage === "scanning"} onClick={backToPages}>Choose another page</Button>
        </div>
      )}

      {stage === "crop" && opened && (
        <>
          <p className="text-sm">Drag across the label to crop it. Cropping keeps the text sharpest. This is optional.</p>
          <Cropper opened={opened} crop={crop} onChange={setCrop} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void onPrepare()} disabled={working}>{working ? "Preparing…" : "Continue"}</Button>
            {!isFullCrop(crop) && <Button variant="secondary" onClick={() => setCrop(FULL_CROP)}>Reset crop</Button>}
            <Button variant="secondary" onClick={reset}>{pdf ? "Choose another file" : "Choose another photo"}</Button>
          </div>
        </>
      )}

      {(stage === "review" || stage === "scanning") && prepared && (
        <>
          <p className="font-medium">Can you read the numbers clearly?</p>
          <p className="text-sm text-muted" data-testid="prepared-description">{prepared.description} Shown at full resolution, so scroll to check it.</p>
          {prepared.suggestCrop && <p className="text-sm text-warn" data-testid="crop-advice">This photo was reduced a lot. If any text looks soft, crop closer to the label to keep more detail.</p>}
          <div className="max-h-[60vh] overflow-auto rounded-lg border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, deliberately at full size */}
            <img data-testid="prepared-image" src={prepared.url} alt="Prepared label" className="block max-w-none" />
          </div>
          {copy && <p className="text-sm text-muted" data-testid="scan-processing-note">{copy.beforeScan}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void onScan()} disabled={stage === "scanning"}>{stage === "scanning" ? "Reading label…" : "Use this"}</Button>
            <Button variant="secondary" disabled={stage === "scanning"} onClick={() => { setError(null); setStage("crop"); }}>Crop closer</Button>
            <Button variant="secondary" disabled={stage === "scanning"} onClick={reset}>Retake</Button>
          </div>
        </>
      )}

      {correction && unreadable && stage === "review" && (
        // CR-0023 (F4): the label wasn't read. The reason is below; the two ways on are here. Nothing is lost: what was
        // typed so far stays in the correction's draft, and the manual form opens with it.
        <Card className="space-y-2 border-warn/60 p-4" data-testid="correction-unreadable" data-reason={unreadable}>
          <p className="text-sm font-medium">{unreadable === "photo" ? "This photo couldn't be read." : "The label couldn't be read just now."}</p>
          <p className="text-sm text-muted">{unreadable === "photo" ? "Try a closer, sharper photo of the nutrition label, or enter the values yourself." : "You can try again in a while, or enter the values yourself."} Nothing has been saved. The reason is below.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={reset} data-testid="correction-try-another">Try another photo</Button>
            <Link href={correction.manualHref} className={buttonClass("secondary")} data-testid="correction-unreadable-manual">Enter manually</Link>
          </div>
        </Card>
      )}

      {stage === "result" && result && prepared && opened && (
        <LabelReview
          extraction={result.extraction}
          notice={result.notice}
          source={result.source}
          correction={correction ? { ...correction, identity } : null}
          newFood={newFood}
          destination={destination}
          rescanNote={(correction ? copy?.rescanCorrection : copy?.rescan) ?? null}
          preparedUrl={prepared.url}
          originalUrl={prepared.changed ? opened.url : null}
          rescanLabel={fromText ? "Scan this page image instead" : undefined}
          // Corrections live in this component, so going back discards them, as the button says.
          onRescan={() => { setResult(null); setError(null); setFromText(false); setStage("review"); }}
          onScanAnother={reset}
          onSavingChange={setSaving}
        />
      )}

      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
