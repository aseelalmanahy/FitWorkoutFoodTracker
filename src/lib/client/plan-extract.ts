/**
 * Phase 3, in the browser: from a chosen file to a draft. PDFs, documents, spreadsheets and text are read here and
 * never leave the device. An image, or a PDF page with no text layer (a scan), is the only thing sent to the server,
 * as one image per request, to be read as text and released; nothing else about the file is sent.
 */
import { openPdf } from "@/lib/pdf/document";
import { PdfError, PDF_MESSAGES } from "@/lib/pdf/limits";
import { browserPdfOptions, loadPdfLibrary } from "@/lib/client/pdf-browser";
import { PlanFileError, readCsv, readDocx, readXlsxSheets, sniffPlanFile, type Inflate, type PlanFileKind } from "@/lib/workout-import/documents";
import { combineSheets, parseWorkoutTable, parseWorkoutText, programNameSuggestion, type Draft } from "@/lib/workout-import/parse";
import { placedFromPdfItems, readByColumns } from "@/lib/workout-import/columns";
import { applyDoubts, type PlanDoubt } from "@/lib/workout-import/cross-read";

export const MAX_OCR_PAGES = 10;
/**
 * `sheets`: a workbook with exercises on more than one sheet, each sheet's own draft, so one can be imported alone.
 * CR-0023 (U-c1): `nameSuggestion` is a title read from an image that may be offered as the program's name (never
 * filled in): really read, the same in two readings, with a plan's word in it and no sentence. Null otherwise.
 */
export type Extracted = { draft: Draft; kind: PlanFileKind; imagesRead: number; sheets?: { name: string; draft: Draft }[]; nameSuggestion?: string | null };
/**
 * CR-0023 (U-c2): what reading one image gives. The text alone, as before, or the text with what the server's readings
 * of the image leave in doubt, keyed by the text's line (`/api/workouts/import/ocr`).
 */
export type ImageRead = { text: string; doubts?: PlanDoubt[] };
const asRead = (r: string | ImageRead): Required<ImageRead> =>
  typeof r === "string" ? { text: r, doubts: [] } : { text: String(r.text ?? ""), doubts: Array.isArray(r.doubts) ? r.doubts.filter((d) => d && typeof d.line === "number" && typeof d.reason === "string") : [] };

/**
 * The server's doubts put on the draft's rows and days. One that finds no row or day becomes a warning the review
 * shows: its value is already empty (the text itself is marked), so only the reason needed a place.
 */
function withDoubts(draft: Draft, doubts: PlanDoubt[]): { draft: Draft; agreed: boolean } {
  const { unplaced, titleDoubted, crossChecked } = applyDoubts(draft, doubts);
  draft.warnings.push(...unplaced);
  return { draft, agreed: crossChecked && !titleDoubted };
}

/** The browser's own decompression, stopped as soon as it passes the limit. */
const inflate: Inflate = async (data, maxBytes) => {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) { await reader.cancel(); throw new Error("too large"); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
};

const exercisesIn = (d: Draft) => d.days.reduce((n, day) => n + day.exercises.length, 0);
/** A document can hold its plan as a table or as text: the reading that finds more exercises is used. */
const better = (a: Draft, b: Draft) => (exercisesIn(b) > exercisesIn(a) ? b : a);

export async function extractPlan(file: File, readImage: (image: Blob) => Promise<string | ImageRead>): Promise<Extracted> {
  if (file.size > 10 * 1024 * 1024) throw new PlanFileError("The file is too large. The limit is 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffPlanFile(bytes, file.name);
  const fallbackName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || null;
  const text = () => new TextDecoder().decode(bytes);
  if (kind === "txt") return { kind, draft: parseWorkoutText(text(), { fallbackName }), imagesRead: 0 };
  if (kind === "csv") return { kind, draft: parseWorkoutTable(readCsv(text()), { fallbackName }), imagesRead: 0 };
  if (kind === "docx") {
    const { text: t, rows } = await readDocx(bytes, inflate);
    return { kind, draft: better(parseWorkoutText(t, { fallbackName }), parseWorkoutTable(rows, { fallbackName })), imagesRead: 0 };
  }
  if (kind === "xlsx") {
    // Audit D17: every visible sheet, not just the first.
    const read = (await readXlsxSheets(bytes, inflate)).map((sheet) => ({ name: sheet.name, draft: parseWorkoutTable(sheet.rows, { fallbackName }) }));
    const { sheets, ...draft } = combineSheets(read, fallbackName);
    return { kind, draft, imagesRead: 0, ...(sheets.length > 1 ? { sheets } : {}) };
  }
  if (kind === "image") {
    const read = asRead(await readImage(file));
    const { draft, agreed } = withDoubts(parseWorkoutText(read.text, { fallbackName, ocr: true }), read.doubts);
    return { kind, draft, imagesRead: 1, nameSuggestion: programNameSuggestion(draft, agreed) };
  }

  // PDF: the text layer where there is one; a page without one is drawn and read as an image.
  let session;
  try {
    session = await openPdf(await loadPdfLibrary(), bytes, browserPdfOptions());
  } catch (e) {
    throw new PlanFileError(e instanceof PdfError ? PDF_MESSAGES[e.code] : "This PDF couldn't be read.");
  }
  try {
    const lines: string[] = [];
    const rows: string[][] = [];
    // CR-0023: a scanned page's doubts, with each one's line moved by the lines of the pages before it.
    const doubts: PlanDoubt[] = [];
    let imagesRead = 0;
    for (const page of session.pages) {
      if (page.lines.length) {
        // CR-0018: a page laid out in side-by-side columns (PUSH | PULL | FULL BODY) is read column by column. Read
        // across, each line joined three exercises from three days. Such a page isn't a table's rows either.
        const columns = readByColumns(placedFromPdfItems(page.items));
        if (columns) { lines.push(...columns.text.split("\n"), ""); continue; }
        for (const cells of page.lines) { lines.push(cells.join("  ")); rows.push(cells); }
        continue;
      }
      if (imagesRead >= MAX_OCR_PAGES) continue;
      const canvas = await session.renderPage(page.number, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      canvas.width = canvas.height = 0;
      if (!blob) continue;
      const read = asRead(await readImage(blob));
      const offset = lines.length;
      doubts.push(...read.doubts.map((d) => (d.line < 0 ? d : { ...d, line: d.line + offset })));
      lines.push(...read.text.split(/\r?\n/));
      imagesRead++;
    }
    // Recognized pages get the OCR corrections; a PDF whose pages all have text doesn't need them.
    const fromText = parseWorkoutText(lines.join("\n"), { fallbackName, ocr: imagesRead > 0 });
    const draft = better(fromText, parseWorkoutTable(rows, { fallbackName }));
    // The doubts are about the text's lines: when the pages' table was the better reading, none has a row to go to,
    // and each is shown as a warning instead (applyDoubts).
    if (doubts.length) withDoubts(draft, draft === fromText ? doubts : doubts.map((d) => ({ ...d, line: d.line < 0 ? d.line : Number.MAX_SAFE_INTEGER })));
    if (session.pageCount > imagesRead && imagesRead >= MAX_OCR_PAGES) draft.warnings.push(`Only the first ${MAX_OCR_PAGES} scanned pages were read.`);
    return { kind, draft, imagesRead };
  } finally {
    await session.destroy();
  }
}
