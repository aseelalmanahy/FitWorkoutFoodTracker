// Phase 3 fixtures: workout plans as real files of every supported kind, and hostile ones, built here byte by byte.
"use strict";
const { crc32, deflateRawSync } = require("node:zlib");
const sharp = require("sharp");
const { buildPdf, textPage, textOp } = require("./pdf-fixtures.cjs");

/** A ZIP of the given entries. `lie` declares a 10-byte size; `encrypt` sets the encryption flag. */
function zip(entries, { lie = false, encrypt = false } = {}) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const raw = Buffer.from(content);
    const data = deflateRawSync(raw);
    const n = Buffer.from(name);
    const size = lie ? 10 : raw.length;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(encrypt ? 1 : 0, 6); head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc32(raw), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(size, 22); head.writeUInt16LE(n.length, 26);
    locals.push(head, n, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(encrypt ? 1 : 0, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc32(raw), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    centrals.push(c, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(entries).length, 8); end.writeUInt16LE(Object.keys(entries).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const para = (t) => `<w:p><w:r><w:t xml:space="preserve">${xml(t)}</w:t></w:r></w:p>`;
const cell = (t) => `<w:tc>${para(t)}</w:tc>`;

/** A Word document: paragraphs, then optionally a table. */
function docx(paragraphs, table = []) {
  const tbl = table.length ? `<w:tbl>${table.map((r) => `<w:tr>${r.map(cell).join("")}</w:tr>`).join("")}</w:tbl>` : "";
  return zip({ "[Content_Types].xml": "<Types/>", "word/document.xml": `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(para).join("")}${tbl}</w:body></w:document>` });
}

/** An Excel workbook with one sheet, every cell an inline string or a number. */
function xlsx(rows) {
  const col = (i) => String.fromCharCode(65 + i);
  const sheet = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => (v === "" ? "" : /^\d+(\.\d+)?$/.test(v) ? `<c r="${col(x)}${y + 1}"><v>${v}</v></c>` : `<c r="${col(x)}${y + 1}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`)).join("")}</row>`).join("");
  return zip({ "[Content_Types].xml": "<Types/>", "xl/workbook.xml": "<workbook/>", "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${sheet}</sheetData></worksheet>` });
}

/** A phone-sized screenshot of a plan: dark text on white, as a notes app shows it. */
async function screenshot(lines, { format = "png" } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${160 + lines.length * 74}"><rect width="100%" height="100%" fill="#ffffff"/>${lines.map((l, i) => `<text x="60" y="${120 + i * 74}" font-family="Arial" font-size="44" fill="#111111">${xml(l)}</text>`).join("")}</svg>`;
  const img = sharp(Buffer.from(svg));
  return format === "jpeg" ? img.jpeg({ quality: 92 }).toBuffer() : img.png().toBuffer();
}

const PLAN_LINES = ["Strength Block", "Monday - Upper", "Barbell Bench Press 4x6-8 @ 80kg", "Pull-Up 3x8", "Thursday - Lower", "Squat 5x5 @ 225 lbs", "RDL 3x10"];

/**
 * CR-0018: a plan laid out in three side-by-side columns, PUSH | PULL | FULL BODY, as the owner's was: each column is its
 * own day, with the sets and repetitions beside each exercise, a title across the top, and a timed exercise (a plank).
 * Read across the page, its lines mix three different exercises; read by column, each day is intact.
 */
const THREE_COLUMN_PLAN = {
  title: "4 WEEK STRENGTH PLAN",
  columns: [
    { day: "PUSH", rows: [["Barbell Bench Press", "4 x 8-10"], ["Incline Dumbbell Press", "3 x 10"], ["Overhead Press", "3 x 8"], ["Lateral Raises", "3 x 12-15"], ["Tricep Pushdowns", "3 x 12"]] },
    { day: "PULL", rows: [["Deadlift", "3 x 5"], ["Pull-Ups", "3 x 8"], ["Barbell Rows", "4 x 8"], ["Face Pulls", "3 x 15"], ["Hammer Curls", "3 x 12"]] },
    { day: "FULL BODY", rows: [["Back Squat", "4 x 6"], ["Romanian Deadlift", "3 x 10"], ["Push-Ups", "3 x 15"], ["Walking Lunges", "3 x 12"], ["Plank", "3 x 30 sec"]] },
  ],
};

