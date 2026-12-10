// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { metrics } from "@/lib/metrics";
import { logger } from "@/lib/logger";
import { LIMITS } from "@/lib/rate-limit-config";
import { POST } from "./route";

const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);

const send = (body: string, contentType = "application/csp-report", ip = "198.51.100.9") =>
  POST(
    new NextRequest("https://app.test/api/v1/csp-report", {
      method: "POST",
      headers: { "content-type": contentType, "content-length": String(Buffer.byteLength(body)), "x-real-ip": ip },
      body,
    }),
  );

const legacy = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    "csp-report": {
      "document-uri": "https://app.test/reset?token=SECRET123#frag",
      "blocked-uri": "https://evil.example/x.js?key=SECRET456",
      "violated-directive": "script-src-elem 'self' 'nonce-abc'",
      "effective-directive": "script-src-elem",
      "original-policy": "default-src 'self'; script-src 'nonce-abc'",
      disposition: "enforce",
      "source-file": "https://user:pw@app.test/_next/a.js?v=1",
      "line-number": 12,
      "column-number": 3,
      "script-sample": "const apiKey = 'SECRET789'",
      ...over,
    },
  });

const reporting = (body: Record<string, unknown> = {}) =>
  JSON.stringify([
    {
      type: "csp-violation",
      age: 5,
      url: "https://app.test/login?next=%2Fsecret",
      user_agent: "Mozilla/5.0",
      body: { documentURL: "https://app.test/login?next=%2Fsecret", blockedURL: "inline", effectiveDirective: "script-src-elem", disposition: "enforce", sample: "alert(1)", lineNumber: 4, columnNumber: 9, ...body },
    },
  ]);

const counter = async (directive: string, disposition = "enforce") => {
  const m = (await metrics().registry.getSingleMetricAsString("taskhub_csp_violations_total")).split("\n");
  const line = m.find((l) => l.includes(`directive="${directive}"`) && l.includes(`disposition="${disposition}"`));
  return line ? Number(line.split(" ").pop()) : 0;
};

beforeEach(() => {
  resetMemoryLimits();
  warn.mockClear();
});

describe("POST /api/v1/csp-report", () => {
  it("answers 204 to a report-uri report, logs one structured warning without query strings, and counts it", async () => {
    const before = await counter("script-src-elem");
    const res = await send(legacy());
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(warn).toHaveBeenCalledTimes(1);
    const [fields, message] = warn.mock.calls[0] as unknown as [Record<string, unknown>, string];
    expect(message).toMatch(/CSP violation/);
    expect(fields).toEqual({
      event: "csp_violation",
      directive: "script-src-elem",
      disposition: "enforce",
      blocked: "https://evil.example/x.js",
      document: "https://app.test/reset",
      source: "https://app.test/_next/a.js",
      line: 12,
      column: 3,
      format: "report-uri",
    });
    const logged = JSON.stringify(warn.mock.calls);
    for (const secret of ["SECRET123", "SECRET456", "SECRET789", "pw@", "nonce-abc", "frag"]) expect(logged).not.toContain(secret);
    expect(await counter("script-src-elem")).toBe(before + 1);
  });

  it("answers 204 to a report-to (Reporting API) report and drops the sample", async () => {
    const res = await send(reporting(), "application/reports+json");
    expect(res.status).toBe(204);
    const [fields] = warn.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(fields).toMatchObject({ directive: "script-src-elem", blocked: "inline", document: "https://app.test/login", format: "report-to", line: 4, column: 9 });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/alert\(1\)|secret/);
  });

  it("accepts a content type with parameters, and several reports in one batch, ignoring other report types", async () => {
    const batch = JSON.stringify([
      { type: "csp-violation", body: { documentURL: "https://app.test/", blockedURL: "data:text/html;base64,AAAA", effectiveDirective: "img-src", disposition: "report" } },
      { type: "deprecation", body: { id: "x", message: "old thing" } },
      { type: "csp-violation", body: { documentURL: "https://app.test/", blockedURL: "eval", effectiveDirective: "made-up-directive" } },
    ]);
    const before = await counter("img-src", "report");
    const res = await send(batch, "application/reports+json; charset=utf-8");
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(await counter("img-src", "report")).toBe(before + 1);
    const fields = warn.mock.calls.map((c) => c[0] as Record<string, unknown>);
    expect(fields[0].blocked).toBe("data:"); // the data URL's content is never kept
    expect(fields[1].directive).toBe("other"); // an unknown directive cannot create a new metric label
  });

  it("answers 204 for a well-formed report of a type it ignores, and logs nothing", async () => {
    const res = await send(JSON.stringify([{ type: "network-error", body: {} }]), "application/reports+json");
    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("truncates long URLs", async () => {
    await send(legacy({ "blocked-uri": `https://evil.example/${"a".repeat(1000)}` }));
    const [fields] = warn.mock.calls[0] as unknown as [{ blocked: string }];
    expect(fields.blocked.length).toBeLessThanOrEqual(200);
  });

  it.each([
    ["not JSON", "{nope", "application/csp-report"],
    ["JSON of the wrong shape", JSON.stringify({ hello: "world" }), "application/csp-report"],
    ["a string", JSON.stringify("csp"), "application/json"],
    ["an empty array", "[]", "application/reports+json"],
    ["an array of junk", JSON.stringify([1, 2]), "application/reports+json"],
    ["a violation with a bad body", JSON.stringify([{ type: "csp-violation", body: { blockedURL: 5 } }]), "application/reports+json"],
    ["too many reports", JSON.stringify(Array.from({ length: 21 }, () => ({ type: "csp-violation", body: {} }))), "application/reports+json"],
    ["a wrong content type", legacy(), "text/plain"],
    ["an empty body", "", "application/csp-report"],
  ])("answers 400 for %s", async (_name, body, type) => {
    const res = await send(body, type);
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("VALIDATION_FAILED");
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a body over 16 KiB with 413, before reading it", async () => {
    const res = await send(legacy({ "script-sample": "x".repeat(17 * 1024) }));
    expect(res.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a chunked body with no length (411)", async () => {
    const res = await POST(new NextRequest("https://app.test/api/v1/csp-report", { method: "POST", headers: { "content-type": "application/csp-report", "transfer-encoding": "chunked", "x-real-ip": "198.51.100.10" }, body: legacy() }));
    expect(res.status).toBe(411);
  });

  it("is limited per IP (429 with Retry-After), and another IP is unaffected", async () => {
    for (let i = 0; i < LIMITS.csp_report.points; i++) expect((await send(legacy(), "application/csp-report", "203.0.113.5")).status).toBe(204);
    const limited = await send(legacy(), "application/csp-report", "203.0.113.5");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect((await send(legacy(), "application/csp-report", "203.0.113.6")).status).toBe(204);
  });
});
