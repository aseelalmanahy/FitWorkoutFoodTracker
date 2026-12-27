// The workout-only release: a real deployment has no Food/Nutrition, whatever else is set, and a new food route or page
// can't be left open by accident. The real route handlers and middleware run here; the database is a tripwire.
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";
import { isNutritionPath, nutritionEnabled } from "./release-scope";
import { REVIEW_DATABASE } from "./production-config";

const touched = vi.hoisted(() => ({ db: 0, notFound: 0 }));
vi.mock("@/lib/server/db", () => ({ prisma: new Proxy({}, { get: () => { touched.db++; throw new Error("the database was reached"); } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), notFound: () => { touched.notFound++; throw new Error("NOT_FOUND"); } }));

const REAL = { NODE_ENV: "production", APP_ORIGIN: "https://app.example.invalid", DATABASE_URL: "postgresql://fit_app:a-long-random-password@db.example.invalid:5432/fitworkoutfoodtracker?sslmode=require", TRUST_PROXY_HOPS: "1" };
const TEST_SERVER = { NODE_ENV: "production", FIT_LOCAL_TEST_SERVER: "1", DATABASE_URL: "postgresql://u:p@localhost:5432/fitdb_test" };

describe("who has nutrition", () => {
  it("never a real deployment, whatever else is set", () => {
    expect(nutritionEnabled(REAL)).toBe(false);
    for (const over of [{ RELEASE_SCOPE: "full" }, { RELEASE_SCOPE: "" }, { RELEASE_SCOPE: "workout-only" }, { FDC_API_KEY: "k" }, { LABEL_OCR: "local", MEAL_RECOGNITION: "local" }, { FIT_LOCAL_TEST_SERVER: "1" }, { FIT_LOCAL_REVIEW_SERVER: "1" }]) {
      expect(nutritionEnabled({ ...REAL, ...over }), JSON.stringify(over)).toBe(false);
    }
  });
  it("nor a server that doesn't say what it is", () => {
    expect(nutritionEnabled({})).toBe(false);
    expect(nutritionEnabled({ NODE_ENV: "staging" })).toBe(false);
  });
  it("development, this machine's test databases and the review server keep it", () => {
    expect(nutritionEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(nutritionEnabled(TEST_SERVER)).toBe(true);
    expect(nutritionEnabled({ NODE_ENV: "production", FIT_LOCAL_REVIEW_SERVER: "1", APP_ORIGIN: "http://localhost:3401", DATABASE_URL: `postgresql://u:p@localhost:5432/${REVIEW_DATABASE}` })).toBe(true);
  });
  it("RELEASE_SCOPE only ever removes it", () => {
    expect(nutritionEnabled({ NODE_ENV: "development", RELEASE_SCOPE: "workout-only" })).toBe(false);
    expect(nutritionEnabled({ ...TEST_SERVER, RELEASE_SCOPE: "workout-only" })).toBe(false);
    expect(nutritionEnabled({ ...TEST_SERVER, RELEASE_SCOPE: "full" })).toBe(false);
  });
});

describe("which addresses are nutrition", () => {
  it.each(["/nutrition", "/nutrition/", "/nutrition/add", "/Nutrition", "/%6eutrition/scan", "//nutrition", "/api/foods", "/api/foods/abc", "/api/nutrition/day", "/API/Foods/search"])("%s is", (p) => expect(isNutritionPath(p)).toBe(true));
  it.each(["/", "/dashboard", "/workouts", "/progress/weight", "/api/weight", "/api/workouts/import/ocr", "/api/account/export", "/nutritionist", "/api/foodstuff", "/%"])("%s isn't", (p) => expect(isNutritionPath(p)).toBe(false));
});

const APP = path.join(process.cwd(), "src", "app");
const files = (dir: string, name: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name), name) : e.name === name ? [path.join(dir, e.name)] : []));
const urlOf = (file: string) => "/" + path.relative(APP, path.dirname(file)).split(path.sep).filter((s) => !s.startsWith("(")).map((s) => s.replace(/^\[\w+\]$/, "x1")).join("/");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

