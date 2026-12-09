// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import AuditLog from "@/models/AuditLog";
import FraudFlag from "@/models/FraudFlag";
import LedgerAccount from "@/models/LedgerAccount";
import User from "@/models/User";
import Withdrawal from "@/models/Withdrawal";
import { coinsOf, createUser, startTestDb } from "@/lib/payments/test-utils";
import { approveWithdrawal, confirmWithdrawal, expireUnconfirmedWithdrawals, markWithdrawalPaid, rejectWithdrawal, requestWithdrawal } from "@/lib/ledger/flows/withdrawals";
import { reconcile } from "@/lib/ledger/reconcile";
import { WITHDRAWAL_UNCONFIRMED_EXPIRY_MS } from "@/lib/constants";

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { POST } from "@/app/api/v1/admin/fraud-flags/[id]/ban-group/route";
import { MAX_GROUP_ACCOUNTS, banGroupAndFreeze } from "./ban-group";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_ban_group_test");
  await FraudFlag.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  session.current = { user: { id: new mongoose.Types.ObjectId().toString(), role: "admin" } };
});

const oid = () => new mongoose.Types.ObjectId();
const audit = { actorId: "6b0000000000000000000a01", actorRole: "admin" };
const ban = (id: string) => POST(new NextRequest("http://x/api", { method: "POST" }), { params: Promise.resolve({ id }) });
const payouts = async () => (await LedgerAccount.findById("system:payouts_pending"))?.balance ?? 0;

async function worker(coins = 1000) {
  const u = await createUser(coins);
  await User.updateOne({ _id: u._id }, { role: "worker" });
  return { id: String(u._id), name: "Worker", email: u.email, _id: u._id };
}
async function flagBetween(a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId, status: "open" | "dismissed" = "open", type: "shared_device" | "self_dealing" = "shared_device") {
  return FraudFlag.create({ userId: a, type, severity: "high", accountLevel: true, status, evidence: { otherUserId: b, accounts: 3 } });
}
async function withdraw(w: { id: string; name: string; email: string }, stage: "awaiting" | "pending" | "approved", coins = 200) {
  const res = await requestWithdrawal({ worker: w, coins, paymentSystem: "bkash", accountNumber: "01700000000" });
  if (!res.ok) throw new Error(res.reason);
  const id = String(res.withdrawal._id);
  if (stage !== "awaiting") await confirmWithdrawal({ withdrawalId: id, workerId: w.id, token: res.confirmToken });
  if (stage === "approved") await approveWithdrawal({ withdrawalId: id, adminId: audit.actorId });
  return id;
}

