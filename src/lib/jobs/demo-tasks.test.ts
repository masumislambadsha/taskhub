// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import JobState from "@/models/JobState";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import Notification from "@/models/Notification";
import Outbox from "@/models/Outbox";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { TASK_CATEGORIES } from "@/lib/constants";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { submitWork } from "@/lib/ledger/flows/submissions";
import { reconcile } from "@/lib/ledger/reconcile";
import { coinsOf, createPreLedgerTask, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { taskSchema } from "@/lib/validators/task";
import { DEMO_TASKS } from "./demo-task-list";
import { COINS_TO_LEAVE, DEMO_BUYER_EMAIL, DEMO_WORKER_EMAIL, demoKeepTasks, keepDemoTasks, MAX_KEEP, POSTS_PER_DAY } from "./demo-tasks";
import { runDueJobs } from "./runner";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

const DAY = 86_400_000;
let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_demo_tasks_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([JobState.deleteMany({}), Outbox.deleteMany({}), Notification.deleteMany({})]);
  process.env.DEMO_KEEP_TASKS = "6";
});
afterEach(() => {
  delete process.env.DEMO_KEEP_TASKS;
  delete process.env.INLINE_JOBS;
});

async function demoAccounts(coins = 1000) {
  const buyer = await User.create({ name: "Buyer", email: DEMO_BUYER_EMAIL, role: "buyer", coins });
  const worker = await User.create({ name: "Worker", email: DEMO_WORKER_EMAIL, role: "worker", coins: 0 });
  return { buyer, worker };
}
const submit = (taskId: unknown, w: { _id: unknown; email: string }) => submitWork({ taskId: String(taskId), worker: { id: String(w._id), name: "Worker", email: w.email }, data: { details: "Done as asked." } });
const costOf = (tasks: Array<{ requiredWorkers: number; payableAmount: number }>) => tasks.reduce((sum, t) => sum + t.requiredWorkers * t.payableAmount, 0);

describe("DEMO_KEEP_TASKS", () => {
  it("is off unless it is a whole number above 0, and has an upper limit", () => {
    for (const off of [undefined, "", " ", "0", "-3", "2.5", "six", "1e999"]) expect(demoKeepTasks({ DEMO_KEEP_TASKS: off }), String(off)).toBe(0);
    expect(demoKeepTasks({ DEMO_KEEP_TASKS: " 6 " })).toBe(6);
    expect(demoKeepTasks({ DEMO_KEEP_TASKS: "500" })).toBe(MAX_KEEP);
  });

  it("posts nothing while it is off", async () => {
    await demoAccounts();
    delete process.env.DEMO_KEEP_TASKS;
    expect(await keepDemoTasks()).toEqual({ status: "off" });
    expect(await Task.countDocuments()).toBe(0);
    expect(await JobState.countDocuments()).toBe(0);
  });
});

