// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import Payment from "@/models/Payment";
import PayoutAccount from "@/models/PayoutAccount";
import Referral from "@/models/Referral";
import Submission from "@/models/Submission";
import User from "@/models/User";
import { approveSubmission } from "@/lib/ledger/flows/submissions";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { createPayment, createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { attachReferral, blockReason, ensureReferralCode, HOLD_MS, MONTHLY_CAP, processReferrals, REFERRAL_REWARD_COINS, summaryOf, WORKER_QUALIFY_APPROVALS } from "./referrals";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { GET as referralsGet } from "@/app/api/v1/user/referrals/route";
import { GET as adminReferralsGet } from "@/app/api/v1/admin/referrals/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_referrals_test");
  await Referral.init();
  await User.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([Referral.deleteMany({}), FraudFlag.deleteMany({}), DeviceSighting.deleteMany({}), PayoutAccount.deleteMany({}), Payment.deleteMany({})]);
  resetMemoryLimits();
});

const DAY = 86_400_000;
const NOW = new Date("2026-12-10T10:00:00Z");

async function person(role: "worker" | "buyer", name = "P") {
  const u = await createUser(0);
  await User.updateOne({ _id: u._id }, { $set: { role, name } });
  return u;
}
async function task(buyerCoins = 1_000_000) {
  const buyer = await createUser(buyerCoins);
  const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: taskInput({ requiredWorkers: 200, payableAmount: 1 }) });
  if (!res.ok) throw new Error("setup failed");
  return { buyer, task: res.task };
}
/** Real approvals through the ledger flow (each pays the worker 1 coin from escrow), so reconciliation means something. */
async function approvals(workerId: mongoose.Types.ObjectId, n: number, t?: Awaited<ReturnType<typeof task>>) {
  const { task: tk, buyer } = t ?? (await task());
  for (let i = 0; i < n; i++) {
    const s = await createPendingSubmission(tk, workerId);
    const res = await approveSubmission({ submissionId: String(s._id), buyerId: String(buyer._id) });
    if (!res.ok) throw new Error(`approval failed: ${res.reason}`);
  }
}
/** A referrer, a referred worker invited by them, and a pending referral. */
async function pair(role: "worker" | "buyer" = "worker") {
  const referrer = await person("worker", "Referrer");
  const code = (await ensureReferralCode(String(referrer._id)))!;
  const referred = await person(role, "Referred");
  expect(await attachReferral(String(referred._id), role, code)).toBe(true);
  return { referrer, referred, code, referral: (await Referral.findOne({ referredId: referred._id }))! };
}
const coins = async (id: mongoose.Types.ObjectId) => (await User.findById(id).lean())!.coins;
const promotions = async () => (await LedgerAccount.findById("system:promotions").lean())?.balance ?? 0;
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe("codes and attaching a referral", () => {
  it("gives each user a stable, unique code, even when asked twice at once", async () => {
    const [a, b] = [await person("worker"), await person("worker")];
    const codes = await Promise.all([ensureReferralCode(String(a._id)), ensureReferralCode(String(a._id)), ensureReferralCode(String(a._id))]);
    expect(new Set(codes).size).toBe(1);
    expect(codes[0]).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await ensureReferralCode(String(b._id))).not.toBe(codes[0]);
    expect(await ensureReferralCode(String(new mongoose.Types.ObjectId()))).toBeNull();
  });

  it("attaches once, case-insensitively, and ignores unknown codes, a suspended referrer and a second attempt", async () => {
    const referrer = await person("worker");
    const code = (await ensureReferralCode(String(referrer._id)))!;
    const [a, b, c] = [await person("worker"), await person("worker"), await person("worker")];
    expect(await attachReferral(String(a._id), "worker", code.toLowerCase())).toBe(true);
    expect((await User.findById(a._id).lean())?.referredBy).toEqual(referrer._id);
    expect(await attachReferral(String(a._id), "worker", code)).toBe(false); // already referred
    const other = await person("worker");
    const otherCode = (await ensureReferralCode(String(other._id)))!;
    expect(await attachReferral(String(a._id), "worker", otherCode)).toBe(false); // cannot be changed
    expect((await User.findById(a._id).lean())?.referredBy).toEqual(referrer._id);
    expect(await attachReferral(String(b._id), "worker", "NOSUCHCODE")).toBe(false);
    expect(await attachReferral(String(b._id), "worker", undefined)).toBe(false);
    expect(await attachReferral(String(referrer._id), "worker", code)).toBe(false); // nobody refers themselves
    await User.updateOne({ _id: referrer._id }, { $set: { status: "suspended" } });
    expect(await attachReferral(String(c._id), "worker", code)).toBe(false);
    expect(await Referral.countDocuments()).toBe(1);
  });

  it("sign-up carries the code through, and a bad code never blocks sign-up", async () => {
    const referrer = await person("worker");
    const code = (await ensureReferralCode(String(referrer._id)))!;
    const post = (body: object, device: string) =>
      registerPost(new NextRequest("https://app.test/api/v1/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-device-id": device, "x-real-ip": "198.51.100.1" }, body: JSON.stringify(body) }));
    const form = (email: string, extra: object = {}) => ({ name: "New Person", email, password: "secret-pass-1", confirmPassword: "secret-pass-1", role: "worker", ...extra });
    expect((await post(form("with-code@example.test", { ref: code }), "device-aaaa-1111")).status).toBe(201);
    expect((await post(form("bad-code@example.test", { ref: "NOPE1234" }), "device-bbbb-2222")).status).toBe(201);
    expect((await post(form("no-code@example.test"), "device-cccc-3333")).status).toBe(201);
    const referrals = await Referral.find({}).lean();
    expect(referrals).toHaveLength(1);
    expect(String(referrals[0].referrerId)).toBe(String(referrer._id));
    expect(referrals[0].status).toBe("pending");
  });
});

