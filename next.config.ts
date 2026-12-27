import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import createNextIntlPlugin from "next-intl/plugin";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Do not announce the framework in every response (found by the OWASP ZAP baseline scan).
  poweredByHeader: false,
  // Docker builds set BUILD_STANDALONE=1; Vercel builds leave it unset.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  // The help articles are read from disk at runtime: by their own pages, and by whatever loads them into the database
  // in an app without a worker process (any page can start that run, see src/lib/jobs/). `/*` matches every route.
  outputFileTracingIncludes: { "/*": ["./content/help/**/*.md"] },
  // pino and web-push are loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["pino", "web-push"],
  // Hand the browser bundle the Sentry settings it cannot read from the server
  // environment. Empty strings mean "not set".
  env: {
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT ?? "",
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE:
      process.env.SENTRY_TRACES_SAMPLE_RATE ?? "",
    NEXT_PUBLIC_GIT_SHA:
      process.env.GIT_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "",
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "*.ibb.co",
      },
      {
        protocol: "https",
        hostname: "ibb.co",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
  },
  compiler: {
    styledComponents: true,
  },
  experimental: {
    // When a proxy runs, Next.js buffers each request body (and silently cuts it at this size).
    // The biggest body any route accepts is a little over 4 MiB (UPLOAD_BODY_LIMIT in src/lib/body-limits.ts),
    // so keep this just above it instead of the 10 MB default.
    proxyClientMaxBodySize: "5mb",
  },
  async headers() {
    return [
      // The service worker must always be re-checked, or an old copy could stay installed.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      {
        source: "/:path*",
        headers: securityHeaders({ production: process.env.NODE_ENV === "production", socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL }),
      },
    ];
  },
};

// Source maps are uploaded to Sentry only when SENTRY_AUTH_TOKEN is set. With
// no token the build makes no Sentry network calls and cannot fail on Sentry.
const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !uploadSourceMaps },
  release: {
    name: process.env.GIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || undefined,
    create: uploadSourceMaps,
    finalize: uploadSourceMaps,
  },
});
