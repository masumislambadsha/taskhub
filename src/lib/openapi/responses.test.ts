// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { z } from "zod";
import Category from "@/models/Category";
import Notification from "@/models/Notification";
import Task from "@/models/Task";
import User from "@/models/User";
import WebhookDelivery from "@/models/WebhookDelivery";
import { createApiKey } from "@/lib/api-keys";
import { createPendingSubmission, createUser, startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { buildOpenApi } from "./build";
import { OPERATIONS } from "./registry";
import { errorBody, problemBody, RESPONSES, type ResponseSpec } from "./responses";

const authMock = vi.hoisted(() => vi.fn());
const emailMock = vi.hoisted(() => ({ sendWithdrawalConfirmationEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<Record<string, unknown>>()), ...emailMock }));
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

import { GET as tasksGet, POST as tasksPost } from "@/app/api/v1/tasks/route";
import { GET as taskGet, PUT as taskPut, DELETE as taskDelete } from "@/app/api/v1/tasks/[id]/route";
import { GET as subsGet, POST as subsPost } from "@/app/api/v1/submissions/route";
import { PATCH as statusPatch } from "@/app/api/v1/submissions/[id]/status/route";
import { POST as acceptRejection } from "@/app/api/v1/submissions/[id]/accept-rejection/route";
import { GET as disputesGet, POST as disputesPost } from "@/app/api/v1/disputes/route";
import { POST as buyerStatementPost } from "@/app/api/v1/disputes/[id]/buyer-statement/route";
import { POST as disputeWithdraw } from "@/app/api/v1/disputes/[id]/withdraw/route";
import { GET as withdrawalsGet, POST as withdrawalsPost } from "@/app/api/v1/withdrawals/route";
import { POST as withdrawalConfirm } from "@/app/api/v1/withdrawals/[id]/confirm/route";
import { POST as withdrawalResend } from "@/app/api/v1/withdrawals/[id]/resend/route";
import { POST as withdrawalCancel } from "@/app/api/v1/withdrawals/[id]/cancel/route";
import { GET as walletGet } from "@/app/api/v1/wallet/transactions/route";
import { GET as notificationsGet } from "@/app/api/v1/notifications/route";
import { POST as readAllPost } from "@/app/api/v1/notifications/read-all/route";
import { GET as keysGet, POST as keysPost } from "@/app/api/v1/api-keys/route";
import { DELETE as keyDelete } from "@/app/api/v1/api-keys/[id]/route";
import { GET as hooksGet, POST as hooksPost } from "@/app/api/v1/webhooks/route";
import { DELETE as hookDelete } from "@/app/api/v1/webhooks/[id]/route";
import { GET as deliveriesGet } from "@/app/api/v1/webhook-deliveries/route";
import { POST as redeliverPost } from "@/app/api/v1/webhook-deliveries/[id]/redeliver/route";
import { GET as extTasksGet, POST as extTasksPost } from "@/app/api/v1/external/tasks/route";
import { GET as extTaskGet } from "@/app/api/v1/external/tasks/[id]/route";
import { POST as extTaskClose } from "@/app/api/v1/external/tasks/[id]/close/route";
import { GET as extSubsGet } from "@/app/api/v1/external/submissions/route";
import { GET as extSubGet } from "@/app/api/v1/external/submissions/[id]/route";
import { POST as extApprove } from "@/app/api/v1/external/submissions/[id]/approve/route";
import { POST as extReject } from "@/app/api/v1/external/submissions/[id]/reject/route";
import { GET as categoriesGet } from "@/app/api/v1/categories/route";
import { GET as packagesGet } from "@/app/api/v1/payments/packages/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as readyGet } from "@/app/api/health/ready/route";
import { GET as weeklyGet } from "@/app/api/v1/leaderboard/weekly/route";
import { GET as limitsGet } from "@/app/api/v1/user/earning-limits/route";
import { GET as iceGet } from "@/app/api/v1/calls/ice/route";
import { GET as prefsGet } from "@/app/api/v1/notification-settings/route";
import { GET as privacyGet } from "@/app/api/v1/user/privacy/route";
import { GET as profileGet } from "@/app/api/v1/user/profile/route";
import { GET as pushConfigGet } from "@/app/api/v1/push/config/route";

