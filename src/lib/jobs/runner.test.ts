// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import HelpChunk from "@/models/HelpChunk";
import JobState from "@/models/JobState";
import LedgerTransaction from "@/models/LedgerTransaction";
import Notification from "@/models/Notification";
import Outbox from "@/models/Outbox";
import ReconcileRun from "@/models/ReconcileRun";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { coinsOf, createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { BUDGET_MS, HARD_LIMIT_MS, JOB_MAX_DURATION_S, LEASE_MS, RUN_EVERY_MS, runDueJobs } from "./runner";
import { SWEEP_STEPS, WEB_STEPS, type JobStep } from "./steps";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_inline_jobs_test");
  await Promise.all([Notification.init(), Outbox.init()]);
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([JobState.deleteMany({}), Notification.deleteMany({}), Outbox.deleteMany({}), HelpChunk.deleteMany({}), ReconcileRun.deleteMany({})]);
  process.env.INLINE_JOBS = "1";
});
afterEach(() => {
  delete process.env.INLINE_JOBS;
  delete process.env.REDIS_URL;
});

/** A clock the test moves by hand. Starts now, so what it writes to the database compares with real dates. */
function handClock() {
  let t = Date.now();
  return { now: () => t, pass: (ms: number) => (t += ms) };
}
const step = (name: string, run: JobStep["run"]): JobStep => ({ name, run });
const makeDue = () => JobState.updateOne({ _id: "sweep" }, { $set: { nextRunAt: new Date(0) } });
const names = (r: Awaited<ReturnType<typeof runDueJobs>>) => (r.status === "ran" ? r.steps.map((s) => s.name) : r.status);

async function overdueSubmission() {
  const buyer = await createUser(100);
  const worker = await createUser(0);
  const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "Buyer", buyerEmail: buyer.email, data: taskInput({ requiredWorkers: 2, payableAmount: 10 }) });
  if (!res.ok) throw new Error("setup failed");
  const sub = await createPendingSubmission(res.task, worker._id);
  await Submission.updateOne({ _id: sub._id }, { $set: { autoApproveAt: new Date(Date.now() - 1000) } });
  return { buyer, worker, task: res.task, sub };
}

describe("one run at a time", () => {
  it("two runs at the same moment do the work once: one worker payment, one notice each", async () => {
    const { buyer, worker, sub } = await overdueSubmission();
    const reports = await Promise.all([runDueJobs({ trigger: "request" }), runDueJobs({ trigger: "request" })]);
    expect(reports.map((r) => r.status).sort()).toEqual(["not_due", "ran"]);

    expect((await Submission.findById(sub._id))?.decidedBy).toBe("system");
    expect(await coinsOf(worker._id)).toBe(10);
    expect(await LedgerTransaction.countDocuments({ idempotencyKey: `approve:${sub._id}` })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "submission.auto_approve" })).toBe(1);
    expect(await Notification.countDocuments({ toUserId: String(worker._id) })).toBe(1);
    expect(await Notification.countDocuments({ toUserId: String(buyer._id) })).toBe(1);
    expect((await reconcile()).ok).toBe(true);
  });

  it("many instances starting together on an empty database: one runs, the others see it is not due", async () => {
    let runs = 0;
    const steps = [step("count", async () => void runs++)];
    const reports = await Promise.all(Array.from({ length: 12 }, () => runDueJobs({ trigger: "request", steps })));
    expect(reports.filter((r) => r.status === "ran")).toHaveLength(1);
    expect(runs).toBe(1);
  });

  it("starts again after 15 minutes, not before", async () => {
    const clock = handClock();
    const steps = [step("a", async () => undefined)];
    expect((await runDueJobs({ trigger: "request", steps, clock: clock.now })).status).toBe("ran");
    clock.pass(RUN_EVERY_MS - 1000);
    const early = await runDueJobs({ trigger: "cron", steps, clock: clock.now });
    expect(early).toMatchObject({ status: "not_due", nextRunAt: expect.any(Date) });
    clock.pass(1000);
    expect((await runDueJobs({ trigger: "request", steps, clock: clock.now })).status).toBe("ran");
  });

  it("a run that died keeps others out until its lease ends, and then no longer", async () => {
    const clock = handClock();
    // What a killed function leaves behind (the interval is set aside here to see the lease alone).
    await JobState.create({ _id: "sweep", nextRunAt: new Date(0), leaseOwner: "dead", leaseUntil: new Date(clock.now() + LEASE_MS), nextStep: "b" });
    const steps = [step("a", async () => undefined), step("b", async () => undefined)];
    expect((await runDueJobs({ trigger: "request", steps, clock: clock.now })).status).toBe("not_due");
    clock.pass(LEASE_MS);
    expect(names(await runDueJobs({ trigger: "request", steps, clock: clock.now }))).toEqual(["b", "a"]);
  });

  it("a run whose lease was taken over stops before its next step", async () => {
    const ran: string[] = [];
    const steps = [
      step("a", async () => {
        ran.push("a");
        await JobState.updateOne({ _id: "sweep" }, { $set: { leaseOwner: "someone-else" } });
      }),
      step("b", async () => void ran.push("b")),
    ];
    const report = await runDueJobs({ trigger: "request", steps });
    expect(ran).toEqual(["a"]);
    expect(report).toMatchObject({ status: "ran", notReached: ["b"] });
    expect((await JobState.findById("sweep"))?.leaseOwner).toBe("someone-else"); // not touched on the way out
  });
});