describe("ban the group and freeze withdrawals", () => {
  it("suspends every linked account, freezes open withdrawals without moving money, and audits each change", async () => {
    const [a, b, c, outsider] = [await worker(), await worker(), await worker(), await worker()];
    const f = await flagBetween(a._id, b._id);
    await flagBetween(b._id, c._id); // c is linked through b
    const wa = await withdraw(a, "awaiting");
    const wb = await withdraw(b, "pending");
    const wc = await withdraw(c, "approved");
    const wo = await withdraw(outsider, "pending");
    const before = { payouts: await payouts(), coins: await Promise.all([a, b, c].map((x) => coinsOf(x.id))) };

    const res = await ban(String(f._id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, accounts: 3, suspended: 3, frozenWithdrawals: 3, confirmedFlags: 2, skippedAdmins: 0 });

    for (const x of [a, b, c]) expect((await User.findById(x.id).lean())?.status).toBe("suspended");
    expect((await User.findById(outsider.id).lean())?.status).not.toBe("suspended");
    for (const id of [wa, wb, wc]) expect((await Withdrawal.findById(id).lean())?.frozenAt).toBeInstanceOf(Date);
    expect((await Withdrawal.findById(wo).lean())?.frozenAt).toBeUndefined();
    expect((await FraudFlag.find({ status: "confirmed" })).length).toBe(2);

    // No money moved, and the books still balance.
    expect(await payouts()).toBe(before.payouts);
    expect(await Promise.all([a, b, c].map((x) => coinsOf(x.id)))).toEqual(before.coins);
    expect((await reconcile()).ok).toBe(true);

    const log = await AuditLog.find({}).lean();
    const count = (action: string) => log.filter((l) => l.action === action).length;
    expect(count("user.suspend")).toBe(3);
    expect(count("withdrawal.freeze")).toBe(3);
    expect(count("fraud_flag.confirmed")).toBe(2);
    expect(count("fraud_group.ban")).toBe(1);
    expect(log.every((l) => l.actorRole === "admin")).toBe(true);
  });

  it("a frozen withdrawal cannot be confirmed, approved, paid or expired, but can still be rejected (coins return)", async () => {
    const [a, b] = [await worker(), await worker()];
    const f = await flagBetween(a._id, b._id);
    const unconfirmed = await withdraw(a, "awaiting");
    const pending = await withdraw(b, "pending");
    const approved = await withdraw(b, "approved", 200);
    await ban(String(f._id));

    const t = await Withdrawal.findById(unconfirmed).lean();
    expect(await confirmWithdrawal({ withdrawalId: unconfirmed, workerId: a.id, token: "x" })).toMatchObject({ ok: false });
    expect(await expireUnconfirmedWithdrawals(new Date(t!.createdAt.getTime() + WITHDRAWAL_UNCONFIRMED_EXPIRY_MS + 1000))).toEqual([]);
    expect((await Withdrawal.findById(unconfirmed).lean())?.status).toBe("awaiting_confirmation");
    expect(await approveWithdrawal({ withdrawalId: pending, adminId: audit.actorId })).toEqual({ ok: false, reason: "frozen" });
    expect(await markWithdrawalPaid({ withdrawalId: approved, adminId: audit.actorId, transactionId: "TX12345" })).toEqual({ ok: false, reason: "frozen" });
    expect((await Withdrawal.findById(approved).lean())?.status).toBe("approved");

    const rejected = await rejectWithdrawal({ withdrawalId: pending, audit, reason: "linked account ban" });
    expect(rejected.ok).toBe(true);
    expect((await reconcile()).ok).toBe(true);
  });

  it("is idempotent", async () => {
    const [a, b] = [await worker(), await worker()];
    const f = await flagBetween(a._id, b._id);
    await withdraw(a, "pending");
    await ban(String(f._id));
    const logs = await AuditLog.countDocuments();
    const again = await (await ban(String(f._id))).json();
    expect(again).toMatchObject({ ok: true, suspended: 0, frozenWithdrawals: 0, confirmedFlags: 0 });
    expect(await AuditLog.countDocuments()).toBe(logs + 1); // only the summary entry
  });

  it("does not follow a dismissed pair into the group, and skips admins", async () => {
    const [a, b, c] = [await worker(), await worker(), await worker()];
    const adminUser = await User.create({ name: "Other admin", email: `adm-${Date.now()}@example.test`, role: "admin" });
    const f = await flagBetween(a._id, b._id);
    await flagBetween(b._id, c._id, "dismissed");
    await flagBetween(a._id, adminUser._id);
    const res = await (await ban(String(f._id))).json();
    expect(res).toMatchObject({ accounts: 3, suspended: 2, skippedAdmins: 1 });
    expect((await User.findById(c.id).lean())?.status).not.toBe("suspended");
    expect((await User.findById(adminUser._id).lean())?.status).not.toBe("suspended");
  });

  it("refuses proof flags, a group containing the acting admin, and a huge group", async () => {
    const [a, b] = [await worker(), await worker()];
    const proof = await FraudFlag.create({ userId: a._id, submissionId: oid(), type: "duplicate_proof", severity: "high", evidence: { otherUserId: b._id } });
    expect((await ban(String(proof._id))).status).toBe(400);
    expect((await ban(String(oid()))).status).toBe(404);
    expect((await ban("not-an-id")).status).toBe(404);

    const f = await flagBetween(a._id, b._id);
    session.current = { user: { id: String(b._id), role: "admin" } };
    expect((await ban(String(f._id))).status).toBe(409);
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");

    // A chain longer than the limit.
    let prev = a._id;
    for (let i = 0; i < MAX_GROUP_ACCOUNTS; i++) {
      const next = oid();
      await flagBetween(prev, next);
      prev = next;
    }
    const res = await banGroupAndFreeze({ flagId: String(f._id), actorId: String(oid()), audit });
    expect(res).toEqual({ ok: false, reason: "group_too_large" });
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");
  });

  it("is admin only: buyers, signed-out visitors and the read-only demo admin are refused and nothing changes", async () => {
    const [a, b] = [await worker(), await worker()];
    const f = await flagBetween(a._id, b._id);
    for (const s of [null, { user: { id: String(oid()), role: "buyer" } }, { user: { id: String(oid()), role: "demo_admin" } }]) {
      session.current = s;
      expect([401, 403]).toContain((await ban(String(f._id))).status);
    }
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");
    expect(await AuditLog.countDocuments()).toBe(0);
    expect((await FraudFlag.findById(f._id).lean())?.status).toBe("open");
  });
});