/** The three-column plan as a PDF with a text layer: a landscape page, each column's name and sets/reps as two cells. */
function threeColumnPdf(plan = THREE_COLUMN_PLAN) {
  const height = 595, xs = [40, 320, 600];
  const ops = [{ x: 300, y: height - 50, size: 16, text: plan.title }];
  plan.columns.forEach((c, i) => ops.push({ x: xs[i], y: height - 100, size: 14, text: c.day }));
  plan.columns.forEach((c, i) => c.rows.forEach(([name, sr], r) => {
    ops.push({ x: xs[i], y: height - 130 - r * 24, size: 11, text: name });
    ops.push({ x: xs[i] + 165, y: height - 130 - r * 24, size: 11, text: sr });
  }));
  return buildPdf({ pages: [{ width: 842, height, content: ops.map(textOp).join("\n") }] });
}

/** The three-column plan as an image: a designed sheet, sets/reps right-aligned in each column, optional dividers. */
async function threeColumnImage(plan = THREE_COLUMN_PLAN, { format = "png", dividers = true, background = "#ffffff" } = {}) {
  const W = 1800, H = 1000, xs = [60, 660, 1260];
  const parts = [`<rect width="100%" height="100%" fill="${background}"/>`, `<text x="${W / 2}" y="90" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="52" fill="#111111">${xml(plan.title)}</text>`];
  if (dividers) parts.push(`<line x1="630" y1="160" x2="630" y2="${H - 60}" stroke="#bbbbbb" stroke-width="3"/>`, `<line x1="1230" y1="160" x2="1230" y2="${H - 60}" stroke="#bbbbbb" stroke-width="3"/>`);
  plan.columns.forEach((c, i) => {
    parts.push(`<text x="${xs[i]}" y="220" font-family="Arial" font-weight="bold" font-size="46" fill="#111111">${xml(c.day)}</text>`);
    c.rows.forEach(([name, sr], r) => {
      parts.push(`<text x="${xs[i]}" y="${310 + r * 120}" font-family="Arial" font-size="36" fill="#222222">${xml(name)}</text>`);
      parts.push(`<text x="${xs[i] + 520}" y="${310 + r * 120}" text-anchor="end" font-family="Arial" font-size="36" fill="#222222">${xml(sr)}</text>`);
    });
  });
  const img = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join("")}</svg>`));
  return format === "jpeg" ? img.jpeg({ quality: 90 }).toBuffer() : img.png().toBuffer();
}

/** The three-column plan as a scanned PDF: the image only, no text layer, so each page is read as an image. */
async function threeColumnScannedPdf(plan = THREE_COLUMN_PLAN) {
  const jpeg = await threeColumnImage(plan, { format: "jpeg" });
  const meta = await sharp(jpeg).metadata();
  return buildPdf({ pages: [{ width: 842, height: Math.round((842 * meta.height) / meta.width), image: { jpeg, width: meta.width, height: meta.height }, content: "" }] });
}

module.exports = {
  zip, docx, xlsx, screenshot, PLAN_LINES, THREE_COLUMN_PLAN, threeColumnPdf, threeColumnImage, threeColumnScannedPdf,
  textPdf: (lines) => buildPdf({ pages: [textPage(lines, { columnX: [72, 300, 380, 460] })] }),
  scannedPdf: async (lines) => {
    const jpeg = await screenshot(lines, { format: "jpeg" });
    const meta = await sharp(jpeg).metadata();
    return buildPdf({ pages: [{ width: 612, height: 792, image: { jpeg, width: meta.width, height: meta.height }, content: "" }] });
  },
};