describe("a failing step", () => {
  it("does not stop the others, and is reported", async () => {
    const ran: string[] = [];
    const steps = [
      step("a", async () => void ran.push("a")),
      step("broken", async () => {
        throw new Error("no such collection");
      }),
      step("c", async () => void ran.push("c")),
    ];
    const report = await runDueJobs({ trigger: "request", steps });
    expect(ran).toEqual(["a", "c"]);
    expect(report).toMatchObject({ status: "ran", notReached: [], steps: [{ name: "a", ok: true }, { name: "broken", ok: false, error: "no such collection" }, { name: "c", ok: true }] });
    const state = await JobState.findById("sweep").lean();
    expect(state?.lastRun?.steps.find((s) => s.name === "broken")).toMatchObject({ ok: false, error: "no such collection" });
    expect(state?.nextStep).toBeUndefined();
    // The lease is given back at the end of a run.
    expect(state?.leaseOwner).toBeUndefined();
    expect(state!.leaseUntil.getTime()).toBeLessThanOrEqual(state!.lastFinishedAt!.getTime());
  });

  it("the real list: approvals and refunds still happen when the help articles cannot be loaded", async () => {
    const { worker, buyer, task } = await overdueSubmission();
    await Task.updateOne({ _id: task._id }, { $set: { completionDate: new Date(Date.now() - 1000) } });
    const steps = WEB_STEPS.map((s) => (s.name === "help-articles" ? step(s.name, () => Promise.reject(new Error("no help articles"))) : s));
    const report = await runDueJobs({ trigger: "cron", steps });
    if (report.status !== "ran") throw new Error(report.status);
    expect(report.steps.filter((s) => !s.ok).map((s) => s.name)).toEqual(["help-articles"]);
    expect(await coinsOf(worker._id)).toBe(10);
    expect(await coinsOf(buyer._id)).toBe(90); // 100 - 20 in escrow + 10 for the slot nobody took
    expect((await Task.findById(task._id))?.status).toBe("closed");
    expect((await reconcile()).ok).toBe(true);
  });
});

