// Every place an exercise is chosen has the body map, or this fails. The list itself is in
// scripts/lib/exercise-entry-points.cjs; e2e-exercise-entry-points.cjs walks each one in a browser.
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const { BROWSE_ONLY, ENTRY_POINTS, FILES } = createRequire(import.meta.url)("../../../scripts/lib/exercise-entry-points.cjs");
const SRC = path.join(process.cwd(), "src");
const pages = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => ({ name: path.basename(f), code: readFileSync(path.join(SRC, f), "utf8") }));
const using = (re: RegExp) => pages.filter((p) => re.test(p.code)).map((p) => p.name).sort();
const files = FILES as Record<string, { pickers: number; firstSheet?: boolean }>;

describe("places to choose an exercise", () => {
  it("every use of the picker is listed, and has a walk in the browser", () => {
    const uses = Object.fromEntries(pages.map((p) => [p.name, (p.code.match(/<ExercisePicker\b/g) ?? []).length]).filter(([, n]) => n));
    expect(uses).toEqual(Object.fromEntries(Object.entries(files).map(([f, x]) => [f, x.pickers])));
    expect([...new Set(ENTRY_POINTS.map((e: { file: string }) => e.file))].sort()).toEqual(Object.keys(files).sort());
  });
  it("a sheet that offers its own short list first also offers all exercises and the body map", () => {
    const own = using(/findAlternatives\(|\/alternatives`/).filter((f) => !BROWSE_ONLY.includes(f));
    expect(own).toEqual(Object.keys(files).filter((f) => files[f].firstSheet).sort());
    expect(using(/<PickerEntry\b/)).toEqual(own);
  });
  it("nothing else loads the library to choose from", () => {
    expect(using(/"\/api\/exercises"/)).toEqual(["exercise-picker.tsx", "plan-import.tsx"]);
  });
  it("the picker always has the body map", () => {
    const picker = pages.find((p) => p.name === "exercise-picker.tsx")!.code;
    expect(picker).toMatch(/map=\{\s*<div ref=\{toggle\}>\s*<BodyMapButton/);
  });
});
