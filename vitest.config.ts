import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // `server-only` throws outside the React server runtime; tests import server modules directly.
      "server-only": path.resolve(__dirname, "src/test/server-only-stub.ts"),
    },
  },
  // The app's OCR code reads its data relative to the working folder; tests run from the project folder whatever folder
  // they were started from (src/test/working-folder-setup.ts). That changes the working folder, which only a separate
  // process may do (worker threads refuse process.chdir), so the forks pool is pinned rather than left to the default.
  test: { include: ["src/**/*.test.ts"], environment: "node", pool: "forks", setupFiles: [path.resolve(__dirname, "src/test/working-folder-setup.ts")] },
});
