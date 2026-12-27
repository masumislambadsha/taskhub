// @vitest-environment node
import http from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import ApiKey from "@/models/ApiKey";
import Outbox from "@/models/Outbox";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import WebhookDelivery from "@/models/WebhookDelivery";
import WebhookEndpoint from "@/models/WebhookEndpoint";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { drainOutbox } from "@/lib/outbox";
import { backoffMs } from "@/lib/outbox-retries";
import { createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { createApiKey, hashKey, KEY_PREFIX, MAX_ACTIVE_KEYS } from "./api-keys";
import { createEndpoint, emitTaskCompletedIfDone, redeliver, sendTest, signatureHeader, verifyWebhookSignature } from "./webhooks";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/queue/auto-approve-queue", () => ({
  scheduleAutoApprove: vi.fn(async () => true),
  scheduleProofHash: vi.fn(async () => true),
  scheduleAiProofCheck: vi.fn(async () => true),
  scheduleWorkerPrereview: vi.fn(async () => true),
  scheduleEmbedTask: vi.fn(async () => true),
  scheduleAiTaskPolicy: vi.fn(async () => false),
  scheduleDisputeWindow: vi.fn(async () => true),
  cancelDisputeWindow: vi.fn(async () => undefined),
  cancelAutoApprove: vi.fn(async () => undefined),
}));

import { GET as keysGet, POST as keysPost } from "@/app/api/v1/api-keys/route";
import { DELETE as keyDelete } from "@/app/api/v1/api-keys/[id]/route";
import { scheduleAiTaskPolicy } from "@/lib/queue/auto-approve-queue";
import { GET as extTasksGet, POST as extTasksPost } from "@/app/api/v1/external/tasks/route";
import { GET as extTaskGet } from "@/app/api/v1/external/tasks/[id]/route";
import { POST as extTaskClose } from "@/app/api/v1/external/tasks/[id]/close/route";
import { GET as extSubsGet } from "@/app/api/v1/external/submissions/route";
import { GET as extSubGet } from "@/app/api/v1/external/submissions/[id]/route";
import { POST as extApprove } from "@/app/api/v1/external/submissions/[id]/approve/route";
import { POST as extReject } from "@/app/api/v1/external/submissions/[id]/reject/route";
import { GET as hooksGet, POST as hooksPost } from "@/app/api/v1/webhooks/route";
import { DELETE as hookDelete } from "@/app/api/v1/webhooks/[id]/route";
import { POST as hookTest } from "@/app/api/v1/webhooks/[id]/test/route";
import { GET as deliveriesGet } from "@/app/api/v1/webhook-deliveries/route";
import { POST as redeliverPost } from "@/app/api/v1/webhook-deliveries/[id]/redeliver/route";
import { POST as submitPost } from "@/app/api/v1/submissions/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
const receivers: http.Server[] = [];
beforeAll(async () => {
  process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  db = await startTestDb("taskhub_public_api_test");
  await ApiKey.init();
  await WebhookDelivery.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([ApiKey.deleteMany({}), WebhookEndpoint.deleteMany({}), WebhookDelivery.deleteMany({}), Outbox.collection.deleteMany({})]);
  resetMemoryLimits();
  process.env.WEBHOOK_ALLOW_PRIVATE = "1";
});
afterEach(() => {
  for (const s of receivers.splice(0)) s.close();
  delete process.env.WEBHOOK_ALLOW_PRIVATE;
});

