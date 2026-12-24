// @vitest-environment node
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AiUsage from "@/models/AiUsage";
import JobAttempt from "@/models/JobAttempt";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import WorkerApplication from "@/models/WorkerApplication";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";

const create = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/client", async (original) => ({ ...(await original<typeof import("@/lib/ai/client")>()), defaultAiClient: () => ({ messages: { create } }) }));
const documents = vi.hoisted(() => ({ contentType: "image/png", data: Buffer.alloc(0) }));
vi.mock("@/lib/worker-verification", async (original) => ({ ...(await original<typeof import("@/lib/worker-verification")>()), readDocument: async () => documents }));

import { AI_BATCH, AI_CALL_TIMEOUT_MS, MAX_AI_ATTEMPTS, runEventJob, sweepAi } from "./ai";

const HOUR = 3_600_000;
const later = (ms: number) => new Date(Date.now() + ms);
const reply = (body: unknown) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(body) }], usage: { input_tokens: 100, output_tokens: 10 } });
const POLICY_OK = reply({ violation: false, category: null, confidence: 0.9, reason: "An ordinary task." });
const PROOF_OK = reply({ verdict: "pass", confidence: 0.95, requirements: [], detectedUsername: null, statedUsername: null, problems: [] });
const REVIEW_OK = reply({ summary: "Name matches.", nameMatches: "yes", readable: true, problems: [] });

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_inline_ai_test");
  documents.data = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#777" } }).png().toBuffer();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([AiUsage.deleteMany({}), JobAttempt.deleteMany({}), WorkerApplication.deleteMany({})]);
  create.mockReset();
  documents.contentType = "image/png";
  Object.assign(process.env, { AI_MODEL: "test-model", ANTHROPIC_API_KEY: "test-key", AI_DAILY_BUDGET_USD: "1", AI_PRICE_INPUT_PER_MTOK: "4", AI_PRICE_OUTPUT_PER_MTOK: "20" });
  vi.stubGlobal("fetch", async () => new Response(new Uint8Array(documents.data)));
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of ["AI_MODEL", "ANTHROPIC_API_KEY", "AI_DAILY_BUDGET_USD", "AI_PRICE_INPUT_PER_MTOK", "AI_PRICE_OUTPUT_PER_MTOK"]) delete process.env[k];
});

async function postTasks(n: number, over: Record<string, unknown> = {}) {
  const buyer = await createUser(1000);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: { ...taskInput({ requiredWorkers: 3, payableAmount: 5 }), title: `Task number ${i}` } });
    if (!res.ok) throw new Error("setup failed");
    // Through the driver: Mongoose does not let createdAt be changed.
    await Task.collection.updateOne({ _id: res.task._id }, { $set: { createdAt: new Date(Date.now() - (n - i) * 1000), ...over } });
    ids.push(String(res.task._id));
  }
  return ids;
}
const checkedTasks = async () => (await AiUsage.find({ feature: "task-policy" }).distinct("taskId")).map(String).sort();

