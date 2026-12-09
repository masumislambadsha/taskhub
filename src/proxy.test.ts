import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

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