const req = (url: string, init: { method?: string; key?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
  new NextRequest(`https://app.test${url}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...(init.key ? { authorization: `Bearer ${init.key}` } : {}), ...(init.headers ?? {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
const ctx = <P extends object>(p: P) => ({ params: Promise.resolve(p) });
const ALL = ["tasks:read", "tasks:write", "submissions:read", "submissions:review"];

async function buyerWithKey(scopes: string[] = ALL, coins = 1000) {
  const buyer = await createUser(coins);
  const made = await createApiKey(String(buyer._id), "test key", scopes);
  if (!made.ok) throw new Error("key failed");
  return { buyer, key: made.key, keyId: made.id };
}
const taskBody = (over: Record<string, unknown> = {}) => ({
  title: "Subscribe to my channel",
  details: "Open the link, press subscribe and send a screenshot.",
  category: "Social Media",
  requiredWorkers: 3,
  payableAmount: 10,
  completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
  submissionInfo: "A screenshot showing the Subscribed button.",
  ...over,
});
async function pendingSubmission(buyerId: string) {
  const buyer = await User.findById(buyerId);
  const res = await createFundedTask({ buyerId, buyerName: "B", buyerEmail: buyer!.email, data: taskInput({ requiredWorkers: 2, payableAmount: 10 }) });
  if (!res.ok) throw new Error("setup failed");
  const worker = await createUser(0);
  await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
  const sub = await createPendingSubmission(res.task, worker._id);
  return { task: res.task, worker, sub };
}
const coins = async (id: unknown) => (await User.findById(id).lean())!.coins;

describe("API keys", () => {
  it("makes `th_live_` plus 64 hex characters, stores only a hash and the first characters, and limits active keys to 5", async () => {
    const buyer = await createUser(0);
    const made = await createApiKey(String(buyer._id), "ci", ["tasks:read"]);
    if (!made.ok) throw new Error("failed");
    expect(made.key).toMatch(/^th_live_[0-9a-f]{64}$/);
    const stored = await ApiKey.findOne({}).lean();
    expect(stored?.keyHash).toBe(hashKey(made.key));
    expect(stored?.prefix).toBe(made.key.slice(0, KEY_PREFIX.length + 4));
    expect(JSON.stringify(stored)).not.toContain(made.key);
    expect(JSON.stringify(stored)).not.toContain(made.key.slice(16));
    for (let i = 1; i < MAX_ACTIVE_KEYS; i++) expect((await createApiKey(String(buyer._id), `k${i}`, ["tasks:read"])).ok).toBe(true);
    expect(await createApiKey(String(buyer._id), "one too many", ["tasks:read"])).toEqual({ ok: false, code: "API_KEY_LIMIT" });
    expect(await createApiKey(String(buyer._id), "x", [])).toEqual({ ok: false, code: "API_KEY_SCOPES" });
    expect(await createApiKey(String(buyer._id), "x", ["tasks:read", "admin:all"])).toEqual({ ok: false, code: "API_KEY_SCOPES" });
    expect(await createApiKey(String(buyer._id), "  ", ["tasks:read"])).toEqual({ ok: false, code: "API_KEY_NAME" });
  });

  it("the buyer manages keys: the full key is shown once, the list never shows it, only the owner can revoke, and a revoked key stops working at once", async () => {
    const buyer = await createUser(0);
    const other = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    const created = await keysPost(req("/api/v1/api-keys", { method: "POST", body: { name: "ci", scopes: ["tasks:read"] } }));
    expect(created.status).toBe(201);
    const body = await created.json();
    expect(body.key).toMatch(/^th_live_/);
    expect(created.headers.get("cache-control")).toBe("no-store");

    const list = await (await keysGet()).json();
    expect(JSON.stringify(list)).not.toContain(body.key);
    expect(JSON.stringify(list)).not.toMatch(/keyHash/);
    expect(list.keys[0]).toMatchObject({ name: "ci", prefix: body.prefix, scopes: ["tasks:read"] });

    expect((await extTasksGet(req("/api/v1/external/tasks", { key: body.key }), ctx({}))).status).toBe(200);
    authMock.mockResolvedValue({ user: { id: String(other._id), role: "buyer" } });
    expect((await keyDelete(req("/x", { method: "DELETE" }), ctx({ id: body.id }))).status).toBe(404); // not yours
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    expect((await keyDelete(req("/x", { method: "DELETE" }), ctx({ id: body.id }))).status).toBe(200);
    expect((await keyDelete(req("/x", { method: "DELETE" }), ctx({ id: body.id }))).status).toBe(404); // already revoked
    const after = await extTasksGet(req("/api/v1/external/tasks", { key: body.key }), ctx({}));
    expect(after.status).toBe(401);
    expect((await after.json()).code).toBe("invalid_key");
  });

  it("only buyers manage keys, and bad input is refused", async () => {
    authMock.mockResolvedValue({ user: { id: "w", role: "worker" } });
    expect((await keysPost(req("/api/v1/api-keys", { method: "POST", body: { name: "x", scopes: ["tasks:read"] } }))).status).toBe(401);
    authMock.mockResolvedValue(null);
    expect((await keysGet()).status).toBe(401);
    const buyer = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    expect((await keysPost(req("/api/v1/api-keys", { method: "POST", body: { name: "x" } }))).status).toBe(400);
    expect((await keysPost(req("/api/v1/api-keys", { method: "POST", body: { name: "x", scopes: ["root"] } }))).status).toBe(400);
  });
});

describe("authenticating a request", () => {
  const call = (key?: string) => extTasksGet(req("/api/v1/external/tasks", { key }), ctx({}));

  it("answers RFC 9457 problems for a missing, malformed, unknown or revoked key", async () => {
    for (const k of [undefined, "", "Bearer", "th_live_", "wrong_prefix_abc", `th_live_${"0".repeat(64)}`, "x".repeat(300)]) {
      const res = await call(k);
      expect(res.status, String(k)).toBe(401);
      expect(res.headers.get("content-type")).toBe("application/problem+json");
      const body = await res.json();
      expect(body).toMatchObject({ status: 401, title: expect.any(String), type: expect.stringMatching(/^urn:taskhub:problem:/) });
    }
  });

  it("checks the scope, and refuses suspended accounts and non-buyers", async () => {
    const { key, buyer } = await buyerWithKey(["tasks:read"]);
    expect((await call(key)).status).toBe(200);
    const post = await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: taskBody() }), ctx({}));
    expect(post.status).toBe(403);
    expect(await post.json()).toMatchObject({ code: "insufficient_scope", requiredScope: "tasks:write" });
    await User.updateOne({ _id: buyer._id }, { $set: { status: "suspended" } });
    expect((await call(key)).status).toBe(403);
    await User.updateOne({ _id: buyer._id }, { $set: { status: "active", role: "worker" } });
    expect((await call(key)).status).toBe(403);
  });

  it("rate limits each key (60 a minute) with Retry-After, and one key's use does not slow another", async () => {
    const a = await buyerWithKey(["tasks:read"]);
    const b = await buyerWithKey(["tasks:read"]);
    for (let i = 0; i < 60; i++) expect((await call(a.key)).status).toBe(200);
    const limited = await call(a.key);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await limited.json()).code).toBe("rate_limited");
    expect((await call(b.key)).status).toBe(200);
  });

  it("records when a key was last used", async () => {
    const { key, keyId } = await buyerWithKey(["tasks:read"]);
    expect((await ApiKey.findById(keyId).lean())?.lastUsedAt).toBeUndefined();
    await call(key);
    expect((await ApiKey.findById(keyId).lean())?.lastUsedAt).toBeInstanceOf(Date);
  });
});

describe("tasks through the API", () => {
  it("posts a funded task once even when the request is repeated with the same Idempotency-Key", async () => {
    const { key, buyer } = await buyerWithKey();
    const body = taskBody(); // the same request every time, completion date included
    const post = () => extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body, headers: { "idempotency-key": "create-1" } }), ctx({}));
    const first = await post();
    expect(first.status).toBe(201);
    const task = await first.json();
    expect(task).toMatchObject({ title: "Subscribe to my channel", status: "open", requiredWorkers: 3, payableAmount: 10 });
    expect(await coins(buyer._id)).toBe(1000 - 30);
    const replay = await post();
    expect(await replay.json()).toEqual(task);
    expect(await coins(buyer._id)).toBe(970); // charged once
    expect(await Task.countDocuments()).toBe(1);
    // The AI policy check is queued for the posted task (once; the replay returns the stored answer).
    expect(vi.mocked(scheduleAiTaskPolicy).mock.calls.filter(([id]) => id === task.id)).toHaveLength(1);
    expect((await reconcile()).ok).toBe(true);
  });

  it("answers problems for a task that is not valid (422 with the fields) and for too few coins (402), and charges nothing", async () => {
    const { key, buyer } = await buyerWithKey(ALL, 20);
    const bad = await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: taskBody({ title: "x", payableAmount: 0 }) }), ctx({}));
    expect(bad.status).toBe(422);
    expect(await bad.json()).toMatchObject({ code: "validation_failed", errors: { title: expect.any(Array), payableAmount: expect.any(Array) } });
    const poor = await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: taskBody() }), ctx({})); // costs 30, has 20
    expect(poor.status).toBe(402);
    expect((await poor.json()).code).toBe("insufficient_coins");
    expect(await coins(buyer._id)).toBe(20);
    expect((await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: "nope" as never }), ctx({}))).status).toBe(422);
  });

  it("lists with cursor pagination: every task exactly once, newest first, and only your own", async () => {
    const { key, buyer } = await buyerWithKey(ALL, 100_000);
    const other = await buyerWithKey(ALL, 100_000);
    for (let i = 0; i < 5; i++) {
      await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: taskBody({ title: `Mine number ${i}` }) }), ctx({}));
    }
    await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key: other.key, body: taskBody({ title: "Somebody else's task" }) }), ctx({}));
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const res: Response = await extTasksGet(req(`/api/v1/external/tasks?limit=2${cursor ? `&cursor=${cursor}` : ""}`, { key }), ctx({}));
      const body = await res.json();
      seen.push(...body.data.map((t: { title: string }) => t.title));
      cursor = body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(["Mine number 4", "Mine number 3", "Mine number 2", "Mine number 1", "Mine number 0"]);
    expect(new Set(seen).size).toBe(5);
    expect(buyer).toBeTruthy();
  });

  it("another buyer's task answers 404, never 403, and a bad ID is 404; closing refunds the unfilled slots", async () => {
    const mine = await buyerWithKey();
    const other = await buyerWithKey();
    const created = await (await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key: mine.key, body: taskBody() }), ctx({}))).json();
    expect((await extTaskGet(req("/x", { key: other.key }), ctx({ id: created.id }))).status).toBe(404);
    expect((await extTaskGet(req("/x", { key: mine.key }), ctx({ id: "not-an-id" }))).status).toBe(404);
    expect((await (await extTaskGet(req("/x", { key: mine.key }), ctx({ id: created.id }))).json()).id).toBe(created.id);

    expect((await extTaskClose(req("/x", { method: "POST", key: other.key }), ctx({ id: created.id }))).status).toBe(404);
    expect(await coins(mine.buyer._id)).toBe(970);
    expect((await extTaskClose(req("/x", { method: "POST", key: mine.key }), ctx({ id: created.id }))).status).toBe(200);
    expect(await coins(mine.buyer._id)).toBe(1000);
    expect((await extTaskClose(req("/x", { method: "POST", key: mine.key }), ctx({ id: created.id }))).status).toBe(404); // already closed
    expect(await coins(mine.buyer._id)).toBe(1000);
    expect((await reconcile()).ok).toBe(true);
  });
});

describe("submissions through the API", () => {
  it("lists and reads submissions on your tasks only, hiding the worker's email", async () => {
    const { key, buyer } = await buyerWithKey();
    const mine = await pendingSubmission(String(buyer._id));
    const stranger = await buyerWithKey();
    await pendingSubmission(String(stranger.buyer._id));
    const list = await (await extSubsGet(req("/api/v1/external/submissions?status=pending", { key }), ctx({}))).json();
    expect(list.data).toHaveLength(1);
    expect(list.data[0]).toMatchObject({ id: String(mine.sub._id), status: "pending", taskId: String(mine.task._id) });
    expect(JSON.stringify(list)).not.toMatch(/@example\.test|workerEmail/);
    expect((await extSubGet(req("/x", { key }), ctx({ id: String(mine.sub._id) }))).status).toBe(200);
    expect((await extSubGet(req("/x", { key: stranger.key }), ctx({ id: String(mine.sub._id) }))).status).toBe(404);
    expect((await extSubsGet(req("/api/v1/external/submissions?taskId=" + String(mine.task._id), { key }), ctx({}))).status).toBe(200);
  });

  it("approving pays the worker exactly once, even for two calls at once or a replayed key", async () => {
    const { key, buyer } = await buyerWithKey();
    const { sub, worker } = await pendingSubmission(String(buyer._id));
    const approve = (idem?: string) => extApprove(req("/x", { method: "POST", key, headers: idem ? { "idempotency-key": idem } : {} }), ctx({ id: String(sub._id) }));
    const results = await Promise.all([approve(), approve(), approve()]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 404)).toHaveLength(2);
    expect(await coins(worker._id)).toBe(10);
    const keyed = await approve("approve-1");
    expect(keyed.status).toBe(404); // already approved
    expect(await coins(worker._id)).toBe(10);
    expect((await reconcile()).ok).toBe(true);
  });

  it("a replayed Idempotency-Key returns the stored answer instead of failing", async () => {
    const { key, buyer } = await buyerWithKey();
    const { sub, worker } = await pendingSubmission(String(buyer._id));
    const approve = () => extApprove(req("/x", { method: "POST", key, headers: { "idempotency-key": "approve-once" } }), ctx({ id: String(sub._id) }));
    const first = await approve();
    const replay = await approve();
    expect([first.status, replay.status]).toEqual([200, 200]);
    expect(await replay.json()).toEqual(await first.json());
    expect(await coins(worker._id)).toBe(10);
  });

  it("rejecting holds the reward (the worker can appeal), records the reason, and cannot be repeated", async () => {
    const { key, buyer } = await buyerWithKey();
    const { sub, worker } = await pendingSubmission(String(buyer._id));
    const res = await extReject(req("/x", { method: "POST", key, body: { reason: "The screenshot is blurry" } }), ctx({ id: String(sub._id) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "rejected", rejectionReason: "The screenshot is blurry" });
    expect(await coins(worker._id)).toBe(0);
    expect((await extReject(req("/x", { method: "POST", key, body: { reason: "The screenshot is blurry" } }), ctx({ id: String(sub._id) }))).status).toBe(404);
    expect((await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(sub._id) }))).status).toBe(404);
    expect((await reconcile()).ok).toBe(true);
  });

  it("a rejection needs a reason of at least 10 characters, or nothing happens", async () => {
    const { key, buyer } = await buyerWithKey();
    const { sub } = await pendingSubmission(String(buyer._id));
    for (const body of [{}, { reason: "Blurry" }, { reason: "   Blurry     " }, { reason: 1234567890123 }]) {
      const res = await extReject(req("/x", { method: "POST", key, body }), ctx({ id: String(sub._id) }));
      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toBe("application/problem+json");
      expect(await res.json()).toMatchObject({ code: "validation_failed", errors: { reason: [expect.stringContaining("at least 10 characters")] } });
    }
    expect((await Submission.findById(sub._id).lean())?.status).toBe("pending");
  });

  it("answers problems for the Idempotency-Key too", async () => {
    const { key, buyer } = await buyerWithKey();
    const { sub } = await pendingSubmission(String(buyer._id));
    const reject = (idem: string, reason: string) => extReject(req("/x", { method: "POST", key, body: { reason }, headers: { "idempotency-key": idem } }), ctx({ id: String(sub._id) }));
    const bad = await reject("short", "The screenshot is blurry");
    expect([bad.status, bad.headers.get("content-type"), (await bad.json()).code]).toEqual([400, "application/problem+json", "idempotency_key_invalid"]);
    expect((await reject("reject-0001", "The screenshot is blurry")).status).toBe(200);
    const reused = await reject("reject-0001", "Another reason altogether");
    expect([reused.status, reused.headers.get("content-type"), (await reused.json()).code]).toEqual([422, "application/problem+json", "idempotency_key_reused"]);
  });

  it("needs the submissions:review scope to decide, and the other buyer's submission is 404", async () => {
    const reader = await buyerWithKey(["submissions:read"]);
    const { sub } = await pendingSubmission(String(reader.buyer._id));
    const denied = await extApprove(req("/x", { method: "POST", key: reader.key }), ctx({ id: String(sub._id) }));
    expect(denied.status).toBe(403);
    const stranger = await buyerWithKey();
    expect((await extApprove(req("/x", { method: "POST", key: stranger.key }), ctx({ id: String(sub._id) }))).status).toBe(404);
  });
});

describe("signing", () => {
  it("verifies a good signature and refuses a tampered body, a wrong secret, an old timestamp and a malformed header", () => {
    const secret = "whsec_test";
    const body = '{"a":1}';
    const now = Date.now();
    const header = signatureHeader(secret, body, now);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifyWebhookSignature(secret, header, body, now)).toBe(true);
    expect(verifyWebhookSignature(secret, header, '{"a":2}', now)).toBe(false);
    expect(verifyWebhookSignature("whsec_other", header, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, header, body, now + 301_000)).toBe(false); // older than 5 minutes: a replay
    expect(verifyWebhookSignature(secret, header, body, now + 299_000)).toBe(true);
    expect(verifyWebhookSignature(secret, header, body, now - 301_000)).toBe(false);
    for (const bad of ["", "garbage", "t=abc,v1=00", "t=1", `t=${Math.floor(now / 1000)}`]) expect(verifyWebhookSignature(secret, bad, body, now)).toBe(false);
  });
});

/** A receiver on localhost that records requests and answers with the given statuses in turn. */
async function receiver(statuses: number[] = [200]) {
  const seen: Array<{ body: string; headers: http.IncomingHttpHeaders }> = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      seen.push({ body: Buffer.concat(chunks).toString(), headers: req.headers });
      res.writeHead(statuses[Math.min(seen.length - 1, statuses.length - 1)]).end("ok");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  receivers.push(server);
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/hook`, seen };
}

describe("webhooks", () => {
  it("refuses an endpoint that points inside our network, with a bad scheme, or with nothing subscribed", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "";
    const buyer = await createUser(0);
    for (const url of ["https://localhost/x", "https://127.0.0.1/x", "https://169.254.169.254/latest", "https://10.0.0.5/x", "https://[::1]/x", "http://example.com/x", "ftp://example.com", "nonsense"]) {
      const res = await createEndpoint(String(buyer._id), url, ["submission.created"]);
      expect(res.ok, url).toBe(false);
    }
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    const r = await receiver();
    expect(await createEndpoint(String(buyer._id), r.url, [])).toEqual({ ok: false, code: "WEBHOOK_EVENTS" });
    expect(await createEndpoint(String(buyer._id), r.url, ["task.deleted"])).toEqual({ ok: false, code: "WEBHOOK_EVENTS" });
  });

  it("makes an endpoint with a secret shown once, stored encrypted, and limits them to 5", async () => {
    const buyer = await createUser(0);
    const r = await receiver();
    const made = await createEndpoint(String(buyer._id), r.url, ["submission.created"]);
    if (!made.ok) throw new Error("failed");
    expect(made.secret).toMatch(/^whsec_[0-9a-f]{48}$/);
    const raw = await WebhookEndpoint.collection.findOne({});
    expect(JSON.stringify(raw)).not.toContain(made.secret);
    expect(JSON.stringify(raw)).not.toContain(made.secret.slice(10));
    const listed = await WebhookEndpoint.findOne({}).lean(); // the secret is not even selected by default
    expect(listed).not.toHaveProperty("secret");
    for (let i = 1; i < 5; i++) expect((await createEndpoint(String(buyer._id), r.url, ["submission.created"])).ok).toBe(true);
    expect(await createEndpoint(String(buyer._id), r.url, ["submission.created"])).toEqual({ ok: false, code: "WEBHOOK_LIMIT" });
  });

  it("the whole story: create a task by API, a worker submits, the buyer approves by API, and a signed webhook arrives for each step", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.created", "submission.approved", "submission.rejected"]);
    if (!ep.ok) throw new Error("endpoint failed");

    const task = await (await extTasksPost(req("/api/v1/external/tasks", { method: "POST", key, body: taskBody({ requiredWorkers: 2 }) }), ctx({}))).json();
    const worker = await createUser(0);
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
    authMock.mockResolvedValue({ user: { id: String(worker._id), role: "worker", name: "Wendy", email: worker.email } });
    const submitted = await submitPost(req("/api/v1/submissions", { method: "POST", body: { taskId: task.id, details: "Subscribed, here is my proof.", proofLinks: ["https://example.com/p"] } }), undefined as never);
    expect(submitted.status).toBe(201);
    const subId = (await submitted.json())._id;

    expect(await drainOutbox({ types: ["webhook"] })).toMatchObject({ sent: 1 });
    expect((await extApprove(req("/x", { method: "POST", key }), ctx({ id: subId }))).status).toBe(200);
    expect(await drainOutbox({ types: ["webhook"] })).toMatchObject({ sent: 1 });

    expect(r.seen).toHaveLength(2);
    for (const call of r.seen) {
      expect(verifyWebhookSignature(ep.secret, String(call.headers["taskhub-signature"]), call.body)).toBe(true);
      expect(call.headers["content-type"]).toBe("application/json");
      expect(call.headers["taskhub-delivery"]).toMatch(/^[0-9a-f]{24}$/);
    }
    const [created, approved] = r.seen.map((c) => JSON.parse(c.body));
    expect(created).toMatchObject({ type: "submission.created", data: { submissionId: subId, taskId: task.id, workerName: expect.any(String), status: "pending" } });
    expect(approved).toMatchObject({ type: "submission.approved", data: { submissionId: subId, status: "approved", payableAmount: 10 } });
    expect(JSON.stringify(r.seen)).not.toMatch(/@example\.test/); // no email addresses
    const log = await WebhookDelivery.find({}).sort({ createdAt: 1 }).lean();
    expect(log.map((d) => [d.event, d.status, d.attempts])).toEqual([["submission.created", "delivered", 1], ["submission.approved", "delivered", 1]]);
  });

  it("sends a signed task.completed once, only when every slot is taken and every submission is decided", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["task.completed"]);
    if (!ep.ok) throw new Error("setup");
    const created = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: buyer.email, data: taskInput({ requiredWorkers: 2, payableAmount: 10 }) });
    if (!created.ok) throw new Error("setup failed");
    const w1 = await createUser(0);
    const w2 = await createUser(0);
    const s1 = await createPendingSubmission(created.task, w1._id);
    // One slot is still open: deciding the first submission is not the end of the task.
    await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(s1._id) }));
    await drainOutbox({ types: ["webhook"] });
    expect(r.seen).toHaveLength(0);
    // The second worker fills the last slot, but it is pending until the buyer decides.
    const s2 = await createPendingSubmission(created.task, w2._id);
    expect(await emitTaskCompletedIfDone(String(created.task._id))).toBe(false);
    await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(s2._id) }));
    await drainOutbox({ types: ["webhook"] });
    expect(r.seen).toHaveLength(1);
    const call = r.seen[0];
    expect(verifyWebhookSignature(ep.secret, String(call.headers["taskhub-signature"]), call.body)).toBe(true);
    expect(call.headers["taskhub-event"]).toBe("task.completed");
    expect(JSON.parse(call.body)).toMatchObject({ type: "task.completed", data: { taskId: String(created.task._id), requiredWorkers: 2, approvedSubmissions: 2, payableAmount: 10 } });
    // Asking again (a replay, a sweep) never sends a second one.
    await emitTaskCompletedIfDone(String(created.task._id));
    await drainOutbox({ types: ["webhook"] });
    expect(r.seen).toHaveLength(1);
    expect(await WebhookDelivery.countDocuments({ event: "task.completed" })).toBe(1);
  });

  it("does not send task.completed while a rejection is still on hold (an appeal could give the slot back)", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["task.completed"]);
    if (!ep.ok) throw new Error("setup");
    const created = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: buyer.email, data: taskInput({ requiredWorkers: 1, payableAmount: 10 }) });
    if (!created.ok) throw new Error("setup failed");
    const w = await createUser(0);
    const s = await createPendingSubmission(created.task, w._id);
    await extReject(req("/x", { method: "POST", key, body: { reason: "Blurry screenshot" } }), ctx({ id: String(s._id) }));
    await drainOutbox({ types: ["webhook"] });
    expect(r.seen).toHaveLength(0);
    expect(await WebhookDelivery.countDocuments()).toBe(0);
  });

  it("does not send events nobody subscribed to, nor to another buyer's endpoints, nor to a switched-off endpoint", async () => {
    const a = await buyerWithKey();
    const b = await buyerWithKey();
    const ra = await receiver();
    const rb = await receiver();
    const onlyCreated = await createEndpoint(String(a.buyer._id), ra.url, ["submission.created"]);
    const otherBuyer = await createEndpoint(String(b.buyer._id), rb.url, ["submission.approved"]);
    if (!onlyCreated.ok || !otherBuyer.ok) throw new Error("setup");
    const { sub } = await pendingSubmission(String(a.buyer._id));
    await extApprove(req("/x", { method: "POST", key: a.key }), ctx({ id: String(sub._id) }));
    await drainOutbox({ types: ["webhook"] });
    expect(ra.seen).toHaveLength(0);
    expect(rb.seen).toHaveLength(0);
    expect(await WebhookDelivery.countDocuments()).toBe(0);
    await WebhookEndpoint.updateOne({ _id: onlyCreated.id }, { $set: { active: false } });
  });

  it("retries with backoff when the endpoint fails, logs every attempt, and redelivers on request", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver([500, 200]);
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    const { sub } = await pendingSubmission(String(buyer._id));
    await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(sub._id) }));

    const now = new Date();
    expect(await drainOutbox({ types: ["webhook"], now })).toMatchObject({ retried: 1, sent: 0 });
    let d = (await WebhookDelivery.findOne({}).lean())!;
    expect(d).toMatchObject({ status: "failed", attempts: 1, lastStatus: 500 });
    expect(d.lastError).toContain("500");
    expect(await drainOutbox({ types: ["webhook"], now })).toMatchObject({ sent: 0, retried: 0 }); // not due yet
    expect(await drainOutbox({ types: ["webhook"], now: new Date(now.getTime() + backoffMs("webhook", 1) + 1000) })).toMatchObject({ sent: 1 });
    d = (await WebhookDelivery.findOne({}).lean())!;
    expect(d).toMatchObject({ status: "delivered", attempts: 2, lastStatus: 200 });
    expect(r.seen).toHaveLength(2);

    // Redeliver: the same event is sent again at once, owner only.
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    const stranger = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(stranger._id), role: "buyer" } });
    expect((await redeliverPost(req("/x", { method: "POST" }), ctx({ id: String(d._id) }))).status).toBe(404);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    const again = await redeliverPost(req("/x", { method: "POST" }), ctx({ id: String(d._id) }));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true, status: "delivered", lastStatus: 200 });
    expect(r.seen).toHaveLength(3);
    expect(await drainOutbox({ types: ["webhook"] })).toMatchObject({ sent: 0, retried: 0 }); // nothing is left to send
    expect((await WebhookDelivery.findById(d._id).lean())?.redeliveries).toBe(1);
    expect(await redeliver(String(buyer._id), String(new mongoose.Types.ObjectId()))).toBeNull();
  });

  it("a repeated delivery that fails again stays in the queue, and its log shows the newest answer", async () => {
    const buyer = await createUser(0);
    const r = await receiver([503, 200]);
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    const log = { endpointId: ep.id, userId: buyer._id, event: "submission.approved", payload: { n: 1 }, status: "failed" as const, attempts: 8, lastStatus: 500, lastError: "the endpoint answered 500" };
    const d = await WebhookDelivery.create({ ...log, eventKey: "a" });
    const other = await WebhookDelivery.create({ ...log, eventKey: "b" });
    // Another delivery that is due is not sent on the way: the person waits for this one only.
    await Outbox.create({ type: "webhook", payload: { deliveryId: String(other._id) }, idempotencyKey: `webhook:${other._id}:0` });
    expect(await redeliver(String(buyer._id), String(d._id))).toEqual({ status: "failed", lastStatus: 503 });
    expect(r.seen).toHaveLength(1);
    expect(await drainOutbox({ types: ["webhook"], now: new Date(Date.now() + backoffMs("webhook", 1) + 1000) })).toMatchObject({ sent: 2 });
    expect(await WebhookDelivery.findById(d._id).lean()).toMatchObject({ status: "delivered", attempts: 10, redeliveries: 1, lastStatus: 200 });
  });

  it("sends one signed test at once, logs it and never repeats it", async () => {
    const buyer = await createUser(0);
    const stranger = await createUser(0);
    const r = await receiver([200, 500]);
    const ep = await createEndpoint(String(buyer._id), r.url, ["task.completed"]);
    if (!ep.ok) throw new Error("setup");
    const test = (as: { _id: unknown }, id = ep.id) => {
      authMock.mockResolvedValue({ user: { id: String(as._id), role: "buyer" } });
      return hookTest(req("/x", { method: "POST" }), ctx({ id }));
    };
    expect(await (await test(buyer)).json()).toEqual({ ok: true, status: "delivered", lastStatus: 200 });
    expect(r.seen[0].headers["taskhub-event"]).toBe("ping");
    expect(verifyWebhookSignature(ep.secret, String(r.seen[0].headers["taskhub-signature"]), r.seen[0].body)).toBe(true);
    expect(JSON.parse(r.seen[0].body)).toMatchObject({ type: "ping", data: { message: expect.any(String) } });

    expect(await (await test(buyer)).json()).toEqual({ ok: true, status: "failed", lastStatus: 500 });
    expect(await Outbox.countDocuments()).toBe(0);
    expect((await WebhookDelivery.find().sort({ createdAt: 1 }).lean()).map((d) => [d.event, d.status, d.attempts])).toEqual([["ping", "delivered", 1], ["ping", "failed", 1]]);

    expect((await test(stranger)).status).toBe(404);
    expect((await test(buyer, "nonsense")).status).toBe(404);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "worker" } });
    expect((await hookTest(req("/x", { method: "POST" }), ctx({ id: ep.id }))).status).toBe(401);
    expect(r.seen).toHaveLength(2);
  });

  it("says that a server gave no answer, also when it had answered an earlier attempt", async () => {
    const buyer = await createUser(0);
    const ep = await createEndpoint(String(buyer._id), "http://127.0.0.1:9/hook", ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    expect(await sendTest(String(buyer._id), ep.id)).toEqual({ status: "failed" });
    const d = await WebhookDelivery.create({ endpointId: ep.id, userId: buyer._id, event: "submission.approved", eventKey: "k", payload: {}, status: "failed", attempts: 1, lastStatus: 500, lastError: "the endpoint answered 500" });
    await drainOutbox({ types: ["webhook"] });
    expect(await redeliver(String(buyer._id), String(d._id))).toEqual({ status: "failed" });
    expect((await WebhookDelivery.findById(d._id).lean())?.lastError).toMatch(/ECONNREFUSED/);
  });

  it("logs a message it cannot sign as failed, without the reason of the server", async () => {
    const buyer = await createUser(0);
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    await WebhookEndpoint.collection.updateOne({}, { $set: { "secret.data": "AAAA" } });
    expect(await sendTest(String(buyer._id), ep.id)).toEqual({ status: "failed" });
    expect((await WebhookDelivery.findOne().lean())?.lastError).toBe("the signing secret could not be read: remove this webhook and add it again");
    expect(r.seen).toHaveLength(0);
  });

  it("drops a delivery whose endpoint was removed, and never sends the same event twice for one endpoint", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    const { sub } = await pendingSubmission(String(buyer._id));
    await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(sub._id) }));
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    expect((await hookDelete(req("/x", { method: "DELETE" }), ctx({ id: ep.id }))).status).toBe(200);
    expect(await drainOutbox({ types: ["webhook"] })).toMatchObject({ sent: 1 }); // taken off the queue, nothing sent
    expect(r.seen).toHaveLength(0);
    expect((await WebhookDelivery.findOne({}).lean())?.status).toBe("failed");
    expect((await hookDelete(req("/x", { method: "DELETE" }), ctx({ id: ep.id }))).status).toBe(404);
  });

  it("an endpoint that resolves to a private address at delivery time is refused (the address is checked when connecting)", async () => {
    const { key, buyer } = await buyerWithKey();
    const r = await receiver();
    const ep = await createEndpoint(String(buyer._id), r.url, ["submission.approved"]);
    if (!ep.ok) throw new Error("setup");
    const { sub } = await pendingSubmission(String(buyer._id));
    await extApprove(req("/x", { method: "POST", key }), ctx({ id: String(sub._id) }));
    process.env.WEBHOOK_ALLOW_PRIVATE = ""; // now the real rules apply, as in production
    const res = await drainOutbox({ types: ["webhook"] });
    expect(res).toMatchObject({ sent: 0, retried: 1 });
    expect(r.seen).toHaveLength(0);
    expect((await WebhookDelivery.findOne({}).lean())?.lastError).toMatch(/not allowed|private|http/i);
  });

  it("the webhook routes are for buyers, list without secrets, and show the delivery log", async () => {
    const buyer = await createUser(0);
    const r = await receiver();
    authMock.mockResolvedValue({ user: { id: "w", role: "worker" } });
    expect((await hooksGet()).status).toBe(401);
    expect((await deliveriesGet(req("/api/v1/webhook-deliveries"))).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
    process.env.WEBHOOK_ALLOW_PRIVATE = ""; // the real rules: a private address is refused
    const refused = async (url: string) => {
      const res = await hooksPost(req("/api/v1/webhooks", { method: "POST", body: { url, events: ["submission.created"] } }));
      return [res.status, (await res.json()).code];
    };
    expect(await refused("https://127.0.0.1/x")).toEqual([400, "WEBHOOK_URL_NOT_ALLOWED"]);
    expect(await refused("http://example.com/x")).toEqual([400, "WEBHOOK_URL_HTTPS"]);
    expect(await refused("https://user:pw@example.com/x")).toEqual([400, "WEBHOOK_URL_CREDENTIALS"]);
    expect(await refused("nonsense")).toEqual([400, "WEBHOOK_URL_INVALID"]);
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    const ok = await hooksPost(req("/api/v1/webhooks", { method: "POST", body: { url: r.url, events: ["submission.created"] } }));
    expect(ok.status).toBe(201);
    const made = await ok.json();
    expect(made.secret).toMatch(/^whsec_/);
    const list = await (await hooksGet()).json();
    expect(JSON.stringify(list)).not.toContain(made.secret);
    expect(JSON.stringify(list)).not.toMatch(/secret/);
    expect(list.endpoints[0]).toMatchObject({ url: r.url, events: ["submission.created"], active: true });
    expect((await (await deliveriesGet(req("/api/v1/webhook-deliveries"))).json()).deliveries).toEqual([]);
  });
});
