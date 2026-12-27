// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";
import { createPreLedgerTask, createPendingSubmission, createUser, startTestDb } from "@/lib/payments/test-utils";
import { computeTopWorkers, resetTopWorkersCache, topWorkers } from "./top-workers";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_top_workers_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await FraudFlag.deleteMany({});
  resetTopWorkersCache();
});

const worker = (name: string, extra: Record<string, unknown> = {}) =>
  User.create({ name, email: `${name.toLowerCase()}-${Date.now()}@example.test`, role: "worker", ...extra });

/** One reviewed submission of `coins` for the worker. */
async function reviewed(workerId: mongoose.Types.ObjectId, coins: number, status: "approved" | "rejected" | "pending" = "approved") {
  const buyer = await createUser();
  const task = await createPreLedgerTask(buyer._id, { payableAmount: coins });
  const s = await createPendingSubmission(task, workerId);
  await Submission.updateOne({ _id: s._id }, { status });
}

describe("top workers of all time", () => {
  it("ranks by coins earned from approved work, never by the balance", async () => {
    const saver = await worker("Saver", { coins: 9000 });
    const earner = await worker("Earner", { coins: 0, workerStatus: "approved" });
    await worker("Newcomer", { coins: 5000 });
    await reviewed(saver._id, 5);
    await reviewed(earner._id, 10);
    await reviewed(earner._id, 7);
    await reviewed(earner._id, 50, "rejected");
    await reviewed(earner._id, 90, "pending");
    expect(await computeTopWorkers()).toEqual([
      { id: String(earner._id), name: "Earner", photoUrl: undefined, tasks: 2, coins: 17, approvalRate: 67, verified: true },
      { id: String(saver._id), name: "Saver", photoUrl: undefined, tasks: 1, coins: 5, approvalRate: 100, verified: false },
    ]);
  });

  it("leaves out suspended and deleted accounts and workers with an open or confirmed fraud flag, but not one whose screenshot was copied", async () => {
    const flag = (userId: mongoose.Types.ObjectId, status: "open" | "confirmed" | "dismissed") =>
      FraudFlag.create({ userId, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", status, evidence: { otherSubmissionId: new mongoose.Types.ObjectId() } });
    const suspended = await worker("Suspended", { status: "suspended" });
    const open = await worker("Open");
    const confirmed = await worker("Confirmed");
    const cleared = await worker("Cleared");
    const copied = await worker("Copied");
    const linked = [await worker("Linked"), await worker("Other")];
    for (const w of [suspended, open, confirmed, cleared, copied, ...linked]) await reviewed(w._id, w === copied ? 5 : 10);
    await reviewed(new mongoose.Types.ObjectId(), 99); // the account was deleted
    await flag(open._id, "open");
    await flag(confirmed._id, "confirmed");
    await flag(cleared._id, "dismissed");
    await FraudFlag.create({ userId: copied._id, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", evidence: { otherSubmissionId: new mongoose.Types.ObjectId(), otherUserId: cleared._id, role: "original" } });
    await FraudFlag.create({ userId: linked[1]._id, type: "shared_device", accountLevel: true, severity: "high", evidence: { otherUserId: linked[0]._id, accounts: 3 } });
    expect((await computeTopWorkers()).map((w) => w.name)).toEqual(["Cleared", "Copied"]);
  });

  it("shows the name the account has now, not the one at the time of the work", async () => {
    const w = await worker("Before");
    await reviewed(w._id, 3);
    await User.updateOne({ _id: w._id }, { name: "After", photoUrl: "https://img.example.test/a.png" });
    expect(await computeTopWorkers()).toMatchObject([{ name: "After", photoUrl: "https://img.example.test/a.png" }]);
  });

  it("asks the database at most once a minute, and again after a failure", async () => {
    const w = await worker("One");
    await reviewed(w._id, 3);
    const spy = vi.spyOn(Submission, "aggregate");
    const start = 1_000_000;
    expect(await topWorkers(5, start)).toHaveLength(1);
    expect(await topWorkers(0, start + 59_000)).toHaveLength(0);
    expect(spy).toHaveBeenCalledTimes(1);
    await topWorkers(5, start + 60_000);
    expect(spy).toHaveBeenCalledTimes(2);

    resetTopWorkersCache();
    spy.mockRejectedValueOnce(new Error("database is away"));
    await expect(topWorkers(5, start)).rejects.toThrow("database is away");
    expect(await topWorkers(5, start)).toHaveLength(1);
    spy.mockRestore();
  });
});
