import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // OpenTelemetry tracing (docs/tracing.md): does nothing unless OTEL_EXPORTER_OTLP_ENDPOINT is set.
    // It goes first so it owns the tracer provider before Sentry decides whether to set up its own.
    const { initTracing } = await import("./lib/otel");
    await initTracing("taskhub-web");
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Reports errors from Server Components, route handlers and middleware.
// Does nothing when Sentry was not initialised (no DSN).
export const onRequestError = Sentry.captureRequestError;
