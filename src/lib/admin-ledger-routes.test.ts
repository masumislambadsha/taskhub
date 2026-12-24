// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import LedgerTransaction from "@/models/LedgerTransaction";
import MfaSession from "@/models/MfaSession";
import Notification from "@/models/Notification";
import Outbox from "@/models/Outbox";
import ReconcileRun from "@/models/ReconcileRun";
import User from "@/models/User";
import { beginEnrollment, confirmEnrollment, STEP_UP_WINDOW_MS } from "@/lib/mfa";
import { coinsOf, startTestDb } from "@/lib/payments/test-utils";
import { currentStep, totpForStep } from "@/lib/totp";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { GET as overviewGet } from "@/app/api/v1/admin/ledger/overview/route";
import { POST as reconcilePost } from "@/app/api/v1/admin/ledger/reconcile/route";
import { GET as transactionsGet } from "@/app/api/v1/admin/ledger/transactions/route";
import { POST as coinsPost } from "@/app/api/v1/admin/users/[id]/coins/route";
import { POST as lookupPost } from "@/app/api/v1/admin/users/lookup/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_admin_ledger_routes_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([ReconcileRun.deleteMany({}), Outbox.deleteMany({}), Notification.deleteMany({}), MfaSession.deleteMany({})]);
});

const SID = "this-login";
const as = (user: { _id: unknown; role: string }) => authMock.mockResolvedValue({ user: { id: String(user._id), role: user.role, sid: SID } });
const make = (role: "worker" | "admin" | "demo_admin") => User.create({ name: `${role} person`, email: `${role}@example.test`, role });
const post = (path: string, body?: unknown) => new NextRequest(`https://app.test${path}`, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
const movements = (query = "") => transactionsGet(new NextRequest(`https://app.test/api/v1/admin/ledger/transactions${query}`), undefined);
const lookup = (body: unknown) => lookupPost(post("/api/v1/admin/users/lookup", body), undefined);
const adjust = (id: unknown, body: Record<string, unknown>) =>
  coinsPost(post(`/api/v1/admin/users/${id}/coins`, { requestId: randomUUID(), ...body }), { params: Promise.resolve({ id: String(id) }) });
const code = async (res: Response) => [res.status, (await res.json()).code];

describe("who may use the ledger page", () => {
  it("nobody but admins, and the demo admin only to look", async () => {
    const [worker, demo] = [await make("worker"), await make("demo_admin")];
    const reads = () => [overviewGet(post("/x"), undefined), movements()];
    const writes = () => [reconcilePost(post("/x"), undefined), lookup({ email: "worker@example.test" }), adjust(worker._id, { delta: 5, reason: "a good reason" })];

    as(worker);
    for (const res of await Promise.all([...reads(), ...writes()])) expect(res.status).toBe(401);
    as(demo);
    for (const res of await Promise.all(reads())) expect(res.status).toBe(200);
    for (const res of await Promise.all(writes())) expect(await code(res)).toEqual([403, "DEMO_READ_ONLY"]);
    expect(await coinsOf(worker._id)).toBe(0);
    expect(await ReconcileRun.countDocuments()).toBe(0);
  });
});

describe("GET /admin/ledger/overview and the check", () => {
  it("shows no check on a new platform, then the result of the one that was asked for", async () => {
    as(await make("admin"));
    const before = await (await overviewGet(post("/x"), undefined)).json();
    expect(before).toMatchObject({ lastCheck: null, balance: { total: 0 } });

    expect(await (await reconcilePost(post("/x"), undefined)).json()).toEqual({ ok: true, mismatches: 0 });
    const after = await (await overviewGet(post("/x"), undefined)).json();
    expect(after.lastCheck).toMatchObject({ ok: true, mismatches: 0, sample: [] });
  });

  it("names the account that does not match, and is quiet again once it is right", async () => {
    const admin = await make("admin");
    const worker = await make("worker");
    as(admin);
    await adjust(worker._id, { delta: 10, reason: "a good reason" });
    await User.updateOne({ _id: worker._id }, { $inc: { coins: 1 } });
    expect(await (await reconcilePost(post("/x"), undefined)).json()).toMatchObject({ ok: false });
    expect((await (await overviewGet(post("/x"), undefined)).json()).lastCheck).toMatchObject({ ok: false, sample: [`user:${worker._id}`] });
    expect(await AuditLog.countDocuments({ action: "ledger.reconcile_mismatch" })).toBe(1);

    await User.updateOne({ _id: worker._id }, { $inc: { coins: -1 } });
    expect(await (await reconcilePost(post("/x"), undefined)).json()).toEqual({ ok: true, mismatches: 0 });
    expect((await (await overviewGet(post("/x"), undefined)).json()).lastCheck.ok).toBe(true);
  });
});

describe("GET /admin/ledger/transactions", () => {
  it("carries the user of the account, with the email and the admin's remark only for a full admin", async () => {
    const [admin, demo, worker] = [await make("admin"), await make("demo_admin"), await make("worker")];
    as(admin);
    await adjust(worker._id, { delta: 10, reason: "Paid twice by mistake" });
    const account = `user:${worker._id}`;
    const full = await (await movements(`?account=${account}`)).json();
    expect(full).toMatchObject({ account: { id: account, name: "worker person" }, user: { email: "worker@example.test", coins: 10, role: "worker" }, nextCursor: null });
    expect(full.items).toHaveLength(1);
    expect(full.items[0]).toMatchObject({ type: "admin_adjustment", note: "Paid twice by mistake", by: { name: "admin person" } });
    expect(JSON.stringify(full)).not.toContain("passwordHash");

    as(demo);
    const masked = await (await movements(`?account=${account}`)).json();
    expect(masked.user.email).toBe("w•••@example.test");
    expect(JSON.stringify(masked)).not.toMatch(/Paid twice|worker@example\.test/);
  });

  it("filters by kind and by days in Dhaka", async () => {
    const [admin, worker] = [await make("admin"), await make("worker")];
    as(admin);
    await adjust(worker._id, { delta: 10, reason: "a good reason" });
    // 23:30 on 9 March in Dhaka, which is still 17:30 in UTC.
    await LedgerTransaction.collection.updateMany({}, { $set: { createdAt: new Date("2026-03-09T17:30:00Z") } });
    const count = async (query: string) => (await (await movements(query)).json()).items.length;
    expect(await count("?from=2026-03-09&to=2026-03-09")).toBe(1);
    expect(await count("?from=2026-03-10")).toBe(0);
    expect(await count("?to=2026-03-08")).toBe(0);
    expect(await count("?type=admin_adjustment,topup")).toBe(1);
    expect(await count("?type=topup")).toBe(0);
  });

  it("refuses what it cannot understand", async () => {
    as(await make("admin"));
    for (const query of ["?account=rahim", "?account=user:123", "?type=gift", "?from=yesterday", "?to=2026-13-45", "?cursor=nonsense"]) {
      expect(await code(await movements(query)), query).toEqual([400, "VALIDATION_FAILED"]);
    }
    const gone = new mongoose.Types.ObjectId();
    expect(await (await movements(`?account=user:${gone}`)).json()).toMatchObject({ items: [], account: { name: null }, user: null });
  });
});

describe("POST /admin/users/lookup", () => {
  it("finds a user by email address, however it is typed", async () => {
    as(await make("admin"));
    const worker = await make("worker");
    const res = await lookup({ email: "  Worker@Example.test " });
    expect(await res.json()).toEqual({ id: String(worker._id), name: "worker person" });
    expect(await code(await lookup({ email: "nobody@example.test" }))).toEqual([404, "NOT_FOUND"]);
    expect(await code(await lookup({ email: "worker" }))).toEqual([400, "VALIDATION_FAILED"]);
    expect(await code(await lookup({}))).toEqual([400, "VALIDATION_FAILED"]);
  });
});

describe("POST /admin/users/[id]/coins", () => {
  it("adds and takes coins, writes down why, and tells the user", async () => {
    const [admin, worker] = [await make("admin"), await make("worker")];
    as(admin);
    expect(await (await adjust(worker._id, { delta: 30, reason: "  Goodwill for the outage " })).json()).toEqual({ ok: true, coins: 30 });
    expect(await (await adjust(worker._id, { delta: -12, reason: "Too much, sorry" })).json()).toEqual({ ok: true, coins: 18 });
    expect(await coinsOf(worker._id)).toBe(18);

    const entries = await AuditLog.find({ action: "coins.adjust" }).sort("createdAt").lean();
    expect(entries.map((e) => [e.actorId, e.targetId, e.before, e.after, e.reason])).toEqual([
      [String(admin._id), String(worker._id), { coins: 0 }, { coins: 30, delta: 30 }, "Goodwill for the outage"],
      [String(admin._id), String(worker._id), { coins: 30 }, { coins: 18, delta: -12 }, "Too much, sorry"],
    ]);
    const notices = await Notification.find({ toUserId: worker._id }).sort("createdAt").lean();
    expect(notices.map((x) => [x.message, x.actionRoute])).toEqual([
      [expect.stringMatching(/added 30 coins.*Goodwill for the outage/), "/worker/earnings"],
      [expect.stringMatching(/took 12 coins.*Too much, sorry/), "/worker/earnings"],
    ]);
  });

  it("counts the same request once, also when it comes twice at the same time", async () => {
    const [admin, worker] = [await make("admin"), await make("worker")];
    as(admin);
    const change = { delta: 25, reason: "a good reason", requestId: randomUUID() };
    const answers = await Promise.all([adjust(worker._id, change), adjust(worker._id, change), adjust(worker._id, change)]);
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await coinsOf(worker._id)).toBe(25);
    expect(await AuditLog.countDocuments({ action: "coins.adjust" })).toBe(1);
    expect(await Notification.countDocuments()).toBe(1);
    // The same number for another change is a mistake, not a repetition.
    expect(await code(await adjust(worker._id, { ...change, delta: 26 }))).toEqual([409, "IDEMPOTENCY_KEY_REUSED"]);
    expect(await coinsOf(worker._id)).toBe(25);
  });

  it("refuses the admin's own balance, unknown users, more coins than there are, and a change without a reason", async () => {
    const [admin, worker] = [await make("admin"), await make("worker")];
    as(admin);
    const reason = "a good reason";
    expect(await code(await adjust(admin._id, { delta: 1000, reason }))).toEqual([400, "CANNOT_ADJUST_SELF"]);
    expect(await code(await adjust(new mongoose.Types.ObjectId(), { delta: 5, reason }))).toEqual([404, "NOT_FOUND"]);
    expect(await code(await adjust("nope", { delta: 5, reason }))).toEqual([404, "NOT_FOUND"]);
    expect(await code(await adjust(worker._id, { delta: -1, reason }))).toEqual([409, "USER_INSUFFICIENT_COINS"]);
    expect(await code(await adjust(worker._id, { delta: 5, reason: "ok" }))).toEqual([400, "REASON_REQUIRED"]);
    expect(await code(await adjust(worker._id, { delta: 5 }))).toEqual([400, "REASON_REQUIRED"]);
    for (const delta of [0, 1.5, 100_001, -100_001, "5", null]) expect(await code(await adjust(worker._id, { delta, reason })), String(delta)).toEqual([400, "VALIDATION_FAILED"]);
    expect(await code(await adjust(worker._id, { delta: 5, reason, requestId: "1" }))).toEqual([400, "VALIDATION_FAILED"]);
    expect(await LedgerTransaction.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("needs a two-factor code from the last 15 minutes", async () => {
    process.env.MFA_ENFORCED = "true";
    process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    try {
      const [admin, worker] = [await make("admin"), await make("worker")];
      const id = String(admin._id);
      const begun = await beginEnrollment(id, "admin@example.test");
      if (!begun.ok) throw new Error("begin");
      const done = await confirmEnrollment(id, SID, totpForStep(begun.manualKey, currentStep()));
      if (!done.ok) throw new Error("confirm");
      as(admin);
      await MfaSession.updateOne({ userId: id, sid: SID }, { $set: { stepUpAt: new Date(Date.now() - STEP_UP_WINDOW_MS - 60_000) } });
      expect(await code(await adjust(worker._id, { delta: 5, reason: "a good reason" }))).toEqual([403, "STEP_UP_REQUIRED"]);
      expect(await coinsOf(worker._id)).toBe(0);
      expect((await movements()).status).toBe(200); // looking needs no fresh code
      await MfaSession.updateOne({ userId: id, sid: SID }, { $set: { stepUpAt: new Date() } });
      expect((await adjust(worker._id, { delta: 5, reason: "a good reason" })).status).toBe(200);
    } finally {
      process.env.MFA_ENFORCED = "false";
    }
  });
});
