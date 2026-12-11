import { readdir } from "node:fs/promises";
import type { MetadataRoute } from "next";
import { connectDB } from "@/lib/db";
import { posts } from "@/blog/posts";
import { HELP_DIR } from "@/lib/help/ingest";
import { siteUrl } from "@/lib/site-url";
import Task from "@/models/Task";

/** How many open tasks the sitemap lists (the newest). */
export const SITEMAP_TASK_LIMIT = 500;

/** The public pages that need no sign-in. Keep in step with `robotsRules` in `src/app/robots.ts`. */
export const PUBLIC_PATHS: Array<{ path: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/tasks", changeFrequency: "daily", priority: 0.9 },
  { path: "/how-it-works", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
  { path: "/about", changeFrequency: "monthly", priority: 0.5 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.6 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/leaderboard", changeFrequency: "daily", priority: 0.5 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.4 },
  { path: "/support", changeFrequency: "monthly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.3 },
  { path: "/login", changeFrequency: "monthly", priority: 0.3 },
  { path: "/register", changeFrequency: "monthly", priority: 0.5 },
];

async function helpSlugs(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, "")).sort();
  } catch {
    return [];
  }
}

/**
 * Every URL of the sitemap: the static public pages, the blog posts, the help articles and the newest open
 * tasks (ids and dates only, nothing else from the task or its buyer). If the database cannot be reached the
 * task part is left out and the rest is still returned, so a database outage never makes the sitemap a 500.
 */
export async function buildSitemapEntries(
  opts: { base?: string; limit?: number; now?: Date; helpDir?: string } = {},
): Promise<MetadataRoute.Sitemap> {
  const base = opts.base ?? siteUrl();
  const now = opts.now ?? new Date();
  const entries: MetadataRoute.Sitemap = PUBLIC_PATHS.map((p) => ({
    url: `${base}${p.path}`,
    lastModified: now,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
  for (const post of posts) {
    const date = new Date(post.date);
    entries.push({ url: `${base}/blog/${post.slug}`, lastModified: Number.isNaN(date.getTime()) ? now : date, changeFrequency: "monthly", priority: 0.5 });
  }
  for (const slug of await helpSlugs(opts.helpDir ?? HELP_DIR)) {
    entries.push({ url: `${base}/help/${slug}`, lastModified: now, changeFrequency: "monthly", priority: 0.5 });
  }
  try {
    await connectDB();
    const tasks = await Task.find({ status: "open" })
      .sort({ createdAt: -1 })
      .limit(opts.limit ?? SITEMAP_TASK_LIMIT)
      .select("_id createdAt updatedAt")
      .lean<Array<{ _id: unknown; createdAt?: Date; updatedAt?: Date }>>();
    for (const t of tasks) {
      entries.push({ url: `${base}/tasks/${String(t._id)}`, lastModified: t.updatedAt ?? t.createdAt ?? now, changeFrequency: "daily", priority: 0.6 });
    }
  } catch {
    // no database: static pages only
  }
  return entries;
}