describe("AI checks without a queue", () => {
  it("send nothing while AI is not configured, or once the daily budget is used up, and count no try", async () => {
    const [id] = await postTasks(1);
    delete process.env.AI_MODEL;
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 0, failed: 0 });
    expect(await runEventJob("ai-task-policy", id)).toBe("disabled");
    process.env.AI_MODEL = "test-model";
    process.env.AI_DAILY_BUDGET_USD = "0";
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 0, failed: 0 });
    expect(await runEventJob("ai-task-policy", id)).toBe("budget");
    process.env.AI_DAILY_BUDGET_USD = "1";
    await AiUsage.create({ feature: "help-bot", model: "m", costUsd: 1 });
    expect(await runEventJob("ai-task-policy", id)).toBe("budget");
    expect(create).not.toHaveBeenCalled();
    expect(await JobAttempt.countDocuments()).toBe(0);
  });

  it("catch up on missed tasks a few at a time, once each, and leave old and closed ones alone", async () => {
    create.mockResolvedValue(POLICY_OK);
    const fresh = await postTasks(AI_BATCH + 2);
    await postTasks(1, { createdAt: new Date(Date.now() - 49 * HOUR) });
    await postTasks(1, { status: "closed" });
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: AI_BATCH, failed: 0 });
    expect(await checkedTasks()).toEqual(fresh.slice(0, AI_BATCH).sort());
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 2, failed: 0 });
    expect(await checkedTasks()).toEqual([...fresh].sort());
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 0, failed: 0 });
    expect(create).toHaveBeenCalledTimes(AI_BATCH + 2);
  });

  it("reach the last task of a large bulk post too", async () => {
    create.mockResolvedValue(POLICY_OK);
    const posted = Date.now() - HOUR;
    const rows = Array.from({ length: 230 }, (_, i) => ({ _id: new mongoose.Types.ObjectId(), title: `Bulk task ${i}`, status: "open", createdAt: new Date(posted + i) }));
    await Task.collection.insertMany(rows as never);
    await AiUsage.insertMany(rows.slice(0, 229).map((r) => ({ feature: "task-policy", model: "m", taskId: r._id })));
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 1, failed: 0 });
    expect(await AiUsage.countDocuments({ taskId: rows[229]._id })).toBe(1);
  });

  it("stop between two calls when the run is out of time", async () => {
    create.mockResolvedValue(POLICY_OK);
    await postTasks(3);
    let asked = 0;
    expect(await sweepAi("ai-task-policy", () => ++asked > 1)).toEqual({ tried: 1, failed: 0 });
  });

  it("try a failing item a few times, and never let it block the others", async () => {
    create.mockRejectedValue(new Error("429 rate limit"));
    const ids = await postTasks(AI_BATCH + 1);
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: AI_BATCH, failed: AI_BATCH });
    // A moment later the failed ones have to wait, so the last one gets its turn.
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 1, failed: 1 });
    expect(await sweepAi("ai-task-policy")).toEqual({ tried: 0, failed: 0 });
    // From then on every item is tried again in later runs, until it has used up its tries.
    for (let run = 1; run < 12; run++) await sweepAi("ai-task-policy", undefined, later(run * 10 * 60_000));
    expect(create).toHaveBeenCalledTimes(MAX_AI_ATTEMPTS * ids.length);
  });

  it("two processes with the same item make one call", async () => {
    const [id] = await postTasks(1);
    create.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 50));
      return POLICY_OK;
    });
    const results = await Promise.all([runEventJob("ai-task-policy", id), runEventJob("ai-task-policy", id), sweepAi("ai-task-policy")]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === "checked" || (typeof r === "object" && (r as { tried: number }).tried === 1))).toHaveLength(1);
  });

  it("check the proof of a pending submission, with a time limit and no retries of its own", async () => {
    create.mockResolvedValue(PROOF_OK);
    const [taskId] = await postTasks(1);
    const task = (await Task.findById(taskId))!;
    const waiting = await createPendingSubmission(task, (await createUser(0))._id);
    const decided = await createPendingSubmission(task, (await createUser(0))._id);
    const plain = await createPendingSubmission(task, (await createUser(0))._id); // no screenshot
    await Submission.updateMany({ _id: { $in: [waiting._id, decided._id] } }, { $set: { proofImageUrl: "https://i.ibb.co/a/1.png" } });
    await Submission.updateOne({ _id: decided._id }, { $set: { status: "approved" } });

    expect(await sweepAi("ai-proof-check")).toEqual({ tried: 1, failed: 0 });
    expect((await Submission.findById(waiting._id).lean())?.aiCheck).toMatchObject({ verdict: "pass", badge: "good" });
    expect((await Submission.findById(plain._id).lean())?.aiCheck).toBeUndefined();
    expect(create.mock.calls[0][1]).toEqual({ timeout: AI_CALL_TIMEOUT_MS, maxRetries: 0 });
    expect(await sweepAi("ai-proof-check")).toEqual({ tried: 0, failed: 0 });
    expect(await JobAttempt.countDocuments()).toBe(0); // done items leave nothing behind
  });

  it("draft a pre-review for a waiting application; an ID that is not a picture is given up on without a call", async () => {
    create.mockResolvedValue(REVIEW_OK);
    const apply = async () => {
      const app = await WorkerApplication.create({ userId: new mongoose.Types.ObjectId(), status: "pending", submittedAt: new Date(), idDocumentId: new mongoose.Types.ObjectId(), profile: { fullName: "Rahim Uddin", country: "Bangladesh" } });
      return String(app._id);
    };
    const id = await apply();
    expect(await sweepAi("ai-worker-prereview")).toEqual({ tried: 1, failed: 0 });
    expect((await WorkerApplication.findById(id).lean())?.aiReview?.nameMatches).toBe("yes");
    expect(create.mock.calls[0][1]).toEqual({ timeout: AI_CALL_TIMEOUT_MS, maxRetries: 0 });

    create.mockClear();
    documents.contentType = "application/pdf";
    const pdf = await apply();
    for (let run = 0; run < MAX_AI_ATTEMPTS + 2; run++) await sweepAi("ai-worker-prereview", undefined, later(run * 10 * 60_000));
    expect(create).not.toHaveBeenCalled();
    expect((await JobAttempt.findById(`ai-worker-prereview:${pdf}`).lean())?.attempts).toBe(MAX_AI_ATTEMPTS);
    expect((await WorkerApplication.findById(pdf).lean())?.status).toBe("pending");
  });
});
