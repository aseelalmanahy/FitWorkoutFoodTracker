// NUT-SCAN-3 benchmark only (architect decision, 2026-12-18): PaddleOCR's PP-OCR detection and recognition models,
// as ONNX (RapidOCR's conversions, Apache-2.0), run with onnxruntime-node, which the app already installs. Nothing in
// the app imports this file. The models are read from the gitignored .cache/paddleocr folder; the photo is processed in
// memory and never written or sent anywhere.
//
// What it produces is text, in reading order, one table row per line, for the app's own parser (parseLabelText), the
// same as the Tesseract reader. It never produces a nutrition value itself.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const require = createRequire(import.meta.url);
type Ort = typeof import("onnxruntime-node");
const ort: Ort = require("onnxruntime-node");

export const PADDLE_DIR = path.resolve(__dirname, "../../../../../.cache/paddleocr");
export const paddleModelsPresent = () => ["ch_PP-OCRv4_det_infer.onnx", "ch_PP-OCRv4_rec_infer.onnx", "ch_ppocr_mobile_v2.0_cls_train.onnx", "ppocr_keys_v1.txt"].every((f) => existsSync(path.join(PADDLE_DIR, f)));

export type RecModel = "ch_v4" | "en_v3";
type Box = { cx: number; cy: number; angle: number; len: number; wid: number; coreLen: number; coreWid: number; text: string; conf: number };

type Session = import("onnxruntime-node").InferenceSession;
const OPTS = { intraOpNumThreads: 4, graphOptimizationLevel: "all" as const };
let shared: Promise<{ det: Session; cls: Session }> | null = null;
const recs: Partial<Record<RecModel, Promise<{ s: Session; chars: string[] }>>> = {};
const REC_FILES: Record<RecModel, [string, string]> = { ch_v4: ["ch_PP-OCRv4_rec_infer.onnx", "ppocr_keys_v1.txt"], en_v3: ["en_PP-OCRv3_rec_infer.onnx", "en_dict.txt"] };
const dict = (f: string) => [...readFileSync(path.join(PADDLE_DIR, f), "utf8").split(/\r?\n/).filter((l, i, a) => i < a.length - 1 || l !== ""), " "];
/** Only the models in use are loaded, so the memory measured is one engine's. */
function load() {
  return (shared ??= (async () => ({
    det: await ort.InferenceSession.create(path.join(PADDLE_DIR, "ch_PP-OCRv4_det_infer.onnx"), OPTS),
    cls: await ort.InferenceSession.create(path.join(PADDLE_DIR, "ch_ppocr_mobile_v2.0_cls_train.onnx"), OPTS),
  }))());
}
const recModel = (m: RecModel) => (recs[m] ??= (async () => ({ s: await ort.InferenceSession.create(path.join(PADDLE_DIR, REC_FILES[m][0]), OPTS), chars: dict(REC_FILES[m][1]) }))());

