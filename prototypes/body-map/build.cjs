// Bundles the prototype into one HTML file that opens by itself, offline, with the esbuild that's already installed.
//   node prototypes/body-map/build.cjs
"use strict";
const fs = require("node:fs"), path = require("node:path"), esbuild = require("esbuild");
const root = path.join(__dirname, "..", "..");
const js = esbuild.buildSync({
  entryPoints: [path.join(__dirname, "main.tsx")], bundle: true, write: false, minify: true, format: "iife", target: "es2020", charset: "utf8",
  tsconfigRaw: { compilerOptions: { jsx: "react-jsx", baseUrl: root, paths: { "@/*": ["./src/*"] } } }, alias: { "@": path.join(root, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
}).outputFiles[0].text;
const css = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const tokens = css.slice(css.indexOf(":root {"), css.indexOf("@theme"));
const out = path.join(__dirname, "dist", "muscle-explorer.html");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Muscle explorer (prototype)</title><style>${tokens}\n${fs.readFileSync(path.join(__dirname, "style.css"), "utf8")}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/g, "<\\/script")}</script></body></html>`);
console.log(out, Math.round(fs.statSync(out).size / 1024) + " KB");
