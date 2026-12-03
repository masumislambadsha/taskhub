// @vitest-environment node
import { Writable } from "node:stream";
import pino from "pino";
import * as Sentry from "@sentry/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runJobInTrace, traceFields, withTraceContext } from "./tracing";

beforeAll(() => {
  // A real tracing setup with a transport that sends nothing.
  Sentry.init({
    dsn: "https://public@example.invalid/1",
    tracesSampleRate: 1,
    integrations: [],
    defaultIntegrations: false,
    transport: () => ({ send: async () => ({}), flush: async () => true }),
  });
});
afterAll(async () => {
  await Sentry.close(100);
});

describe("trace context", () => {
  it("has no trace fields outside a span, and the trace ID inside one", async () => {
    expect(traceFields()).toBeUndefined();
    await Sentry.startSpan({ name: "request" }, async () => {
      const f = traceFields();
      expect(f?.trace_id).toMatch(/^[0-9a-f]{32}$/);
      expect(f?.span_id).toMatch(/^[0-9a-f]{16}$/);
    });
  });

  it("the worker continues the trace of the request that queued the job", async () => {
    let requestTrace = "";
    let data: unknown;
    await Sentry.startSpan({ name: "POST /api/v1/submissions" }, async () => {
      requestTrace = traceFields()!.trace_id;
      data = withTraceContext({ submissionId: "s1" });
    });
    expect((data as { submissionId: string }).submissionId).toBe("s1");
    expect((data as { _trace?: unknown })._trace).toBeDefined();

    let workerTrace = "";
    let workerParent: string | undefined;
    await runJobInTrace({ name: "ai-proof-check", data }, async () => {
      workerTrace = traceFields()!.trace_id;
      workerParent = Sentry.getActiveSpan() ? "has-span" : undefined;
    });
    expect(workerTrace).toBe(requestTrace);
    expect(workerParent).toBe("has-span");
  });

  it("a job without any context (for example a scheduled sweep) starts its own trace", async () => {
    let id = "";
    await runJobInTrace({ name: "sweep", data: {} }, async () => {
      id = traceFields()!.trace_id;
    });
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("puts the trace ID on a log line", async () => {
    const lines: string[] = [];
    const log = pino({ mixin: () => traceFields() ?? {} }, new Writable({ write(chunk, _e, cb) { lines.push(String(chunk)); cb(); } }));
    log.info("outside");
    let inside = "";
    await Sentry.startSpan({ name: "x" }, async () => {
      inside = traceFields()!.trace_id;
      log.info("inside");
    });
    expect(JSON.parse(lines[0]).trace_id).toBeUndefined();
    expect(JSON.parse(lines[1]).trace_id).toBe(inside);
  });
});
