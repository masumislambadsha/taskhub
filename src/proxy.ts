import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { bodyRejectionResponse, checkBodyHeaders } from "@/lib/body-limits";
import { corsHeaders } from "@/lib/cors";
import { contentSecurityPolicy, generateNonce } from "@/lib/security-headers";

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
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}

export const config = {
  // Everything except the build's hashed static files and optimised images, which are scripts and
  // pictures that need no policy of their own.
  matcher: ["/((?!_next/static|_next/image|favicon\\.).*)"],
};
