import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/** Private areas: the signed-in apps (including their messages), the API and the one-off auth and payment pages. */
export const DISALLOWED_PATHS = [
  "/api/",
  "/admin",
  "/worker",
  "/buyer",
  "/auth/",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/payment-return",
  "/offline",
];

// Read per request: the site URL comes from the environment.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