describe("qualifying and the 7-day hold", () => {
  it("a referred worker qualifies at 5 approved submissions, not 4, and a buyer on a first paid top-up", async () => {
    const { referred, referral } = await pair("worker");
    await approvals(referred._id, WORKER_QUALIFY_APPROVALS - 1);
    expect(await processReferrals(NOW)).toEqual({ qualified: 0, paid: 0, blocked: 0 });
    await approvals(referred._id, 1);
    expect(await processReferrals(NOW)).toEqual({ qualified: 1, paid: 0, blocked: 0 });
    const r = await Referral.findById(referral._id).lean();
    expect(r).toMatchObject({ status: "qualified" });
    expect(r?.payableAt?.getTime()).toBe(NOW.getTime() + HOLD_MS);

    const b = await pair("buyer");
    expect(await processReferrals(NOW)).toMatchObject({ qualified: 0 });
    const pay = await createPayment(b.referred._id);
    await Payment.updateOne({ _id: pay._id }, { $set: { status: "failed" } });
    expect(await processReferrals(NOW)).toMatchObject({ qualified: 0 }); // a failed payment is not a top-up
    await Payment.updateOne({ _id: pay._id }, { $set: { status: "success" } });
    expect(await processReferrals(NOW)).toMatchObject({ qualified: 1 });
  });

  it("approvals from a buyer linked to the referred worker do not count", async () => {
    const { referred } = await pair("worker");
    const t = await task();
    await approvals(referred._id, 6, t);
    await FraudFlag.create({ userId: t.buyer._id, type: "self_dealing", accountLevel: true, severity: "high", status: "open", evidence: { otherUserId: referred._id, accounts: 2 } });
    const res = await processReferrals(NOW);
    // An open flag on a linked account also blocks outright; either way nothing qualifies or pays.
    expect(res.qualified).toBe(0);
    expect(res.paid).toBe(0);
  });

  it("pays nothing during the hold and pays on the seventh day: both sides get the coins, the books balance", async () => {
    const { referrer, referred, referral } = await pair("worker");
    await approvals(referred._id, 5);
    await processReferrals(NOW);
    expect(await processReferrals(later(HOLD_MS - 1000))).toEqual({ qualified: 0, paid: 0, blocked: 0 });
    // Nothing moved: the referrer has nothing, the referred only what they earned from the 5 approvals.
    expect([await coins(referrer._id), await coins(referred._id), await promotions()]).toEqual([0, 5, 0]);

    expect(await processReferrals(later(HOLD_MS))).toEqual({ qualified: 0, paid: 1, blocked: 0 });
    expect(await coins(referrer._id)).toBe(REFERRAL_REWARD_COINS);
    expect(await coins(referred._id)).toBe(5 + REFERRAL_REWARD_COINS); // 5 earned + the reward
    expect(await promotions()).toBe(-2 * REFERRAL_REWARD_COINS);
    const r = await Referral.findById(referral._id).lean();
    expect(r).toMatchObject({ status: "paid", rewardCoins: REFERRAL_REWARD_COINS });
    const tx = await LedgerTransaction.findOne({ idempotencyKey: `referral:${referral._id}` }).lean();
    expect(tx?.type).toBe("referral_reward");
    expect(tx?.entries.reduce((s, e) => s + e.amount, 0)).toBe(0);
    const report = await reconcile();
    expect(report.ok, JSON.stringify(report)).toBe(true);
  });

  it("pays exactly once even when two passes run at the same moment, or the pass is repeated", async () => {
    const { referrer, referred } = await pair("worker");
    await approvals(referred._id, 5);
    await processReferrals(NOW);
    const results = await Promise.all([processReferrals(later(HOLD_MS)), processReferrals(later(HOLD_MS)), processReferrals(later(HOLD_MS))]);
    expect(results.reduce((s, r) => s + r.paid, 0)).toBe(1);
    await processReferrals(later(HOLD_MS + DAY));
    expect(await coins(referrer._id)).toBe(REFERRAL_REWARD_COINS);
    expect(await coins(referred._id)).toBe(5 + REFERRAL_REWARD_COINS);
    expect(await LedgerTransaction.countDocuments({ type: "referral_reward" })).toBe(1);
    expect((await reconcile()).ok).toBe(true);
  });
});

