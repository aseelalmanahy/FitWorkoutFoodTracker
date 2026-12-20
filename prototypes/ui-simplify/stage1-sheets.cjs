// Side-by-side pictures of Stage 1:  node prototypes/ui-simplify/stage1-sheets.cjs <stage1-compare output> <output folder>
const path = require("node:path"), fs = require("node:fs"), { chromium } = require("playwright");
const [, , from, to] = process.argv, N = "Before", A = "Stage 1";
const SHEETS = {
  "exercises-phone": ["Exercises, 375px", 375, [[N, "now-page-375-light-1-start"], [A, "stage1-page-375-light-1-start"], [N + ", filtered", "now-page-375-light-2-filtered"], [A + ", filtered", "stage1-page-375-light-2-filtered"]]],
  "exercises-phone-states": ["Exercises, 375px: Filters and the body muscles", 375, [[A + ", Filters", "stage1-page-375-light-3-filters"], [N + ", body map", "now-page-375-light-4-map"], [A + ", body muscles", "stage1-page-375-light-4-map"]]],
  "picker-phone": ["Choosing an exercise for a workout, 375px", 375, [[N, "now-picker-375-light-1-start"], [A, "stage1-picker-375-light-1-start"], [N + ", filtered", "now-picker-375-light-2-filtered"], [A + ", filtered", "stage1-picker-375-light-2-filtered"]]],
  "dark-phone": ["Dark, 375px", 375, [[N, "now-page-375-dark-2-filtered"], [A, "stage1-page-375-dark-2-filtered"], [N, "now-picker-375-dark-2-filtered"], [A, "stage1-picker-375-dark-2-filtered"]]],
  "narrow-320": ["320px", 320, [[N, "now-page-320-light-1-start"], [A, "stage1-page-320-light-1-start"], [A + ", filtered", "stage1-page-320-light-2-filtered"], [N + ", picker", "now-picker-320-light-2-filtered"], [A + ", picker", "stage1-picker-320-light-2-filtered"]]],
  "phone-390": ["390px", 390, [[N, "now-page-390-light-1-start"], [A, "stage1-page-390-light-1-start"], [N + ", picker", "now-picker-390-light-1-start"], [A + ", picker", "stage1-picker-390-light-1-start"]]],
  "exercises-desktop": ["Exercises, desktop", 900, [[N, "now-page-desktop-light-1-start"], [A, "stage1-page-desktop-light-1-start"]]],
  "exercises-desktop-dark": ["Exercises, desktop, dark, filtered", 900, [[N, "now-page-desktop-dark-2-filtered"], [A, "stage1-page-desktop-dark-2-filtered"]]],
  "picker-desktop": ["Choosing an exercise, desktop", 900, [[N, "now-picker-desktop-light-2-filtered"], [A, "stage1-picker-desktop-light-2-filtered"]]],
};
(async () => {
  const b = await chromium.launch();
  for (const [file, [title, w, shots]] of Object.entries(SHEETS)) {
    const p = await b.newPage({ viewport: { width: shots.length * (w + 24) + 24, height: 400 }, deviceScaleFactor: w > 500 ? 1.4 : 1.6 });
    await p.setContent(`<body style="margin:0;padding:20px 24px 24px;background:#d5dae2;color:#1a1f27;font:15px system-ui"><h1 style="font-size:20px;margin:0 0 14px">${title}</h1><div style="display:flex;gap:24px">${shots.map(([l, s]) => `<div><p style="margin:0 0 6px">${l}</p><img width="${w}" style="display:block;border-radius:12px" src="data:image/png;base64,${fs.readFileSync(path.join(from, s + ".png")).toString("base64")}"></div>`).join("")}</div>`);
    await p.waitForTimeout(150); await p.screenshot({ path: path.join(to, `${file}.png`), fullPage: true }); await p.close();
  }
  await b.close();
})();
