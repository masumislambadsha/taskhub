/**
 * OpenTelemetry settings, read from the standard environment variables. Tracing is opt-in: with no
 * `OTEL_EXPORTER_OTLP_ENDPOINT` (or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`) nothing is loaded, nothing is
 * patched and no span is made. This file must stay free of imports so the "off" path costs nothing.
 */

type Env = Record<string, string | undefined>;

export interface OtelConfig {
  /** The full URL traces are posted to (OTLP over HTTP, JSON or protobuf as the exporter decides). */
  url: string;
  serviceName: string;
  /** 0 to 1: the share of new traces that are recorded. A request that already has a parent keeps the parent's decision. */
  sampleRatio: number;
  headers: Record<string, string>;
}

export const DEFAULT_SAMPLE_RATIO = 0.1;

function clean(v: string | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

/** `key=value,key2=value2` (the OTLP headers format). Pairs without `=` are dropped. */
export function parseHeaders(raw: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (raw ?? "").split(",")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

/** The share of traces to keep: `OTEL_TRACES_SAMPLER_ARG` when it is a number from 0 to 1, else 10%. */
export function parseSampleRatio(raw: string | undefined): number {
  const n = Number(clean(raw));
  return clean(raw) !== undefined && Number.isFinite(n) && n >= 0 && n <= 1 ? n : DEFAULT_SAMPLE_RATIO;
}

/** The settings, or `null` when tracing is off (no endpoint, or `OTEL_SDK_DISABLED=true`). */
export function otelConfig(env: Env = process.env, defaultServiceName = "taskhub-web"): OtelConfig | null {
  if (clean(env.OTEL_SDK_DISABLED)?.toLowerCase() === "true") return null;
  const tracesUrl = clean(env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT);
  const base = clean(env.OTEL_EXPORTER_OTLP_ENDPOINT);
  if (!tracesUrl && !base) return null;
  const url = tracesUrl ?? `${base!.replace(/\/+$/, "")}/v1/traces`;
  return {
    url,
    serviceName: clean(env.OTEL_SERVICE_NAME) ?? defaultServiceName,
    sampleRatio: parseSampleRatio(env.OTEL_TRACES_SAMPLER_ARG),
    headers: parseHeaders(env.OTEL_EXPORTER_OTLP_TRACES_HEADERS ?? env.OTEL_EXPORTER_OTLP_HEADERS),
  };
}

export function otelEnabled(env: Env = process.env): boolean {
  return otelConfig(env) !== null;
}
