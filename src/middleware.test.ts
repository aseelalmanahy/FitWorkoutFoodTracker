// The signed-out bounce to /login, behind a proxy: the browser must land on the public address, never the server's own.
import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

const saved = process.env.APP_ORIGIN;
afterEach(() => { if (saved === undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN = saved; });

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
