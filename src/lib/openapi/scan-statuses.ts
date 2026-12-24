/**
 * Finds the HTTP statuses a route handler can answer with, by reading its source (roadmap 4.7).
 * Used by `scripts/openapi-statuses.ts` (prints the table to review) and by `statuses.test.ts` (fails when
 * a documented route answers with a status the OpenAPI document does not list). Not used at runtime.
 *
 * What it recognises, per exported method (GET, POST, ...), plus the module-level code every method shares:
 *
 * - `apiError(code, N)` and `problem(N, ...)` with a number literal;
 * - `NextResponse.json(x, { status: N })`, `Response.json(...)`, `new NextResponse(body, { status: N })`
 *   and `new Response(body, { status: N })`;
 * - the route-local `json(x, N)` helper of the external API;
 * - the shared helpers in `HELPER_STATUSES`, whose statuses were read from their source by hand.
 *
 * When a status is not a literal (`apiError(code, status)` where a library function chose the status),
 * the call is reported under `dynamic` and `statuses.test.ts` requires a hand-reviewed entry for that
 * operation in `statuses.ts`, so a new computed status cannot slip in unnoticed.
 *
 * A method's statuses are those in its own declaration and in every top-level function it mentions, followed
 * transitively (`export const POST = withAuthGuard(handlePOST)` reads `handlePOST`). It over-approximates:
 * a helper shared by two methods counts for both. An extra status only makes a reviewer look; it never hides one.
 */

/** Shared functions that return an error response, and the statuses they can return (read from each helper's source). */
export const HELPER_STATUSES: Readonly<Record<string, readonly number[]>> = {
  /** src/lib/ratelimit.ts */
  rateLimitedResponse: [429],
  /** src/lib/body-limits.ts: 411 (chunked, no length), 413 (over the limit), 400 (bad Content-Length). */
  rejectOversizedBody: [400, 411, 413],
  /** src/lib/worker-verification.ts: 403 `WORKER_NOT_APPROVED`. */
  requireApprovedWorker: [403],
  /** src/lib/email-verification.ts: 403 `EMAIL_NOT_VERIFIED`. */
  requireVerifiedEmail: [403],
  /** src/lib/idempotency.ts: 400 (bad key), 422 (key reused for a different request), 409 (same key still running). */
  withIdempotency: [400, 409, 422],
  /** src/lib/api-keys.ts: 401 (no or unknown key), 403 (suspended account or missing scope), 429 (plan limit). */
  authenticateApiKey: [401, 403, 429],
  /** src/lib/auth-unavailable.ts: 503 when the session check cannot reach the database. */
  serviceUnavailableResponse: [503],
  withAuthGuard: [503],
  /** src/lib/with-request-logging.ts: 503 when the session check cannot reach the database. */
  withRequestLogging: [503],
  /** src/lib/external-api.ts: authenticates the API key and its scope first (401, 403, 429), then 503 as above. */
  apiRoute: [401, 403, 429, 503],
  /** src/lib/roles.ts: 403 `DEMO_READ_ONLY` for the read-only demo admin. */
  refuseDemoAdmin: [403],
  /** src/lib/shared-demo.ts: 403 `DEMO_ACCOUNT_SHARED` or `DEMO_NO_PERSONAL_DETAILS` for the demo accounts everybody shares. */
  refuseSharedDemo: [403],
};

export interface MethodScan {
  /** Statuses found as literals or through a known helper, sorted. */
  statuses: number[];
  /** Calls whose status is computed and must be reviewed by hand, one line each. */
  dynamic: string[];
}

/** The text between the parentheses that open at `open`, split at top-level commas. Strings, templates and nesting are respected. */
export function callArgs(src: string, open: number): string[] {
  const args: string[] = [];
  let depth = 0;
  let cur = "";
  let quote: string | null = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      cur += c;
      if (c === "\\") cur += src[++i] ?? "";
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      cur += c;
    } else if (c === "(" || c === "[" || c === "{") {
      if (depth++ > 0) cur += c;
    } else if (c === ")" || c === "]" || c === "}") {
      if (--depth === 0) {
        if (cur.trim()) args.push(cur.trim());
        return args;
      }
      cur += c;
    } else if (c === "," && depth === 1) {
      args.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  return args;
}

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const lineOf = (src: string, index: number) => src.slice(0, index).split("\n").length;
const isStatus = (s: string | undefined) => !!s && /^\d{3}$/.test(s.trim());

