import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";

/**
 * Client-side retries for the short failures a rolling restart causes (see docs/chaos.md: 0.3 to 0.8% of
 * writes failed while a web container was replaced). The rules are deliberately narrow:
 *
 * - Retry only a network error (no response at all) or a 502, 503 or 504. Never a 4xx (including 409 and
 *   429): those are answers, and repeating them cannot help.
 * - Retry a GET, HEAD or OPTIONS freely. Retry any other method only when the request carries an
 *   `Idempotency-Key` header, because the server then runs it once and replays the stored answer
 *   (`withIdempotency` in `src/lib/idempotency.ts`). The same key is sent on every attempt.
 * - Wait with exponential backoff and full jitter, and honour a `Retry-After` of a 503 (capped).
 * - A request can opt out with `retry: false` or set its own number of retries with `retry: n`.
 */

export const RETRYABLE_STATUSES: readonly number[] = [502, 503, 504];
const SAFE_METHODS = ["get", "head", "options"];

export interface RetryOptions {
  /** Retries after the first attempt. */
  retries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  /** Longest `Retry-After` that is honoured; a longer one is capped to this. */
  maxRetryAfterMs: number;
}

export const DEFAULT_RETRY: RetryOptions = { retries: 3, baseDelayMs: 300, maxDelayMs: 4000, maxRetryAfterMs: 5000 };

/** What a request may carry to change its own retrying. */
declare module "axios" {
  interface AxiosRequestConfig {
    /** `false` turns retries off for this request; a number sets the retries. */
    retry?: boolean | number;
    /** Set by the retry layer: how many retries have been made already. Not for callers. */
    retryAttempt?: number;
  }
}

function headerValue(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== "object") return undefined;
  const h = headers as { get?: (n: string) => unknown } & Record<string, unknown>;
  const raw = typeof h.get === "function" ? h.get(name) : (h[name] ?? h[name.toLowerCase()]);
  return typeof raw === "string" ? raw : undefined;
}

/** True when a repeat of this request cannot be applied twice by the server. */
export function isSafeToRepeat(method: string | undefined, headers: unknown): boolean {
  const m = (method ?? "get").toLowerCase();
  if (SAFE_METHODS.includes(m)) return true;
  const key = headerValue(headers, "Idempotency-Key");
  return typeof key === "string" && key.length > 0;
}

/** True for the failures that mean "the server was not there for a moment". */
export function isTransientFailure(err: { response?: { status?: number }; code?: string; message?: string }): boolean {
  if (err.response) return RETRYABLE_STATUSES.includes(err.response.status ?? 0);
  // No response: the connection failed, was reset or timed out. A cancelled request is not a failure to retry.
  return err.code !== "ERR_CANCELED" && err.code !== "ERR_BAD_REQUEST" && err.code !== "ERR_BAD_OPTION" && err.code !== "ERR_BAD_OPTION_VALUE";
}

/** Exponential backoff with full jitter: a random wait between 0 and min(max, base * 2^attempt). `random` is injectable for tests. */
export function backoffDelay(attempt: number, opts: Pick<RetryOptions, "baseDelayMs" | "maxDelayMs"> = DEFAULT_RETRY, random: () => number = Math.random): number {
  const ceiling = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** Math.max(0, attempt));
  return Math.floor(random() * ceiling);
}

/** `Retry-After` in seconds or as a date, in milliseconds, or undefined when absent or unreadable. */
export function parseRetryAfter(value: string | undefined, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/** Decides whether a failed attempt is retried, and after how long. `null` means give up. */
export function nextRetryDelay(
  err: { response?: { status?: number; headers?: unknown }; code?: string; config?: { method?: string; headers?: unknown; retry?: boolean | number } },
  attempt: number,
  opts: RetryOptions = DEFAULT_RETRY,
  random: () => number = Math.random,
): number | null {
  const cfg = err.config;
  if (!cfg || cfg.retry === false) return null;
  const retries = typeof cfg.retry === "number" ? cfg.retry : opts.retries;
  if (attempt >= retries) return null;
  if (!isTransientFailure(err)) return null;
  if (!isSafeToRepeat(cfg.method, cfg.headers)) return null;
  const jitter = backoffDelay(attempt, opts, random);
  const retryAfter = parseRetryAfter(headerValue(err.response?.headers, "retry-after"));
  if (retryAfter === undefined) return jitter;
  return Math.max(jitter, Math.min(retryAfter, opts.maxRetryAfterMs));
}

/**
 * Adds the retry rules to an axios instance. Returns a function that removes them again. Safe to call twice
 * for the same instance: the second call does nothing and returns a no-op.
 */
const installed = new WeakSet<object>();
export function installRetry(
  instance: AxiosInstance,
  opts: RetryOptions = DEFAULT_RETRY,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  random: () => number = Math.random,
): () => void {
  if (installed.has(instance)) return () => undefined;
  installed.add(instance);
  const id = instance.interceptors.response.use(undefined, async (error: AxiosError) => {
    const cfg = error.config as InternalAxiosRequestConfig | undefined;
    if (!cfg) throw error;
    const attempt = cfg.retryAttempt ?? 0;
    const delay = nextRetryDelay(error, attempt, opts, random);
    if (delay === null) throw error;
    await sleep(delay);
    // The count travels in the config itself: axios makes a new config object for every attempt.
    return instance.request({ ...cfg, retryAttempt: attempt + 1 });
  });
  return () => {
    instance.interceptors.response.eject(id);
    installed.delete(instance);
  };
}
