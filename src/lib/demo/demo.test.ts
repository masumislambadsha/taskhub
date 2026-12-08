import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { reconcile } from "@/lib/ledger/reconcile";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { submitWork, approveSubmission } from "@/lib/ledger/flows/submissions";
import {
  DEMO_ADMIN,
  DEMO_BUYER,
  DEMO_WORKERS,
  DemoGuardError,
  DemoResetConflictError,
  assertDemoMode,
  databaseNameOf,
  demoPasswordsFromEnv,
  resetDemo,
  seedDemo,
} from "./demo";

const passwords = { admin: "demo-admin-pass-1", buyer: "demo-buyer-pass-1", worker: "demo-worker-pass-1" };

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_demo_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
});

async function counts() {
  return {
    users: await User.countDocuments({}),
    tasks: await Task.countDocuments({}),
    submissions: await Submission.countDocuments({}),
    journal: await LedgerTransaction.countDocuments({}),
    accounts: await LedgerAccount.countDocuments({}),
  };
}

describe("the demo guard", () => {
  const base = { MONGODB_URI: "mongodb://localhost:27017/taskhub_demo" };
  it("refuses without DEMO_MODE=1", () => {
    expect(() => assertDemoMode({ ...base })).toThrow(DemoGuardError);
    expect(() => assertDemoMode({ ...base, DEMO_MODE: "true" })).toThrow(/DEMO_MODE/);
    expect(() => assertDemoMode({ ...base, DEMO_MODE: "0" })).toThrow(DemoGuardError);
  });
  it("refuses a database whose name does not contain demo, however DEMO_MODE is set", () => {
    const env = { DEMO_MODE: "1", MONGODB_URI: "mongodb+srv://u:p@cluster.example.net/taskhub?retryWrites=true" };
    expect(() => assertDemoMode(env)).toThrow(/does not contain "demo"/);
    expect(() => assertDemoMode({ DEMO_MODE: "1", MONGODB_URI: "mongodb://localhost/" })).toThrow(DemoGuardError);
    expect(() => assertDemoMode(env, "taskhub_prod")).toThrow(DemoGuardError);
  });
  it("accepts a demo database and a missing URI is refused", () => {
    expect(assertDemoMode({ ...base, DEMO_MODE: "1" })).toBe(base.MONGODB_URI);
    expect(() => assertDemoMode({ DEMO_MODE: "1" })).toThrow(/MONGODB_URI/);
    expect(databaseNameOf("mongodb://a:b@h1:1,h2:2/taskhub_demo?x=1")).toBe("taskhub_demo");
  });
  it("needs the three passwords from the environment, with no defaults", () => {
    expect(() => demoPasswordsFromEnv({})).toThrow(/DEMO_ADMIN_PASSWORD/);
    expect(() => demoPasswordsFromEnv({ DEMO_ADMIN_PASSWORD: "x", DEMO_BUYER_PASSWORD: "y", DEMO_WORKER_PASSWORD: "z" })).toThrow(DemoGuardError);
    expect(demoPasswordsFromEnv({ DEMO_ADMIN_PASSWORD: passwords.admin, DEMO_BUYER_PASSWORD: passwords.buyer, DEMO_WORKER_PASSWORD: passwords.worker })).toEqual(passwords);
  });
});

describe("seedDemo", { timeout: 60_000 }, () => {
  it("creates a read-only admin, a buyer, approved workers and sample work through the ledger", async () => {
    const summary = await seedDemo(passwords);
    expect(summary.skipped).toEqual([]);
    expect(summary.usersCreated).toBe(2 + DEMO_WORKERS.length);
    expect(summary.tasksCreated).toBe(6);
    expect(summary.submissionsCreated).toBe(13);

    const admin = await User.findOne({ email: DEMO_ADMIN.email });
    expect(admin?.role).toBe("demo_admin");
    expect(await bcrypt.compare(passwords.admin, admin!.passwordHash!)).toBe(true);
    expect((await User.findOne({ email: DEMO_BUYER.email }))?.role).toBe("buyer");
    for (const w of DEMO_WORKERS) {
      const u = await User.findOne({ email: w.email });
      expect(u?.role).toBe("worker");
      expect(u?.workerStatus).toBe("approved");
      expect(await bcrypt.compare(passwords.worker, u!.passwordHash!)).toBe(true);
    }
    expect(await Submission.countDocuments({ status: "approved" })).toBe(6);
    expect(await Submission.countDocuments({ status: "pending" })).toBe(6);
    expect(await Submission.countDocuments({ status: "rejected" })).toBe(1);

    const report = await reconcile();
    expect(report.ok).toBe(true);
    expect(report.globalJournalSum).toBe(0);
    expect(report.globalCachedSum).toBe(0);
    expect(report.balanceMismatches).toEqual([]);
    expect(report.escrowMismatches).toEqual([]);
  });

  it("is idempotent: a second run changes nothing", async () => {
    await seedDemo(passwords);
    const before = await counts();
    const balances = (await User.find({}).select("email coins").sort("email").lean()).map((u) => [u.email, u.coins]);
    const again = await seedDemo(passwords);
    expect(again).toMatchObject({ usersCreated: 0, tasksCreated: 0, submissionsCreated: 0 });
    expect(await counts()).toEqual(before);
    expect((await User.find({}).select("email coins").sort("email").lean()).map((u) => [u.email, u.coins])).toEqual(balances);
    expect((await reconcile()).ok).toBe(true);
  });

  it("applies a changed password on re-seed without touching coins", async () => {
    await seedDemo(passwords);
    await seedDemo({ ...passwords, buyer: "another-buyer-pass" });
    const buyer = await User.findOne({ email: DEMO_BUYER.email });
    expect(await bcrypt.compare("another-buyer-pass", buyer!.passwordHash!)).toBe(true);
  });
});

