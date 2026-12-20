// Runs before every test file (vitest.config.ts, setupFiles). The app's OCR and on-device model code reads its data
// relative to the working folder, as `next start` runs from the project folder. Tests now run from that same folder
// whatever folder they were started from, so they don't depend on it. Production code and its algorithms are unchanged.
import { isMainThread } from "node:worker_threads";
import { ocrWorkingFolder, REPO_ROOT } from "./paths";

// Assumption: each test file runs in its own process (vitest.config.ts pins pool "forks"). A worker thread can't change
// the working folder, so say so plainly rather than fail later in an unrelated OCR test.
if (!isMainThread) throw new Error("working-folder-setup needs Vitest's forks pool (vitest.config.ts): worker threads can't change the working folder.");
process.chdir(ocrWorkingFolder() ?? REPO_ROOT);