type Raw = { data: Buffer; width: number; height: number };
const rawRgb = async (img: import("sharp").Sharp): Promise<Raw> => {
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const fromRaw = (r: Raw) => sharp(r.data, { raw: { width: r.width, height: r.height, channels: 3 } });

/** HWC RGB bytes to a CHW BGR float tensor, (x/255 - mean) / std per channel, as PaddleOCR feeds its models. */
function tensor(r: Raw, mean: number[], std: number[], padTo?: number): import("onnxruntime-node").Tensor {
  const w = padTo ?? r.width, h = r.height, plane = w * h;
  const out = new Float32Array(3 * plane);
  for (let y = 0; y < h; y++) for (let x = 0; x < r.width; x++) {
    const i = (y * r.width + x) * 3, o = y * w + x;
    for (let c = 0; c < 3; c++) out[c * plane + o] = (r.data[i + (2 - c)] / 255 - mean[c]) / std[c];
  }
  return new ort.Tensor("float32", out, [1, 3, h, w]);
}

/** DB detection: text regions as rotated rectangles in the image's own pixels. */
async function detect(img: Raw): Promise<Omit<Box, "text" | "conf">[]> {
  const { det } = await load();
  let s = 1;
  const minSide = Math.min(img.width, img.height), maxSide = Math.max(img.width, img.height);
  if (minSide < 736) s = 736 / minSide;
  if (maxSide * s > 2000) s = 2000 / maxSide;
  const dw = Math.max(32, Math.round((img.width * s) / 32) * 32), dh = Math.max(32, Math.round((img.height * s) / 32) * 32);
  const small = await rawRgb(fromRaw(img).resize(dw, dh, { fit: "fill" }));
  const out = await det.run({ x: tensor(small, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]) });
  const prob = Object.values(out)[0].data as Float32Array;
  const seen = new Uint8Array(dw * dh);
  const sx = dw / img.width, sy = dh / img.height;
  const boxes: Omit<Box, "text" | "conf">[] = [];
  const stack: number[] = [];
  for (let start = 0; start < dw * dh; start++) {
    if (seen[start] || prob[start] <= 0.3) continue;
    const xs: number[] = [], ys: number[] = [];
    let score = 0;
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      const p = stack.pop()!, x = p % dw, y = (p - x) / dw;
      xs.push(x); ys.push(y); score += prob[p];
      for (const q of [x > 0 ? p - 1 : -1, x < dw - 1 ? p + 1 : -1, y > 0 ? p - dw : -1, y < dh - 1 ? p + dw : -1]) {
        if (q >= 0 && !seen[q] && prob[q] > 0.3) { seen[q] = 1; stack.push(q); }
      }
    }
    if (xs.length < 12 || score / xs.length < 0.5) continue;
    const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let cxx = 0, cyy = 0, cxy = 0;
    for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
    const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    const ux = Math.cos(theta), uy = Math.sin(theta);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my, u = dx * ux + dy * uy, v = -dx * uy + dy * ux;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    let len = u1 - u0 + 1, wid = v1 - v0 + 1;
    if (Math.min(len, wid) < 3) continue;
    // Unclip, as PaddleOCR does (ratio 1.6): the detector marks the text's core; the recognizer needs its full height.
    const d = (len * wid * 1.6) / (2 * (len + wid));
    const coreLen = len, coreWid = wid;
    len += 2 * d; wid += 2 * d;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    const cx = (mx + cu * ux - cv * uy) / sx, cy = (my + cu * uy + cv * ux) / sy;
    const scale = Math.hypot(ux / sx, uy / sy), scaleV = Math.hypot(uy / sx, ux / sy);
    boxes.push({ cx, cy, angle: theta, len: len * scale, wid: wid * scaleV, coreLen: coreLen * scale, coreWid: coreWid * scaleV });
  }
  return boxes;
}

/** The pixels of one rotated rectangle, levelled. */
async function cropBox(img: Raw, b: Omit<Box, "text" | "conf">): Promise<Raw | null> {
  const deg = (b.angle * 180) / Math.PI;
  const half = Math.ceil(Math.hypot(b.len, b.wid) / 2) + 2;
  const left = Math.max(0, Math.floor(b.cx - half)), top = Math.max(0, Math.floor(b.cy - half));
  const right = Math.min(img.width, Math.ceil(b.cx + half)), bottom = Math.min(img.height, Math.ceil(b.cy + half));
  if (right - left < 4 || bottom - top < 4) return null;
  let region = fromRaw(img).extract({ left, top, width: right - left, height: bottom - top });
  let rw = right - left, rh = bottom - top, ox = b.cx - left, oy = b.cy - top;
  if (Math.abs(deg) >= 1) {
    const rotated = await rawRgb(sharp(await region.png().toBuffer()).rotate(-deg, { background: "#ffffff" }));
    // The centre moves with the rotation (sharp rotates about the middle and grows the canvas).
    const t = (-deg * Math.PI) / 180, mx = rw / 2, my = rh / 2;
    const nx = (ox - mx) * Math.cos(t) - (oy - my) * Math.sin(t) + rotated.width / 2;
    const ny = (ox - mx) * Math.sin(t) + (oy - my) * Math.cos(t) + rotated.height / 2;
    region = fromRaw(rotated); rw = rotated.width; rh = rotated.height; ox = nx; oy = ny;
  }
  const w = Math.round(b.len), h = Math.round(b.wid);
  const l = Math.max(0, Math.round(ox - w / 2)), tp = Math.max(0, Math.round(oy - h / 2));
  const cw = Math.min(w, rw - l), ch = Math.min(h, rh - tp);
  if (cw < 4 || ch < 4) return null;
  return rawRgb(region.extract({ left: l, top: tp, width: cw, height: ch }));
}

