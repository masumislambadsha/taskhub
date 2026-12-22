# OpenTelemetry tracing

Traces are **off by default**. Set `OTEL_EXPORTER_OTLP_ENDPOINT` and the web app and the worker send spans to any OTLP/HTTP collector (the OpenTelemetry Collector, Grafana Tempo, Jaeger, Honeycomb and so on). With the variable unset, nothing is loaded and nothing is patched: no OpenTelemetry module is imported, no provider is registered, no timer runs, and the database and Redis helpers return at once (a unit test, `src/lib/otel/otel.test.ts`, checks this).

## Turn it on

| Variable | Meaning | Default |
| --- | --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Collector base URL, for example `http://otel-collector:4318`. Traces go to `<endpoint>/v1/traces`. **This is the switch.** | unset (off) |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | The full traces URL, used as given instead of the line above | unset |
| `OTEL_EXPORTER_OTLP_HEADERS` (or `..._TRACES_HEADERS`) | `key=value,key2=value2`, for a vendor token | none |
| `OTEL_SERVICE_NAME` | Service name on every span | `taskhub-web` (web), `taskhub-worker` (worker) |
| `OTEL_TRACES_SAMPLER_ARG` | Share of new traces to record, 0 to 1 | `0.1` |
| `OTEL_SDK_DISABLED` | `true` turns tracing off even with an endpoint | unset |

Set the same variables on the web and worker containers (`compose.prod.yml`). The realtime (Socket.IO) server is not instrumented.

## What you get

- **HTTP routes:** Next.js makes the request spans itself (route, method, status) once a tracer provider is registered, so every page and API route appears. We register the provider from Next's instrumentation hook (`src/instrumentation.ts`, before Sentry's config is loaded).
- **No secrets in URLs:** a span processor (`src/lib/otel/redact.ts`) scrubs each span as it ends, before it is queued for export. In `http.url`, `url.full`, `http.target`, `url.query` and similar attributes, the value of any query parameter named `token`, `code`, `state`, `q`, `query`, `search`, `key`, `secret`, `password`, `email`, `otp`, `signature` (or a name containing token, secret, password or api key) becomes `[redacted]`; authorization and cookie header attributes are replaced. So `/verify-email?token=...`, `/reset-password?token=...`, OAuth callbacks and `/api/v1/tasks/search?q=...` leave the process without their secret or search text. Tested in `src/lib/otel/redact.test.ts`. Not checked against a real collector.
- **MongoDB:** one span per command (`find taskhub.tasks`, `update taskhub.users`), from the driver's command monitoring events. The connection is opened with `monitorCommands: true` only when tracing is on. Only the command, database and collection name are recorded, never a filter or a document. A failed command records the error's class and code (`MongoServerError DuplicateKey`), never its message: the driver's message quotes the duplicated value, such as an e-mail address. Driver housekeeping (`hello`, `ping`, auth) is skipped.
- **Redis:** one span per ioredis command (`redis GET`), command name only, never keys or values (a failure records the error class and Redis's error code, not its message). It covers the rate limiter, the response cache, the realtime emitter, the queue producer and the worker's connection (the health check's short-lived connection is left out).
- **BullMQ:** adding a job and processing it are spans (BullMQ's own `telemetry` option), and the trace context travels inside the job, so the worker's span is a child of the request that queued it.

## How little it costs

- A new trace is recorded for 10% of requests by default (`ParentBasedSampler` over `TraceIdRatioBasedSampler`); the other 90% create non-recording spans, which allocate almost nothing. A request that arrives with a sampled parent keeps that decision.
- Spans leave in batches every 5 seconds (512 per batch). The queue holds 2,048 spans; when it is full, spans are dropped, never waited for, so a slow collector cannot slow a request. Export errors are logged by the SDK and ignored.
- `monitorCommands` only costs anything while tracing is on.
- **Not measured:** I have not load-tested the overhead (no k6 run with tracing on). The numbers above are the SDK's design, not a measurement here.

## With Sentry

Sentry 11 has its own OpenTelemetry-style tracer provider, and only one provider can be registered per process. When `OTEL_EXPORTER_OTLP_ENDPOINT` is set, the OpenTelemetry provider is registered first and Sentry is started with `enableOpenTelemetrySetup: false`: **Sentry keeps reporting errors, but its performance traces (the `SENTRY_TRACES_SAMPLE_RATE` spans) are not produced in that process**, and the trace and span IDs that `src/lib/tracing.ts` puts on log lines and in jobs (`_trace`) come from Sentry, so they are not present either. With the OTLP endpoint unset, nothing changes: Sentry works as before. Pick one tracing backend per deployment. Running both was not tried against a real Sentry project (no DSN was available here).

## Not done

- Only the web app and the worker send traces. The realtime server, the browser, and outgoing HTTP calls to Stripe, Resend, Groq and the like (Next's `fetch` spans may appear for server-side fetches) have no spans of our own.
- Log lines do not carry the OpenTelemetry trace ID yet (they carry Sentry's, when Sentry tracing is on).
- No metrics or logs over OTLP; Prometheus (see `docs/performance.md` and `monitoring/`) stays the metrics path.
- Tried end to end against a stand-in collector only (see ROADMAP 2.7), not against Tempo, Jaeger or a vendor.
