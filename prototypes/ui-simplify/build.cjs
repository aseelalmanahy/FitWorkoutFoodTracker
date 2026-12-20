// PHASE 4 MOCKUPS ONLY. Nothing in src/ uses this. Each screen is one responsive page, in the app's own colour tokens.
//   node prototypes/ui-simplify/build.cjs             writes dist/*.html
//   node prototypes/ui-simplify/build.cjs <folder>    also takes the pictures there, and counts controls as capture.cjs does
"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const root = path.join(__dirname, "..", ".."), DIST = path.join(__dirname, "dist");
const css = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8"), tokens = css.slice(css.indexOf(":root {"), css.indexOf("@theme"));
const bundle = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fig-")), "f.cjs");
require("esbuild").buildSync({ stdin: { contents: 'export { figure } from "@/lib/body-figure"; export * from "@/lib/exercise-filter"; export { MUSCLE_LABELS } from "@/lib/labels"; export { EQUIPMENT_LABELS } from "@/lib/labels";', resolveDir: root, loader: "ts" }, bundle: true, platform: "node", format: "cjs", outfile: bundle, alias: { "@": path.join(root, "src") } });
const { figure, filterExercises, filterForMuscle, ALL_MUSCLES, MUSCLE_LABELS, EQUIPMENT_LABELS } = require(bundle);

const fig = (sex, view, on) => { const f = figure(sex, view); return `<svg class="fig" viewBox="10 8 380 872" role="img" aria-label="${sex} figure, ${view}">${[...f.outline, ...f.head].map((d) => `<path d="${d}" fill="var(--surface-2)"/>`).join("")}${f.shapes.map((s) => s.sides.map((d) => `<path d="${d}" fill="${s.muscle === on ? "var(--accent-2)" : "var(--line-strong)"}" stroke="var(--surface)" stroke-width="1.5"/>`).join("")).join("")}</svg>`; };

// The exercises and counts in the pictures are what the app's own filter gives for the built-in library.
const library = JSON.parse(fs.readFileSync(path.join(root, "prototypes/body-map/library.json"), "utf8")).map((e) => ({ ...e, userId: null }));
const run = (muscle, equipment = "") => Object.fromEntries(filterExercises(library, { query: "", muscle, equipment, gym: null }).map((s) => [s.key, s.hits.map((h) => h.exercise ?? h.item ?? h)]));
const row = (e) => [e.name, MUSCLE_LABELS[e.primaryMuscle], EQUIPMENT_LABELS[e.equipment]];
const rear = run(filterForMuscle("deltoid_posterior"), "CABLE"), lats = run(filterForMuscle("latissimus_dorsi"));
const counts = { all: library.length, active: rear.primary.map(row), also: (rear.secondary ?? []).map(row), lats: lats.primary.map(row), latsAlso: (lats.secondary ?? []).map(row) };
console.log(`library ${counts.all}; rear delts + cable: ${counts.active.length} mainly, ${counts.also.length} also; lats: ${counts.lats.length} mainly, ${counts.latsAlso.length} also`);

const PAGES = require("./screens.cjs")(fig, counts), MAIN = ["today", "logger", "nutrition", "exercises"];
const style = fs.readFileSync(path.join(__dirname, "style.css"), "utf8");
fs.mkdirSync(DIST, { recursive: true });
for (const [n, body] of Object.entries(PAGES)) fs.writeFileSync(path.join(DIST, `${n}.html`), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mockup: ${n}</title><style>${tokens}${style}</style><body>${body}<script>for (const c of document.querySelectorAll(".chips:not(.wrap) .on")) c.parentElement.scrollLeft = c.offsetLeft - c.parentElement.offsetLeft - 60;</script></body></html>`);

(async () => {
  const out = process.argv[2]; if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  const b = await require("playwright").chromium.launch(); let bad = 0;
  const take = async (viewport, colorScheme, names, tag, scale) => {
    const c = await b.newContext({ viewport, colorScheme, deviceScaleFactor: scale }), p = await c.newPage();
    for (const n of names) {
      await p.goto("file:///" + path.join(DIST, `${n}.html`).replaceAll("\\", "/"));
      await p.screenshot({ path: path.join(out, `${n}-${tag}.png`) });
      if (tag === "phone-light") await p.screenshot({ path: path.join(out, `${n}-${tag}-full.png`), fullPage: true });
      const m = await p.evaluate(() => {
        const main = document.querySelector("[role=dialog]") ?? document.querySelector("main");
        const els = [...main.querySelectorAll("a[href],button,input,select")].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1);
        const seen = els.filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight - 60 && r.bottom > 0; });
        return { screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(1), controls: els.length, firstScreen: seen.length, under44: els.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => (e.textContent || e.ariaLabel).trim().slice(0, 24)), unnamed: els.filter((e) => !(e.textContent.trim() || e.ariaLabel)).length, sideways: document.documentElement.scrollWidth > innerWidth };
      });
      if (m.sideways || m.unnamed || m.under44.length) bad++;
      console.log(tag.padEnd(14), n.padEnd(19), JSON.stringify(m));
    }
    await c.close();
  };
  const phone = { width: 375, height: 812 }, desk = { width: 1280, height: 900 };
  await take(phone, "light", Object.keys(PAGES), "phone-light", 2);
  await take(phone, "dark", MAIN, "phone-dark", 2);
  await take({ width: 320, height: 640 }, "light", Object.keys(PAGES), "320", 1);
  await take(desk, "light", [...MAIN, "exercises-map", "workouts"], "desktop-light", 1);
  await b.close(); if (bad) { console.error(`${bad} with sideways scrolling, an unnamed control or one under 44px`); process.exit(1); }
})();