describe("the time limit", () => {
  it("fits the function: budget, then the last item, then room for the request that came first", () => {
    expect(BUDGET_MS).toBeLessThan(HARD_LIMIT_MS);
    expect(HARD_LIMIT_MS).toBeLessThanOrEqual(JOB_MAX_DURATION_S * 1000 - 10_000);
    expect(LEASE_MS).toBeGreaterThan(JOB_MAX_DURATION_S * 1000);
    expect(LEASE_MS).toBeLessThan(RUN_EVERY_MS);
  });

  it("the next run starts with the steps this one did not reach, so none is starved", async () => {
    const clock = handClock();
    const ran: string[] = [];
    const slow = (name: string, ms: number) =>
      step(name, async () => {
        ran.push(name);
        clock.pass(ms);
      });
    // "a" and "b" use up a whole run between them, every time.
    const steps = [slow("a", BUDGET_MS / 2), slow("b", BUDGET_MS / 2), slow("c", 10), slow("d", 10)];

    const first = await runDueJobs({ trigger: "request", steps, clock: clock.now });
    expect(first).toMatchObject({ status: "ran", notReached: ["c", "d"] });
    clock.pass(RUN_EVERY_MS);
    const second = await runDueJobs({ trigger: "request", steps, clock: clock.now });
    expect(names(second)).toEqual(["c", "d", "a", "b"]);
    expect(second).toMatchObject({ notReached: [] });
    clock.pass(RUN_EVERY_MS);
    // After a full round it starts at the top again.
    expect(names(await runDueJobs({ trigger: "request", steps, clock: clock.now }))).toEqual(["a", "b"]);
    expect(ran).toEqual(["a", "b", "c", "d", "a", "b", "a", "b"]);
  });

  it("tells a step in progress to stop, and the step's own backlog waits for the next run", async () => {
    const clock = handClock();
    const items = [1, 2, 3, 4, 5];
    const steps = [
      step("list", async ({ outOfTime }) => {
        while (items.length && !outOfTime?.()) {
          items.shift();
          clock.pass(BUDGET_MS / 2);
        }
      }),
      step("after", async () => undefined),
    ];
    expect(await runDueJobs({ trigger: "request", steps, clock: clock.now })).toMatchObject({ notReached: ["after"] });
    expect(items).toEqual([3, 4, 5]);
  });

  it("the real steps stop between items when the time is up", async () => {
    const a = await overdueSubmission();
    const b = await overdueSubmission();
    let asked = 0;
    const due = WEB_STEPS.find((s) => s.name === "due-submissions")!;
    await due.run({ outOfTime: () => ++asked > 1 });
    const statuses = [(await Submission.findById(a.sub._id))?.status, (await Submission.findById(b.sub._id))?.status];
    expect(statuses.sort()).toEqual(["approved", "pending"]);
    await due.run({});
    expect(await Submission.countDocuments({ status: "approved" })).toBe(2);
  });

  it("does not wait for a step that hangs; its lease runs out by itself and the next run goes past it", async () => {
    const clock = handClock();
    const steps = [
      step("hangs", () => {
        clock.pass(HARD_LIMIT_MS); // so the wait that is left is 0
        return new Promise(() => undefined);
      }),
      step("b", async () => undefined),
    ];
    // The first call moves the clock inside `run`, after the limit was computed from the start of the step.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const running = runDueJobs({ trigger: "request", steps, clock: clock.now });
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(HARD_LIMIT_MS);
        expect((await JobState.findById("sweep").lean())?.lastFinishedAt).toBeDefined();
      });
      expect(await running).toMatchObject({ status: "ran", steps: [{ name: "hangs", ok: false }], notReached: ["b"] });
    } finally {
      vi.useRealTimers();
    }
    const state = await JobState.findById("sweep").lean();
    // The step may still be working, so the lease is not given back.
    expect(state?.leaseUntil.getTime()).toBe(state!.lastStartedAt!.getTime() + LEASE_MS);
    expect(state?.nextStep).toBe("b");
  });

  it("a step that kills the process is behind the next run, not in its way", async () => {
    let seen: string | undefined;
    const steps = [
      step("a", async () => undefined),
      step("killer", async () => {
        seen = (await JobState.findById("sweep").lean())?.nextStep; // what a killed process would leave
      }),
      step("c", async () => undefined),
    ];
    await runDueJobs({ trigger: "request", steps });
    expect(seen).toBe("c");
  });
});

describe("with REDIS_URL set", () => {
  it("does nothing at all: no lease, no work", async () => {
    const { worker, sub } = await overdueSubmission();
    process.env.REDIS_URL = "redis://127.0.0.1:1";
    expect(await runDueJobs({ trigger: "cron" })).toEqual({ status: "disabled" });
    expect(await JobState.countDocuments({})).toBe(0);
    expect((await Submission.findById(sub._id))?.status).toBe("pending");
    expect(await coinsOf(worker._id)).toBe(0);
  });
});

describe("the web app's list of steps", () => {
  it("has every step of the worker's sweep, each once, and what the worker does outside it", () => {
    const web = WEB_STEPS.map((s) => s.name);
    expect(new Set(web).size).toBe(web.length);
    for (const s of SWEEP_STEPS) expect(WEB_STEPS, s.name).toContain(s);
    expect(web.filter((n) => !SWEEP_STEPS.some((s) => s.name === n)).sort()).toEqual(["ai-proof-check", "ai-task-policy", "ai-worker-prereview", "help-articles", "weekly-prizes"]);
  });

  it("runs clean from start to finish on a small site, twice, and the books balance", async () => {
    const { worker } = await overdueSubmission();
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
    const first = await runDueJobs({ trigger: "cron" });
    if (first.status !== "ran") throw new Error(first.status);
    expect(first.steps.filter((s) => !s.ok)).toEqual([]);
    expect(first.notReached).toEqual([]);
    expect(first.steps).toHaveLength(WEB_STEPS.length);
    expect(await ReconcileRun.countDocuments({ ok: true })).toBe(1);
    expect(await HelpChunk.countDocuments({ lang: "bn" })).toBeGreaterThan(0);
    const before = { tx: await LedgerTransaction.countDocuments(), notes: await Notification.countDocuments(), chunks: await HelpChunk.countDocuments() };

    await makeDue();
    const second = await runDueJobs({ trigger: "cron" });
    if (second.status !== "ran") throw new Error(second.status);
    expect(second.steps.filter((s) => !s.ok)).toEqual([]);
    expect({ tx: await LedgerTransaction.countDocuments(), notes: await Notification.countDocuments(), chunks: await HelpChunk.countDocuments() }).toEqual(before);
    expect((await reconcile()).ok).toBe(true);
  });
});
