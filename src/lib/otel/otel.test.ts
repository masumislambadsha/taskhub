// @vitest-environment node
import { EventEmitter } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { context, trace } from "@opentelemetry/api";
import { otelConfig, otelEnabled, parseHeaders, parseSampleRatio } from "./config";
import { initTracing, tracingActive } from "./index";
import { attachMongoTracing } from "./mongo";
import { traceRedis } from "./redis";
import { bullmqTelemetry } from "./bullmq";

describe("settings", () => {
  it("is off without an endpoint, and with OTEL_SDK_DISABLED", () => {
    expect(otelConfig({})).toBeNull();
    expect(otelConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "   " })).toBeNull();
    expect(otelConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://c:4318", OTEL_SDK_DISABLED: "true" })).toBeNull();
    expect(otelEnabled({})).toBe(false);
    expect(otelEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://c:4318" })).toBe(true);
  });
  it("builds the traces URL, the service name, headers and the sample ratio", () => {
    expect(otelConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://c:4318/" })).toMatchObject({ url: "http://c:4318/v1/traces", serviceName: "taskhub-web", sampleRatio: 0.1, headers: {} });
    expect(otelConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://c:4318", OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "http://t/x", OTEL_SERVICE_NAME: "svc", OTEL_TRACES_SAMPLER_ARG: "0.5", OTEL_EXPORTER_OTLP_HEADERS: "authorization=Bearer abc, x-team=1,bad" })).toEqual({
      url: "http://t/x",
      serviceName: "svc",
      sampleRatio: 0.5,
      headers: { authorization: "Bearer abc", "x-team": "1" },
    });
    expect(parseHeaders(undefined)).toEqual({});
    for (const bad of ["", "abc", "-1", "2", "NaN"]) expect(parseSampleRatio(bad), bad).toBe(0.1);
    expect(parseSampleRatio("0")).toBe(0);
    expect(parseSampleRatio("1")).toBe(1);
  });
});

describe("without OTEL_EXPORTER_OTLP_ENDPOINT everything is a no-op", () => {
  it("loads no SDK, registers no provider, patches nothing", async () => {
    vi.resetModules();
    const loaded = vi.fn();
    vi.doMock("@opentelemetry/sdk-trace", () => {
      loaded("sdk-trace");
      return {};
    });
    vi.doMock("@opentelemetry/exporter-trace-otlp-http", () => {
      loaded("exporter");
      return {};
    });
    const { initTracing: init, tracingActive: active } = await import("./index");
    const handle = await init("taskhub-web", {});
    expect(handle.enabled).toBe(false);
    await expect(handle.shutdown()).resolves.toBeUndefined();
    expect(active()).toBe(false);
    expect(loaded).not.toHaveBeenCalled();
    // The API's default provider is the no-op one: spans have no valid trace ID.
    expect(trace.getTracer("x").startSpan("s").spanContext().traceId).toMatch(/^0+$/);

    const redis = { sendCommand: () => "ok" };
    const before = redis.sendCommand;
    expect(traceRedis(redis)).toBe(redis);
    expect(redis.sendCommand).toBe(before);

    const client = { on: vi.fn() };
    attachMongoTracing(client as never);
    expect(client.on).not.toHaveBeenCalled();
    expect(bullmqTelemetry()).toBeUndefined();
    vi.doUnmock("@opentelemetry/sdk-trace");
    vi.doUnmock("@opentelemetry/exporter-trace-otlp-http");
    vi.resetModules();
  });
});

