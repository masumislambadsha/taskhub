import { continueTrace, getActiveSpan, getTraceData, startSpan } from "@sentry/core";

/**
 * Trace context for logs and the job queue (roadmap 2.7).
 *
 * Spans come from the OpenTelemetry-based tracing that Sentry already runs in
 * the web app and the worker (it also instruments MongoDB and Mongoose). This
 * file only joins them up: the web request puts its trace context into a job,
 * the worker continues that trace, and every log line carries the trace ID.
 * With no SENTRY_DSN there is no active span, so there is nothing to carry.
 */

/** The IDs to put on a log line, or nothing when no span is active. */
export function traceFields(): { trace_id: string; span_id: string } | undefined {
  const span = getActiveSpan();
  if (!span) return undefined;
  const { traceId, spanId } = span.spanContext();
  // An all-zero ID means a span that is not recording.
  if (!traceId || /^0+$/.test(traceId)) return undefined;
  return { trace_id: traceId, span_id: spanId };
}

export interface JobTrace {
  sentryTrace?: string;
  baggage?: string;
}

/** Adds the current trace context to a job's data under `_trace` (unchanged when there is none). */
export function withTraceContext<T>(data: T): T {
  if (!data || typeof data !== "object") return data;
  const t = getTraceData();
  if (!t["sentry-trace"]) return data;
  return { ...(data as object), _trace: { sentryTrace: t["sentry-trace"], baggage: t.baggage } as JobTrace } as T;
}

/** Runs a job inside a span that continues the trace of the request that queued it. */
export function runJobInTrace<T>(job: { name: string; data: unknown }, run: () => Promise<T>): Promise<T> {
  const trace = (job.data as { _trace?: JobTrace } | null)?._trace;
  return continueTrace({ sentryTrace: trace?.sentryTrace, baggage: trace?.baggage }, () =>
    startSpan({ name: `job ${job.name}`, op: "queue.process", attributes: { "messaging.destination.name": "auto-approve", "messaging.operation": "process" } }, run),
  );
}
