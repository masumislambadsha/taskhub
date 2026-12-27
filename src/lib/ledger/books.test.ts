// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import LedgerTransaction from "@/models/LedgerTransaction";
import Task from "@/models/Task";
import User from "@/models/User";
import { createPayment, createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { creditPayment } from "@/lib/payments/credit";
import { escrowAccount, SYSTEM_ACCOUNTS, userAccount } from "./accounts";
import { searchJournal, trialBalance } from "./books";
import { approveSubmission } from "./flows/submissions";
import { createFundedTask } from "./flows/tasks";
import { adjustUserCoins, removeUser } from "./flows/users";
import { InvalidCursorError } from "./history";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_ledger_books_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
});

/** A buyer who bought 500 coins and funded a task of 2 × 25, and a worker who was paid for one of the two. */
async function story() {
  const buyer = await createUser(0);
  const worker = await createUser(0);
  const pay = await createPayment(buyer._id, { coins: 500, price: 20 });
  await creditPayment({ paymentId: String(pay._id), gateway: { name: "sslcommerz", transactionId: "B1", validationId: "BV1" } });
  const t = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: taskInput({ requiredWorkers: 2, payableAmount: 25 }) });
  if (!t.ok) throw new Error("setup failed");
  const sub = await createPendingSubmission(t.task, worker._id);
  await approveSubmission({ submissionId: String(sub._id), buyerId: String(buyer._id) });
  return { buyer, worker, task: t.task, payment: pay };
}

const balances = async () => Object.fromEntries((await trialBalance()).rows.map((r) => [r.account, r.balance]));

describe("trialBalance", () => {
  it("adds up to 0, with every coin in one of its rows", async () => {
    const { worker } = await story();
    await adjustUserCoins({ userId: String(worker._id), delta: 7, adminId: "adm", requestId: "t1", reason: "goodwill" });
    expect(await balances()).toEqual({
      users: 450 + 25 + 7,
      escrow: 25,
      [SYSTEM_ACCOUNTS.PAYOUTS_PENDING]: 0,
      [SYSTEM_ACCOUNTS.ISSUANCE]: -500,
      [SYSTEM_ACCOUNTS.PROMOTIONS]: 0,
      [SYSTEM_ACCOUNTS.ADJUSTMENTS]: -7,
      [SYSTEM_ACCOUNTS.FORFEITED]: 0,
      [SYSTEM_ACCOUNTS.MIGRATION]: 0,
    });
    expect((await trialBalance()).total).toBe(0);
  });

  it("shows a balance that was changed behind the ledger's back", async () => {
    const { worker } = await story();
    await User.updateOne({ _id: worker._id }, { $inc: { coins: 3 } });
    expect((await trialBalance()).total).toBe(3);
  });

  it("counts users from before the ledger on their own, because the ledger does not know their coins yet", async () => {
    await story();
    await createUser(120);
    await createUser(0);
    expect(await trialBalance()).toMatchObject({ total: 0, waiting: { users: 1, coins: 120 } });
  });

  it("is all zeros on a new platform", async () => {
    const empty = await trialBalance();
    expect(empty.rows.every((r) => r.balance === 0)).toBe(true);
    expect(empty).toMatchObject({ total: 0, waiting: { users: 0, coins: 0 } });
  });
});

describe("searchJournal", () => {
  it("lists every movement, newest first, with the names behind the accounts and who caused it", async () => {
    const { buyer, worker, task, payment } = await story();
    const { items, nextCursor } = await searchJournal({});
    expect(nextCursor).toBeNull();
    expect(items.map((i) => i.type)).toEqual(["submission_payout", "task_fund", "topup"]);
    expect(items[0]).toMatchObject({
      taskId: String(task._id),
      by: { id: String(buyer._id), name: buyer.name },
      entries: [
        { accountId: escrowAccount(task._id), name: "A task title", amount: -25 },
        { accountId: userAccount(worker._id), name: worker.name, amount: 25 },
      ],
    });
    expect(items[2]).toMatchObject({ paymentId: String(payment._id), by: null });
    expect(items[2].entries.map((e) => e.name)).toContain(null); // a system account has no name of its own
  });

  it("shows the reason an admin wrote, and not the notes the system keeps for itself", async () => {
    const user = await createUser(0);
    await adjustUserCoins({ userId: String(user._id), delta: 5, adminId: "adm", requestId: "n1", reason: "Paid twice by mistake" });
    await LedgerTransaction.collection.insertOne({ type: "weekly_prize", idempotencyKey: "n2", entries: [], meta: { note: "2026-W01 place 1" }, createdBy: "system", createdAt: new Date() });
    const { items } = await searchJournal({});
    expect(items.map((i) => [i.type, i.note])).toEqual([["weekly_prize", undefined], ["admin_adjustment", "Paid twice by mistake"]]);
  });

  it("finds the movements of one account, of some kinds and of some days", async () => {
    const { buyer, worker, task } = await story();
    const types = async (search: Parameters<typeof searchJournal>[0]) => (await searchJournal(search)).items.map((i) => i.type);
    expect(await types({ accountId: userAccount(worker._id) })).toEqual(["submission_payout"]);
    expect(await types({ accountId: escrowAccount(task._id) })).toEqual(["submission_payout", "task_fund"]);
    expect(await types({ types: ["topup", "task_fund"] })).toEqual(["task_fund", "topup"]);
    expect(await types({ accountId: userAccount(buyer._id), types: ["submission_payout"] })).toEqual([]);

    await LedgerTransaction.collection.updateOne({ type: "topup" }, { $set: { createdAt: new Date("2026-01-05T10:00:00Z") } });
    expect(await types({ to: new Date("2026-01-31T00:00:00Z") })).toEqual(["topup"]);
    expect(await types({ from: new Date("2026-01-31T00:00:00Z") })).toEqual(["submission_payout", "task_fund"]);
    expect(await types({ from: new Date("2026-01-01T00:00:00Z"), to: new Date("2026-01-04T00:00:00Z") })).toEqual([]);
  });

  it("gives every movement exactly once over several pages, also when some share a moment", async () => {
    const user = await createUser(0);
    for (let i = 0; i < 7; i++) await adjustUserCoins({ userId: String(user._id), delta: i + 1, adminId: "adm", requestId: `p${i}`, reason: "a reason" });
    await LedgerTransaction.collection.updateMany({}, { $set: { createdAt: new Date("2026-02-02T02:02:02Z") } });
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page = await searchJournal({ limit: 3, cursor });
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor);
    expect(pages).toBe(3);
    expect(new Set(seen).size).toBe(7);
    await expect(searchJournal({ cursor: "nonsense" })).rejects.toThrow(InvalidCursorError);
  });

  it("has no name for a user and a task that no longer exist", async () => {
    const { worker, task } = await story();
    await removeUser({ userId: String(worker._id), adminId: "adm" });
    await Task.deleteOne({ _id: task._id });
    const { items } = await searchJournal({ types: ["submission_payout"] });
    expect(items[0].entries.map((e) => e.name)).toEqual([null, null]);
  });

  it("uses an index for each way to search", async () => {
    await story();
    const plan = async (filter: Record<string, unknown>) =>
      JSON.stringify((await LedgerTransaction.find(filter).sort({ createdAt: -1, _id: -1 }).limit(26).explain("queryPlanner")) as unknown);
    for (const filter of [{}, { "entries.accountId": "user:1" }, { type: "topup" }]) {
      const text = await plan(filter);
      expect(text, JSON.stringify(filter)).toContain("IXSCAN");
      expect(text, JSON.stringify(filter)).not.toContain('"SORT"');
    }
  });
});
