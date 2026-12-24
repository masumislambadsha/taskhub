import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { bodyRejectionResponse, checkBodyHeaders } from "@/lib/body-limits";
import { corsHeaders } from "@/lib/cors";
import { cleanDeviceId, DEVICE_COOKIE, deviceCookieOptions, LEGACY_DEVICE_COOKIE, newDeviceCookie, readDeviceCookie } from "@/lib/device-cookie";
import { contentSecurityPolicy, generateNonce, REPORTING_ENDPOINTS } from "@/lib/security-headers";

/**
 * Runs before every page and API request (this is what Next.js 16 calls a proxy; it used to be
 * `middleware.ts`). It does three things:
 *
 * 1. **Content-Security-Policy with a per-request nonce.** The nonce goes in the policy header and
 *    in the `x-nonce` request header; Next.js reads it from the policy and puts it on its own
 *    scripts, and the root layout puts it on the theme script. Every page is rendered per request
 *    (the root layout reads the locale cookie), so nothing is prerendered without a nonce.
 * 2. **CORS** for `/api/` (src/lib/cors.ts), including the preflight answer.
 * 3. **Request size** for `/api/` (src/lib/body-limits.ts), judged from `Content-Length`.
 * 4. **The device cookie** (src/lib/device-cookie.ts, roadmap 3.2): a visitor with no valid one gets
 *    a random ID in an httpOnly cookie. A client that already sends a valid `x-device-id` header and
 *    keeps no cookie (mobile, API) is left on the header, so its ID does not change halfway.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const cors = isApi ? corsHeaders(pathname, req.headers.get("origin")) : {};

  if (isApi && req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: cors });
  }

  if (isApi) {
    const rejection = checkBodyHeaders(req.method, req.headers, pathname);
    if (rejection) {
      const res = bodyRejectionResponse(rejection);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    }
  }

  const nonce = generateNonce();
  const csp = contentSecurityPolicy({
    production: process.env.NODE_ENV === "production",
    socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL,
    nonce,
  });

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("Reporting-Endpoints", REPORTING_ENDPOINTS);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);

  // A form that another site posts to us (SSLCommerz returning a buyer) arrives without our SameSite=Lax cookies, so a
  // missing device cookie there does not mean that the browser has none, and a new one would replace it.
  const cookiesWithheld = req.method === "POST" && req.headers.get("sec-fetch-site") === "cross-site";
  if (!cookiesWithheld && !readDeviceCookie(req.headers.get("cookie")) && !cleanDeviceId(req.headers.get("x-device-id"))) {
    const issued = newDeviceCookie();
    if (issued) res.cookies.set(DEVICE_COOKIE, issued.value, deviceCookieOptions());
  }
  // The cookie this replaces was readable by page scripts.
  if (req.cookies.has(LEGACY_DEVICE_COOKIE)) res.cookies.set(LEGACY_DEVICE_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

export const config = {
  // Everything except the build's hashed static files and optimised images, which are scripts and
  // pictures that need no policy of their own.
  matcher: ["/((?!_next/static|_next/image|favicon\\.).*)"],
};
