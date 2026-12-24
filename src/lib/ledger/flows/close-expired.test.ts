// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Outbox from "@/models/Outbox";
import Task from "@/models/Task";
import { coinsOf, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { dhakaDateKey, dhakaNextMidnight } from "@/lib/dhaka-day";
import { reconcile } from "@/lib/ledger/reconcile";
import { taskSchema } from "@/lib/validators/task";
import { approveSubmission, submitWork } from "./submissions";
import { closeExpiredTasks, createFundedTask } from "./tasks";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_close_expired_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Outbox.collection.deleteMany({});
});

const PAST = new Date(Date.now() - 60_000);
async function task(buyer: { _id: unknown }, overrides = {}) {
  const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "Buyer", buyerEmail: "buyer@example.test", data: taskInput({ requiredWorkers: 4, payableAmount: 10, ...overrides }) });
  if (!res.ok) throw new Error("setup failed");
  return res.task;
}
const expire = (t: { _id: mongoose.Types.ObjectId }) => Task.updateOne({ _id: t._id }, { $set: { completionDate: PAST } });
const worker = async () => {
  const w = await createUser(0);
  return { id: String(w._id), name: "Worker", email: "worker@example.test" };
};

describe("closeExpiredTasks", () => {
  it("closes a task past its deadline, refunds the unfilled slots once, tells the buyer, and the books balance", async () => {
    const buyer = await createUser(100);
    const t = await task(buyer);
    expect(await coinsOf(buyer._id)).toBe(60);
    await expire(t);
    expect(await closeExpiredTasks()).toEqual({ closed: 1, refunded: 40 });
    expect(await coinsOf(buyer._id)).toBe(100);
    const saved = await Task.findById(t._id);
    expect(saved?.status).toBe("closed");
    expect(saved?.escrowReleasedAt).toBeInstanceOf(Date);
    expect(await Outbox.countDocuments({ idempotencyKey: `task-closed:${t._id}` })).toBe(1);
    // Running again changes nothing.
    expect(await closeExpiredTasks()).toEqual({ closed: 0, refunded: 0 });
    expect(await coinsOf(buyer._id)).toBe(100);
    expect((await reconcile()).ok).toBe(true);
  });

  it("gives back the coins of a blocked task, and of a closed one that still has a free slot", async () => {
    const buyer = await createUser(100);
    const [a, b] = [await task(buyer), await task(buyer)];
    await Task.updateOne({ _id: a._id }, { $set: { status: "blocked" } });
    await Task.updateOne({ _id: b._id }, { $set: { status: "closed" } });
    expect(await closeExpiredTasks()).toEqual({ closed: 0, refunded: 0 }); // the deadline is still ahead
    await Promise.all([expire(a), expire(b)]);
    expect(await closeExpiredTasks()).toEqual({ closed: 2, refunded: 80 });
    expect(await closeExpiredTasks()).toEqual({ closed: 0, refunded: 0 });
    expect(await coinsOf(buyer._id)).toBe(100);
    expect((await reconcile()).ok).toBe(true);
  });

  it("takes work until the end of the last day in Dhaka", async () => {
    const buyer = await createUser(100);
    const today = await createFundedTask({ buyerId: String(buyer._id), buyerName: "Buyer", buyerEmail: "buyer@example.test", data: taskSchema.parse({ ...taskInput(), completionDate: dhakaDateKey(new Date()) }) });
    if (!today.ok) throw new Error("setup failed");
    expect((await submitWork({ taskId: String(today.task._id), worker: await worker(), data: { details: "done" } })).ok).toBe(true);
    expect(await closeExpiredTasks()).toEqual({ closed: 0, refunded: 0 });
    expect(await closeExpiredTasks({ now: dhakaNextMidnight() })).toEqual({ closed: 1, refunded: 40 });
  });

  it("leaves tasks before their deadline alone", async () => {
    const buyer = await createUser(100);
    const t = await task(buyer);
    expect(await closeExpiredTasks()).toEqual({ closed: 0, refunded: 0 });
    expect((await Task.findById(t._id))?.status).toBe("open");
  });

  it("keeps the reward of a pending submission in escrow, and the buyer can still approve it after the close", async () => {
    const buyer = await createUser(100);
    const t = await task(buyer);
    const w = await worker();
    const sub = await submitWork({ taskId: String(t._id), worker: w, data: { details: "done" } });
    expect(sub.ok).toBe(true);
    await expire(t);
    expect(await closeExpiredTasks()).toEqual({ closed: 1, refunded: 30 }); // 3 unfilled slots, the pending one stays
    expect(await coinsOf(buyer._id)).toBe(90);
    expect((await reconcile()).ok).toBe(true);
    if (!sub.ok) return;
    const approved = await approveSubmission({ submissionId: String(sub.submission._id), buyerId: String(buyer._id) });
    expect(approved.ok).toBe(true);
    expect(await coinsOf(w.id)).toBe(10);
    expect((await reconcile()).ok).toBe(true);
  });

  it("refuses new submissions after the deadline even before the close job has run", async () => {
    const buyer = await createUser(100);
    const t = await task(buyer);
    await expire(t);
    const res = await submitWork({ taskId: String(t._id), worker: await worker(), data: { details: "late" } });
    expect(res).toMatchObject({ ok: false, reason: "not_available" });
    expect((await Task.findById(t._id))?.filledWorkers).toBe(0);
  });
});