function scanRegion(src: string, region: string, offset: number, out: { found: Set<number>; dynamic: string[] }) {
  const note = (index: number, text: string) => out.dynamic.push(`line ${lineOf(src, offset + index)}: ${text.replace(/\s+/g, " ").slice(0, 90)}`);
  const add = (index: number, expr: string | undefined, call: string) => {
    if (isStatus(expr)) out.found.add(Number(expr));
    else note(index, `${call} with status ${expr ?? "?"}`);
  };

  for (const m of region.matchAll(/\bapiError\(/g)) {
    const args = callArgs(region, m.index + m[0].length - 1);
    add(m.index, args[1], "apiError");
  }
  for (const m of region.matchAll(/\bproblem\(/g)) {
    const args = callArgs(region, m.index + m[0].length - 1);
    add(m.index, args[0], "problem");
  }
  // Response constructors: the status is `status: N` in the options object (second argument).
  for (const m of region.matchAll(/\b(?:NextResponse|Response)\.json\(|new (?:NextResponse|Response)\(/g)) {
    const args = callArgs(region, m.index + m[0].length - 1);
    const init = args[1];
    if (!init) continue; // default 200
    const s = init.match(/\bstatus\s*:\s*([^,}]+)/);
    if (s) add(m.index, s[1].trim(), "response");
    else if (/\bstatus\b/.test(init)) note(m.index, `response with status shorthand ${init}`);
  }
  // The external API's local `json(body, status)`.
  for (const m of region.matchAll(/(?<![.\w])json\(/g)) {
    const args = callArgs(region, m.index + m[0].length - 1);
    if (args[1] !== undefined) add(m.index, args[1], "json");
  }
  for (const [helper, statuses] of Object.entries(HELPER_STATUSES)) {
    if (new RegExp(`(?<![\\w.])${helper}(?:<[^()]*>)?\\(`).test(region)) for (const s of statuses) out.found.add(s);
  }
}

/** Statuses per method of one route file. A file with no recognised method yields an empty object. */
export function scanRouteSource(src: string): Record<string, MethodScan> {
  // Top-level declarations: every line that starts a function or const at column 0 begins a block.
  const starts = [...src.matchAll(/^(?:export )?(?:async function|function|const|let) (\w+)/gm)].map((m) => ({ name: m[1], index: m.index }));
  const blocks = starts.map((b, i) => ({ ...b, end: starts[i + 1]?.index ?? src.length }));
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const methods = blocks.filter((b) => (METHODS as readonly string[]).includes(b.name) && /^export /.test(src.slice(b.index, b.end)));

  const result: Record<string, MethodScan> = {};
  for (const method of methods) {
    // The method's own block, plus every top-level function or const it mentions (`withAuthGuard(handlePOST)`,
    // a local `fail()` helper, ...), followed transitively.
    const seen = new Set<string>([method.name]);
    const queue = [method];
    const own = { found: new Set<number>(), dynamic: [] as string[] };
    while (queue.length) {
      const b = queue.pop()!;
      const text = src.slice(b.index, b.end);
      scanRegion(src, text, b.index, own);
      for (const id of new Set(text.match(/\b[A-Za-z_]\w*\b/g))) {
        const dep = byName.get(id);
        if (dep && !seen.has(id) && !(METHODS as readonly string[]).includes(id)) {
          seen.add(id);
          queue.push(dep);
        }
      }
    }
    result[method.name] = { statuses: [...own.found].sort((x, y) => x - y), dynamic: own.dynamic };
  }
  return result;
}

/** "POST /api/v1/tasks/{id}" -> the route file that serves it, relative to the repository root. */
export function routeFileFor(operation: string): { method: string; file: string } {
  const [method, path] = operation.split(" ");
  return { method, file: `src${path.replace(/^\/api/, "/app/api").replace(/\{(\w+)\}/g, "[$1]")}/route.ts` };
}

/** One operation's scan, read from its route file. */
export function scanOperation(operation: string, read: (file: string) => string): MethodScan & { file: string } {
  const { method, file } = routeFileFor(operation);
  const scan = scanRouteSource(read(file))[method];
  if (!scan) throw new Error(`${operation}: no exported ${method} in ${file}`);
  return { ...scan, file };
}
