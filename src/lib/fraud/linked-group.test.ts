// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import AuditLog from "@/models/AuditLog";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import LedgerAccount from "@/models/LedgerAccount";
import Outbox from "@/models/Outbox";
import Submission from "@/models/Submission";
import User from "@/models/User";
import Withdrawal from "@/models/Withdrawal";
import { coinsOf, createUser, startTestDb } from "@/lib/payments/test-utils";
import { approveWithdrawal, confirmWithdrawal, expireUnconfirmedWithdrawals, markWithdrawalPaid, rejectWithdrawal, requestWithdrawal } from "@/lib/ledger/flows/withdrawals";
import { reconcile } from "@/lib/ledger/reconcile";
import { maskEmail } from "@/lib/privacy";
import { WITHDRAWAL_UNCONFIRMED_EXPIRY_MS } from "@/lib/constants";

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { POST as BAN } from "@/app/api/v1/admin/fraud-flags/[id]/ban-group/route";
import { GET, POST } from "@/app/api/v1/admin/fraud-flags/[id]/group/route";
import { answerGroup, MAX_GROUP_ACCOUNTS } from "./linked-group";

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
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body: unknown) => new NextRequest("http://x/api", { method: "POST", body: JSON.stringify(body) });
const show = (id: string) => GET(new NextRequest("http://x/api"), at(id));
/** Like the page: an answer names the state of the group that was shown. */
const shown = async (id: string): Promise<string> => (await (await show(id)).json()).state;
const ban = async (id: string, state?: string) => BAN(post({ state: state ?? (await shown(id)) }), at(id));
const answer = async (action: "dismiss" | "warn", id: string, state?: string) => POST(post({ action, state: state ?? (await shown(id)) }), at(id));
const payouts = async () => (await LedgerAccount.findById("system:payouts_pending"))?.balance ?? 0;

async function worker(coins = 1000) {
  const u = await createUser(coins);
  await User.updateOne({ _id: u._id }, { role: "worker" });
  return { id: String(u._id), name: "Worker", email: u.email, _id: u._id };
}
async function flagBetween(a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId, status: "open" | "dismissed" | "confirmed" = "open", type: "shared_device" | "self_dealing" = "shared_device") {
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
    expect(await res.json()).toMatchObject({ ok: true, accounts: 3, suspended: 3, frozenWithdrawals: 3, flags: 2, skippedAdmins: 0 });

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
    expect(again).toMatchObject({ ok: true, suspended: 0, frozenWithdrawals: 0, flags: 0 });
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
    for (const [id, status, code] of [[String(proof._id), 400, "FLAG_NOT_A_GROUP"], [String(oid()), 404, "NOT_FOUND"], ["not-an-id", 404, "NOT_FOUND"]] as const) {
      for (const res of [await show(id), await ban(id, "seen"), await answer("warn", id, "seen")]) expect([res.status, (await res.json()).code]).toEqual([status, code]);
    }

    const f = await flagBetween(a._id, b._id);
    session.current = { user: { id: String(b._id), role: "admin" } };
    for (const res of [await ban(String(f._id)), await answer("warn", String(f._id))]) expect([res.status, (await res.json()).code]).toEqual([409, "GROUP_INCLUDES_YOU"]);
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");

    // A chain longer than the limit.
    let prev = a._id;
    for (let i = 0; i < MAX_GROUP_ACCOUNTS; i++) {
      const next = oid();
      await flagBetween(prev, next);
      prev = next;
    }
    const res = await answerGroup({ flagId: String(f._id), action: "ban", state: "seen", actorId: String(oid()), audit });
    expect(res).toEqual({ ok: false, reason: "group_too_large" });
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");
  });

  it("refuses an answer about another group than the one that was shown", async () => {
    const [a, b, c] = [await worker(), await worker(), await worker()];
    const id = String((await flagBetween(a._id, b._id))._id);
    const refused = async (state: string) => {
      const before = await AuditLog.countDocuments();
      for (const res of [await ban(id, state), await answer("warn", id, state), await answer("dismiss", id, state)]) {
        expect([res.status, (await res.json()).code]).toEqual([409, "GROUP_CHANGED"]);
      }
      expect(await AuditLog.countDocuments()).toBe(before);
    };
    const first = await shown(id);
    await flagBetween(b._id, c._id); // somebody signs up while the admin is looking
    await refused(first);
    const second = await shown(id);
    expect((await answer("warn", id)).status).toBe(200); // another admin is faster
    await refused(second);
    for (const res of [await BAN(post({}), at(id)), await POST(post({ action: "warn" }), at(id)), await POST(post({ action: "ban", state: await shown(id) }), at(id))]) expect(res.status).toBe(400);
    expect(await User.countDocuments({ status: "suspended" })).toBe(0);
    // After another look it works.
    expect(await (await ban(id)).json()).toMatchObject({ accounts: 3, suspended: 3 });
  });

  it("is admin only: buyers, signed-out visitors and the read-only demo admin are refused and nothing changes", async () => {
    const [a, b] = [await worker(), await worker()];
    const f = await flagBetween(a._id, b._id);
    for (const s of [null, { user: { id: String(oid()), role: "buyer" } }, { user: { id: String(oid()), role: "demo_admin" } }]) {
      session.current = s;
      for (const res of [await ban(String(f._id), "seen"), await answer("warn", String(f._id), "seen"), await answer("dismiss", String(f._id), "seen")]) {
        expect([401, 403]).toContain(res.status);
      }
    }
    expect((await User.findById(a.id).lean())?.status).not.toBe("suspended");
    expect(await AuditLog.countDocuments()).toBe(0);
    expect((await FraudFlag.findById(f._id).lean())?.status).toBe("open");
  });
});

