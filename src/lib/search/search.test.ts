// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import RecoEvent from "@/models/RecoEvent";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { hashEmbedder, tokens, voyageEmbedder } from "./embeddings";
import { computeProfileVector, hitRateAtK, hybridSearch, recommend, refreshProfiles } from "./hybrid";
import { backfillEmbeddings, cosine, embedTask, meanVector, reciprocalRankFusion, vectorSearch } from "./vector";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
import { GET as searchGet } from "@/app/api/v1/tasks/search/route";
import { GET as recoGet } from "@/app/api/v1/tasks/recommended/route";
import { POST as eventPost } from "@/app/api/v1/tasks/reco-events/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_search_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await RecoEvent.deleteMany({});
});

describe("embeddings", () => {
  it("tokenizes with stop words removed and light stemming", () => {
    expect(tokens("Watching the YouTube videos and subscribing")).toEqual(["watch", "youtube", "video", "subscrib"]);
  });

  it("the hashing embedder is deterministic, normalized, and similar for shared words only", async () => {
    const a = await hashEmbedder.embed("subscribe to my youtube channel");
    const b = await hashEmbedder.embed("youtube channel subscribers needed");
    const c = await hashEmbedder.embed("translate a document into bangla");
    expect(a).toEqual(await hashEmbedder.embed("subscribe to my youtube channel"));
    expect(Math.hypot(...a)).toBeCloseTo(1, 6);
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
    expect(a).toHaveLength(hashEmbedder.dimensions);
  });

  it("the Voyage embedder sends the key and model, checks the shape, and fails loudly", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: [{ embedding: [3, 4] }] }), { status: 200 })) as unknown as typeof fetch;
    const e = voyageEmbedder({ apiKey: "k", model: "voyage-x", dimensions: 2, fetchImpl });
    expect(await e.embed("hello")).toEqual([0.6, 0.8]);
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://api.voyageai.com/v1/embeddings");
    expect(init.headers.authorization).toBe("Bearer k");
    expect(JSON.parse(init.body)).toMatchObject({ model: "voyage-x", output_dimension: 2 });
    const wrong = voyageEmbedder({ apiKey: "k", model: "m", dimensions: 3, fetchImpl });
    await expect(wrong.embed("x")).rejects.toThrow(/wrong shape/);
    const down = voyageEmbedder({ apiKey: "k", model: "m", dimensions: 2, fetchImpl: (async () => new Response("no", { status: 503 })) as unknown as typeof fetch });
    await expect(down.embed("x")).rejects.toThrow(/503/);
  });
});

describe("vector helpers", () => {
  it("cosine, mean vector and reciprocal rank fusion", () => {
    expect(cosine([1, 0], [1, 0])).toBe(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 0], [1, 0, 0])).toBe(0);
    expect(meanVector([])).toBeNull();
    expect(meanVector([[1, 0], [0, 1]])!.map((x) => +x.toFixed(4))).toEqual([0.7071, 0.7071]);
    const fused = reciprocalRankFusion([["a", "b", "c"], ["b", "d", "a"]]);
    expect(fused.map((f) => f.id)).toEqual(["b", "a", "d", "c"]);
    expect(fused[0].score).toBeCloseTo(1 / 62 + 1 / 61, 10);
  });
});

async function seed() {
  const buyer = await createUser(1_000_000);
  const other = await createUser(1_000_000);
  const make = async (title: string, category: string, details: string, opts: { minLevel?: number; buyer?: typeof buyer; reward?: number } = {}) => {
    const res = await createFundedTask({
      buyerId: String((opts.buyer ?? buyer)._id),
      buyerName: "B",
      buyerEmail: "b@x.test",
      data: { ...taskInput({ requiredWorkers: 5, payableAmount: opts.reward ?? 10 }), title, details, category, minLevel: opts.minLevel ?? 0 },
    });
    if (!res.ok) throw new Error("setup failed");
    await embedTask(String(res.task._id), hashEmbedder);
    return res.task;
  };
  return { buyer, other, make };
}
async function worker() {
  const w = await createUser(0);
  await User.updateOne({ _id: w._id }, { $set: { role: "worker" } });
  return w;
}

