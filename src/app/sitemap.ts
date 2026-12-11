import type { MetadataRoute } from "next";
import { buildSitemapEntries } from "@/lib/sitemap";

// Built on request (the site URL comes from the environment and the open tasks from the database), and
// kept for five minutes in this process so a crawler hammering it does not hammer MongoDB.
export const dynamic = "force-dynamic";

const TTL_MS = 5 * 60_000;
let cached: { at: number; entries: MetadataRoute.Sitemap } | null = null;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.entries;
  const entries = await buildSitemapEntries();
  cached = { at: Date.now(), entries };
  return entries;
}
