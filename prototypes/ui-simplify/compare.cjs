// PHASE 4: before and after, side by side.   node prototypes/ui-simplify/compare.cjs
"use strict";
const fs = require("node:fs"), path = require("node:path"), S = path.join(__dirname, "../../docs/phase4/screens");
const img = (f, w) => `<img width="${w}" src="data:image/png;base64,${fs.readFileSync(path.join(S, f)).toString("base64")}">`;
const ROWS = [["today", "Today"], ["logger", "Active workout"], ["nutrition", "Nutrition"], ["exercises", "Exercise Explorer"], ["workouts", "Workouts"], ["schedule", "Weekly schedule"], ["progress", "Progress"], ["food-search", "Food search"]];
(async () => {
  const b = await require("playwright").chromium.launch(), p = await b.newPage({ deviceScaleFactor: 2 });
  const make = async (name, title, parts, w) => {
    await p.setViewportSize({ width: parts.length * (w + 32) + 32, height: 600 });
    await p.setContent(`<style>body{margin:0;padding:20px 32px 32px;background:#d6dbe3;font:600 18px "Segoe UI",sans-serif;color:#1a1f27}main{display:flex;gap:32px;margin-top:12px}figure{margin:0}figcaption{font-size:14px;margin-bottom:8px;color:#4a5463}img{display:block;border-radius:12px}</style>${title}<main>${parts.map(([c, f]) => `<figure><figcaption>${c}</figcaption>${img(f, w)}</figure>`).join("")}</main>`);
    await p.screenshot({ path: path.join(S, "compare", name + ".png"), fullPage: true });
  };
  fs.mkdirSync(path.join(S, "compare"), { recursive: true });
  for (const [k, t] of ROWS) await make(k + "-phone", t + ", 375px", [["Now", `before/${k}-phone-light.png`], ["Proposed", `after/${k}-phone-light.png`]], 375);
  for (const [k, t] of ROWS.slice(0, 4)) await make(k + "-desktop", t + ", desktop", [["Now", `before/${k}-desktop-light.png`], ["Proposed", `after/${k}-desktop-light.png`]], 900);
  await make("exercises-states", "Exercise Explorer: the other states", [["Filters open", "after/exercises-filters-phone-light.png"], ["Filters in use", "after/exercises-filtered-phone-light.png"], ["Body muscles open", "after/exercises-map-phone-light-full.png"]], 375);
  await make("dark", "Dark mode", [["Today", "after/today-phone-dark.png"], ["Active workout", "after/logger-phone-dark.png"], ["Nutrition", "after/nutrition-phone-dark.png"], ["Exercise Explorer", "after/exercises-phone-dark.png"]], 375);
  await make("logger-states", "Active workout: resting, and a mistake", [["Resting", "after/logger-resting-phone-light.png"], ["A value that can't be read", "after/logger-error-phone-light.png"]], 375);
  await b.close();
})();
