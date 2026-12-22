// The core entry only: `z` from "zod" would pull the whole schema library into the first script of every page.
import { config as zodConfig } from "zod/v4/core";
import { parseSampleRate, sentryDataCollection } from "@/lib/sentry-options";
import { loadSentry, onSentryReady } from "@/lib/sentry-lazy";

// Zod compiles a faster parser with `new Function` and probes for permission first. Under our
// Content-Security-Policy (no 'unsafe-eval') the probe throws and falls back, but the browser still
// reports a `securitypolicyviolation` for it. `jitless` skips the probe, so the browser sees no
// violation; form validation in the browser parses a few small objects, so the speed-up is not
// needed. Runs here because zod reads the setting when each schema is built, before any page code.
zodConfig({ jitless: true });

// Sentry is fully disabled in the browser unless NEXT_PUBLIC_SENTRY_DSN is
// set at build time. The NEXT_PUBLIC_SENTRY_ENVIRONMENT, _TRACES_SAMPLE_RATE
// and NEXT_PUBLIC_GIT_SHA values are filled from SENTRY_ENVIRONMENT,
// SENTRY_TRACES_SAMPLE_RATE and GIT_SHA by next.config.ts.
//
// The SDK itself (about 45 KB gzipped of the first chunk every page loaded) is not part of the scripts
// the page needs before its first paint: src/lib/sentry-lazy.ts catches errors with two small listeners
// until the SDK has been fetched, which happens when the page has loaded and the browser is idle, or at
// once when the first error arrives.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  loadSentry(
    async () => {
      const Sentry = await import("@sentry/nextjs");
      Sentry.init({
        dsn,
        dataCollection: sentryDataCollection,
        tracesSampleRate: parseSampleRate(
          process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
        ),
        environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || undefined,
        release: process.env.NEXT_PUBLIC_GIT_SHA || undefined,
      });
      return Sentry;
    },
  );
}

// Instruments client-side navigations (once the SDK is there; the first moments of a page have none).
export const onRouterTransitionStart = (href: string, navigationType: "push" | "replace" | "traverse") =>
  onSentryReady((Sentry) => Sentry.captureRouterTransitionStart(href, navigationType));
