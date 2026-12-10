/**
 * Security headers.
 *
 * The static ones (framing, sniffing, referrer, permissions, HSTS) are applied to every response
 * from next.config.ts. The Content-Security-Policy is built per request in `src/proxy.ts`,
 * because its script rule carries a fresh nonce:
 *
 *   script-src 'self' 'nonce-<random>' 'strict-dynamic'
 *
 * Only scripts that carry the request's nonce run (Next.js adds it to its own scripts, and the
 * root layout adds it to the theme script), and `'strict-dynamic'` lets those scripts load the
 * chunks they need. An injected `<script>` or `onerror=` handler has no nonce and is blocked.
 *
 * Styles stay `'unsafe-inline'` on purpose: React server-renders `style="..."` attributes (HeroUI,
 * framer-motion, Tailwind arbitrary values) and nonces do not apply to attributes, and some
 * libraries add `<style>` tags at runtime without a nonce. A style injection is a much smaller risk
 * than a script injection, and breaking the layout of every page is not worth that trade. See
 * docs/security.md. Everything else is strict: no plugins, no framing, same-origin forms,
 * connections only to this site, the realtime server, the image host and Sentry. Violations are reported
 * to `/api/v1/csp-report` (`report-to` with `Reporting-Endpoints`, and `report-uri` as the fallback).
 */
/** Where browsers send violation reports (src/app/api/v1/csp-report/route.ts). A relative URL, so it works on any host. */
export const CSP_REPORT_PATH = "/api/v1/csp-report";
/** The group name `report-to` refers to; defined by the `Reporting-Endpoints` header. */
export const CSP_REPORT_GROUP = "csp-endpoint";
/** The `Reporting-Endpoints` header value (a structured-field dictionary), sent with every page and API response. */
export const REPORTING_ENDPOINTS = `${CSP_REPORT_GROUP}="${CSP_REPORT_PATH}"`;

export interface HeaderEnv {
  production: boolean;
  /** The realtime server's URL (NEXT_PUBLIC_SOCKET_URL), if any. */
  socketUrl?: string;
}

export interface CspEnv extends HeaderEnv {
  /** The per-request nonce from `generateNonce()`. Without one, inline scripts stay blocked. */
  nonce?: string;
}

/** A fresh, unguessable nonce: 16 random bytes, base64. Works in the Node and Edge runtimes. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** The origin for http(s) as well as its websocket twin, because Socket.io connects with both. */
function withWebsocket(o: string): string[] {
  return [o, o.replace(/^http/, "ws")];
}

export function contentSecurityPolicy(env: CspEnv): string {
  const socket = origin(env.socketUrl);
  const connect = [
    "'self'",
    ...(socket ? withWebsocket(socket) : []),
    "https://api.imgbb.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.us.sentry.io",
    // The dev server talks to itself over a websocket for hot reload.
    ...(env.production ? [] : ["ws://localhost:*", "http://localhost:*"]),
  ];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      ...(env.nonce ? [`'nonce-${env.nonce}'`, "'strict-dynamic'"] : []),
      // Next.js dev mode evaluates code for error overlays and hot reload; production never needs it.
      ...(env.production ? [] : ["'unsafe-eval'"]),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": connect,
    "media-src": ["'self'", "blob:", "https:"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    // Violation reports. Browsers that know `report-to` use it (and ignore `report-uri`); older ones fall back to `report-uri`.
    "report-uri": [CSP_REPORT_PATH],
    "report-to": [CSP_REPORT_GROUP],
  };
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

/** The headers that do not change per request. The CSP is not here: `src/proxy.ts` sets it with a nonce. */
export function securityHeaders(env: HeaderEnv): Array<{ key: string; value: string }> {
  return [
    // Two years, including subdomains. Only in production, where the site is served over HTTPS.
    ...(env.production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
}
