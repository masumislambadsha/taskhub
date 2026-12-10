import type { MethodScan } from "./scan-statuses";

/**
 * Where the error statuses of the OpenAPI document come from (roadmap 4.7).
 *
 * 1. `scan-statuses.ts` reads each documented route's source for the statuses it can answer with.
 * 2. A few routes pick the status at run time from a table or a library result; the scanner cannot read
 *    those, so each one is listed in `REVIEWED_DYNAMIC` with the statuses a person found by reading the
 *    code. `statuses.test.ts` fails when a route has a computed status and no entry here, and when an
 *    entry here no longer matches a computed status in the code.
 * 3. `route-statuses.ts` is the result for each operation, written by `npm run openapi:statuses`
 *    (so the document builder, which runs in the app, never reads source files). The test recomputes it
 *    and fails when it differs.
 *
 * Nothing is added "just in case": 400, 401, 403 and 429 are listed for an operation only when its code
 * can really answer with them.
 */

/**
 * What a person found by reading each computed status. Keys are operations; `statuses` are the error
 * statuses the computed expressions can take, `source` says where they are decided.
 */
export const REVIEWED_DYNAMIC: Record<string, { statuses: number[]; source: string }> = {
  "GET /api/health/ready": { statuses: [503], source: "`ok ? 200 : 503`: 200 when MongoDB and Redis answer, otherwise 503" },
  "PATCH /api/v1/submissions/{id}/status": { statuses: [404, 409], source: "`decideSubmission` returns `status: 404 | 409` (src/lib/submission-actions.ts)" },
  "POST /api/v1/api-keys": { statuses: [400, 409], source: "`too_many_keys ? 409 : 400`" },
  "POST /api/v1/disputes": { statuses: [400, 404, 409], source: "the `ERRORS` table in the route: 404 not_found, 409 window_closed, already_disputed, too_many_open, 400 statement_too_short, invalid_evidence" },
  "POST /api/v1/disputes/{id}/buyer-statement": { statuses: [400, 404, 409], source: "the `map` in the route: 404 not_found, 409 too_late, already_answered, 400 statement_too_short" },
  "POST /api/v1/disputes/{id}/withdraw": { statuses: [404, 409], source: "`buyer_missing ? 409 : 404`" },
  "POST /api/v1/submissions/{id}/accept-rejection": { statuses: [404, 409], source: "`buyer_missing ? 409 : 404`" },
  "POST /api/v1/webhooks": { statuses: [400, 409], source: "`too_many ? 409 : 400`" },
  "POST /api/v1/withdrawals": { statuses: [400, 401, 422], source: "the `map` in the route: 400 below_minimum, insufficient_coins, 422 daily_limit, weekly_limit, 401 worker_missing" },
  "POST /api/v1/withdrawals/{id}/confirm": { statuses: [400, 404, 410], source: "the `map` in the route: 404 not_found, 400 invalid_token, 410 expired" },
  "POST /api/v1/worker/application/document": { statuses: [400, 409, 413], source: "the table in the route: 409 not_editable, 413 too_large, 400 bad_type" },
};

/**
 * `src/proxy.ts` refuses a bad `Content-Length` (400), a missing one on a chunked body (411) and a body over the
 * route's limit (413) for every API request that has a body, before the route runs (src/lib/body-limits.ts).
 */
export const PROXY_BODY_STATUSES = [400, 411, 413] as const;

/** The error statuses (400 and above) an operation answers with: what the scanner found, what was reviewed by hand, and the proxy's for requests with a body. */
export function expectedErrorStatuses(operation: string, scan: Pick<MethodScan, "statuses">, hasBody: boolean): number[] {
  const all = new Set<number>([...scan.statuses, ...(REVIEWED_DYNAMIC[operation]?.statuses ?? []), ...(hasBody ? PROXY_BODY_STATUSES : [])]);
  return [...all].filter((s) => s >= 400).sort((a, b) => a - b);
}

/** The text shown for each error status in the document. The error body says which `code` it is. */
export const STATUS_TEXT: Record<number, string> = {
  400: "The request was not valid (see `code` and `error`).",
  401: "Not signed in, or the credentials are not valid.",
  402: "Not enough coins.",
  403: "Signed in, but not allowed (see `code`).",
  404: "Not found, or not yours.",
  409: "The request conflicts with the current state (see `code`).",
  410: "The link has expired.",
  411: "A body without a `Content-Length` header was refused.",
  413: "The body is larger than the route's limit.",
  415: "The file type is not allowed.",
  422: "The request was understood but cannot be done (a repeated Idempotency-Key with a different request, or a validation failure; see `code`).",
  429: "Rate limited. See the Retry-After header.",
  500: "The server failed.",
  502: "A service this route depends on failed.",
  503: "A dependency is unavailable. Try again after the Retry-After delay.",
};