describe("search and recommendations", () => {
  it("embeds a task with the model name, and the sweep re-embeds tasks from another model", async () => {
    const { make } = await seed();
    const t = await make("Subscribe to my channel", "Social Media", "Open the link and press subscribe.");
    const stored = await Task.findById(t._id).select("+embedding").lean();
    expect(stored?.embedding).toHaveLength(256);
    expect(stored?.embeddingModel).toBe(hashEmbedder.model);
    await Task.updateOne({ _id: t._id }, { $set: { embeddingModel: "old-model" } });
    expect(await backfillEmbeddings(50, hashEmbedder)).toEqual({ embedded: 1, failed: 0 });
    expect((await Task.findById(t._id).lean())?.embeddingModel).toBe(hashEmbedder.model);
    expect(await backfillEmbeddings(50, hashEmbedder)).toEqual({ embedded: 0, failed: 0 });
  });

  it("vector search respects status, level, the buyer's own tasks and exclusions", async () => {
    const { buyer, other, make } = await seed();
    const ok = await make("Review a mobile app", "Testing", "Install the app and review it.");
    const hard = await make("Review a mobile app expert", "Testing", "Install the app and review it.", { minLevel: 3 });
    const own = await make("Review a mobile app mine", "Testing", "Install the app and review it.", { buyer: other });
    const closed = await make("Review a mobile app closed", "Testing", "Install the app and review it.");
    await Task.updateOne({ _id: closed._id }, { $set: { status: "closed" } });
    const q = await hashEmbedder.embed("review a mobile app");
    const ids = async (f: Parameters<typeof vectorSearch>[2]) => (await vectorSearch(q, hashEmbedder.model, f)).map((r) => r.id);

    expect(await ids({ maxMinLevel: 0 })).toEqual(expect.arrayContaining([String(ok._id), String(own._id)]));
    expect(await ids({ maxMinLevel: 0 })).not.toContain(String(hard._id));
    expect(await ids({ maxMinLevel: 0 })).not.toContain(String(closed._id));
    expect(await ids({ maxMinLevel: 3 })).toContain(String(hard._id));
    expect(await ids({ maxMinLevel: 0, excludeBuyerId: String(other._id) })).not.toContain(String(own._id));
    expect(await ids({ maxMinLevel: 0, excludeTaskIds: [String(ok._id)] })).not.toContain(String(ok._id));
    expect(await ids({ maxMinLevel: 0, category: "Design" })).toEqual([]);
    expect(buyer).toBeTruthy();
  });

  it("hybrid search finds exact names by keyword and related tasks by vector", async () => {
    const { make } = await seed();
    const yt = await make("Subscribe to a YouTube channel", "Social Media", "Press subscribe and send a screenshot.");
    await make("Translate a document into Bangla", "Translation", "Translate two pages.");
    const w = await worker();
    const res = await hybridSearch("youtube subscribe", { userId: String(w._id), level: 0 }, { embedder: hashEmbedder });
    expect(String(res[0]._id)).toBe(String(yt._id));
  });

  it("recommends from the worker's approved tasks, hides what they already did, and falls back to newest with no history", async () => {
    const { make } = await seed();
    const w = await worker();
    const done = await make("Subscribe to a YouTube channel", "Social Media", "Press subscribe and send a screenshot.");
    const similar = await make("Subscribe to my YouTube channel today", "Social Media", "Press subscribe, screenshot please.");
    const unrelated = await make("Translate a legal document into Bangla", "Translation", "Translate two pages carefully.");

    const cold = await recommend({ userId: String(w._id), level: 0 }, { embedder: hashEmbedder });
    expect(cold.source).toBe("newest");
    expect(cold.tasks).toHaveLength(3);

    const sub = await createPendingSubmission(done, w._id);
    await Submission.updateOne({ _id: sub._id }, { $set: { status: "approved", decidedAt: new Date() } });
    expect(await computeProfileVector(String(w._id), hashEmbedder)).toHaveLength(256);
    const warm = await recommend({ userId: String(w._id), level: 0 }, { embedder: hashEmbedder });
    expect(warm.source).toBe("profile");
    const order = warm.tasks.map((t) => String(t._id));
    expect(order).not.toContain(String(done._id)); // already submitted
    expect(order[0]).toBe(String(similar._id));
    expect(order).not.toContain(String(unrelated._id)); // no overlap, similarity 0
    expect(await refreshProfiles(10, hashEmbedder)).toBe(1);
  });

  it("hit rate at k counts hidden tasks found in the top k", () => {
    expect(hitRateAtK([{ hidden: ["a", "b"], recommended: ["a", "x", "y"] }, { hidden: ["c"], recommended: ["z"] }], 3)).toBeCloseTo(1 / 3);
    expect(hitRateAtK([{ hidden: ["a"], recommended: ["x", "a"] }], 1)).toBe(0);
    expect(hitRateAtK([], 10)).toBeNull();
  });
});

describe("routes", () => {
  it("search is for workers, needs a real query, and returns ranked results", async () => {
    const { make } = await seed();
    await make("Subscribe to a YouTube channel", "Social Media", "Press subscribe.");
    const w = await worker();
    const call = (q: string) => searchGet(new NextRequest(`https://app.test/api/v1/tasks/search?q=${encodeURIComponent(q)}`));
    authMock.mockResolvedValue({ user: { id: String(w._id), role: "buyer" } });
    expect((await call("youtube")).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: String(w._id), role: "worker" } });
    expect((await call("y")).status).toBe(400);
    const res = await call("youtube channel");
    expect(res.status).toBe(200);
    expect((await res.json()).results.length).toBeGreaterThan(0);
    expect((await recoGet()).status).toBe(200);
  });

  it("logs impressions and clicks for the two lists, validated", async () => {
    const w = await worker();
    const t = new mongoose.Types.ObjectId().toString();
    const post = (body: unknown) => eventPost(new NextRequest("https://app.test/api", { method: "POST", body: JSON.stringify(body) }));
    authMock.mockResolvedValue({ user: { id: String(w._id), role: "worker" } });
    expect((await post({ list: "recommended", type: "click", taskIds: [t] })).status).toBe(200);
    expect((await post({ list: "recommended", type: "impression", taskIds: [t, t] })).status).toBe(200);
    expect((await post({ list: "other", type: "click", taskIds: [t] })).status).toBe(400);
    expect((await post({ list: "latest", type: "click", taskIds: ["nope"] })).status).toBe(400);
    expect(await RecoEvent.countDocuments({ list: "recommended", type: "click" })).toBe(1);
    expect(await RecoEvent.countDocuments({ type: "impression" })).toBe(2);
  });
});

