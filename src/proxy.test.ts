import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { DEVICE_COOKIE, newDeviceCookie } from "@/lib/device-cookie";

const req = (url: string, init: { method?: string; headers?: Record<string, string> } = {}) => new NextRequest(`http://localhost:3000${url}`, init);
const nonceOf = (csp: string) => csp.match(/'nonce-([^']+)'/)?.[1];

describe("proxy: content security policy", () => {
  it("sends a CSP with a nonce, and a different one for every request", () => {
    const a = proxy(req("/login")).headers.get("content-security-policy")!;
    const b = proxy(req("/login")).headers.get("content-security-policy")!;
    expect(nonceOf(a)).toBeTruthy();
    expect(nonceOf(a)).not.toBe(nonceOf(b));
    expect(a).toContain("'strict-dynamic'");
    expect(a).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it("hands the same nonce to the page through the request headers Next.js reads", () => {
    const res = proxy(req("/worker/dashboard"));
    const csp = res.headers.get("content-security-policy")!;
    // NextResponse.next({ request: { headers } }) writes the overrides under this prefix.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonceOf(csp));
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
  });

  it("defines the reporting endpoint the policy's report-to names", () => {
    const res = proxy(req("/login"));
    expect(res.headers.get("reporting-endpoints")).toBe('csp-endpoint="/api/v1/csp-report"');
    expect(res.headers.get("content-security-policy")).toContain("report-to csp-endpoint");
  });

  it("is also set on API responses", () => {
    expect(proxy(req("/api/docs")).headers.get("content-security-policy")).toContain("object-src 'none'");
  });
});

describe("proxy: API CORS and size", () => {
  it("answers a preflight from an unknown origin with no allow-origin header", () => {
    const res = proxy(req("/api/v1/wallet", { method: "OPTIONS", headers: { origin: "https://evil.test" } }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers a preflight for the MCP endpoint with *", () => {
    const res = proxy(req("/api/mcp", { method: "OPTIONS", headers: { origin: "https://inspector.test" } }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-headers")).toContain("Mcp-Session-Id");
  });

  it("refuses an oversized declared body before the route runs (413) and a chunked one (411)", async () => {
    const big = proxy(req("/api/v1/tasks", { method: "POST", headers: { "content-length": String(2 * 1024 * 1024) } }));
    expect(big.status).toBe(413);
    expect((await big.json()).error).toBe("PAYLOAD_TOO_LARGE");
    const chunked = proxy(req("/api/v1/tasks", { method: "POST", headers: { "transfer-encoding": "chunked" } }));
    expect(chunked.status).toBe(411);
  });

  it("lets a body inside the limit through, and does not apply API rules to pages", () => {
    expect(proxy(req("/api/v1/tasks", { method: "POST", headers: { "content-length": "200" } })).status).toBe(200);
    const page = proxy(req("/login", { method: "POST", headers: { "content-length": "99999999" } }));
    expect(page.status).toBe(200);
    expect(page.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("proxy: device cookie", () => {
  const setCookies = (res: Response) => res.headers.getSetCookie();
  const deviceSetCookie = (res: Response) => setCookies(res).find((c) => c.startsWith(`${DEVICE_COOKIE}=`));

  it("gives a visitor with no device cookie a random httpOnly SameSite=Lax cookie that lasts 400 days", () => {
    const a = deviceSetCookie(proxy(req("/login")))!;
    const b = deviceSetCookie(proxy(req("/login")))!;
    expect(a).toBeTruthy();
    expect(a).toMatch(/HttpOnly/i);
    expect(a).toMatch(/SameSite=lax/i);
    expect(a).toMatch(/Path=\//);
    expect(a).toMatch(/Max-Age=34560000/);
    expect(a.split(";")[0]).not.toBe(b.split(";")[0]);
  });

  it("is Secure in production only", () => {
    const prev = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string>).NODE_ENV = "production";
      process.env.AUTH_SECRET = process.env.AUTH_SECRET || "proxy-test-secret";
      expect(deviceSetCookie(proxy(req("/login")))).toMatch(/; Secure/i);
    } finally {
      (process.env as Record<string, string>).NODE_ENV = prev;
    }
    expect(deviceSetCookie(proxy(req("/login")))).not.toMatch(/; Secure/i);
  });

  it("keeps a valid cookie as it is (no new Set-Cookie), including on API calls and after sign-out", () => {
    const { value } = newDeviceCookie()!;
    expect(deviceSetCookie(proxy(req("/worker/dashboard", { headers: { cookie: `${DEVICE_COOKIE}=${value}` } })))).toBeUndefined();
    expect(deviceSetCookie(proxy(req("/api/v1/auth/session", { headers: { cookie: `${DEVICE_COOKIE}=${value}` } })))).toBeUndefined();
  });

  it("replaces a forged cookie with a new one the server signed", () => {
    const res = proxy(req("/login", { headers: { cookie: `${DEVICE_COOKIE}=abcdefgh-1234.forgedsignature` } }));
    expect(deviceSetCookie(res)).toBeTruthy();
    expect(deviceSetCookie(res)).not.toContain("abcdefgh-1234");
  });

  it("leaves a client that sends its own valid x-device-id header and keeps no cookies on the header", () => {
    expect(deviceSetCookie(proxy(req("/api/v1/tasks", { headers: { "x-device-id": "mobile-device-12345" } })))).toBeUndefined();
  });

  it("does not replace the device cookie when another site posts a form to us, because the browser leaves the cookie out", () => {
    const from = (site: string, method: string) => deviceSetCookie(proxy(req("/api/sslcommerz/success", { method, headers: { "sec-fetch-site": site, "content-length": "10" } })));
    expect(from("cross-site", "POST")).toBeUndefined();
    // A link from another site does carry the cookie, so without one this is a new visitor. So is a post from our own pages.
    expect(from("cross-site", "GET")).toBeTruthy();
    expect(from("same-origin", "POST")).toBeTruthy();
  });

  it("removes the old script-readable th_did cookie", () => {
    const old = setCookies(proxy(req("/login", { headers: { cookie: "th_did=11112222-3333" } }))).find((c) => c.startsWith("th_did="));
    expect(old).toMatch(/Max-Age=0/);
  });
});
