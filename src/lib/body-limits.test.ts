import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BULK_BODY_LIMIT,
  DEFAULT_BODY_LIMIT,
  CSP_REPORT_BODY_LIMIT,
  ROUTE_BODY_LIMITS,
  UPLOAD_BODY_LIMIT,
  bodyLimitFor,
  checkBodyHeaders,
  rejectOversizedBody,
} from "./body-limits";
import { MAX_UPLOAD_BYTES } from "./upload-limits";

const h = (o: Record<string, string>) => new Headers(o);

describe("body limits", () => {
  it("gives uploads and the bulk CSV more room and everything else 1 MiB", () => {
    expect(bodyLimitFor("/api/v1/uploads/imgbb")).toBe(UPLOAD_BODY_LIMIT);
    expect(bodyLimitFor("/api/v1/worker/application/document/")).toBe(UPLOAD_BODY_LIMIT);
    expect(bodyLimitFor("/api/v1/tasks/bulk")).toBe(BULK_BODY_LIMIT);
    expect(bodyLimitFor("/api/v1/tasks")).toBe(DEFAULT_BODY_LIMIT);
    expect(bodyLimitFor("/api/v1/csp-report")).toBe(CSP_REPORT_BODY_LIMIT);
    expect(DEFAULT_BODY_LIMIT).toBe(1024 * 1024);
  });

  it("an upload limit leaves room for the file plus the multipart envelope, and stays under what the host in front accepts", () => {
    expect(UPLOAD_BODY_LIMIT).toBeGreaterThan(MAX_UPLOAD_BYTES + 10 * 1024);
    // Vercel refuses more than 4.5 MB before our code runs, and then the person would not learn why.
    expect(UPLOAD_BODY_LIMIT).toBeLessThan(4_500_000);
    expect(Math.max(...Object.values(ROUTE_BODY_LIMITS))).toBeLessThanOrEqual(10 * 1024 * 1024);
  });

  it("Nginx's client_max_body_size is a little above the largest route limit, so the app answers first", () => {
    const conf = readFileSync(path.join(process.cwd(), "deploy/nginx/taskhub.conf"), "utf8");
    const mb = Number(conf.match(/client_max_body_size (\d+)m;/)![1]);
    expect(mb * 1024 * 1024).toBeGreaterThan(Math.max(...Object.values(ROUTE_BODY_LIMITS)));
    expect(mb).toBeLessThanOrEqual(10);
  });

  it("Next.js buffers a little more than the largest route limit, so it never cuts a body that a route accepts", () => {
    const mb = Number(readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8").match(/proxyClientMaxBodySize: "(\d+)mb"/)![1]);
    expect(mb * 1024 * 1024).toBeGreaterThan(Math.max(...Object.values(ROUTE_BODY_LIMITS)));
  });

  it("accepts a body at the limit and refuses one byte over with 413", () => {
    expect(checkBodyHeaders("POST", h({ "content-length": String(DEFAULT_BODY_LIMIT) }), "/api/v1/tasks")).toBeNull();
    expect(checkBodyHeaders("POST", h({ "content-length": String(DEFAULT_BODY_LIMIT + 1) }), "/api/v1/tasks")?.status).toBe(413);
    // The same size is fine for an upload route.
    expect(checkBodyHeaders("POST", h({ "content-length": String(DEFAULT_BODY_LIMIT + 1) }), "/api/v1/uploads/imgbb")).toBeNull();
    expect(checkBodyHeaders("POST", h({ "content-length": String(UPLOAD_BODY_LIMIT + 1) }), "/api/v1/uploads/imgbb")?.status).toBe(413);
  });

  it("refuses a chunked body with no length (411) and a malformed length (400)", () => {
    expect(checkBodyHeaders("POST", h({ "transfer-encoding": "chunked" }), "/api/v1/tasks")?.status).toBe(411);
    expect(checkBodyHeaders("PUT", h({ "content-length": "12abc" }), "/api/v1/tasks")?.status).toBe(400);
    expect(checkBodyHeaders("POST", h({ "content-length": "-5" }), "/api/v1/tasks")?.status).toBe(400);
  });

  it("leaves requests without a body, and reads, alone", () => {
    expect(checkBodyHeaders("POST", h({}), "/api/v1/tasks")).toBeNull();
    expect(checkBodyHeaders("GET", h({ "content-length": "99999999" }), "/api/v1/tasks")).toBeNull();
    expect(checkBodyHeaders("OPTIONS", h({ "content-length": "99999999" }), "/api/v1/tasks")).toBeNull();
  });

  it("rejectOversizedBody answers with a JSON error code", async () => {
    const req = new Request("http://localhost/api/v1/tasks", { method: "POST", headers: { "content-length": "5000000" } });
    const res = rejectOversizedBody(req)!;
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("PAYLOAD_TOO_LARGE");
    expect(rejectOversizedBody(new Request("http://localhost/api/v1/tasks", { method: "POST", headers: { "content-length": "20" } }))).toBeNull();
  });
});

/**
 * Every route that reads a whole body as a file, text or form (uploads, webhooks, token sign-in)
 * calls the size check itself, so it stays safe if the proxy is bypassed. A new route that does the
 * same must be added here deliberately.
 */
describe("routes that read a whole body call the size check", () => {
  const root = path.join(process.cwd(), "src/app/api");
  const files = globSync("**/route.ts", { cwd: root });
  const readers = files.filter((f) => /\.(formData|text|arrayBuffer)\(\)/.test(readFileSync(path.join(root, f), "utf8")));

  it("finds the known body readers", () => {
    expect([...readers].sort()).toEqual(
      [
        "sslcommerz/ipn/route.ts",
        "sslcommerz/success/route.ts",
        "v1/auth/login/route.ts",
        "v1/csp-report/route.ts",
        "v1/payments/stripe/webhook/route.ts",
        "v1/uploads/imgbb/route.ts",
        "v1/worker/application/document/route.ts",
      ].sort(),
    );
  });

  it.each(readers)("%s", (f) => {
    expect(readFileSync(path.join(root, f), "utf8")).toContain("rejectOversizedBody(");
  });
});
