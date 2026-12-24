// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import HelpChunk from "@/models/HelpChunk";
import { hashEmbedder, type Embedder } from "@/lib/search/embeddings";
import { startTestDb } from "@/lib/payments/test-utils";
import { HELP_DIR, ingestHelp } from "./ingest";
import { retrieve } from "./retrieve";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_help_first_use_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await HelpChunk.deleteMany({});
  process.env.INLINE_JOBS = "1";
});
afterEach(() => {
  delete process.env.INLINE_JOBS;
  delete process.env.REDIS_URL;
});

/** Counts how many texts were embedded, which is the slow and paid part. */
function countingEmbedder(): Embedder & { calls: number } {
  const e = { ...hashEmbedder, calls: 0, embed: async (text: string) => (e.calls++, hashEmbedder.embed(text)) };
  return e;
}

describe("the first question on an empty database", () => {
  it("loads the articles and is answered from them, in either language", async () => {
    const found = await retrieve("What is the minimum withdrawal?", 5, hashEmbedder);
    expect(found.map((c) => c.docSlug)).toContain("withdrawals");
    expect(await HelpChunk.countDocuments({ lang: "en" })).toBeGreaterThan(0);
    expect((await retrieve("ন্যূনতম উত্তোলন কত কয়েন?", 5, hashEmbedder)).every((c) => c.lang === "bn")).toBe(true);
  });

  it("questions that arrive together share one load", async () => {
    const embedder = countingEmbedder();
    const all = await Promise.all(Array.from({ length: 5 }, () => retrieve("How do I buy coins?", 3, embedder)));
    expect(all.every((r) => r.length > 0)).toBe(true);
    expect(embedder.calls).toBe((await HelpChunk.countDocuments({})) + 5); // each stored text once, and the five questions
  });

  it("does not load them when a worker process will (REDIS_URL), or when the background work is off", async () => {
    process.env.REDIS_URL = "redis://redis:6379";
    expect(await retrieve("How do I buy coins?", 3, hashEmbedder)).toEqual([]);
    delete process.env.REDIS_URL;
    process.env.INLINE_JOBS = "0";
    expect(await retrieve("How do I buy coins?", 3, hashEmbedder)).toEqual([]);
    expect(await HelpChunk.countDocuments({})).toBe(0);
  });

  it("an embeddings provider that is down gives no answer instead of an error", async () => {
    const broken: Embedder = { ...hashEmbedder, embed: async () => Promise.reject(new Error("embeddings request failed: 429")) };
    await expect(retrieve("How do I buy coins?", 3, broken)).resolves.toEqual([]);
  });
});

describe("loading the articles", () => {
  it("refuses a folder without articles and keeps what is stored (the files are missing from the deployment)", async () => {
    await ingestHelp(HELP_DIR, hashEmbedder);
    const before = await HelpChunk.countDocuments({});
    const empty = await mkdtemp(path.join(os.tmpdir(), "help-empty-"));
    try {
      await expect(ingestHelp(empty, hashEmbedder)).rejects.toThrow(/no help articles/);
      await expect(ingestHelp(path.join(empty, "missing"), hashEmbedder)).rejects.toThrow(/no help articles/);
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
    expect(await HelpChunk.countDocuments({})).toBe(before);
  });

  it("two loads at once leave every article whole", async () => {
    await ingestHelp(HELP_DIR, hashEmbedder);
    const expected = await HelpChunk.countDocuments({});
    for (let round = 0; round < 3; round++) {
      await HelpChunk.deleteMany({});
      await Promise.all([ingestHelp(HELP_DIR, hashEmbedder), ingestHelp(HELP_DIR, hashEmbedder), ingestHelp(HELP_DIR, hashEmbedder)]);
      expect(await HelpChunk.countDocuments({})).toBe(expected);
    }
  });

  it("stops between articles when out of time, and the next load goes on", async () => {
    let asked = 0;
    const first = await ingestHelp(HELP_DIR, hashEmbedder, () => ++asked > 3);
    expect(first.reembedded).toHaveLength(3);
    const second = await ingestHelp(HELP_DIR, hashEmbedder);
    expect(second.reembedded).toHaveLength(13);
    expect(second.removed).toEqual([]);
  });
});
