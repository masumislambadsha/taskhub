/**
 * Request size limits for the web app's API (docs/security.md, "Request size and CORS").
 *
 * Next.js route handlers read the whole body into memory with `req.json()`, `req.text()` or
 * `req.formData()` and have no size limit of their own, so the limit is enforced here from the
 * `Content-Length` header, before any route reads a byte:
 *
 * - `src/proxy.ts` applies it to every `/api/` request that has a body;
 * - the routes that read a body before they can check anything else (uploads, webhooks, token
 *   sign-in) call `rejectOversizedBody` too, so they stay safe even if the proxy is bypassed.
 *
 * A body sent without a length (chunked) is refused with 411 on API routes: every browser, the
 * mobile app, Nginx (which buffers request bodies and forwards a length) and the payment
 * providers send one, and without it a size cannot be checked before reading. Node's HTTP parser
 * never delivers more bytes than `Content-Length` declares, so the header cannot be used to smuggle
 * a larger body. Nginx adds `client_max_body_size 10m` in front of this (deploy/nginx/taskhub.conf);
 * the limits here are tighter on purpose.
 */

import { MAX_UPLOAD_BYTES } from "./upload-limits";

const KIB = 1024;
const MIB = 1024 * KIB;

/** Every API route that is not listed below: JSON. Largest legitimate body is a few KiB. */
export const DEFAULT_BODY_LIMIT = 1 * MIB;

/**
 * Routes that take a file: the file itself (`MAX_UPLOAD_BYTES`) and a little for the multipart envelope around it.
 * Together they stay under the 4.5 MB at which Vercel refuses a request before our code runs.
 */
export const UPLOAD_BODY_LIMIT = MAX_UPLOAD_BYTES + 256 * KIB;

/** The bulk task CSV is at most 2,000,000 characters (see the route's schema); allow for JSON escaping and UTF-8. */
export const BULK_BODY_LIMIT = 4 * MIB;

/** CSP violation reports (src/lib/csp-report.ts): a report is under 2 KiB, a batch is at most 20 of them. */
export const CSP_REPORT_BODY_LIMIT = 16 * KIB;

/** Different limits for the few routes that need them (most larger, the public report endpoint smaller). Everything else gets `DEFAULT_BODY_LIMIT`. */
export const ROUTE_BODY_LIMITS: Readonly<Record<string, number>> = {
  "/api/v1/uploads/imgbb": UPLOAD_BODY_LIMIT,
  "/api/v1/worker/application/document": UPLOAD_BODY_LIMIT,
  "/api/v1/tasks/bulk": BULK_BODY_LIMIT,
  "/api/v1/csp-report": CSP_REPORT_BODY_LIMIT,
};

export function bodyLimitFor(pathname: string): number {
  return ROUTE_BODY_LIMITS[pathname.replace(/\/+$/, "")] ?? DEFAULT_BODY_LIMIT;
}

const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface BodyRejection {
  status: 411 | 413 | 400;
  error: string;
}

/**
 * Whether a request may be read at all, judged from its headers alone. `null` means go ahead.
 * `limit` defaults to the one for the path.
 */
export function checkBodyHeaders(method: string, headers: Headers, pathname: string, limit = bodyLimitFor(pathname)): BodyRejection | null {
  if (!BODY_METHODS.has(method.toUpperCase())) return null;
  const length = headers.get("content-length");
  if (length === null) {
    // No length and no body marker: an empty request (a bodiless POST or DELETE), which is fine.
    return /chunked/i.test(headers.get("transfer-encoding") ?? "")
      ? { status: 411, error: "A Content-Length header is required." }
      : null;
  }
  if (!/^\d+$/.test(length.trim())) return { status: 400, error: "Invalid Content-Length header." };
  if (Number(length) > limit) return { status: 413, error: `The request body is larger than ${Math.round(limit / KIB)} KiB.` };
  return null;
}

/** The JSON response for a rejection. */
export function bodyRejectionResponse(r: BodyRejection): Response {
  return Response.json({ error: r.status === 413 ? "PAYLOAD_TOO_LARGE" : r.status === 411 ? "LENGTH_REQUIRED" : "BAD_REQUEST", message: r.error }, { status: r.status });
}

/** For routes: a 4xx response when the request's declared size is not acceptable, else `null`. */
export function rejectOversizedBody(req: Request, limit?: number): Response | null {
  const url = new URL(req.url);
  const r = checkBodyHeaders(req.method, req.headers, url.pathname, limit);
  return r ? bodyRejectionResponse(r) : null;
}
