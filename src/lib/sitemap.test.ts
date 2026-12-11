import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { createPreLedgerTask, createUser, startTestDb } from "@/lib/payments/test-utils";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import Task from "@/models/Task";
import { buildSitemapEntries, PUBLIC_PATHS } from "@/lib/sitemap";
import { siteUrl } from "@/lib/site-url";
import robots, { DISALLOWED_PATHS } from "@/app/robots";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("sitemap_test");
});
afterAll(async () => {
  await db.stop();
});
beforeEach(async () => {
  await db.reset();
});

describe("siteUrl", () => {
  it("prefers NEXTAUTH_URL, strips trailing slashes and falls back", () => {
    expect(siteUrl({ NEXTAUTH_URL: "https://taskhub.example.com/", NEXT_PUBLIC_APP_URL: "https://other.example" })).toBe("https://taskhub.example.com");
    expect(siteUrl({ NEXT_PUBLIC_APP_URL: "https://app.example.com//" })).toBe("https://app.example.com");
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});

describe("buildSitemapEntries", () => {
  it("lists the public pages with absolute URLs and no private area", async () => {
    const entries = await buildSitemapEntries({ base: "https://t.example" });
    const urls = entries.map((e) => e.url);
    for (const p of PUBLIC_PATHS) expect(urls).toContain(`https://t.example${p.path}`);
    expect(urls.some((u) => /\/(admin|worker|buyer|api)(\/|$)/.test(u))).toBe(false);
    expect(urls.every((u) => u.startsWith("https://t.example/"))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
    // blog posts and help articles are listed too
    expect(urls.some((u) => u.startsWith("https://t.example/blog/"))).toBe(true);
    expect(urls).toContain("https://t.example/help/faq");
  });

  it("lists only open tasks, newest first, capped, with ids and dates only", async () => {
    const buyer = await createUser();
    const open = [];
    for (let i = 0; i < 4; i++) open.push(await createPreLedgerTask(buyer._id, { status: "open" }));
    const closed = await createPreLedgerTask(buyer._id, { status: "closed" });
    const blocked = await createPreLedgerTask(buyer._id, { status: "blocked" });
    await Task.updateOne({ _id: open[0]._id }, { $set: { createdAt: new Date(Date.now() - 60_000) } }, { timestamps: false });

    const all = (await buildSitemapEntries({ base: "https://t.example" })).filter((e) => e.url.includes("/tasks/"));
    const ids = all.map((e) => e.url.split("/tasks/")[1]);
    expect(ids.sort()).toEqual(open.map((t) => String(t._id)).sort());
    expect(ids).not.toContain(String(closed._id));
    expect(ids).not.toContain(String(blocked._id));
    expect(all[all.length - 1].url).toBe(`https://t.example/tasks/${String(open[0]._id)}`);
    expect(all.every((e) => e.lastModified instanceof Date)).toBe(true);
    expect(JSON.stringify(all)).not.toMatch(/buyer@example|Pre-ledger/);

    const capped = (await buildSitemapEntries({ base: "https://t.example", limit: 2 })).filter((e) => e.url.includes("/tasks/"));
    expect(capped).toHaveLength(2);
  });

  it("still returns the static pages when the database fails", async () => {
    const spy = vi.spyOn(Task, "find").mockImplementation(() => {
      throw new Error("db down");
    });
    const entries = await buildSitemapEntries({ base: "https://t.example" });
    spy.mockRestore();
    expect(entries.length).toBeGreaterThanOrEqual(PUBLIC_PATHS.length);
    expect(entries.some((e) => e.url.includes("/tasks/"))).toBe(false);
  });
});

describe("robots", () => {
  it("allows the site, disallows the private areas and points at the sitemap", () => {
    const old = process.env.NEXTAUTH_URL;
    process.env.NEXTAUTH_URL = "https://t.example/";
    try {
      const r = robots();
      const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
      expect(rule.allow).toBe("/");
      expect(rule.disallow).toEqual(DISALLOWED_PATHS);
      for (const p of ["/api/", "/admin", "/worker", "/buyer"]) expect(DISALLOWED_PATHS).toContain(p);
      expect(r.sitemap).toBe("https://t.example/sitemap.xml");
      // no public page is disallowed
      for (const p of PUBLIC_PATHS) expect(DISALLOWED_PATHS.some((d) => p.path.startsWith(d) && d !== "/")).toBe(false);
    } finally {
      if (old === undefined) delete process.env.NEXTAUTH_URL;
      else process.env.NEXTAUTH_URL = old;
    }
  });
});
