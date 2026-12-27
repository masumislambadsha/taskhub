// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import ApiKey from "@/models/ApiKey";
import AuditLog from "@/models/AuditLog";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import TaskTemplate from "@/models/TaskTemplate";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { coinsOf, createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { createApiKey } from "@/lib/api-keys";
import { scheduleAiTaskPolicy } from "@/lib/queue/auto-approve-queue";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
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

import { POST } from "@/app/api/mcp/route";

const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  db = await startTestDb("taskhub_mcp_test");
  await ApiKey.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([ApiKey.deleteMany({}), AuditLog.collection.deleteMany({}), TaskTemplate.deleteMany({})]);
  resetMemoryLimits();
});

const ALL = ["tasks:read", "tasks:write", "submissions:read", "submissions:review"];

/** A real MCP client talking to the route handler: the request goes through the SDK's own protocol code. */
async function connect(key: string) {
  const fetchImpl: typeof fetch = async (input, init) => {
    const res = await POST(new NextRequest(String(input), init as never));
    return res;
  };
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("https://app.test/api/mcp"), { fetch: fetchImpl, requestInit: { headers: { authorization: `Bearer ${key}` } } }));
  return client;
}
const text = (r: unknown) => (r as { content: Array<{ text: string }> }).content[0].text;
const names = async (c: Client) => (await c.listTools()).tools.map((t) => t.name).sort();

async function buyerWithKey(scopes = ALL, coins = 1000) {
  const buyer = await createUser(coins);
  const made = await createApiKey(String(buyer._id), "test", scopes);
  if (!made.ok) throw new Error("key");
  return { buyer, key: made.key, prefix: made.prefix };
}

