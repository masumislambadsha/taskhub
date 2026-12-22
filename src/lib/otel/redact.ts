/**
 * Scrubs sensitive query strings from span attributes before they leave the process. Next.js makes the request spans
 * itself and records the URL, which for `/verify-email?token=`, `/reset-password?token=` or an OAuth callback
 * (`?code=`) carries a one-time secret, and for the search routes the user's search text. This file has no imports so
 * the "tracing off" path stays free.
 */
const SENSITIVE = new Set([
  "token", "code", "state", "q", "query", "search", "s", "key", "api_key", "apikey", "secret", "password", "pass",
  "access_token", "refresh_token", "id_token", "session", "sig", "signature", "email", "otp", "hash",
]);
const URL_ATTRS = new Set(["http.url", "url.full", "http.target", "url.path_and_query", "next.url", "http.request.url"]);
const QUERY_ATTRS = new Set(["url.query", "http.query", "http.url.query"]);
export const REDACTED = "[redacted]";

function sensitiveName(name: string): boolean {
  let n = name;
  try {
    n = decodeURIComponent(name);
  } catch {
    /* keep the raw name */
  }
  n = n.toLowerCase();
  return SENSITIVE.has(n) || /token|secret|password|passwd|signature|api[-_]?key/.test(n);
}

/** `a=1&token=x` becomes `a=1&token=[redacted]`. Works on a bare query string (with or without `?`). */
export function redactQueryString(query: string): string {
  const lead = query.startsWith("?") ? "?" : "";
  const body = lead ? query.slice(1) : query;
  return (
    lead +
    body
      .split("&")
      .map((pair) => {
        if (!pair) return pair;
        const eq = pair.indexOf("=");
        const name = eq === -1 ? pair : pair.slice(0, eq);
        return sensitiveName(name) ? `${name}=${REDACTED}` : pair;
      })
      .join("&")
  );
}

/** Redacts the query (and fragment) of a URL or path-and-query, keeping everything else. */
export function redactUrl(url: string): string {
  const hash = url.indexOf("#");
  const noHash = hash === -1 ? url : url.slice(0, hash);
  const q = noHash.indexOf("?");
  if (q === -1) return noHash;
  return noHash.slice(0, q) + redactQueryString(noHash.slice(q));
}

/** Scrubs the attributes object in place (the SDK's `attributes` is a plain object); returns it. */
export function scrubSpanAttributes<T extends Record<string, unknown>>(attributes: T): T {
  const a = attributes as Record<string, unknown>;
  for (const key of Object.keys(a)) {
    const v = a[key];
    if (typeof v !== "string") continue;
    if (URL_ATTRS.has(key)) a[key] = redactUrl(v);
    else if (QUERY_ATTRS.has(key)) a[key] = redactQueryString(v);
    else if (/^http\.(request\.)?header\.(authorization|cookie|set-cookie)$/i.test(key)) a[key] = REDACTED;
  }
  return attributes;
}

/** A span processor that scrubs each span as it ends, before the batch processor sees it. */
export function redactingProcessor<P extends { onStart(...a: never[]): void; onEnd(span: { attributes: Record<string, unknown> }): void; forceFlush(): Promise<void>; shutdown(): Promise<void> }>(inner: P) {
  return {
    onStart: (...args: Parameters<P["onStart"]>) => (inner.onStart as (...a: unknown[]) => void)(...args),
    onEnd(span: { attributes: Record<string, unknown> }) {
      try {
        scrubSpanAttributes(span.attributes);
      } catch {
        /* never let scrubbing break export */
      }
      inner.onEnd(span);
    },
    forceFlush: () => inner.forceFlush(),
    shutdown: () => inner.shutdown(),
  };
}