describe("the accounts behind a flag", () => {
  beforeEach(async () => {
    await Outbox.deleteMany({});
  });

  it("shows them with their coins and open withdrawals, the device they share, and the work between them", async () => {
    const [a, b, outsider] = [await worker(), await worker(), await worker()];
    const buyer = await createUser(50);
    const id = String((await flagBetween(a._id, b._id))._id);
    await flagBetween(b._id, buyer._id, "open", "self_dealing");
    await flagBetween(a._id, outsider._id, "dismissed");
    await withdraw(a, "pending");
    const seen = new Date("2026-12-20T10:00:00Z");
    const sighting = { ipHash: "hash", context: "login", firstSeen: seen, lastSeen: seen };
    await DeviceSighting.create([
      { ...sighting, userId: a._id, deviceId: "shared" },
      { ...sighting, userId: b._id, deviceId: "shared" },
      { ...sighting, userId: a._id, deviceId: "own", lastSeen: new Date("2026-12-21T10:00:00Z") },
      { ...sighting, userId: outsider._id, deviceId: "own" },
    ]);
    const work = { workerId: a._id, taskBuyerId: buyer._id };
    await Submission.collection.insertMany([{ ...work, status: "approved" }, { ...work, status: "rejected" }, { ...work, taskBuyerId: oid(), status: "approved" }]);

    const group = await (await show(id)).json();
    expect(group.accounts.map((x: { _id: string }) => x._id)).toEqual([a.id, b.id, String(buyer._id)]);
    expect(group.accounts[0]).toMatchObject({ email: a.email, role: "worker", status: "active", coins: 800, withdrawals: { count: 1, coins: 200 } });
    expect(group.accounts[2]).toMatchObject({ role: "buyer", coins: 50, withdrawals: { count: 0, coins: 0 } });
    expect(group).toMatchObject({ devices: { shared: 1, lastUsed: seen.toISOString() }, work: { sent: 2, approved: 1 }, flags: { open: 2, confirmed: 0 } });

    // The demo admin may look, without the email addresses. Nobody else may.
    session.current = { user: { id: String(oid()), role: "demo_admin" } };
    expect((await (await show(id)).json()).accounts[0].email).toBe(maskEmail(a.email));
    session.current = { user: { id: a.id, role: "worker" } };
    expect((await show(id)).status).toBe(401);
  });

  it("a warning reaches every account that can sign in, names nobody, and is remembered", async () => {
    const [a, b, c] = [await worker(), await worker(), await worker()];
    await User.updateOne({ _id: c._id }, { status: "suspended" });
    const otherAdmin = await User.create({ name: "Other admin", email: `adm-${oid()}@example.test`, role: "admin" });
    const id = String((await flagBetween(a._id, b._id))._id);
    await flagBetween(b._id, c._id);
    await flagBetween(a._id, otherAdmin._id);
    const proof = await FraudFlag.create({ userId: a._id, submissionId: oid(), type: "duplicate_proof", severity: "high", evidence: { otherUserId: b._id } });

    const state = await shown(id);
    const [first, second] = await Promise.all([answer("warn", id, state), answer("warn", id, state)]); // two admins at the same moment
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect((await answer("warn", id)).status).toBe(404); // no flag is open any more
    expect(await (first.ok ? first : second).json()).toEqual({ ok: true, accounts: 4, flags: 3, warned: 2, skippedAdmins: 1 });

    const notices = (await Outbox.find({ type: "notification" }).lean()).map((n) => n.payload as { toUserId: string; message: string; params?: object });
    expect(notices.map((n) => n.toUserId).sort()).toEqual([a.id, b.id].sort());
    for (const n of notices) expect(n.message + JSON.stringify(n.params ?? {})).not.toMatch(/@|Worker|admin/i);
    expect(await FraudFlag.countDocuments({ accountLevel: true, status: "confirmed" })).toBe(3);
    expect((await FraudFlag.findById(proof._id).lean())?.status).toBe("open"); // about a screenshot, not about the accounts
    expect(await AuditLog.countDocuments({ action: "fraud_group.warn" })).toBe(1);

    // A new account joins them later: the admin sees who was warned before, and can go one step further.
    const late = await worker();
    await flagBetween(a._id, late._id);
    const group = await (await show(id)).json();
    expect(group.accounts.filter((x: { warnedAt?: string }) => x.warnedAt).map((x: { _id: string }) => x._id)).toEqual([a.id, b.id]);
    expect(group.flags).toEqual({ open: 1, confirmed: 3 });
    expect(await User.countDocuments({ status: "suspended" })).toBe(1);
    expect(await (await ban(id)).json()).toMatchObject({ suspended: 3, skippedAdmins: 1 });
  });

  it("dismissing closes every flag between them, also for an admin who is one of them, and takes back a warning", async () => {
    const [a, b, c] = [await worker(), await worker(), await worker()];
    const id = String((await flagBetween(a._id, b._id))._id);
    await flagBetween(b._id, c._id, "confirmed");
    session.current = { user: { id: c.id, role: "admin" } };
    expect(await (await answer("dismiss", id)).json()).toEqual({ ok: true, accounts: 3, flags: 2 });
    expect(await FraudFlag.countDocuments({ status: "dismissed" })).toBe(2);
    expect((await answer("dismiss", id)).status).toBe(404); // nothing is left to dismiss
    expect(await User.countDocuments({ status: "suspended" })).toBe(0);
    expect(await Outbox.countDocuments({})).toBe(0);
    const log = await AuditLog.find({ action: "fraud_flag.dismissed" }).lean();
    expect(log.map((l) => l.before?.status).sort()).toEqual(["confirmed", "open"]);
    expect(await AuditLog.countDocuments({ action: "fraud_group.dismiss" })).toBe(1);
  });
});
