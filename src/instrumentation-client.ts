import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { parseSampleRate, sentryDataCollection } from "@/lib/sentry-options";

// Zod compiles a faster parser with `new Function` and probes for permission first. Under our
// Content-Security-Policy (no 'unsafe-eval') the probe throws and falls back, but the browser still
// reports a `securitypolicyviolation` for it. `jitless` skips the probe, so the browser sees no
// violation; form validation in the browser parses a few small objects, so the speed-up is not
// needed. Runs here because zod reads the setting when each schema is built, before any page code.
z.config({ jitless: true });

// Sentry is fully disabled in the browser unless NEXT_PUBLIC_SENTRY_DSN is
// set at build time. The NEXT_PUBLIC_SENTRY_ENVIRONMENT, _TRACES_SAMPLE_RATE
// and NEXT_PUBLIC_GIT_SHA values are filled from SENTRY_ENVIRONMENT,
// SENTRY_TRACES_SAMPLE_RATE and GIT_SHA by next.config.ts.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    dataCollection: sentryDataCollection,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || undefined,
    release: process.env.NEXT_PUBLIC_GIT_SHA || undefined,
  });
}

// Instruments client-side navigations.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
