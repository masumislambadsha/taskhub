import { otelConfig, type OtelConfig } from "./config";
import { redactingProcessor } from "./redact";

/**
 * Starts OpenTelemetry tracing (roadmap 2.7) when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, and does nothing at
 * all otherwise: no module is loaded, no provider registered, no timer started. Call it first thing from
 * Next's `register()` hook (web) or the worker's `instrument.ts`.
 *
 * What it sets up: a tracer provider with a parent-based ratio sampler (10% of new traces by default,
 * `OTEL_TRACES_SAMPLER_ARG` changes it), a batching OTLP/HTTP exporter (spans leave in batches every 5 s and
 * are dropped, never blocking, when the queue of 2,048 is full), and an async-local-storage context so a span
 * started inside a request is the parent of the database calls made for it. Next.js then makes the HTTP
 * route spans itself; `mongo.ts`, `redis.ts` and `bullmq.ts` add the data-store spans.
 */
export interface TracingHandle {
  enabled: boolean;
  /** Flushes queued spans and stops. Safe to call when tracing is off. */
  shutdown(): Promise<void>;
}

const OFF: TracingHandle = { enabled: false, shutdown: async () => undefined };

/**
 * Next.js builds the instrumentation hook and every route into separate bundles, each with its own copy of
 * this module, so the state lives on `globalThis`: a route must see that the hook started tracing.
 */
const STATE_KEY = Symbol.for("taskhub.otel.state");
interface State {
  active: boolean;
  current: TracingHandle | null;
}
function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[STATE_KEY] ??= { active: false, current: null });
}

export async function initTracing(defaultServiceName = "taskhub-web", env: Record<string, string | undefined> = process.env): Promise<TracingHandle> {
  const config = otelConfig(env, defaultServiceName);
  if (!config) return OFF;
  const st = state();
  if (st.current) return st.current;
  try {
    st.current = await start(config);
  } catch (err) {
    // Tracing is a convenience: a failure to start it must never stop the app.
    console.warn("[otel] tracing could not start:", err instanceof Error ? err.message : String(err));
    st.current = OFF;
  }
  return st.current;
}

async function start(config: OtelConfig): Promise<TracingHandle> {
  const [{ context, trace }, sdk, { resourceFromAttributes }, { OTLPTraceExporter }, { AsyncLocalStorageContextManager }] = await Promise.all([
    import("@opentelemetry/api"),
    import("@opentelemetry/sdk-trace"),
    import("@opentelemetry/resources"),
    import("@opentelemetry/exporter-trace-otlp-http"),
    import("@opentelemetry/context-async-hooks"),
  ]);
  const { propagation } = await import("@opentelemetry/api");
  const { W3CTraceContextPropagator } = await import("@opentelemetry/core");
  const exporter = new OTLPTraceExporter({ url: config.url, headers: config.headers });
  const provider = new sdk.TracerProvider({
    resource: resourceFromAttributes({
      "service.name": config.serviceName,
      "service.version": process.env.GIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || "dev",
      "deployment.environment.name": process.env.NODE_ENV ?? "development",
    }),
    sampler: new sdk.ParentBasedSampler({ root: new sdk.TraceIdRatioBasedSampler(config.sampleRatio) }),
    spanProcessors: [redactingProcessor(new sdk.BatchSpanProcessor({ exporter, maxQueueSize: 2048, maxExportBatchSize: 512, scheduledDelayMillis: 5000, exportTimeoutMillis: 10_000 }))],
  });
  const contextOk = context.setGlobalContextManager(new AsyncLocalStorageContextManager());
  const providerOk = trace.setGlobalTracerProvider(provider);
  if (!providerOk) {
    console.warn("[otel] another tracer provider is already registered; OTLP tracing is not active");
    await provider.shutdown();
    return OFF;
  }
  // The W3C `traceparent` format: what carries a trace from a request into a queued job.
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  if (!contextOk) console.warn("[otel] a context manager was already registered; parent and child spans may not link");
  markTracingOn();
  return {
    enabled: true,
    shutdown: async () => {
      markTracingOff();
      await provider.shutdown().catch(() => undefined);
      trace.disable();
      context.disable();
      propagation.disable();
      state().current = null;
    },
  };
}

/** True once a provider is registered. The data-store hooks check this first, so they cost one boolean read when off. */
export function tracingActive(): boolean {
  return state().active;
}
function markTracingOn(): void {
  state().active = true;
}
function markTracingOff(): void {
  state().active = false;
}
