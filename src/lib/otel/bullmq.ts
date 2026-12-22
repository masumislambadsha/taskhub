import { context, propagation, ROOT_CONTEXT, SpanKind as OtelSpanKind, trace, type Context, type Span as OtelSpan } from "@opentelemetry/api";
import type { Telemetry } from "bullmq";
import { tracingActive } from "./index";
import { safeErrorLabel } from "./error-label";

/**
 * The `telemetry` option of a BullMQ `Queue` or `Worker`. BullMQ then makes a span for adding a job and for
 * processing it, and stores the trace context in the job, so the worker's span is a child of the request that
 * queued the job. Returns `undefined` (the option is left out) when tracing is off. It has to be asked for
 * after `initTracing()` has finished, because it checks whether a provider is registered.
 */
export function bullmqTelemetry(): Telemetry | undefined {
  if (!tracingActive()) return undefined;
  const tracer = trace.getTracer("taskhub.bullmq");
  const wrap = (span: OtelSpan) => ({
    setSpanOnContext: (ctx: Context) => trace.setSpan(ctx, span),
    setAttribute: (k: string, v: unknown) => void span.setAttribute(k, v as never),
    setAttributes: (attrs: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(attrs)) if (v !== undefined) span.setAttribute(k, v as never);
    },
    addEvent: (name: string, attrs?: Record<string, unknown>) => void span.addEvent(name, attrs as never),
    // The class and code only: a job error's message can quote the data the job was working on.
    recordException: (e: unknown) => void span.recordException({ name: safeErrorLabel(e), message: "" }),
    end: () => span.end(),
  });
  return {
    tracer: {
      startSpan: (name: string, options?: { kind?: number }, ctx?: Context) =>
        wrap(tracer.startSpan(name, { kind: (options?.kind ?? OtelSpanKind.INTERNAL) as OtelSpanKind }, ctx ?? context.active())),
    },
    contextManager: {
      with: (ctx: Context, fn: (...a: never[]) => unknown) => context.with(ctx, fn as never),
      active: () => context.active(),
      root: () => ROOT_CONTEXT,
      getMetadata: (ctx: Context) => {
        const carrier: Record<string, string> = {};
        propagation.inject(ctx, carrier);
        return JSON.stringify(carrier);
      },
      fromMetadata: (active: Context, metadata: string) => {
        try {
          return propagation.extract(active, JSON.parse(metadata) as Record<string, string>);
        } catch {
          return active;
        }
      },
    },
  } as unknown as Telemetry;
}
