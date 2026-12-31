// The signed-out bounce to /login, behind a proxy: the browser must land on the public address, never the server's own.
import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

const saved = { APP_ORIGIN: process.env.APP_ORIGIN, RELEASE_SCOPE: process.env.RELEASE_SCOPE };
afterEach(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });

describe("signed-out redirect", () => {
  it("goes to the configured public address, not the server's own listening address (found on the HTTPS phone preview)", () => {
    process.env.APP_ORIGIN = "https://pc.tailnet.ts.net";
    // As Next.js hands it over behind Tailscale Serve: its own address inside, the tailnet name in the headers.
    const req = new NextRequest("https://localhost:3410/nutrition/add?meal=LUNCH", { headers: { host: "pc.tailnet.ts.net", "x-forwarded-proto": "https" } });
    const res = middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://pc.tailnet.ts.net/login");
  });
  it("never takes the address from a request header (a forged Host can't steer it)", () => {
    process.env.APP_ORIGIN = "https://pc.tailnet.ts.net";
    const req = new NextRequest("https://localhost:3410/dashboard", { headers: { host: "evil.example", "x-forwarded-host": "evil.example" } });
    expect(middleware(req).headers.get("location")).toBe("https://pc.tailnet.ts.net/login");
  });
  it("with no public address configured (this machine only), the request's own address, as before", () => {
    delete process.env.APP_ORIGIN;
    const res = middleware(new NextRequest("http://localhost:3000/nutrition?x=1"));
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });
  it("a signed-in request, and a public page, aren't redirected", () => {
    const signedIn = new NextRequest("http://localhost:3410/nutrition", { headers: { cookie: "fit_session=abc" } });
    expect(middleware(signedIn).headers.get("location")).toBeNull();
    expect(middleware(new NextRequest("http://localhost:3410/login")).headers.get("location")).toBeNull();
  });
});

describe("the workout-only release's “not found” page", () => {
  const to = (url: string) => { process.env.RELEASE_SCOPE = "workout-only"; const res = middleware(new NextRequest(url)); return [res.status, res.headers.get("x-middleware-rewrite")]; };
  it("on this machine behind an HTTPS address, is asked for over http: the server itself has no TLS (a 500 on the phone preview, 2026-12-31)", () => {
    expect(to("https://localhost:3410/nutrition")).toEqual([404, "http://localhost:3410/not-in-this-release"]);
    expect(to("https://127.0.0.1:3410/nutrition/add?meal=LUNCH")).toEqual([404, "http://localhost:3410/not-in-this-release"]);
  });
  it("in the production container (0.0.0.0), keeps the request's own origin, which Next.js serves without another request", () => {
    expect(to("https://0.0.0.0:3000/nutrition")).toEqual([404, "https://0.0.0.0:3000/not-in-this-release"]);
    expect(to("http://localhost:3400/nutrition")).toEqual([404, "http://localhost:3400/not-in-this-release"]);
  });
});