async function recognize(crop: Raw, model: RecModel): Promise<{ text: string; conf: number }> {
  const { cls } = await load();
  let img = crop;
  if (img.height > img.width * 1.5) img = await rawRgb(fromRaw(img).rotate(90));
  // Upside down? PaddleOCR's direction classifier (0 or 180 degrees).
  const cw = Math.min(192, Math.max(1, Math.ceil((48 * img.width) / img.height)));
  const c = await rawRgb(fromRaw(img).resize(cw, 48, { fit: "fill" }));
  const cp = (await cls.run({ x: tensor(c, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], 192) }));
  const probs = Object.values(cp)[0].data as Float32Array;
  if (probs[1] > probs[0] && probs[1] > 0.9) img = await rawRgb(fromRaw(img).rotate(180));
  const rw = Math.min(2400, Math.max(16, Math.ceil((48 * img.width) / img.height)));
  const r = await rawRgb(fromRaw(img).resize(rw, 48, { fit: "fill" }));
  const { s, chars } = await recModel(model);
  const out = Object.values(await s.run({ x: tensor(r, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]) }))[0];
  const [, steps, classes] = out.dims as number[];
  const data = out.data as Float32Array;
  let text = "", prev = 0, sum = 0, count = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0, bp = -1;
    for (let k = 0; k < classes; k++) { const v = data[t * classes + k]; if (v > bp) { bp = v; best = k; } }
    if (best !== 0 && best !== prev) { text += chars[best - 1] ?? ""; sum += bp; count++; }
    prev = best;
  }
  return { text: text.normalize("NFKC"), conf: count ? sum / count : 0 };
}

/** Rows of text, top to bottom, each left to right, after levelling by the boxes' common slant. */
export function assembleLines(boxes: Box[]): string[] {
  const long = boxes.filter((b) => b.len > 3 * b.wid).map((b) => b.angle).sort((a, b) => a - b);
  const skew = long.length ? long[Math.floor(long.length / 2)] : 0;
  const cs = Math.cos(-skew), sn = Math.sin(-skew);
  const items = boxes.filter((b) => b.text.trim()).map((b) => ({ ...b, y: b.cx * sn + b.cy * cs, x: b.cx * cs - b.cy * sn }));
  items.sort((a, b) => a.y - b.y);
  const rows: { y: number; h: number; items: typeof items }[] = [];
  for (const it of items) {
    const row = rows.find((r) => Math.abs(r.y - it.y) < 0.5 * Math.min(r.h, it.wid));
    if (row) { row.items.push(it); row.y = row.items.reduce((s, i) => s + i.y, 0) / row.items.length; }
    else rows.push({ y: it.y, h: it.wid, items: [it] });
  }
  rows.sort((a, b) => a.y - b.y);
  return rows.map((r) => r.items.sort((a, b) => (a.x - a.len / 2) - (b.x - b.len / 2)).map((i) => i.text.trim()).join(" "));
}

/** The photo's text, read this way up: one line per table row. */
export async function paddleText(bytes: Uint8Array, angle: number, model: RecModel): Promise<{ text: string; boxes: number; words: PositionedWord[] }> {
  const img = await rawRgb(sharp(Buffer.from(bytes)).rotate(angle));
  const regions = await detect(img);
  const boxes: Box[] = [];
  for (const b of regions) {
    const crop = await cropBox(img, b);
    if (!crop) continue;
    const { text, conf } = await recognize(crop, model);
    // PaddleOCR's own default drop score: a region recognized with less confidence than this is left out.
    if (conf >= 0.5) boxes.push({ ...b, text, conf });
  }
  return { text: assembleLines(boxes).join("\n"), boxes: boxes.length, words: levelledWords(boxes) };
}

/**
 * NUT-SCAN-3 positional prototype: each recognized region as words with positions, levelled by the regions' common
 * slant (as assembleLines). A region is one run of text; its words share its height, and each word's horizontal extent
 * is its share of the region's length by characters (PaddleOCR doesn't place words inside a region). Positions are the
 * detector's text core, before the unclip that gives the recognizer room: unclipped, every box reaches about 0.8 of a
 * line into the rows above and below it, and two rows of a table always overlap.
 */
export type PositionedWord = { text: string; x0: number; y0: number; x1: number; y1: number; conf: number };
export function levelledWords(boxes: Box[]): PositionedWord[] {
  const long = boxes.filter((b) => b.len > 3 * b.wid).map((b) => b.angle).sort((a, b) => a - b);
  const skew = long.length ? long[Math.floor(long.length / 2)] : 0;
  const cs = Math.cos(-skew), sn = Math.sin(-skew);
  const out: PositionedWord[] = [];
  for (const b of boxes) {
    const text = b.text.trim();
    if (!text) continue;
    const x = b.cx * cs - b.cy * sn, y = b.cx * sn + b.cy * cs;
    const x0 = x - b.coreLen / 2, y0 = y - b.coreWid / 2, y1 = y + b.coreWid / 2;
    const perChar = b.coreLen / text.length;
    for (const m of text.matchAll(/\S+/g)) {
      out.push({ text: m[0], x0: x0 + m.index * perChar, x1: x0 + (m.index + m[0].length) * perChar, y0, y1, conf: b.conf });
    }
  }
  return out;
}