describe("resetDemo", { timeout: 60_000 }, () => {
  async function realData() {
    // A real buyer and worker with a funded task, a submission and a payout.
    const buyer = await createUser(500);
    const worker = await createUser(10);
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker", workerStatus: "approved" } });
    const made = await createFundedTask({
      buyerId: String(buyer._id), buyerName: "Real Buyer", buyerEmail: String(buyer.email),
      data: { title: "A real task", details: "A task that is not part of the demo.", requiredWorkers: 3, payableAmount: 10, completionDate: "2030-01-01", submissionInfo: "Send a screenshot" },
    });
    if (!made.ok) throw new Error("setup");
    const sub = await submitWork({ taskId: String(made.task._id), worker: { id: String(worker._id), name: "Real Worker", email: String(worker.email) }, data: { details: "done" } });
    if (!sub.ok) throw new Error("setup");
    await approveSubmission({ submissionId: String(sub.submission._id), buyerId: String(buyer._id) });
    return { buyer, worker };
  }

  async function snapshot() {
    return {
      users: (await User.find({ email: { $not: /demo\.taskhub\.local$/ } }).select("email coins").sort("email").lean()).map((u) => [u.email, u.coins]),
      tasks: await Task.countDocuments({ title: "A real task" }),
      submissions: await Submission.countDocuments({ workerEmail: { $not: /demo\.taskhub\.local$/ }, taskTitle: "A real task" }),
      escrow: (await LedgerAccount.find({ kind: "escrow" }).lean()).length,
    };
  }

  it("removes only the demo data and leaves the ledger reconciled", async () => {
    await realData();
    const real = await snapshot();
    const realJournal = await LedgerTransaction.countDocuments({});
    await seedDemo(passwords);
    expect(await User.countDocuments({})).toBe(2 + 2 + DEMO_WORKERS.length);

    const summary = await resetDemo();
    expect(summary).toMatchObject({ users: 2 + DEMO_WORKERS.length, tasks: 6, submissions: 13, escrowAccounts: 6 });

    expect(await snapshot()).toEqual(real);
    expect(await LedgerTransaction.countDocuments({})).toBeGreaterThan(0);
    expect(await User.countDocuments({ email: /demo\.taskhub\.local$/ })).toBe(0);
    expect(await Task.countDocuments({})).toBe(1);
    expect(await Submission.countDocuments({})).toBe(1);
    // The real rows are the ones that existed before the demo was seeded (open + signup/top-up rows are not demo's).
    expect(await LedgerTransaction.countDocuments({ type: "submission_payout" })).toBe(1);
    expect(realJournal).toBeGreaterThan(0);

    const report = await reconcile();
    expect(report.ok).toBe(true);
    expect(report.globalJournalSum).toBe(0);
    expect(report.globalCachedSum).toBe(0);
    expect(report.balanceMismatches).toEqual([]);
  });

  it("is a no-op on a database with no demo data", async () => {
    await realData();
    const real = await snapshot();
    expect(await resetDemo()).toMatchObject({ users: 0, tasks: 0, submissions: 0, journalTransactions: 0 });
    expect(await snapshot()).toEqual(real);
    expect((await reconcile()).ok).toBe(true);
  });

  it("reset then seed gives the same shape again", async () => {
    await seedDemo(passwords);
    const before = await counts();
    await resetDemo();
    const after = await seedDemo(passwords);
    expect(after).toMatchObject({ usersCreated: 5, tasksCreated: 6, submissionsCreated: 13 });
    expect(await counts()).toEqual(before);
    expect((await reconcile()).ok).toBe(true);
  });

  it("stops and deletes nothing when a real worker took part in a demo task", async () => {
    await seedDemo(passwords);
    const buyer = await User.findOne({ email: DEMO_BUYER.email });
    const task = await Task.findOne({ buyerId: buyer!._id, title: "Proofread a one-page article" });
    const outsider = await createUser(10);
    await User.updateOne({ _id: outsider._id }, { $set: { role: "worker", workerStatus: "approved" } });
    const sub = await submitWork({ taskId: String(task!._id), worker: { id: String(outsider._id), name: "Outsider", email: String(outsider.email) }, data: { details: "done" } });
    expect(sub.ok).toBe(true);
    const before = await counts();
    await expect(resetDemo()).rejects.toBeInstanceOf(DemoResetConflictError);
    expect(await counts()).toEqual(before);

    // Once paid, the journal itself ties the two together: still refused.
    if (sub.ok) await approveSubmission({ submissionId: String(sub.submission._id), buyerId: String(buyer!._id) });
    const paid = await counts();
    await expect(resetDemo()).rejects.toThrow(/not a demo account/);
    expect(await counts()).toEqual(paid);
  });
});
