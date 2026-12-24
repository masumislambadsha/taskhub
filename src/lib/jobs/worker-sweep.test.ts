// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import type { Job } from "bullmq";
import Outbox from "@/models/Outbox";
import { startTestDb } from "@/lib/payments/test-utils";

const reconcile = vi.hoisted(() => vi.fn(async () => ({ status: "skipped" })));
const trust = vi.hoisted(() => vi.fn(async () => 0));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/ledger/nightly-reconcile", () => ({ runNightlyReconcile: reconcile }));
vi.mock("@/lib/trust-data", async (original) => ({ ...(await original<typeof import("@/lib/trust-data")>()), recomputeStaleTrust: trust }));

import { processAutoApproveJob } from "@/worker/auto-approve";
import { SWEEP_STEPS } from "./steps";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_worker_sweep_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Outbox.deleteMany({});
  reconcile.mockClear();
  trust.mockClear();
});

const job = (name: string, data: unknown = {}) => ({ name, data }) as Job;
const queued = () => Outbox.create({ type: "webhook", payload: { deliveryId: String(new mongoose.Types.ObjectId()) }, idempotencyKey: `test:${Math.random()}` });

/** The worker behaves as it did before the steps were shared with the web app. */
describe("the worker's sweep job", () => {
  it("runs the same steps in the same order as before (and demo-tasks, off by default), and returns what the approvals did", async () => {
    expect(SWEEP_STEPS.map((s) => s.name)).toEqual([
      "trust", "embeddings", "profiles", "gamification", "referrals", "rejected-documents", "proof-hashes",
      "rejection-holds", "expired-tasks", "demo-tasks", "reconcile", "unconfirmed-withdrawals", "overdue-disputes", "due-submissions", "outbox",
    ]);
    expect(await processAutoApproveJob(job("sweep"))).toEqual({ backfilled: 0, approved: [], blocked: [], failed: [] });
  });

  it("goes on after a failed ledger check, and drains the outbox at the end", async () => {
    await queued();
    reconcile.mockRejectedValueOnce(new Error("snapshot too old"));
    await processAutoApproveJob(job("sweep"));
    expect(await Outbox.countDocuments({ status: "sent" })).toBe(1);
  });

  it("ends at any other step that throws, so BullMQ tries the job again", async () => {
    await queued();
    trust.mockRejectedValueOnce(new Error("no connection"));
    await expect(processAutoApproveJob(job("sweep"))).rejects.toThrow("no connection");
    expect(await Outbox.countDocuments({ status: "pending" })).toBe(1);
  });
});

describe("the worker's jobs for one event", () => {
  it.each([
    ["embed-task", "taskId"],
    ["proof-hash", "submissionId"],
    ["ai-proof-check", "submissionId"],
    ["ai-task-policy", "taskId"],
    ["ai-worker-prereview", "applicationId"],
    ["dispute-window", "submissionId"],
    ["auto-approve", "submissionId"],
  ])("%s without a %s is skipped", async (name, field) => {
    expect(await processAutoApproveJob(job(name))).toEqual({ skipped: `no ${field}` });
  });

  it("answers with the outcome", async () => {
    const id = String(new mongoose.Types.ObjectId());
    expect(await processAutoApproveJob(job("embed-task", { taskId: id }))).toEqual({ embedded: false });
    expect(await processAutoApproveJob(job("proof-hash", { submissionId: id }))).toEqual({ status: "not_found" });
    expect(await processAutoApproveJob(job("ai-proof-check", { submissionId: id }))).toEqual({ status: "disabled" });
    expect(await processAutoApproveJob(job("ai-task-policy", { taskId: id }))).toEqual({ status: "disabled" });
    expect(await processAutoApproveJob(job("ai-worker-prereview", { applicationId: id }))).toEqual({ status: "disabled" });
    expect(await processAutoApproveJob(job("weekly-prizes"))).toEqual({ status: "disabled" });
    expect(await processAutoApproveJob(job("outbox-drain"))).toEqual({ sent: 0, retried: 0, failed: 0 });
  });
});
