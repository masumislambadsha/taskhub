/**
 * Loads the Sentry browser SDK after the page has painted instead of in the first scripts.
 *
 * Until it is loaded, two small listeners keep what would be reported (an uncaught error or an unhandled
 * promise rejection), and the SDK is fetched at once when the first one arrives. Once it is loaded and
 * initialised, the kept errors are sent through it and the listeners are removed: from then on the
 * SDK's own global handlers do the work, as they did before this module existed.
 */
type SentryModule = typeof import("@sentry/nextjs");

const MAX_KEPT = 20;
const IDLE_TIMEOUT_MS = 5000;

let sdk: SentryModule | null = null;
let started = false;
let kept: unknown[] = [];
let start: (() => void) | null = null;

function onError(e: ErrorEvent) {
  keep(e.error ?? e.message);
}
function onRejection(e: PromiseRejectionEvent) {
  keep(e.reason);
}
function keep(err: unknown) {
  if (kept.length < MAX_KEPT) kept.push(err);
  start?.();
}

/** Runs `fn` with the SDK once it is loaded (never, if it is not loaded: for calls that are only useful live). */
export function onSentryReady(fn: (s: SentryModule) => void) {
  if (sdk) fn(sdk);
}

/** Registers the loader and schedules it for when the page has loaded and the browser is idle. */
export function loadSentry(load: () => Promise<SentryModule>) {
  if (typeof window === "undefined" || started || start) return;
  start = () => {
    if (started) return;
    started = true;
    start = null;
    void load()
      .then((s) => {
        sdk = s;
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
        for (const err of kept) s.captureException(err);
        kept = [];
      })
      .catch(() => {
        // The chunk could not be fetched (offline, blocked): keep the page working, nothing to report with.
      });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => start?.(), { timeout: IDLE_TIMEOUT_MS });
    else setTimeout(() => start?.(), 1);
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
}

/** For error boundaries: report an error now, loading the SDK first if it is not there yet. */
export function captureLazily(err: unknown) {
  if (sdk) {
    sdk.captureException(err);
    return;
  }
  keep(err);
}
