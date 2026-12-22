// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import AppSetting from "@/models/AppSetting";
import FraudFlag from "@/models/FraudFlag";
import LedgerTransaction from "@/models/LedgerTransaction";
import Outbox from "@/models/Outbox";
import Submission from "@/models/Submission";
import User from "@/models/User";
import WeeklyPrizeRun from "@/models/WeeklyPrizeRun";
import { approveSubmission } from "@/lib/ledger/flows/submissions";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { coinsOf, createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { awardWeeklyPrizes, defaultPrizes, prizeSchema, readPrizeState, savePrizeSettings } from "./prizes";
import { resetLeaderboardCache } from "./leaderboard";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_prizes_test");
  await WeeklyPrizeRun.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([WeeklyPrizeRun.deleteMany({}), AppSetting.deleteMany({}), FraudFlag.deleteMany({}), Outbox.deleteMany({})]);
  resetLeaderboardCache();
});

/** A Wednesday; the week before it (2026-W48, 23 to 29 November in Dhaka) is the one that gets paid on Monday 30 November. */
const WED = new Date("2026-12-02T10:00:00Z");
const LAST_WEEK = new Date("2026-11-25T10:00:00Z");
const MON = new Date("2026-11-30T00:10:00+06:00");
const ADMIN = { actorId: String(new mongoose.Types.ObjectId()), actorRole: "admin" };

async function enable(settings = { enabled: true, prizes: [50, 30, 20], minWeeklyCoins: 10 }) {
  const state = await readPrizeState();
  const res = await savePrizeSettings({ settings, expectedVersion: state.version, reason: "Launch the weekly prizes", audit: ADMIN });
  if (!res.ok) throw new Error("save failed");
}
async function setup() {
  const buyer = await createUser(10_000_000);
  const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: taskInput({ requiredWorkers: 100, payableAmount: 10 }) });
  if (!res.ok) throw new Error("setup failed");
  return Object.assign(res.task, { buyer });
}
async function worker(name: string, over: Record<string, unknown> = {}, level = 1) {
  const w = await createUser(0);
  await User.updateOne(
    { _id: w._id },
    { $set: { role: "worker", name, workerStatus: "approved", trust: { score: 50, level, components: {}, capped: false, computedAt: new Date() }, ...over } },
  );
  return w;
}
async function earn(task: Awaited<ReturnType<typeof setup>>, w: { _id: mongoose.Types.ObjectId }, approvals: number, at = LAST_WEEK) {
  for (let i = 0; i < approvals; i++) {
    // A real approval (escrow pays the worker), then moved into the week under test.
    const s = await createPendingSubmission(task, w._id);
    const res = await approveSubmission({ submissionId: String(s._id), buyerId: String(task.buyer._id) });
    if (!res.ok) throw new Error(`approval failed: ${res.reason}`);
    await Submission.updateOne({ _id: s._id }, { $set: { decidedAt: at } });
  }
}

describe("prize settings", () => {
  it("default to off, validate their shape, and every save is audited with its reason", async () => {
    expect((await readPrizeState())).toMatchObject({ source: "default", settings: { enabled: false } });
    expect(prizeSchema.safeParse({ enabled: true, prizes: [20, 30], minWeeklyCoins: 0 }).success).toBe(false); // a lower place cannot win more
    expect(prizeSchema.safeParse({ enabled: true, prizes: [], minWeeklyCoins: 0 }).success).toBe(false);
    expect(prizeSchema.safeParse({ enabled: true, prizes: Array(11).fill(5), minWeeklyCoins: 0 }).success).toBe(false);
    expect(prizeSchema.safeParse({ enabled: true, prizes: [0], minWeeklyCoins: 0 }).success).toBe(false);
    expect(prizeSchema.safeParse({ enabled: true, prizes: [5], minWeeklyCoins: 0, extra: 1 }).success).toBe(false);
    expect(prizeSchema.safeParse(defaultPrizes()).success).toBe(true);

    await enable();
    const state = await readPrizeState();
    expect(state).toMatchObject({ source: "saved", version: 1, settings: { enabled: true, prizes: [50, 30, 20] } });
    // A stale version is refused and changes nothing.
    expect((await savePrizeSettings({ settings: defaultPrizes(), expectedVersion: 0, reason: "stale save", audit: ADMIN })).ok).toBe(false);
    const audit = await AuditLog.findOne({ action: "settings.weeklyPrizes.update" }).lean();
    expect(audit?.reason).toBe("Launch the weekly prizes");
    // Reset deletes the saved document and is audited too.
    expect((await savePrizeSettings({ settings: null, expectedVersion: 1, reason: "Back to the defaults", audit: ADMIN })).ok).toBe(true);
    expect((await readPrizeState()).settings.enabled).toBe(false);
    expect(await AuditLog.countDocuments({ action: "settings.weeklyPrizes.reset" })).toBe(1);
  });
});