/**
 * A labelled query set against the local hashing embedder. It is lexical, not semantic, so
 * the numbers below are about word overlap. They say nothing about a real embedding model.
 */
describe("labelled queries with the local embedder", () => {
  const corpus: Record<string, [string, string, string]> = {
    yt1: ["Subscribe to a YouTube channel", "Social Media", "Open the channel link and press subscribe, then send a screenshot."],
    yt2: ["Watch my channel trailer", "Social Media", "Watch the full trailer video on my channel and like it."],
    app1: ["Test a mobile app and report bugs", "Testing", "Install the Android app, try the signup flow and report any bugs."],
    app2: ["Review my app on the store", "Testing", "Install the app and write an honest review."],
    tr1: ["Translate a product page into Bangla", "Translation", "Translate the English page into natural Bangla."],
    tr2: ["Proofread Bangla text", "Translation", "Read the Bangla article and fix spelling mistakes."],
    de1: ["Enter data from receipts into a spreadsheet", "Data Entry", "Type the receipt totals and dates into a spreadsheet."],
    de2: ["Copy product names into a sheet", "Data Entry", "Copy product names and prices from a website into a sheet."],
    wr1: ["Write a 300 word blog post about coffee", "Writing", "Write an original blog post about coffee brewing."],
    wr2: ["Write product descriptions", "Writing", "Write short descriptions for five products."],
    sv1: ["Answer a 5 minute survey about shopping", "Research", "Complete the online survey about shopping habits."],
    sv2: ["Fill a short questionnaire on sleep", "Research", "Answer the questionnaire about sleep habits honestly."],
  };
  const queries: Array<{ q: string; relevant: string[]; kind: "lexical" | "semantic" }> = [
    { q: "subscribe youtube channel", relevant: ["yt1"], kind: "lexical" },
    { q: "watch channel video", relevant: ["yt2"], kind: "lexical" },
    { q: "test android app bugs", relevant: ["app1"], kind: "lexical" },
    { q: "review app store", relevant: ["app2"], kind: "lexical" },
    { q: "translate page bangla", relevant: ["tr1"], kind: "lexical" },
    { q: "bangla spelling proofread", relevant: ["tr2"], kind: "lexical" },
    { q: "type receipts spreadsheet", relevant: ["de1"], kind: "lexical" },
    { q: "copy product names sheet", relevant: ["de2"], kind: "lexical" },
    { q: "blog post coffee", relevant: ["wr1"], kind: "lexical" },
    { q: "product descriptions writing", relevant: ["wr2"], kind: "lexical" },
    { q: "survey shopping habits", relevant: ["sv1"], kind: "lexical" },
    { q: "sleep questionnaire", relevant: ["sv2"], kind: "lexical" },
    { q: "grow my video audience", relevant: ["yt1", "yt2"], kind: "semantic" },
    { q: "find problems in my application", relevant: ["app1"], kind: "semantic" },
    { q: "convert english text to my language", relevant: ["tr1"], kind: "semantic" },
    { q: "digitize paper records", relevant: ["de1"], kind: "semantic" },
    { q: "create articles", relevant: ["wr1", "wr2"], kind: "semantic" },
    { q: "opinion poll participants", relevant: ["sv1", "sv2"], kind: "semantic" },
    { q: "check text for errors", relevant: ["tr2"], kind: "semantic" },
    { q: "rate my software", relevant: ["app2"], kind: "semantic" },
  ];

  it("lexical queries are found at rank 3 or better; the semantic ones are only recorded", async () => {
    const { make } = await seed();
    const ids = new Map<string, string>();
    for (const [key, [title, category, details]] of Object.entries(corpus)) ids.set(String((await make(title, category, details))._id), key);
    const w = await worker();
    const hits = { lexical: 0, semantic: 0 };
    const counts = { lexical: 0, semantic: 0 };
    for (const { q, relevant, kind } of queries) {
      const res = await hybridSearch(q, { userId: String(w._id), level: 0 }, { embedder: hashEmbedder, limit: 3 });
      const top = res.map((r) => ids.get(String(r._id)));
      counts[kind]++;
      if (relevant.some((r) => top.includes(r))) hits[kind]++;
    }
    console.info(`labelled queries (local embedder, hit in top 3): lexical ${hits.lexical}/${counts.lexical}, semantic ${hits.semantic}/${counts.semantic}`);
    expect(counts).toEqual({ lexical: 12, semantic: 8 });
    expect(hits.lexical).toBeGreaterThanOrEqual(11);
  });
});