describe("keeping the demo worker supplied", () => {
  it("posts what is missing as the demo buyer, paid through the ledger, with deadlines about two weeks ahead", async () => {
    const { buyer } = await demoAccounts(1000);
    expect(await keepDemoTasks()).toEqual({ status: "posted", available: 6, posted: 6 });

    const tasks = await Task.find({}).lean();
    expect(tasks).toHaveLength(6);
    expect(new Set(tasks.map((t) => t.title)).size).toBe(6);
    expect(new Set(tasks.map((t) => t.category)).size).toBeGreaterThan(2);
    for (const t of tasks) {
      expect(t).toMatchObject({ status: "open", buyerId: buyer._id, buyerName: "Buyer", buyerEmail: DEMO_BUYER_EMAIL, filledWorkers: 0, minLevel: 0 });
      const days = (t.completionDate.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(11);
      expect(days).toBeLessThan(16);
      expect((await LedgerAccount.findById(`escrow:task:${t._id}`))?.balance).toBe(t.requiredWorkers * t.payableAmount);
    }
    expect(await coinsOf(buyer._id)).toBe(1000 - costOf(tasks));
    expect(await LedgerTransaction.countDocuments({ type: "task_fund" })).toBe(6);
    expect((await reconcile()).ok).toBe(true);
  });

  it("does nothing when there are enough, and replaces the ones the demo worker has submitted to", async () => {
    const { buyer, worker } = await demoAccounts();
    await keepDemoTasks();
    expect(await keepDemoTasks()).toEqual({ status: "enough", available: 6, posted: 0 });
    const [a, b] = await Task.find({}).lean();
    for (const t of [a, b]) expect((await submit(t._id, worker)).ok).toBe(true);
    expect(await keepDemoTasks()).toEqual({ status: "posted", available: 6, posted: 2 });
    // The replacements have other texts.
    expect(new Set(await Task.find({}).distinct("title")).size).toBe(8);
    expect(await coinsOf(buyer._id)).toBe(1000 - costOf(await Task.find({}).lean()));
    expect((await reconcile()).ok).toBe(true);
  });

  it("does not count tasks the demo worker cannot take: full, about to end, for a higher level, for phones only, or somebody else's", async () => {
    const { buyer } = await demoAccounts();
    const other = await createUser(500);
    const mine = async (over: Record<string, unknown>) => {
      const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "Buyer", buyerEmail: DEMO_BUYER_EMAIL, data: taskInput({ requiredWorkers: 1, payableAmount: 5 }) });
      if (!res.ok) throw new Error("setup failed");
      await Task.updateOne({ _id: res.task._id }, { $set: over });
    };
    await mine({ filledWorkers: 1 });
    await mine({ completionDate: new Date(Date.now() + 1.5 * DAY) });
    await mine({ minLevel: 1 });
    await mine({ devices: ["mobile"] });
    await mine({ status: "blocked" });
    await createFundedTask({ buyerId: String(other._id), buyerName: "Other", buyerEmail: other.email, data: taskInput() });
    process.env.DEMO_KEEP_TASKS = "2";
    expect(await keepDemoTasks()).toMatchObject({ posted: 2 });
    // One posted by a visitor who plays the demo buyer does count.
    await mine({});
    process.env.DEMO_KEEP_TASKS = "3";
    expect(await keepDemoTasks()).toEqual({ status: "enough", available: 3, posted: 0 });
  });

  it("two runs at the same moment post the missing tasks once", async () => {
    await demoAccounts();
    const results = await Promise.all([keepDemoTasks(), keepDemoTasks(), keepDemoTasks()]);
    expect(results.map((r) => r.status).sort()).toEqual(["busy", "busy", "posted"]);
    expect(await Task.countDocuments()).toBe(6);
    expect((await JobState.findById("demo-tasks").lean())?.leaseOwner).toBeUndefined();
  });

  it("goes through the whole list before a text comes back", async () => {
    await demoAccounts(100_000);
    process.env.DEMO_KEEP_TASKS = "4";
    const rounds: string[][] = [];
    for (let day = 0; day < DEMO_TASKS.length / 4 + 1; day++) {
      const before = await Task.find({}).distinct("_id");
      expect(await keepDemoTasks()).toMatchObject({ posted: 4 });
      rounds.push(await Task.find({ _id: { $nin: before } }).distinct("title"));
      // The next day: every slot is taken, and every task is a day older.
      await Task.collection.updateMany({}, [{ $set: { filledWorkers: "$requiredWorkers", createdAt: { $subtract: ["$createdAt", DAY] } } }]);
    }
    expect(new Set(rounds.slice(0, -1).flat()).size).toBe(DEMO_TASKS.length);
    expect(rounds.at(-1)!.sort()).toEqual(rounds[0].sort());
  });
});

describe("limits", () => {
  it("posts at most so many tasks a day, however fast the demo worker is, and goes on the next day", async () => {
    const { worker } = await demoAccounts(100_000);
    let posted = 0;
    for (let round = 0; round < 6; round++) {
      const res = await keepDemoTasks();
      if (!("posted" in res)) throw new Error(res.status);
      posted += res.posted;
      const open = await Task.find({ status: "open" }).select("_id").lean();
      // Straight into the database: the demo worker's own daily earning limit would stop it sooner.
      for (const t of open) await Submission.updateOne({ taskId: t._id, workerId: worker._id }, { $setOnInsert: { taskTitle: "t", taskBuyerId: worker._id, taskBuyerName: "b", workerName: "w", workerEmail: "w", payableAmount: 1, details: "d", status: "approved" } }, { upsert: true });
    }
    expect(posted).toBe(POSTS_PER_DAY);
    expect(await keepDemoTasks()).toEqual({ status: "daily_limit", available: 0, posted: 0 });
    expect(await keepDemoTasks({ now: new Date(Date.now() + DAY) })).toMatchObject({ status: "posted", posted: 6 });
  });

  it("stops before the demo buyer's coins run out, and the books balance", async () => {
    const { buyer } = await demoAccounts(COINS_TO_LEAVE + 60);
    const res = await keepDemoTasks();
    expect(res).toMatchObject({ status: "low_coins" });
    const left = await coinsOf(buyer._id);
    expect(left).toBeGreaterThanOrEqual(COINS_TO_LEAVE);
    expect(left).toBe(COINS_TO_LEAVE + 60 - costOf(await Task.find({}).lean()));
    expect((await reconcile()).ok).toBe(true);
    expect(await keepDemoTasks()).toMatchObject({ status: "low_coins", posted: 0 });
    await User.updateOne({ _id: buyer._id }, { $set: { coins: 0 } });
    expect(await keepDemoTasks()).toMatchObject({ status: "low_coins", posted: 0 });
  });

  it("stops between two tasks when the run is out of time", async () => {
    await demoAccounts();
    let asked = 0;
    expect(await keepDemoTasks({ outOfTime: () => ++asked > 2 })).toEqual({ status: "out_of_time", available: 2, posted: 2 });
    expect(await keepDemoTasks()).toEqual({ status: "posted", available: 6, posted: 4 });
  });
});