describe("MCP server", () => {
  it("refuses a missing or wrong key before any MCP work", async () => {
    const res = await POST(new NextRequest("https://app.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "{}" }));
    expect(res.status).toBe(401);
    const bad = await POST(new NextRequest("https://app.test/api/mcp", { method: "POST", headers: { authorization: "Bearer th_live_nope", "content-type": "application/json" }, body: "{}" }));
    expect(bad.status).toBe(401);
  });

  it("lists only the tools the key's scopes allow", async () => {
    const readOnly = await buyerWithKey(["tasks:read"]);
    expect(await names(await connect(readOnly.key))).toEqual(["create_task_draft", "get_balance", "list_my_tasks"]);
    const reviewer = await buyerWithKey(["submissions:read"]);
    expect(await names(await connect(reviewer.key))).toEqual(["get_submission", "list_pending_submissions"]);
    const all = await buyerWithKey();
    expect(await names(await connect(all.key))).toEqual(["approve_submission", "create_task", "create_task_draft", "get_balance", "list_my_tasks", "get_submission", "list_pending_submissions", "reject_submission"].sort());
  });

  it("a key without submissions:review cannot approve, and nothing is paid", async () => {
    const { buyer, key } = await buyerWithKey(["tasks:read", "tasks:write", "submissions:read"]);
    const worker = await createUser(0);
    const created = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: taskInput({ requiredWorkers: 2, payableAmount: 10 }) });
    if (!created.ok) throw new Error("setup");
    const sub = await createPendingSubmission(created.task, worker._id);
    const client = await connect(key);
    const r = await client.callTool({ name: "approve_submission", arguments: { submissionId: String(sub._id) } }).catch((e) => ({ isError: true, content: [{ text: String(e) }] }));
    expect((r as { isError?: boolean }).isError).toBe(true);
    expect((await Submission.findById(sub._id).lean())?.status).toBe("pending");
    expect(await coinsOf(worker._id)).toBe(0);
  });

  it("works end to end: balance, post a task, review the pending submissions with their AI check, approve and reject", async () => {
    const { buyer, key, prefix } = await buyerWithKey();
    const client = await connect(key);
    expect(JSON.parse(text(await client.callTool({ name: "get_balance", arguments: {} })))).toEqual({ coins: 1000 });

    const posted = JSON.parse(text(await client.callTool({ name: "create_task", arguments: { title: "Rate our checkout", details: "Open the page and tell us honestly what you think of it.", submissionInfo: "Write three sentences about it.", payableAmount: 10, requiredWorkers: 3, completionDate: IN_A_MONTH } })));
    expect(posted.payableAmount).toBe(10);
    expect(await coinsOf(buyer._id)).toBe(970); // 3 slots x 10 held in escrow
    const mine = JSON.parse(text(await client.callTool({ name: "list_my_tasks", arguments: { status: "open" } })));
    expect(mine.map((t: { id: string }) => t.id)).toContain(posted.id);

    const task = await Task.findById(posted.id);
    const workerA = await createUser(0);
    const workerB = await createUser(0);
    const a = await createPendingSubmission(task!, workerA._id);
    const b = await createPendingSubmission(task!, workerB._id);
    await Submission.updateOne({ _id: a._id }, { $set: { aiCheck: { verdict: "pass", confidence: 0.96, badge: "good", problems: [], requirements: [{ requirement: "Three sentences", met: true, evidence: "Counted 3" }], model: "m", checkedAt: new Date() } } });
    await Submission.updateOne({ _id: b._id }, { $set: { aiCheck: { verdict: "unsure", confidence: 0.4, badge: null, problems: ["Image is blurry"], model: "m", checkedAt: new Date() } } });

    const pending = JSON.parse(text(await client.callTool({ name: "list_pending_submissions", arguments: { taskId: posted.id } })));
    expect(pending).toHaveLength(2);
    expect(pending.find((s: { id: string }) => s.id === String(a._id)).aiCheck.verdict).toBe("pass");
    const one = JSON.parse(text(await client.callTool({ name: "get_submission", arguments: { submissionId: String(b._id) } })));
    expect(one.aiCheck.problems).toEqual(["Image is blurry"]);

    const approved = JSON.parse(text(await client.callTool({ name: "approve_submission", arguments: { submissionId: String(a._id) } })));
    expect(approved.status).toBe("approved");
    expect(await coinsOf(workerA._id)).toBe(10);
    // Approving again changes nothing.
    const again = await client.callTool({ name: "approve_submission", arguments: { submissionId: String(a._id) } });
    expect((again as { isError?: boolean }).isError).toBe(true);
    expect(await coinsOf(workerA._id)).toBe(10);

    const noReason = await client.callTool({ name: "reject_submission", arguments: { submissionId: String(b._id), reason: "no" } }).catch((e) => ({ isError: true, content: [{ text: String(e) }] }));
    expect((noReason as { isError?: boolean }).isError).toBe(true);
    const rejected = JSON.parse(text(await client.callTool({ name: "reject_submission", arguments: { submissionId: String(b._id), reason: "The screenshot is too blurry to read." } })));
    expect(rejected.status).toBe("rejected");
    expect(await coinsOf(workerB._id)).toBe(0);

    expect((await reconcile()).ok).toBe(true);

    // Every call is in the audit log under the key, never as the user.
    const entries = await AuditLog.find({ actorId: `api_key:${prefix}` }).lean();
    expect(entries.length).toBeGreaterThanOrEqual(8);
    expect(entries.every((e) => e.actorRole === "api_key")).toBe(true);
    expect(entries.map((e) => e.action)).toEqual(expect.arrayContaining(["mcp.get_balance", "mcp.create_task", "mcp.approve_submission", "mcp.reject_submission"]));
    expect(await AuditLog.countDocuments({ actorId: String(buyer._id) })).toBe(0);
  });

  it("one buyer's key cannot see or decide another buyer's submissions", async () => {
    const other = await buyerWithKey();
    const mine = await buyerWithKey();
    const worker = await createUser(0);
    const created = await createFundedTask({ buyerId: String(other.buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: taskInput({ requiredWorkers: 1, payableAmount: 10 }) });
    if (!created.ok) throw new Error("setup");
    const sub = await createPendingSubmission(created.task, worker._id);
    const client = await connect(mine.key);
    expect(JSON.parse(text(await client.callTool({ name: "list_pending_submissions", arguments: {} })))).toEqual([]);
    for (const name of ["get_submission", "approve_submission"]) {
      const r = await client.callTool({ name, arguments: { submissionId: String(sub._id) } });
      expect((r as { isError?: boolean }).isError, name).toBe(true);
    }
    expect((await Submission.findById(sub._id).lean())?.status).toBe("pending");
  });

  it("a draft is saved as a template and costs nothing; a bad draft is refused", async () => {
    const { buyer, key } = await buyerWithKey(["tasks:read"]);
    const client = await connect(key);
    const ok = JSON.parse(text(await client.callTool({ name: "create_task_draft", arguments: { title: "Test our signup flow", details: "Sign up with a new email and tell us where it was confusing.", submissionInfo: "Send a short note and one screenshot." } })));
    expect(ok.name).toBe("Draft: Test our signup flow");
    expect(await TaskTemplate.countDocuments({ ownerId: buyer._id })).toBe(1);
    expect(await coinsOf(buyer._id)).toBe(1000);
    const bad = await client.callTool({ name: "create_task_draft", arguments: { title: "x", details: "y", submissionInfo: "z" } });
    expect((bad as { isError?: boolean }).isError).toBe(true);
  });

  it("create_task queues the AI policy check for the posted task, like POST /api/v1/tasks, and only when a task was posted", async () => {
    const queued = vi.mocked(scheduleAiTaskPolicy);
    queued.mockClear();
    const rich = await buyerWithKey();
    const args = { title: "Rate our checkout", details: "Open the page and tell us honestly what you think of it.", submissionInfo: "Write three sentences about it.", payableAmount: 10, requiredWorkers: 3, completionDate: IN_A_MONTH };
    const posted = JSON.parse(text(await (await connect(rich.key)).callTool({ name: "create_task", arguments: args })));
    expect(queued).toHaveBeenCalledTimes(1);
    expect(queued).toHaveBeenCalledWith(posted.id);
    // A task that was not funded is never checked.
    queued.mockClear();
    const poor = await buyerWithKey(ALL, 20);
    await (await connect(poor.key)).callTool({ name: "create_task", arguments: { ...args, requiredWorkers: 5 } });
    expect(queued).not.toHaveBeenCalled();
  });

  it("create_task fails cleanly when the balance is too low and charges nothing", async () => {
    const { buyer, key } = await buyerWithKey(ALL, 20);
    const client = await connect(key);
    const r = await client.callTool({ name: "create_task", arguments: { title: "Rate our checkout", details: "Open the page and tell us honestly what you think of it.", submissionInfo: "Write three sentences about it.", payableAmount: 10, requiredWorkers: 5, completionDate: IN_A_MONTH } });
    expect((r as { isError?: boolean }).isError).toBe(true);
    expect(text(r)).toMatch(/Not enough coins/);
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(0);
    expect(await coinsOf(buyer._id)).toBe(20);
  });
  it("create_task with an idempotencyKey posts once however many times it is retried", async () => {
    const { buyer, key } = await buyerWithKey(ALL, 1000);
    const client = await connect(key);
    const args = { title: "Rate our checkout", details: "Open the page and tell us honestly what you think of it.", submissionInfo: "Write three sentences about it.", payableAmount: 10, requiredWorkers: 3, completionDate: IN_A_MONTH };
    const first = await client.callTool({ name: "create_task", arguments: { ...args, idempotencyKey: "retry-key-0001" } });
    const again = await client.callTool({ name: "create_task", arguments: { ...args, idempotencyKey: "retry-key-0001" } });
    expect((first as { isError?: boolean }).isError).toBeFalsy();
    expect(JSON.parse(text(again))).toEqual(JSON.parse(text(first)));
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(1);
    expect(await coinsOf(buyer._id)).toBe(970);
    // the same key for different arguments is refused and posts nothing
    const other = await client.callTool({ name: "create_task", arguments: { ...args, payableAmount: 11, idempotencyKey: "retry-key-0001" } });
    expect((other as { isError?: boolean }).isError).toBe(true);
    expect(text(other)).toMatch(/different request/);
    // a malformed key is refused, and no key behaves as before (a second task)
    const badKey = await client.callTool({ name: "create_task", arguments: { ...args, idempotencyKey: "x" } });
    expect((badKey as { isError?: boolean }).isError).toBe(true);
    await client.callTool({ name: "create_task", arguments: args });
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(2);
    expect((await reconcile()).ok).toBe(true);
  });

  it("a failed create_task releases its key, so the same key works after topping up", async () => {
    const { buyer, key } = await buyerWithKey(ALL, 20);
    const client = await connect(key);
    const args = { title: "Rate our checkout", details: "Open the page and tell us honestly what you think of it.", submissionInfo: "Write three sentences about it.", payableAmount: 10, requiredWorkers: 5, completionDate: IN_A_MONTH, idempotencyKey: "retry-key-0002" };
    expect((await client.callTool({ name: "create_task", arguments: args })) as { isError?: boolean }).toMatchObject({ isError: true });
    await mongoose.connection.collection("users").updateOne({ _id: buyer._id }, { $set: { coins: 500 } });
    const r = await client.callTool({ name: "create_task", arguments: args });
    expect((r as { isError?: boolean }).isError).toBeFalsy();
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(1);
  });
});