describe("with an endpoint", () => {
  const servers: http.Server[] = [];
  afterEach(() => {
    for (const s of servers.splice(0)) s.close();
  });
  async function collector() {
    const bodies: Array<{ path: string; text: string; headers: http.IncomingHttpHeaders }> = [];
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        bodies.push({ path: req.url ?? "", text: Buffer.concat(chunks).toString("utf8"), headers: req.headers });
        res.setHeader("content-type", "application/json");
        res.end("{}");
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    servers.push(server);
    return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, bodies };
  }

  it("exports Mongo, Redis and request spans as one trace, never with query values or keys", async () => {
    const c = await collector();
    const handle = await initTracing("taskhub-test", { OTEL_EXPORTER_OTLP_ENDPOINT: c.url, OTEL_TRACES_SAMPLER_ARG: "1", OTEL_EXPORTER_OTLP_HEADERS: "x-token=secret1" });
    expect(handle.enabled).toBe(true);
    expect(tracingActive()).toBe(true);

    // A stand-in for the driver: it emits the same command monitoring events.
    const mongo = new EventEmitter();
    attachMongoTracing(mongo as never);
    attachMongoTracing(mongo as never); // twice: still one listener
    expect(mongo.listenerCount("commandStarted")).toBe(1);
    const redisClient = { sendCommand: async (cmd: { name: string }) => (cmd.name === "boom" ? Promise.reject(new Error("down")) : "OK") };
    traceRedis(redisClient);
    const telemetry = bullmqTelemetry();
    expect(telemetry).toBeDefined();

    const tracer = trace.getTracer("test");
    await tracer.startActiveSpan("GET /api/v1/tasks", async (root) => {
      mongo.emit("commandStarted", { requestId: 1, commandName: "find", databaseName: "taskhub", command: { find: "tasks", filter: { email: "alice@example.test" } } });
      mongo.emit("commandSucceeded", { requestId: 1 });
      mongo.emit("commandStarted", { requestId: 2, commandName: "hello", databaseName: "admin", command: { hello: 1 } }); // ignored
      mongo.emit("commandStarted", { requestId: 3, commandName: "update", databaseName: "taskhub", command: { update: "users" } });
      mongo.emit("commandFailed", { requestId: 3, failure: new Error("not primary") });
      await redisClient.sendCommand({ name: "get" });
      await expect(redisClient.sendCommand({ name: "boom" })).rejects.toThrow("down");
      const job = telemetry!.tracer.startSpan("add auto-approve", { kind: 3 });
      job.setAttributes({ "bullmq.job.name": "auto-approve", skipped: undefined });
      const meta = telemetry!.contextManager.getMetadata(job.setSpanOnContext(telemetry!.contextManager.active()));
      expect(JSON.parse(meta).traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
      job.end();
      root.end();
    });
    await handle.shutdown();
    expect(tracingActive()).toBe(false);

    const hits = c.bodies.filter((b) => b.path === "/v1/traces");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].headers["x-token"]).toBe("secret1");
    const all = hits.map((h) => JSON.parse(h.text));
    const spans = all.flatMap((b) => b.resourceSpans.flatMap((rs: { scopeSpans: Array<{ spans: Array<{ name: string; traceId: string; parentSpanId?: string; status?: { code?: number } }> }> }) => rs.scopeSpans.flatMap((ss) => ss.spans)));
    const names = spans.map((s: { name: string }) => s.name).sort();
    expect(names).toEqual(["GET /api/v1/tasks", "add auto-approve", "redis BOOM", "redis GET", "find taskhub.tasks", "update taskhub.users"].sort());
    expect(new Set(spans.map((s: { traceId: string }) => s.traceId)).size).toBe(1);
    const root = spans.find((s: { name: string }) => s.name === "GET /api/v1/tasks");
    for (const s of spans) if (s !== root) expect(s.parentSpanId, s.name).toBe(root.spanId);
    expect(spans.find((s: { name: string }) => s.name === "update taskhub.users").status.code).toBe(2); // error
    expect(spans.find((s: { name: string }) => s.name === "redis BOOM").status.code).toBe(2);
    const serviceName = JSON.stringify(all[0].resourceSpans[0].resource.attributes);
    expect(serviceName).toContain("taskhub-test");
    // Nothing from a query, a key or a value is exported.
    expect(JSON.stringify(all)).not.toContain("alice@example.test");
    expect(context.active()).toBeDefined();
  });

  it("samples nothing at ratio 0 and does not break the caller", async () => {
    const c = await collector();
    const handle = await initTracing("taskhub-test", { OTEL_EXPORTER_OTLP_ENDPOINT: c.url, OTEL_TRACES_SAMPLER_ARG: "0" });
    const redisClient = { sendCommand: async () => "OK" };
    traceRedis(redisClient);
    await expect(redisClient.sendCommand()).resolves.toBe("OK");
    await handle.shutdown();
    expect(c.bodies.filter((b) => b.path === "/v1/traces")).toHaveLength(0);
  });
});
