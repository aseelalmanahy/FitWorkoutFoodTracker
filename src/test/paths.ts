// Where the tests find the project's own files, from this file's place rather than from the folder the tests were
// started in. Before, `process.cwd()` was used, so a run started from another folder (or from a git worktree that
// borrows its packages from a parent folder) failed or skipped tests for files that were there all along.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The project folder: the one holding `src/`, `prisma/`, `public/` and `.cache/`. */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The Tesseract language data, as the app's OCR modules look for it: `<working folder>/node_modules/...`. */
export const TESSERACT_DATA = path.join("node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");

/**
 * The folder the app's OCR code must run from: the project folder when its `node_modules` holds the language data,
 * else the nearest folder above it whose `node_modules` does (where Node itself finds the packages). Null if none does.
 */
export function ocrWorkingFolder(start = REPO_ROOT): string | null {
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, TESSERACT_DATA))) return dir;
    if (path.dirname(dir) === dir) return null;
  }
}
