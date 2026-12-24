import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, CSP_REPORT_PATH, generateNonce, REPORTING_ENDPOINTS, securityHeaders } from "./security-headers";

const dir = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("content security policy", () => {
  const prod = contentSecurityPolicy({ production: true, socketUrl: "https://chat.example.com/socket.io" });

  it("forbids plugins, framing and foreign forms or base URLs", () => {
    expect(dir(prod, "object-src")).toBe("object-src 'none'");
    expect(dir(prod, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(dir(prod, "form-action")).toBe("form-action 'self'");
    expect(dir(prod, "base-uri")).toBe("base-uri 'self'");
    expect(dir(prod, "default-src")).toBe("default-src 'self'");
  });

  it("connects only to this site, the realtime server (http and ws) and Sentry", () => {
    const c = dir(prod, "connect-src");
    expect(c).toContain("'self'");
    expect(c).toContain("https://chat.example.com");
    expect(c).toContain("wss://chat.example.com");
    // Pictures go through our own server, which cleans them: the browser has no business with the picture host.
    expect(c).not.toContain("imgbb");
    expect(c).toContain("https://*.ingest.sentry.io");
    expect(c).not.toMatch(/localhost|\*(?!\.)|http:\/\//); // no wildcard origin, no plain http in production
  });

  it("allows eval and localhost only outside production", () => {
    expect(dir(prod, "script-src")).not.toContain("unsafe-eval");
    const dev = contentSecurityPolicy({ production: false });
    expect(dir(dev, "script-src")).toContain("'unsafe-eval'");
    expect(dir(dev, "connect-src")).toContain("ws://localhost:*");
  });

  it("allows only scripts with the request's nonce, and never 'unsafe-inline' for scripts", () => {
    const nonce = generateNonce();
    const csp = contentSecurityPolicy({ production: true, nonce });
    const script = dir(csp, "script-src");
    expect(script).toBe(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
    // Without a nonce no inline script can run at all (not even a nonce-less fallback).
    expect(dir(contentSecurityPolicy({ production: true }), "script-src")).toBe("script-src 'self'");
  });

  it("keeps style-src permissive on purpose (server-rendered style attributes cannot carry a nonce)", () => {
    expect(dir(prod, "style-src")).toContain("'unsafe-inline'");
  });

  it("reports violations to the same-origin endpoint with report-to, and report-uri as the fallback", () => {
    for (const csp of [prod, contentSecurityPolicy({ production: false }), contentSecurityPolicy({ production: true, nonce: generateNonce() })]) {
      expect(dir(csp, "report-uri")).toBe("report-uri /api/v1/csp-report");
      expect(dir(csp, "report-to")).toBe("report-to csp-endpoint");
    }
    // The group named by report-to is the one Reporting-Endpoints defines, and its URL is the one report-uri uses.
    expect(REPORTING_ENDPOINTS).toBe(`csp-endpoint="${CSP_REPORT_PATH}"`);
    expect(CSP_REPORT_PATH).toBe("/api/v1/csp-report");
  });

  it("keeps every directive it had before reporting was added", () => {
    const names = prod.split("; ").map((d) => d.split(" ")[0]);
    expect(names).toEqual(["default-src", "script-src", "style-src", "img-src", "font-src", "connect-src", "media-src", "worker-src", "object-src", "base-uri", "form-action", "frame-ancestors", "report-uri", "report-to"]);
  });

  it("ignores a socket URL that is not a URL", () => {
    expect(dir(contentSecurityPolicy({ production: true, socketUrl: "not a url" }), "connect-src")).not.toContain("not a url");
  });
});

describe("nonce", () => {
  it("is different on every call, long enough to be unguessable, and a valid base64 token", () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateNonce()));
    expect(seen.size).toBe(200);
    for (const n of seen) {
      expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/); // 16 bytes
      // Next.js rejects a nonce with characters that could break out of the attribute.
      expect(n).not.toMatch(/[\s"'<>&;]/);
    }
  });

  it("appears in the policy exactly once per call and differs between policies", () => {
    const a = contentSecurityPolicy({ production: true, nonce: generateNonce() });
    const b = contentSecurityPolicy({ production: true, nonce: generateNonce() });
    expect(a).not.toBe(b);
    expect(a.match(/'nonce-/g)).toHaveLength(1);
  });
});

describe("security headers", () => {
  const names = (production: boolean) => securityHeaders({ production }).map((h) => h.key);

  it("always sends the framing, sniffing, referrer and permissions headers (the CSP is per request, in the proxy)", () => {
    expect(names(true)).not.toContain("Content-Security-Policy");
    for (const key of ["X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) {
      expect(names(false)).toContain(key);
      expect(names(true)).toContain(key);
    }
    const byKey = Object.fromEntries(securityHeaders({ production: true }).map((h) => [h.key, h.value]));
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    // Calls need the microphone and camera for this site only, never for embedded pages.
    expect(byKey["Permissions-Policy"]).toContain("camera=(self)");
    expect(byKey["Permissions-Policy"]).toContain("microphone=(self)");
    expect(byKey["Permissions-Policy"]).toContain("geolocation=()");
  });

  it("sends HSTS in production only", () => {
    expect(names(true)).toContain("Strict-Transport-Security");
    expect(names(false)).not.toContain("Strict-Transport-Security");
    const hsts = securityHeaders({ production: true }).find((h) => h.key === "Strict-Transport-Security")!.value;
    expect(hsts).toMatch(/max-age=63072000/);
  });
});