describe("awardWeeklyPrizes", () => {
  it("does nothing while prizes are off", async () => {
    const task = await setup();
    await earn(task, await worker("Ann"), 3);
    expect(await awardWeeklyPrizes(MON)).toEqual({ status: "disabled" });
    expect(await WeeklyPrizeRun.countDocuments({})).toBe(0);
  });

  it("pays the top N of the previous week through the ledger, audits it, notifies in both languages, and the books still balance", async () => {
    await enable();
    const task = await setup();
    const [ann, bob, cy, dee] = [await worker("Ann"), await worker("Bob"), await worker("Cy"), await worker("Dee")];
    await earn(task, ann, 3); // 30
    await earn(task, bob, 5); // 50
    await earn(task, cy, 4); // 40
    await earn(task, dee, 2); // 20: fourth place, no prize
    await earn(task, dee, 9, WED); // this week: must not count
        const res = await awardWeeklyPrizes(MON);
    expect(res).toMatchObject({ status: "paid", weekKey: "2026-W48", totalCoins: 100 });
    if (res.status !== "paid") throw new Error();
    expect(res.awards.map((a) => [a.userId, a.rank, a.coins])).toEqual([[String(bob._id), 1, 50], [String(cy._id), 2, 30], [String(ann._id), 3, 20]]);
    // Coins = what they earned from tasks + the prize.
    expect(await coinsOf(bob._id)).toBe(50 + 50);
    expect(await coinsOf(cy._id)).toBe(40 + 30);
    expect(await coinsOf(ann._id)).toBe(30 + 20);
    expect(await coinsOf(dee._id)).toBe(20 + 90); // no prize

    const txs = await LedgerTransaction.find({ type: "weekly_prize" }).lean();
    expect(txs).toHaveLength(3);
    for (const t of txs) expect(t.entries.reduce((s, e) => s + e.amount, 0)).toBe(0); // double entry: promotions pays, the worker receives
    expect(txs.every((t) => t.entries.some((e) => e.accountId === "system:promotions" && e.amount < 0))).toBe(true);
    expect((await reconcile()).ok).toBe(true);

    expect(await AuditLog.countDocuments({ action: "leaderboard.prizes_paid", targetId: "2026-W48" })).toBe(1);
    const notices = await Outbox.find({ type: "notification", "payload.key": "weeklyPrize" }).lean();
    expect(notices).toHaveLength(3);
    expect(notices.find((n) => n.payload.toUserId === String(bob._id))?.payload).toMatchObject({ params: { rank: 1, coins: 50, week: "2026-W48" } });
  });

  it("is safe to replay: running again, or at the same time, pays nothing twice", async () => {
    await enable();
    const task = await setup();
    const [ann, bob] = [await worker("Ann"), await worker("Bob")];
    await earn(task, ann, 2);
    await earn(task, bob, 3);
    const [a, b] = await Promise.all([awardWeeklyPrizes(MON), awardWeeklyPrizes(MON)]);
    expect([a.status, b.status].sort()).toEqual(["already_settled", "paid"]);
    expect((await awardWeeklyPrizes(new Date(MON.getTime() + 3 * 86_400_000))).status).toBe("already_settled"); // later the same week
    expect(await LedgerTransaction.countDocuments({ type: "weekly_prize" })).toBe(2);
    expect(await coinsOf(bob._id)).toBe(30 + 50);
    expect(await coinsOf(ann._id)).toBe(20 + 30);
    expect(await Outbox.countDocuments({ "payload.key": "weeklyPrize" })).toBe(2);
    // Even with the run record gone, the ledger key stops a second payment of the same week.
    await WeeklyPrizeRun.deleteMany({});
    resetLeaderboardCache();
    await expect(awardWeeklyPrizes(MON)).rejects.toBeTruthy();
    expect(await LedgerTransaction.countDocuments({ type: "weekly_prize" })).toBe(2);
    expect(await coinsOf(bob._id)).toBe(30 + 50);
    expect((await reconcile()).ok).toBe(true);
  });

  it("skips suspended, unverified, unapproved, flagged and new workers and workers under the minimum, and the next worker takes the place", async () => {
    await enable({ enabled: true, prizes: [50, 30], minWeeklyCoins: 20 });
    const task = await setup();
    const suspended = await worker("Suspended", { status: "suspended" });
    const unverified = await worker("Unverified", { emailVerificationRequired: true });
    const pending = await worker("Pending", { workerStatus: "pending" });
    const flagged = await worker("Flagged");
    const newbie = await worker("Newbie", {}, 0);
    const small = await worker("Small");
    const good1 = await worker("Good1");
    const good2 = await worker("Good2");
    await FraudFlag.create({ userId: flagged._id, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", status: "open", evidence: { otherSubmissionId: new mongoose.Types.ObjectId() } });
    for (const w of [suspended, unverified, pending, flagged, newbie]) await earn(task, w, 9);
    await earn(task, small, 1); // 10 < minimum 20
    await earn(task, good1, 3);
    await earn(task, good2, 2);
    const res = await awardWeeklyPrizes(MON);
    if (res.status !== "paid") throw new Error(JSON.stringify(res));
    expect(res.awards.map((a) => [a.userId, a.rank, a.coins])).toEqual([[String(good1._id), 1, 50], [String(good2._id), 2, 30]]);
    for (const w of [suspended, unverified, pending, flagged, newbie]) expect(await coinsOf(w._id)).toBe(90); // earned only
    expect(await coinsOf(small._id)).toBe(10);
    expect(await coinsOf(good1._id)).toBe(30 + 50);
    expect((await reconcile()).ok).toBe(true);
  });

  it("an empty week is settled once with no payments", async () => {
    await enable();
    const res = await awardWeeklyPrizes(MON);
    expect(res).toMatchObject({ status: "paid", totalCoins: 0, awards: [] });
    expect(await LedgerTransaction.countDocuments({ type: "weekly_prize" })).toBe(0);
    expect((await awardWeeklyPrizes(MON)).status).toBe("already_settled");
  });
});
