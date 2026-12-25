import { randomBytes } from "node:crypto";
import type { NextConfig } from "next";
import { API_HEADERS, BASE_SECURITY_HEADERS } from "./src/lib/security-headers";

// Each build's name, also known to the app in the browser (it's inlined), so it can tell that a newer one is being served.
// Set once by the build, and inherited by the processes it starts. It's public already: it's in every page's file addresses.
process.env.NEXT_PUBLIC_BUILD_ID ||= `${new Date().toISOString().slice(0, 10)}-${randomBytes(5).toString("hex")}`;

const nextConfig: NextConfig = {
  generateBuildId: () => process.env.NEXT_PUBLIC_BUILD_ID!,
  poweredByHeader: false,
  // The app never uses next/image, so its resizing endpoint (/_next/image), which needs no sign-in, is off.
  images: { unoptimized: true },
  // tesseract.js runs a worker thread from its own files in node_modules, so it isn't bundled.
  // tesseract.js and transformers.js run native or worker code from their own files in node_modules, so neither is bundled.
  serverExternalPackages: ["@node-rs/argon2", "tesseract.js", "@huggingface/transformers", "onnxruntime-node"],
  async headers() {
    // The page policy and HSTS are in middleware.ts, as they depend on the request and the running environment.
    return [
      { source: "/(.*)", headers: BASE_SECURITY_HEADERS },
      { source: "/api/(.*)", headers: API_HEADERS },
      // Phase 1: the service worker is checked for a new version on every visit, never served from a cache.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
};

export default nextConfig;
