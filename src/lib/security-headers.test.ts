import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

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

  it("connects only to this site, the realtime server (http and ws), the image host and Sentry", () => {
    const c = dir(prod, "connect-src");
    expect(c).toContain("'self'");
    expect(c).toContain("https://chat.example.com");
    expect(c).toContain("wss://chat.example.com");
    expect(c).toContain("https://api.imgbb.com");
    expect(c).toContain("https://*.ingest.sentry.io");
    expect(c).not.toMatch(/localhost|\*(?!\.)|http:\/\//); // no wildcard origin, no plain http in production
  });

  it("allows eval and localhost only outside production", () => {
    expect(dir(prod, "script-src")).not.toContain("unsafe-eval");
    const dev = contentSecurityPolicy({ production: false });
    expect(dir(dev, "script-src")).toContain("'unsafe-eval'");
    expect(dir(dev, "connect-src")).toContain("ws://localhost:*");
  });

  it("ignores a socket URL that is not a URL", () => {
    expect(dir(contentSecurityPolicy({ production: true, socketUrl: "not a url" }), "connect-src")).not.toContain("not a url");
  });
});

describe("security headers", () => {
  const names = (production: boolean) => securityHeaders({ production }).map((h) => h.key);

  it("always sends the framing, sniffing, referrer, permissions and CSP headers", () => {
    for (const key of ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) {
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
