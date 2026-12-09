/**
 * CORS for the web app's API (docs/security.md, "Request size and CORS").
 *
 * Before this, every `/api/` response said `Access-Control-Allow-Origin: *`. That is only right
 * for the routes meant to be called from other sites with a token, so now:
 *
 * - **Open** (`*`): the MCP endpoint, the OpenAPI document, the health probe and the external API
 *   (`/api/v1/external`, API-key authenticated). They carry no cookies, so a page on another site
 *   gets nothing it could not get by sending the same bearer token itself.
 * - **Everything else** answers only the origins in `allowedOrigins()` (this site's own URL plus
 *   `CORS_ALLOWED_ORIGINS`, comma separated), echoing the single matching origin with
 *   `Vary: Origin`. Any other origin gets no CORS headers, so its browser blocks the answer.
 *
 * `Access-Control-Allow-Credentials` is never sent, so cookies are never exposed cross-origin.
 * The mobile app and server-to-server callers do not use CORS at all.
 */

/** Paths (exact, or the prefix before a slash) that any origin may call. */
export const OPEN_CORS_PATHS: readonly string[] = ["/api/mcp", "/api/openapi", "/api/health", "/api/v1/external"];

export const CORS_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
export const CORS_HEADERS = "Content-Type, Authorization, Accept, Mcp-Session-Id, Mcp-Protocol-Version";

export function isOpenCorsPath(pathname: string): boolean {
  return OPEN_CORS_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** The origins that may call the cookie and token routes: this site and any in `CORS_ALLOWED_ORIGINS`. */
export function allowedOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const list = [env.NEXT_PUBLIC_APP_URL, env.NEXTAUTH_URL, ...(env.CORS_ALLOWED_ORIGINS ?? "").split(",")]
    .map(originOf)
    .filter((o): o is string => o !== null);
  return [...new Set(list)];
}

/** The CORS headers for a response to this request (an empty object when the origin is not allowed). */
export function corsHeaders(pathname: string, origin: string | null, env?: Record<string, string | undefined>): Record<string, string> {
  const common = { "Access-Control-Allow-Methods": CORS_METHODS, "Access-Control-Allow-Headers": CORS_HEADERS };
  if (isOpenCorsPath(pathname)) return { "Access-Control-Allow-Origin": "*", ...common };
  if (origin && allowedOrigins(env).includes(origin)) {
    return { "Access-Control-Allow-Origin": origin, Vary: "Origin", ...common };
  }
  // Same answer for every other origin, but the cache must not reuse it for an allowed one.
  return { Vary: "Origin" };
}
