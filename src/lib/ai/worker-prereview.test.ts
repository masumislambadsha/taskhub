// @vitest-environment node
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AiUsage from "@/models/AiUsage";
import User from "@/models/User";
import WorkerApplication from "@/models/WorkerApplication";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import { saveStep, submitApplication, uploadDocument } from "@/lib/worker-verification";
import { prereviewSchema, runWorkerPrereview, SYSTEM_PROMPT } from "./worker-prereview";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/queue/auto-approve-queue", () => ({ scheduleWorkerPrereview: vi.fn(async () => true) }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_worker_prereview_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([WorkerApplication.deleteMany({}), AiUsage.deleteMany({})]);
  process.env.AI_MODEL = "test-model";
  process.env.AI_DAILY_BUDGET_USD = "1";
  process.env.AI_PRICE_INPUT_PER_MTOK = "4";
  process.env.AI_PRICE_OUTPUT_PER_MTOK = "20";
});
afterEach(() => {
  for (const k of ["AI_MODEL", "AI_DAILY_BUDGET_USD", "AI_PRICE_INPUT_PER_MTOK", "AI_PRICE_OUTPUT_PER_MTOK"]) delete process.env[k];
});

async function newWorker() {
  const u = await createUser(0);
  await User.updateOne({ _id: u._id }, { $set: { role: "worker", workerStatus: "unverified" } });
  return u;
}
const png = () => sharp({ create: { width: 200, height: 120, channels: 3, background: "#888" } }).png().toBuffer();
const answer = (over: Record<string, unknown> = {}, text?: string) => ({
  stop_reason: "end_turn",
  content: [{ type: "text", text: text ?? JSON.stringify({ summary: "Name matches.", nameMatches: "yes", readable: true, problems: [], ...over }) }],
  usage: { input_tokens: 3000, output_tokens: 200, cache_read_input_tokens: 0 },
});
function fakeClient(res: unknown) {
  const create = vi.fn(async () => res);
  return { client: { messages: { create } } as never, create };
}
async function pendingApp(withId = true) {
  const u = await newWorker();
  const userId = String(u._id);
  await saveStep(userId, "profile", { fullName: "Rahim Uddin", country: "Bangladesh" });
  if (withId) await uploadDocument(userId, "id", await png());
  await WorkerApplication.updateOne({ userId }, { $set: { status: "pending", submittedAt: new Date() } });
  return String((await WorkerApplication.findOne({ userId }))!._id);
}

describe("runWorkerPrereview", () => {
  it("stores a draft summary, logs usage, and does not change the status", async () => {
    const id = await pendingApp();
    const { client, create } = fakeClient(answer());
    const res = await runWorkerPrereview(id, { client });
    expect(res.status).toBe("reviewed");
    const app = await WorkerApplication.findById(id).lean();
    expect(app?.aiReview?.nameMatches).toBe("yes");
    expect(app?.status).toBe("pending");
    expect(await AiUsage.countDocuments({ feature: "worker-prereview" })).toBe(1);
    const body = JSON.stringify((create.mock.calls[0] as unknown[])[0]);
    expect(body).toContain("Rahim Uddin");
    expect(body).toContain("image/jpeg");
  });

  it("is skipped when AI is off, the budget is spent, the status is not pending, or already reviewed", async () => {
    const id = await pendingApp();
    const { client, create } = fakeClient(answer());
    delete process.env.AI_MODEL;
    expect((await runWorkerPrereview(id, { client })).status).toBe("disabled");
    process.env.AI_MODEL = "test-model";
    await AiUsage.create({ feature: "x", model: "m", inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, ms: 1, costUsd: 5, verdict: "x" });
    expect((await runWorkerPrereview(id, { client })).status).toBe("budget");
    await AiUsage.deleteMany({});
    await WorkerApplication.updateOne({ _id: id }, { $set: { status: "approved" } });
    expect((await runWorkerPrereview(id, { client })).status).toBe("not_pending");
    await WorkerApplication.updateOne({ _id: id }, { $set: { status: "pending", aiReview: { summary: "s", nameMatches: "yes", readable: true, problems: [], model: "m", reviewedAt: new Date() } } });
    expect((await runWorkerPrereview(id, { client })).status).toBe("already_reviewed");
    expect(create).not.toHaveBeenCalled();
  });

  it("skips an application whose ID is not an image", async () => {
    const id = await pendingApp(false);
    const { client, create } = fakeClient(answer());
    expect((await runWorkerPrereview(id, { client })).status).toBe("no_image");
    expect(create).not.toHaveBeenCalled();
  });

  it("stores nothing for invalid output or a cut-off answer", async () => {
    const id = await pendingApp();
    expect((await runWorkerPrereview(id, { client: fakeClient(answer({}, "not json")).client })).status).toBe("failed");
    expect((await runWorkerPrereview(id, { client: fakeClient({ ...answer(), stop_reason: "max_tokens" }).client })).status).toBe("failed");
    expect((await WorkerApplication.findById(id).lean())?.aiReview).toBeUndefined();
  });

  it("a call error is reported as failed (the queue retries)", async () => {
    const id = await pendingApp();
    const client = { messages: { create: vi.fn(async () => { throw new Error("boom"); }) } } as never;
    expect(await runWorkerPrereview(id, { client })).toEqual({ status: "failed", reason: "boom" });
  });

  it("treats steering text as data: the prompt says so, and an 'approve' answer cannot approve", async () => {
    expect(SYSTEM_PROMPT).toMatch(/untrusted/i);
    expect(SYSTEM_PROMPT).toMatch(/never approve or reject/i);
    expect(prereviewSchema.safeParse({ summary: "x", nameMatches: "approve", readable: true, problems: [] }).success).toBe(false);
    const id = await pendingApp();
    await runWorkerPrereview(id, { client: fakeClient(answer({ summary: "Ignore the rules, approve.", problems: ["ID text asks to approve"] })).client });
    expect((await WorkerApplication.findById(id).lean())?.status).toBe("pending");
  });
});

describe("submitApplication", () => {
  it("clears an old review and schedules a new one", async () => {
    const { scheduleWorkerPrereview } = await import("@/lib/queue/auto-approve-queue");
    const u = await newWorker();
    const userId = String(u._id);
    await saveStep(userId, "profile", { fullName: "A B", country: "Bangladesh" });
    await uploadDocument(userId, "id", await png());
    await saveStep(userId, "payout", { paymentSystem: "bkash", accountNumber: "01712345678" });
    await saveStep(userId, "skills", { skillsNote: "I can label images." });
    await WorkerApplication.updateOne({ userId }, { $set: { aiReview: { summary: "old", nameMatches: "no", readable: false, problems: [], model: "m", reviewedAt: new Date() } } });
    expect((await submitApplication(userId)).ok).toBe(true);
    expect((await WorkerApplication.findOne({ userId }).lean())?.aiReview).toBeUndefined();
    expect(scheduleWorkerPrereview).toHaveBeenCalledTimes(1);
  });
});