describe("blocking abuse", () => {
  it("a shared device blocks it for good", async () => {
    const { referrer, referred, referral } = await pair("worker");
    await approvals(referred._id, 5);
    await DeviceSighting.create({ userId: referrer._id, deviceId: "same-device-1", ipHash: "h", context: "login", firstSeen: NOW, lastSeen: NOW });
    await DeviceSighting.create({ userId: referred._id, deviceId: "same-device-1", ipHash: "h2", context: "register", firstSeen: NOW, lastSeen: NOW });
    expect(await blockReason(referral)).toBe("shared_device");
    expect(await processReferrals(NOW)).toEqual({ qualified: 0, paid: 0, blocked: 1 });
    expect(await Referral.findById(referral._id).lean()).toMatchObject({ status: "blocked", blockReason: "shared_device" });
    expect(await processReferrals(later(HOLD_MS * 2))).toEqual({ qualified: 0, paid: 0, blocked: 0 });
    expect([await coins(referrer._id), await coins(referred._id), await promotions()]).toEqual([0, 5, 0]); // only the 5 coins they earned
  });

  it("a shared payout number, a flagged account and a suspended account block it", async () => {
    for (const make of [
      async (a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId) => {
        for (const id of [a, b]) await PayoutAccount.create({ userId: String(id), paymentSystem: "bkash", accountNumber: "01712345678", firstSeenAt: NOW });
        return "shared_payout";
      },
      async (_a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId) => {
        await FraudFlag.create({ userId: b, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", status: "open", evidence: { otherSubmissionId: new mongoose.Types.ObjectId() } });
        return "fraud_flag";
      },
      async (a: mongoose.Types.ObjectId) => {
        await User.updateOne({ _id: a }, { $set: { status: "suspended" } });
        return "account_suspended";
      },
    ]) {
      await Referral.deleteMany({});
      await FraudFlag.deleteMany({});
      await PayoutAccount.deleteMany({});
      const { referrer, referred, referral } = await pair("worker");
      const expected = await make(referrer._id, referred._id);
      expect(await blockReason(referral)).toBe(expected);
    }
  });

  it("an account flagged or banned during the hold is blocked when the hold ends, and no coin moves", async () => {
    const { referrer, referred, referral } = await pair("worker");
    await approvals(referred._id, 5);
    await processReferrals(NOW); // qualified, on hold
    await User.updateOne({ _id: referred._id }, { $set: { status: "suspended" } }); // banned for fraud during the hold
    expect(await processReferrals(later(HOLD_MS))).toEqual({ qualified: 0, paid: 0, blocked: 1 });
    expect(await Referral.findById(referral._id).lean()).toMatchObject({ status: "blocked", blockReason: "account_suspended" });
    expect([await coins(referrer._id), await coins(referred._id), await promotions()]).toEqual([0, 5, 0]);
  });

  it("caps rewards per referrer per month: the 11th qualified friend is blocked, and nothing over the cap is paid", async () => {
    const referrer = await person("worker");
    const code = (await ensureReferralCode(String(referrer._id)))!;
    const shared = await task();
    for (let i = 0; i < MONTHLY_CAP + 1; i++) {
      const friend = await person("worker", `Friend ${i}`);
      await attachReferral(String(friend._id), "worker", code);
      await approvals(friend._id, 5, shared);
    }
    await processReferrals(NOW);
    const res = await processReferrals(later(HOLD_MS));
    expect(res.paid).toBe(MONTHLY_CAP);
    expect(res.blocked).toBe(1);
    expect(await Referral.countDocuments({ status: "blocked", blockReason: "monthly_cap" })).toBe(1);
    expect(await coins(referrer._id)).toBe(MONTHLY_CAP * REFERRAL_REWARD_COINS);
    expect((await reconcile()).ok).toBe(true);
  });

  it("FARMING: ten accounts from one device referred by one code earn nothing", async () => {
    const referrer = await person("worker", "Farmer");
    const code = (await ensureReferralCode(String(referrer._id)))!;
    await DeviceSighting.create({ userId: referrer._id, deviceId: "farm-device-1", ipHash: "h", context: "login", firstSeen: NOW, lastSeen: NOW });
    const shared = await task();
    const farm: mongoose.Types.ObjectId[] = [];
    for (let i = 0; i < 10; i++) {
      const acct = await person("worker", `Sock ${i}`);
      await attachReferral(String(acct._id), "worker", code);
      await DeviceSighting.create({ userId: acct._id, deviceId: "farm-device-1", ipHash: `h${i}`, context: "register", firstSeen: NOW, lastSeen: NOW });
      await approvals(acct._id, 6, shared); // they even do real work
      farm.push(acct._id);
    }
    const first = await processReferrals(NOW);
    const second = await processReferrals(later(HOLD_MS * 2));
    expect(first).toEqual({ qualified: 0, paid: 0, blocked: 10 });
    expect(second.paid).toBe(0);
    expect(await Referral.countDocuments({ status: "blocked", blockReason: "shared_device" })).toBe(10);
    expect(await coins(referrer._id)).toBe(0);
    for (const id of farm) expect(await coins(id)).toBe(6); // only the 6 coins they earned from tasks, no referral reward
    expect(await promotions()).toBe(0);
    expect(await LedgerTransaction.countDocuments({ type: "referral_reward" })).toBe(0);
    expect((await reconcile()).ok).toBe(true);
  });
});

describe("what users and admins see", () => {
  it("shows a user their code, counts and coins, and never a block reason", async () => {
    const { referrer, referred } = await pair("worker");
    const blocked = await person("worker");
    await attachReferral(String(blocked._id), "worker", (await ensureReferralCode(String(referrer._id)))!);
    await DeviceSighting.create({ userId: referrer._id, deviceId: "shared-device-7", ipHash: "h", context: "login", firstSeen: NOW, lastSeen: NOW });
    await DeviceSighting.create({ userId: blocked._id, deviceId: "shared-device-7", ipHash: "h", context: "login", firstSeen: NOW, lastSeen: NOW });
    await approvals(referred._id, 5);
    await processReferrals(NOW);
    await processReferrals(later(HOLD_MS));
    const summary = await summaryOf(String(referrer._id));
    expect(summary).toMatchObject({ invited: 2, qualified: 1, paid: 1, coinsEarned: REFERRAL_REWARD_COINS });
    expect(JSON.stringify(summary)).not.toMatch(/shared|block|device/i);

    authMock.mockResolvedValue({ user: { id: String(referrer._id), role: "worker" } });
    const res = await referralsGet();
    const body = await res.json();
    expect(body.link).toContain(`/register?ref=${summary!.code}`);
    expect(body.rules).toMatchObject({ rewardCoins: REFERRAL_REWARD_COINS, holdDays: 7 });
    authMock.mockResolvedValue(null);
    expect((await referralsGet()).status).toBe(401);
  });

  it("gives admins the total cost of the programme and why referrals were blocked", async () => {
    const { referred } = await pair("worker");
    await approvals(referred._id, 5);
    await processReferrals(NOW);
    await processReferrals(later(HOLD_MS));
    await Referral.create({ referrerId: new mongoose.Types.ObjectId(), referredId: new mongoose.Types.ObjectId(), referredRole: "worker", status: "blocked", blockReason: "shared_device" });
    authMock.mockResolvedValue({ user: { id: "a", role: "buyer" } });
    expect((await adminReferralsGet()).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: new mongoose.Types.ObjectId().toString(), role: "admin" } });
    const body = await (await adminReferralsGet()).json();
    expect(body).toEqual({ byStatus: { paid: 1, blocked: 1 }, blockedReasons: { shared_device: 1 }, totalCostCoins: 2 * REFERRAL_REWARD_COINS });
  });
});
