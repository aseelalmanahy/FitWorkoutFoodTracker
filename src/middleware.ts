import { NextResponse, type NextRequest } from "next/server";
import { HSTS_VALUE, contentSecurityPolicy, isHttpsProduction } from "@/lib/security-headers";
import { isNutritionPath, nutritionEnabled } from "@/lib/server/release-scope";

const SIGNED_IN_ONLY = ["/dashboard", "/workouts", "/nutrition", "/progress", "/profile", "/onboarding", "/account-restricted", "/account", "/feedback", "/admin"];
const signedInOnly = (path: string) => SIGNED_IN_ONLY.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Every page: a fresh script nonce, its Content Security Policy, and HSTS on an HTTPS deployment. Next.js reads
 * the nonce from the request's policy. Also a cheap bounce for requests with no session cookie: real session
 * validation happens server-side in getCurrentUser().
 */
export function middleware(req: NextRequest) {
  const https = isHttpsProduction(process.env);
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce, { development: process.env.NODE_ENV === "development", https });

  let response: NextResponse;
  if (isNutritionPath(req.nextUrl.pathname) && !nutritionEnabled(process.env)) {
    // A workout-only release has no Food/Nutrition pages: the ordinary "not found" page, signed in or not.
    const headers = new Headers(req.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", policy);
    const page = new URL("/not-in-this-release", req.nextUrl);
    // A server listening on 127.0.0.1 is "localhost" here, so Next.js takes this for another site and requests it. Behind
    // an HTTPS proxy the address says https, which this server doesn't speak itself: a 500 instead of the page.
    if (page.hostname === "localhost") page.protocol = "http:";
    response = NextResponse.rewrite(page, { status: 404, request: { headers } });
  } else if (signedInOnly(req.nextUrl.pathname) && !req.cookies.has("fit_session")) {
    // On the configured public address. req.nextUrl carries the server's own listening address (localhost:<port>);
    // behind an HTTPS proxy (Tailscale Serve, a load balancer) that leaked out as https://localhost:<port>/login, which
    // a phone can't open (found on the phone preview, 2026-11-10). APP_ORIGIN is configuration, never a request header.
    // Next.js requires an absolute Location here. With no APP_ORIGIN (this machine only), the request's own address.
    const appOrigin = process.env.APP_ORIGIN?.replace(/\/$/, "");
    const url = appOrigin ? new URL("/login", appOrigin) : req.nextUrl.clone();
    if (!appOrigin) { url.pathname = "/login"; url.search = ""; }
    response = NextResponse.redirect(url);
  } else {
    const headers = new Headers(req.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", policy);
    response = NextResponse.next({ request: { headers } });
  }
  response.headers.set("Content-Security-Policy", policy);
  if (https) response.headers.set("Strict-Transport-Security", HSTS_VALUE);
  return response;
}

// API routes are left out, as they have their own headers and must not have their upload bodies buffered here.
export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon\\.ico).*)"],
};