describe("on a real deployment", () => {
  beforeEach(() => { for (const [k, v] of Object.entries(REAL)) vi.stubEnv(k, v); touched.db = 0; touched.notFound = 0; });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const apis = [...files(path.join(APP, "api", "foods"), "route.ts"), ...files(path.join(APP, "api", "nutrition"), "route.ts")];
  it("there are food APIs to check", () => expect(apis.length).toBeGreaterThanOrEqual(14));
  it.each(apis.map((f) => [urlOf(f), f]))("%s: every method is 404, before sign-in, the body or the database", async (url, file) => {
    const fetched = vi.fn(); vi.stubGlobal("fetch", fetched);
    const mod = await import(/* @vite-ignore */ file) as Record<string, (req: NextRequest, ctx: unknown) => Promise<Response>>;
    const methods = METHODS.filter((m) => mod[m]);
    expect(methods.length).toBeGreaterThan(0);
    for (const method of methods) {
      const res = await mod[method](new NextRequest(`https://app.example.invalid${url}`, { method, headers: { Origin: REAL.APP_ORIGIN, Cookie: "fit_session=x" }, ...(method === "GET" ? {} : { body: "{}" }) }), { params: Promise.resolve({ id: "x1", code: "x1" }) });
      expect(res.status, method).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
    expect(touched.db).toBe(0);
    expect(fetched).not.toHaveBeenCalled();
  });

  const pages = files(path.join(APP, "(app)", "nutrition"), "page.tsx");
  it("there are food pages to check", () => expect(pages.length).toBeGreaterThanOrEqual(6));
  it.each(pages.map((f) => [urlOf(f), f]))("%s is not found, in the middleware and in the page itself", (url, file) => {
    for (const cookie of ["", "fit_session=x"]) {
      const res = middleware(new NextRequest(`https://app.example.invalid${url}`, { headers: { cookie } }));
      expect(res.status).toBe(404);
      expect(new URL(res.headers.get("x-middleware-rewrite")!).pathname).toBe("/not-in-this-release");
      expect(res.headers.get("content-security-policy")).toContain("nonce-");
    }
    // The page's own check is its first line, before it reads anything. (Pages are JSX, which these tests can't import.)
    expect(fs.readFileSync(file, "utf8")).toMatch(/export default async function \w+\([^\n]*\{\r?\n {2}requireNutrition\(\);/);
  });

  it("the check the pages make says not found", async () => {
    const { requireNutrition } = await import("./require-nutrition");
    expect(() => requireNutrition()).toThrow("NOT_FOUND");
    vi.stubEnv("NODE_ENV", "development");
    expect(() => requireNutrition()).not.toThrow();
  });

  it("a food database is never called, even by code that gets as far as trying", async () => {
    const fetched = vi.fn(); vi.stubGlobal("fetch", fetched);
    const { fetchJson } = await import("./foods/http");
    await expect(fetchJson("USDA", "https://api.nal.usda.gov/fdc/v1/foods/search")).rejects.toMatchObject({ kind: "not_configured" });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("the rest of the app isn't affected", () => {
    for (const p of ["/dashboard", "/workouts", "/progress/weight", "/profile", "/account"]) {
      const res = middleware(new NextRequest(`https://app.example.invalid${p}`, { headers: { cookie: "fit_session=x" } }));
      expect(res.status, p).toBe(200);
      expect(res.headers.get("x-middleware-rewrite"), p).toBeNull();
    }
  });
});

describe("the way in", () => {
  const src = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  it("no page or component outside Food/Nutrition links to it, except those told whether this release has it", () => {
    const all = ["src/app", "src/components"].flatMap((d) => fs.readdirSync(d, { recursive: true, encoding: "utf8" }).map((f) => path.join(d, f).split(path.sep).join("/")))
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && !/\/nutrition\/|\/api\/(foods|nutrition)\//.test(f));
    const linking = all.filter((f) => /["'`]\/(api\/)?(nutrition|foods)\b/.test(src(f))).sort();
    expect(linking).toEqual(["src/components/bottom-nav.tsx", "src/components/profile/profile-form.tsx"]);
    for (const f of linking) expect(src(f)).toMatch(/nutrition = false/);
  });
});
