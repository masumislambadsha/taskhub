/**
 * The public origin of the site (no trailing slash), used for absolute URLs in robots.txt and the sitemap.
 * It is `NEXTAUTH_URL`, which every deployment already sets (it is the URL users reach the site at); then
 * `NEXT_PUBLIC_APP_URL`; then `http://localhost:3000` for local development. Read at request time.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.NEXTAUTH_URL || env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return raw.trim().replace(/\/+$/, "");
}
