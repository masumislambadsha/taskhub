/**
 * Security headers for every response (applied in next.config.ts).
 *
 * The CSP limits where scripts, connections, frames and forms can go. It still allows inline
 * scripts and styles, because Next.js writes small inline bootstrap scripts and a nonce-based
 * policy has not been set up: that is the weak point of this policy, and it is listed in
 * docs/security.md. Everything else is strict: no plugins, no framing, same-origin forms,
 * connections only to this site, the realtime server, the image host and Sentry.
 */
export interface HeaderEnv {
  production: boolean;
  /** The realtime server's URL (NEXT_PUBLIC_SOCKET_URL), if any. */
  socketUrl?: string;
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

export function contentSecurityPolicy(env: HeaderEnv): string {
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
    "script-src": ["'self'", "'unsafe-inline'", ...(env.production ? [] : ["'unsafe-eval'"])],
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
  };
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

export function securityHeaders(env: HeaderEnv): Array<{ key: string; value: string }> {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(env) },
    // Two years, including subdomains. Only in production, where the site is served over HTTPS.
    ...(env.production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
}