/**
 * The contract test: real route handlers run against an in-memory MongoDB, and what they answer with is parsed
 * with the same Zod schemas `docs/openapi.json` is generated from. If a handler starts sending a field the
 * schema does not list (strict objects), drops one it promises, or changes a type, this fails.
 *
 * `validated` collects the operations (and statuses) checked this way; the last test pins the list, so the
 * number quoted in ROADMAP 4.7 is the size of VALIDATED below and cannot silently shrink.
 */

let db: Awaited<ReturnType<typeof startTestDb>>;
const validated = new Set<string>();
const CTX = <P extends object>(p: P) => ({ params: Promise.resolve(p) });
const run = (fn: (...a: never[]) => unknown, ...args: unknown[]) => fn(...(args as never[])) as Promise<Response>;
const req = (url: string, init: { method?: string; key?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
  new NextRequest(`https://app.test${url}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...(init.key ? { authorization: `Bearer ${init.key}` } : {}), ...(init.headers ?? {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
const as = (u: { _id: unknown; email?: string } | null, role: string) => authMock.mockResolvedValue(u ? { user: { id: String(u._id), role, name: "Test User", email: u.email ?? "t@example.test" } } : null);

/** Parses `res` with the schema the registry documents for `key` at the response's status; records it as validated. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the parsed body is checked by the schema; tests then read fields from it
async function check(key: string, res: Response, expectedStatus?: number): Promise<any> {
  const spec = RESPONSES[key] as ResponseSpec;
  expect(spec, `${key} has a response spec`).toBeDefined();
  const successStatus = spec.status ?? 200;
  const status = expectedStatus ?? successStatus;
  const text = await res.text();
  expect(res.status, `${key}: ${text.slice(0, 300)}`).toBe(status);
  const documented = status === successStatus ? { schema: spec.schema, contentType: spec.contentType ?? "application/json" } : { schema: spec.also?.[status]?.schema, contentType: spec.also?.[status]?.contentType ?? "application/json" };
  expect(documented.schema, `${key} documents status ${status}`).toBeDefined();
  expect(res.headers.get("content-type") ?? "", `${key} content type`).toContain(documented.contentType);
  const body = documented.contentType === "application/json" || documented.contentType === "application/problem+json" ? JSON.parse(text) : text;
  const parsed = documented.schema!.safeParse(body);
  expect(parsed.success, `${key} (${status}) does not match its schema: ${JSON.stringify(parsed.error?.issues)}\nbody: ${text.slice(0, 600)}`).toBe(true);
  validated.add(`${key} ${status}`);
  return body;
}

/** A generic error answer (the ones every operation can give) against the shared error schema. */
async function checkError(res: Response, status: number, schema: z.ZodType = errorBody, contentType = "application/json") {
  const text = await res.text();
  expect(res.status, text.slice(0, 300)).toBe(status);
  expect(res.headers.get("content-type") ?? "").toContain(contentType);
  const parsed = schema.safeParse(JSON.parse(text));
  expect(parsed.success, `${JSON.stringify(parsed.error?.issues)}\nbody: ${text}`).toBe(true);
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
const submitBody = (taskId: string) => ({ taskId, details: "Subscribed, here is my proof.", proofLinks: ["https://example.com/p"] });

beforeAll(async () => {
  process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  process.env.NEXTAUTH_URL = "https://app.test";
  process.env.DISPUTE_WINDOW_MS = String(3 * 24 * 3600 * 1000);
  process.env.WEBHOOK_ALLOW_PRIVATE = "1";
  db = await startTestDb("taskhub_openapi_responses_test");
  await Promise.all([Notification.init(), WebhookDelivery.init(), Category.init()]);
  resetMemoryLimits();
}, 180_000);
afterAll(async () => {
  delete process.env.WEBHOOK_ALLOW_PRIVATE;
  process.env.DISPUTE_WINDOW_MS = "0";
  await db?.stop();
});

describe("the response schemas describe the operations that exist", () => {
  it("every described operation is in the registry, and the generated document carries its schema", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: unknown }> }> }>> };
    for (const [key, spec] of Object.entries(RESPONSES)) {
      expect(OPERATIONS[key], key).toBeDefined();
      const [method, path] = key.split(" ");
      const responses = doc.paths[path][method.toLowerCase()].responses;
      const ok = responses[String(spec.status ?? 200)];
      expect(ok, `${key} documents its success status`).toBeDefined();
      if (spec.schema) expect(ok.content?.[spec.contentType ?? "application/json"]?.schema, `${key} has a body schema`).toBeDefined();
      for (const status of Object.keys(spec.also ?? {})) expect(responses[status]?.content, `${key} ${status}`).toBeDefined();
    }
  });

  it("a row sent as stored is open to more fields, and a hand-built answer is closed", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, { responses: Record<string, { content: { "application/json": { schema: { properties: Record<string, { additionalProperties?: unknown; items?: { additionalProperties?: unknown } }> } } } }> }>> };
    const list = doc.paths["/api/v1/tasks"].get.responses["200"].content["application/json"].schema;
    expect(list.properties.tasks.items?.additionalProperties).toBe(true);
    const ext = doc.paths["/api/v1/external/tasks/{id}"].get.responses["200"].content["application/json"].schema as unknown as { additionalProperties: unknown };
    expect(ext.additionalProperties).toBe(false);
  });
});

describe("real handler output matches the documented response schemas", () => {
  it("tasks: post, list, get (public and owner), edit, delete", async () => {
    const buyer = await createUser(5000);
    as(buyer, "buyer");
    const created = await check("POST /api/v1/tasks", await run(tasksPost, req("/api/v1/tasks", { method: "POST", body: taskBody() })));
    expect(created.buyerEmail).toBe(buyer.email); // the owner gets the email
    await check("POST /api/v1/tasks", await run(tasksPost, req("/api/v1/tasks", { method: "POST", body: taskBody({ title: "x" }) })), 400);
    await check("GET /api/v1/tasks/{id}", await run(taskGet, req("/x"), CTX({ id: created._id })));
    as(null, "worker");
    const asPublic = await check("GET /api/v1/tasks/{id}", await run(taskGet, req("/x"), CTX({ id: created._id })));
    expect(asPublic).not.toHaveProperty("buyerEmail"); // everyone else does not
    await check("GET /api/v1/tasks/{id}", await run(taskGet, req("/x"), CTX({ id: "6b0000000000000000000a01" })), 404);
    const list = await check("GET /api/v1/tasks", await run(tasksGet, req("/api/v1/tasks?limit=5")));
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect(list.tasks[0]).not.toHaveProperty("buyerEmail");
    as(buyer, "buyer");
    await check("PUT /api/v1/tasks/{id}", await run(taskPut, req("/x", { method: "PUT", body: taskBody({ title: "Subscribe, edited" }) }), CTX({ id: created._id })));
    await check("DELETE /api/v1/tasks/{id}", await run(taskDelete, req("/x", { method: "DELETE" }), CTX({ id: created._id })));
    as(null, "buyer");
    await checkError(await run(tasksPost, req("/api/v1/tasks", { method: "POST", body: taskBody() })), 401);
  });

  it("submissions, disputes and notifications: submit, list as worker and buyer, reject, appeal, reply, withdraw, accept", async () => {
    const buyer = await createUser(5000);
    const worker = await User.create({ name: "Wendy", email: `w${Date.now()}@example.test`, role: "worker", coins: 1000 });
    const worker2 = await User.create({ name: "Wanda", email: `w2${Date.now()}@example.test`, role: "worker", coins: 0 });
    as(buyer, "buyer");
    const task = await (await run(tasksPost, req("/api/v1/tasks", { method: "POST", body: taskBody({ requiredWorkers: 4 }) }))).json();

    as(worker, "worker");
    const sub = await check("POST /api/v1/submissions", await run(subsPost, req("/api/v1/submissions", { method: "POST", body: submitBody(task._id) })));
    expect(sub.workerEmail).toBe(worker.email);
    await checkError(await run(subsPost, req("/api/v1/submissions", { method: "POST", body: { taskId: task._id } })), 400);
    const mine = await check("GET /api/v1/submissions", await run(subsGet, req("/api/v1/submissions?status=pending")));
    expect(mine.total).toBe(1);
    expect(mine.submissions[0]).not.toHaveProperty("aiBadge"); // workers never see the buyer's extras

    as(buyer, "buyer");
    const theirs = await check("GET /api/v1/submissions", await run(subsGet, req("/api/v1/submissions")));
    expect(theirs.submissions[0]).toMatchObject({ possibleDuplicateProof: false, aiBadge: null, aiProblems: [], aiUsernameMismatch: null });
    expect(theirs.submissions[0]).not.toHaveProperty("workerEmail"); // the buyer does not get the worker's email
    const rejected = await check("PATCH /api/v1/submissions/{id}/status", await run(statusPatch, req("/x", { method: "PATCH", body: { action: "reject", reason: "Not what I asked for" } }), CTX({ id: sub._id })));
    expect(rejected.status).toBe("rejected");

    as(worker, "worker");
    const dispute = await check("POST /api/v1/disputes", await run(disputesPost, req("/api/v1/disputes", { method: "POST", body: { submissionId: sub._id, statement: "I did exactly what the task asked, and here is the proof of it.", evidence: ["https://example.com/e.png"] } })));
    const workerDisputes = await check("GET /api/v1/disputes", await run(disputesGet));
    expect(workerDisputes.disputes[0].submission).toMatchObject({ taskTitle: "Subscribe to my channel" });
    as(buyer, "buyer");
    await check("GET /api/v1/disputes", await run(disputesGet));
    await check("POST /api/v1/disputes/{id}/buyer-statement", await run(buyerStatementPost, req("/x", { method: "POST", body: { statement: "The screenshot does not show the Subscribed button, so I rejected it." } }), CTX({ id: dispute._id })));
    as(worker, "worker");
    await check("POST /api/v1/disputes/{id}/withdraw", await run(disputeWithdraw, req("/x", { method: "POST" }), CTX({ id: dispute._id })));

    as(worker2, "worker");
    const sub2 = await (await run(subsPost, req("/api/v1/submissions", { method: "POST", body: submitBody(task._id) }))).json();
    as(buyer, "buyer");
    expect((await run(statusPatch, req("/x", { method: "PATCH", body: { action: "reject", reason: "No" } }), CTX({ id: sub2._id }))).status).toBe(400);
    expect((await run(statusPatch, req("/x", { method: "PATCH", body: { action: "reject", reason: "No proof in it" } }), CTX({ id: sub2._id }))).status).toBe(200);
    as(worker2, "worker");
    const accepted = await check("POST /api/v1/submissions/{id}/accept-rejection", await run(acceptRejection, req("/x", { method: "POST" }), CTX({ id: sub2._id })));
    expect(accepted.outcome).toBe("reopened");

    as(buyer, "buyer");
    const notes = await check("GET /api/v1/notifications", await run(notificationsGet));
    expect(notes.length).toBeGreaterThan(0); // the appeal notified the buyer
    await check("POST /api/v1/notifications/read-all", await run(readAllPost));
    as(null, "buyer");
    await checkError(await run(notificationsGet), 401);
  });

  it("withdrawals and the wallet: request, resend, confirm, cancel, list, history", async () => {
    const worker = await User.create({ name: "Wendy", email: `ww${Date.now()}@example.test`, role: "worker", coins: 1000 });
    as(worker, "worker");
    const body = { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01700000000" };
    const first = await check("POST /api/v1/withdrawals", await run(withdrawalsPost, req("/api/v1/withdrawals", { method: "POST", body })));
    expect(first).toMatchObject({ status: "awaiting_confirmation", emailed: true });
    for (const hidden of ["confirmTokenHash", "riskScore", "riskFlags"]) expect(first).not.toHaveProperty(hidden);
    await check("POST /api/v1/withdrawals/{id}/resend", await run(withdrawalResend, req("/x", { method: "POST" }), CTX({ id: first._id })));
    const [, url] = emailMock.sendWithdrawalConfirmationEmail.mock.calls.at(-1) as unknown as [string, string];
    const token = new URL(url).searchParams.get("token")!;
    const confirmed = await check("POST /api/v1/withdrawals/{id}/confirm", await run(withdrawalConfirm, req("/x", { method: "POST", body: { token } }), CTX({ id: first._id })));
    expect(confirmed.status).toBe("pending");
    const second = await (await run(withdrawalsPost, req("/api/v1/withdrawals", { method: "POST", body }))).json();
    const cancelled = await check("POST /api/v1/withdrawals/{id}/cancel", await run(withdrawalCancel, req("/x", { method: "POST" }), CTX({ id: second._id })));
    expect(cancelled.status).toBe("cancelled");
    const list = await check("GET /api/v1/withdrawals", await run(withdrawalsGet, req("/api/v1/withdrawals")));
    expect(list.total).toBe(2);
    await checkError(await run(withdrawalsPost, req("/api/v1/withdrawals", { method: "POST", body: { ...body, coinRequested: 100 } })), 400);

    const wallet = await check("GET /api/v1/wallet/transactions", await run(walletGet, req("/api/v1/wallet/transactions?limit=2")));
    expect(wallet.items).toHaveLength(2);
    expect(wallet.nextCursor).not.toBeNull();
    const next = await check("GET /api/v1/wallet/transactions", await run(walletGet, req(`/api/v1/wallet/transactions?limit=2&cursor=${wallet.nextCursor}`)));
    expect(next.items.length).toBeGreaterThan(0);
    await checkError(await run(walletGet, req("/api/v1/wallet/transactions?cursor=nonsense")), 400);
  });

  it("the public API: keys, webhooks, deliveries and the external tasks and submissions", async () => {
    const buyer = await createUser(5000);
    as(buyer, "buyer");

    // Keys: the full key is only in the create answer.
    const made = await check("POST /api/v1/api-keys", await run(keysPost, req("/api/v1/api-keys", { method: "POST", body: { name: "ci", scopes: ["tasks:read", "tasks:write", "submissions:read", "submissions:review"] } })));
    const list = await check("GET /api/v1/api-keys", await run(keysGet));
    expect(list.keys[0].prefix).toBe(made.prefix);
    const spare = await createApiKey(String(buyer._id), "spare", ["tasks:read"]);
    if (!spare.ok) throw new Error("key failed");
    await check("DELETE /api/v1/api-keys/{id}", await run(keyDelete, req("/x", { method: "DELETE" }), CTX({ id: spare.id })));
    const key = made.key as string;

    // External tasks.
    const posted = await check("POST /api/v1/external/tasks", await run(extTasksPost, req("/api/v1/external/tasks", { method: "POST", key, body: taskBody({ requiredWorkers: 3 }) }), CTX({})));
    const second = await (await run(extTasksPost, req("/api/v1/external/tasks", { method: "POST", key, body: taskBody({ title: "Second task" }) }), CTX({}))).json();
    await check("POST /api/v1/external/tasks", await run(extTasksPost, req("/api/v1/external/tasks", { method: "POST", key, body: { title: "x" } }), CTX({})), 422);
    const page1 = await check("GET /api/v1/external/tasks", await run(extTasksGet, req("/api/v1/external/tasks?limit=1", { key }), CTX({})));
    expect(page1.data).toHaveLength(1);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await check("GET /api/v1/external/tasks", await run(extTasksGet, req(`/api/v1/external/tasks?limit=1&cursor=${page1.nextCursor}`, { key }), CTX({})));
    expect(page2.nextCursor).toBeNull();
    await check("GET /api/v1/external/tasks/{id}", await run(extTaskGet, req("/x", { key }), CTX({ id: posted.id })));
    await check("GET /api/v1/external/tasks/{id}", await run(extTaskGet, req("/x", { key }), CTX({ id: "6b0000000000000000000a01" })), 404);
    await check("POST /api/v1/external/tasks/{id}/close", await run(extTaskClose, req("/x", { method: "POST", key }), CTX({ id: second.id })));
    await check("POST /api/v1/external/tasks/{id}/close", await run(extTaskClose, req("/x", { method: "POST", key }), CTX({ id: second.id })), 404);

    // External submissions: two pending ones on the first task.
    const task = (await Task.findById(posted.id))!;
    const w1 = await User.create({ name: "W1", email: `a${Date.now()}@example.test`, role: "worker" });
    const w2 = await User.create({ name: "W2", email: `b${Date.now()}@example.test`, role: "worker" });
    const s1 = await createPendingSubmission(task, w1._id);
    const s2 = await createPendingSubmission(task, w2._id);
    const subs = await check("GET /api/v1/external/submissions", await run(extSubsGet, req("/api/v1/external/submissions?status=pending", { key }), CTX({})));
    expect(subs.data).toHaveLength(2);
    expect(JSON.stringify(subs)).not.toContain("@example.test"); // no worker email
    await check("GET /api/v1/external/submissions/{id}", await run(extSubGet, req("/x", { key }), CTX({ id: String(s1._id) })));
    const approved = await check("POST /api/v1/external/submissions/{id}/approve", await run(extApprove, req("/x", { method: "POST", key }), CTX({ id: String(s1._id) })));
    expect(approved.status).toBe("approved");
    await check("POST /api/v1/external/submissions/{id}/approve", await run(extApprove, req("/x", { method: "POST", key }), CTX({ id: String(s1._id) })), 404);
    const rejected = await check("POST /api/v1/external/submissions/{id}/reject", await run(extReject, req("/x", { method: "POST", key, body: { reason: "Too blurry to read" } }), CTX({ id: String(s2._id) })));
    expect(rejected).toMatchObject({ status: "rejected", rejectionReason: "Too blurry to read" });

    // Problems: a bad key, a missing scope, and not enough coins.
    await checkError(await run(extTasksGet, req("/api/v1/external/tasks", { key: `th_live_${"0".repeat(64)}` }), CTX({})), 401, problemBody, "application/problem+json");
    const readOnly = await createApiKey(String(buyer._id), "ro", ["tasks:read"]);
    if (!readOnly.ok) throw new Error("key failed");
    await checkError(await run(extTasksPost, req("/api/v1/external/tasks", { method: "POST", key: readOnly.key, body: taskBody() }), CTX({})), 403, problemBody, "application/problem+json");
    const poor = await createUser(0);
    const poorKey = await createApiKey(String(poor._id), "poor", ["tasks:write"]);
    if (!poorKey.ok) throw new Error("key failed");
    await check("POST /api/v1/external/tasks", await run(extTasksPost, req("/api/v1/external/tasks", { method: "POST", key: poorKey.key, body: taskBody() }), CTX({})), 402);

    // Webhook endpoints and the delivery log.
    const hook = await check("POST /api/v1/webhooks", await run(hooksPost, req("/api/v1/webhooks", { method: "POST", body: { url: "http://127.0.0.1:9/hook", events: ["submission.created"] } })));
    const hooks = await check("GET /api/v1/webhooks", await run(hooksGet));
    expect(JSON.stringify(hooks)).not.toContain(hook.secret);
    const delivery = await WebhookDelivery.create({ endpointId: hook.id, userId: buyer._id, event: "submission.created", eventKey: "k1", payload: { id: "x" }, status: "failed", attempts: 2, lastStatus: 500, lastError: "HTTP 500", lastAttemptAt: new Date() });
    const log = await check("GET /api/v1/webhook-deliveries", await run(deliveriesGet, req("/api/v1/webhook-deliveries")));
    expect(log.deliveries[0]).toMatchObject({ event: "submission.created", status: "failed", lastStatus: 500 });
    await check("POST /api/v1/webhook-deliveries/{id}/redeliver", await run(redeliverPost, req("/x", { method: "POST" }), CTX({ id: String(delivery._id) })));
    await check("DELETE /api/v1/webhooks/{id}", await run(hookDelete, req("/x", { method: "DELETE" }), CTX({ id: hook.id })));
  });

  it("small public and account answers", async () => {
    await Category.create({ name: "Social Media", icon: "share" });
    as(null, "worker");
    await check("GET /api/v1/categories", await run(categoriesGet));
    await check("GET /api/v1/payments/packages", await run(packagesGet));
    await check("GET /api/health", await run(healthGet));
    await check("GET /api/health/ready", await run(readyGet));
    await check("GET /api/v1/leaderboard/weekly", await run(weeklyGet));
    const worker = await User.create({ name: "Wendy", email: `s${Date.now()}@example.test`, role: "worker", coins: 5 });
    as(worker, "worker");
    await check("GET /api/v1/user/earning-limits", await run(limitsGet));
    await check("GET /api/v1/calls/ice", await run(iceGet, req("/api/v1/calls/ice")));
    await check("GET /api/v1/notification-settings", await run(prefsGet));
    await check("GET /api/v1/user/privacy", await run(privacyGet));
    await check("GET /api/v1/user/profile", await run(profileGet));
    await check("GET /api/v1/push/config", await run(pushConfigGet));
    await check("GET /api/v1/leaderboard/weekly", await run(weeklyGet));
  });

  it("the schemas are not vacuous: an extra field, a missing field and a wrong type are all refused", () => {
    const task = {
      id: "6b0000000000000000000a01", title: "t", details: "d", category: null, status: "open", requiredWorkers: 1, filledWorkers: 0,
      payableAmount: 5, completionDate: "2030-01-01T00:00:00.000Z", submissionInfo: "s", minLevel: 0, minSeconds: 0, createdAt: "2030-01-01T00:00:00.000Z",
    };
    const schema = RESPONSES["GET /api/v1/external/tasks/{id}"].schema!;
    expect(schema.safeParse(task).success).toBe(true);
    expect(schema.safeParse({ ...task, buyerEmail: "b@example.test" }).success).toBe(false); // a field nobody promised
    expect(schema.safeParse({ ...task, id: undefined }).success).toBe(false);
    expect(schema.safeParse({ ...task, payableAmount: "5" }).success).toBe(false);
    expect(schema.safeParse({ ...task, createdAt: "yesterday" }).success).toBe(false);
    // A stored row is open to extra fields but not to a wrong type for a listed one.
    const row = RESPONSES["GET /api/v1/tasks/{id}"].schema!;
    const stored = { _id: "6b0000000000000000000a01", title: "t", details: "d", buyerId: "6b0000000000000000000a02", buyerName: "b", requiredWorkers: 1, filledWorkers: 0, payableAmount: 5, completionDate: "2030-01-01T00:00:00.000Z", submissionInfo: "s", status: "open", createdAt: "2030-01-01T00:00:00.000Z", updatedAt: "2030-01-01T00:00:00.000Z" };
    expect(row.safeParse({ ...stored, somethingNew: 1 }).success).toBe(true);
    expect(row.safeParse({ ...stored, status: "done" }).success).toBe(false);
  });

  it("pins the list of validated operations", () => {
    const keys = [...validated].sort();
    expect(keys).toEqual(EXPECTED_VALIDATED);
    expect(new Set(keys.map((k) => k.replace(/ \d+$/, ""))).size).toBe(EXPECTED_OPERATIONS);
  });
});

/** Operation and status pairs checked above (sorted). */
const EXPECTED_VALIDATED: string[] = [
  "DELETE /api/v1/api-keys/{id} 200",
  "DELETE /api/v1/tasks/{id} 200",
  "DELETE /api/v1/webhooks/{id} 200",
  "GET /api/health 200",
  "GET /api/health/ready 200",
  "GET /api/v1/api-keys 200",
  "GET /api/v1/calls/ice 200",
  "GET /api/v1/categories 200",
  "GET /api/v1/disputes 200",
  "GET /api/v1/external/submissions 200",
  "GET /api/v1/external/submissions/{id} 200",
  "GET /api/v1/external/tasks 200",
  "GET /api/v1/external/tasks/{id} 200",
  "GET /api/v1/external/tasks/{id} 404",
  "GET /api/v1/leaderboard/weekly 200",
  "GET /api/v1/notification-settings 200",
  "GET /api/v1/notifications 200",
  "GET /api/v1/payments/packages 200",
  "GET /api/v1/push/config 200",
  "GET /api/v1/submissions 200",
  "GET /api/v1/tasks 200",
  "GET /api/v1/tasks/{id} 200",
  "GET /api/v1/tasks/{id} 404",
  "GET /api/v1/user/earning-limits 200",
  "GET /api/v1/user/privacy 200",
  "GET /api/v1/user/profile 200",
  "GET /api/v1/wallet/transactions 200",
  "GET /api/v1/webhook-deliveries 200",
  "GET /api/v1/webhooks 200",
  "GET /api/v1/withdrawals 200",
  "PATCH /api/v1/submissions/{id}/status 200",
  "POST /api/v1/api-keys 201",
  "POST /api/v1/disputes 201",
  "POST /api/v1/disputes/{id}/buyer-statement 200",
  "POST /api/v1/disputes/{id}/withdraw 200",
  "POST /api/v1/external/submissions/{id}/approve 200",
  "POST /api/v1/external/submissions/{id}/approve 404",
  "POST /api/v1/external/submissions/{id}/reject 200",
  "POST /api/v1/external/tasks 201",
  "POST /api/v1/external/tasks 402",
  "POST /api/v1/external/tasks 422",
  "POST /api/v1/external/tasks/{id}/close 200",
  "POST /api/v1/external/tasks/{id}/close 404",
  "POST /api/v1/notifications/read-all 200",
  "POST /api/v1/submissions 201",
  "POST /api/v1/submissions/{id}/accept-rejection 200",
  "POST /api/v1/tasks 201",
  "POST /api/v1/tasks 400",
  "POST /api/v1/webhook-deliveries/{id}/redeliver 200",
  "POST /api/v1/webhooks 201",
  "POST /api/v1/withdrawals 201",
  "POST /api/v1/withdrawals/{id}/cancel 200",
  "POST /api/v1/withdrawals/{id}/confirm 200",
  "POST /api/v1/withdrawals/{id}/resend 200",
  "PUT /api/v1/tasks/{id} 200",
];
/** How many different operations that is. */
const EXPECTED_OPERATIONS = 48;