describe("no other account is touched", () => {
  it("others keep their coins, tasks and submissions exactly as they were", async () => {
    await demoAccounts();
    // Accounts that look alike, and one whose task is waiting for its own deadline.
    const others = await User.create([
      { name: "Buyer", email: "buyer@taskhub.com.example.test", role: "buyer", coins: 700 },
      { name: "Buyer", email: "a.buyer@taskhub.com", role: "buyer", coins: 700 },
      { name: "Worker", email: "worker2@taskhub.com", role: "worker", coins: 30 },
    ]);
    const theirs = await createFundedTask({ buyerId: String(others[0]._id), buyerName: "Buyer", buyerEmail: others[0].email, data: taskInput() });
    if (!theirs.ok) throw new Error("setup failed");
    expect((await submit(theirs.task._id, others[2])).ok).toBe(true);
    const snapshot = async () => ({
      users: await User.find({ _id: { $in: others.map((u) => u._id) } }).sort({ _id: 1 }).lean(),
      tasks: await Task.find({ buyerId: others[0]._id }).lean(),
      submissions: await Submission.find({}).lean(),
      escrow: await LedgerAccount.findById(`escrow:task:${theirs.task._id}`).lean(),
      journal: await LedgerTransaction.countDocuments({ "entries.accountId": { $in: others.map((u) => `user:${u._id}`) } }),
    });
    const before = await snapshot();
    expect(await keepDemoTasks()).toMatchObject({ posted: 6 });
    expect(await snapshot()).toEqual(before);
  });

  it("does nothing when a demo account is missing, suspended or has another role", async () => {
    expect(await keepDemoTasks()).toEqual({ status: "no_demo_accounts" });
    const { buyer, worker } = await demoAccounts();
    for (const [who, change] of [[buyer, { status: "suspended" }], [buyer, { role: "admin" }], [worker, { status: "suspended" }], [worker, { role: "buyer" }]] as const) {
      const before = await User.findById(who._id).select("status role").lean();
      await User.updateOne({ _id: who._id }, { $set: change });
      expect(await keepDemoTasks(), JSON.stringify(change)).toEqual({ status: "no_demo_accounts" });
      await User.updateOne({ _id: who._id }, { $set: { status: before!.status, role: before!.role } });
    }
    expect(await Task.countDocuments()).toBe(0);
    expect(await keepDemoTasks()).toMatchObject({ posted: 6 });
  });

  it("uses the accounts behind the buttons on the login page", () => {
    const page = readFileSync(path.join(process.cwd(), "src/app/(auth)/login/page.tsx"), "utf8");
    expect(page).toContain(`{ role: "buyer", email: "${DEMO_BUYER_EMAIL}"`);
    expect(page).toContain(`{ role: "worker", email: "${DEMO_WORKER_EMAIL}"`);
  });
});

describe("in a background run", () => {
  it("a site whose tasks all expired: they are closed and refunded, and the refunds pay for new ones", async () => {
    process.env.INLINE_JOBS = "1";
    const { buyer, worker } = await demoAccounts(50); // too little on its own
    for (let i = 0; i < 9; i++) {
      const t = await createPreLedgerTask(buyer._id, { requiredWorkers: 5, payableAmount: 10 });
      await Task.updateOne({ _id: t._id }, { $set: { completionDate: new Date("2026-03-31") } });
    }
    const report = await runDueJobs({ trigger: "request" });
    if (report.status !== "ran") throw new Error(report.status);
    expect(report.steps.filter((s) => !s.ok)).toEqual([]);
    expect(await Task.countDocuments({ status: "closed" })).toBe(9);
    const open = await Task.find({ status: "open" }).lean();
    expect(open).toHaveLength(6);
    expect(await coinsOf(buyer._id)).toBe(50 + 9 * 50 - costOf(open));
    expect((await reconcile()).ok).toBe(true);
    // And the demo worker can do one.
    expect((await submit(open[0]._id, worker)).ok).toBe(true);
    expect((await reconcile()).ok).toBe(true);
  });
});

describe("the list of tasks", () => {
  it.each(DEMO_TASKS.map((t) => [t.title, t] as const))("%s: passes the form's rules and costs little", (_title, t) => {
    const parsed = taskSchema.safeParse({ ...t, payableAmount: t.reward, requiredWorkers: t.workers, completionDate: "2030-01-01" });
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(TASK_CATEGORIES).toContain(t.category);
    expect(t.title.length).toBeLessThanOrEqual(80);
    expect(t.reward).toBeGreaterThanOrEqual(5);
    expect(t.reward).toBeLessThanOrEqual(15);
    expect(t.workers).toBeGreaterThanOrEqual(2);
    expect(t.workers).toBeLessThanOrEqual(3);
    // The submission form needs a written answer and at least one link.
    expect(t.submissionInfo).toMatch(/link|address/);
  });

  it("is long enough to rotate, has no text twice, and covers every category", () => {
    expect(new Set(DEMO_TASKS.map((t) => t.title)).size).toBe(DEMO_TASKS.length);
    expect(Number.isInteger(MAX_KEEP)).toBe(true);
    expect(POSTS_PER_DAY).toBeGreaterThanOrEqual(MAX_KEEP);
    expect(new Set(DEMO_TASKS.map((t) => t.category))).toEqual(new Set(TASK_CATEGORIES));
  });
});
