// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import AppSetting from "@/models/AppSetting";
import MfaCredential from "@/models/MfaCredential";
import MfaSession from "@/models/MfaSession";
import User from "@/models/User";
import { createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { currentStep, totpForStep } from "@/lib/totp";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { SETTINGS_CACHE_MS, defaultEconomy, economySchema, getEconomySettings, readEconomyState, resetSettingsCache, saveEconomySettings, type EconomySettings } from "@/lib/app-settings";
import { DELETE, GET, PUT } from "@/app/api/v1/admin/settings/route";
import { beginEnrollment, confirmEnrollment, STEP_UP_WINDOW_MS } from "@/lib/mfa";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { submitWork } from "@/lib/ledger/flows/submissions";
import { requestWithdrawal } from "@/lib/ledger/flows/withdrawals";
import { computeTrust } from "@/lib/trust";
import { dailyCapFor } from "@/lib/earning-limits";
import { WITHDRAWAL_DAILY_LIMIT_COINS } from "@/lib/constants";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_app_settings_test");
  await Promise.all([MfaCredential.init(), MfaSession.init()]);
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([AppSetting.deleteMany({}), MfaCredential.deleteMany({}), MfaSession.deleteMany({})]);
  resetSettingsCache();
  vi.clearAllMocks();
});
afterEach(() => {
  delete process.env.EARNING_CAPS;
  process.env.MFA_ENFORCED = "false";
});

const custom = (over: Partial<EconomySettings> = {}): EconomySettings => ({
  dailyEarningCaps: [150, 400, 900, 2500],
  withdrawalDailyLimit: 3000,
  withdrawalWeeklyLimit: 8000,
  withdrawalMultipliers: [1, 2, 3, 5],
  levelMins: [25, 55, 85],
  ...over,
});
const adminId = "6b0000000000000000000a01";
const audit = { actorId: adminId, actorRole: "admin" };

describe("the settings rules", () => {
  it("accept the defaults and a sensible change", () => {
    expect(economySchema.safeParse(defaultEconomy()).success).toBe(true);
    expect(economySchema.safeParse(custom()).success).toBe(true);
  });

  it("refuse values that would break the economy, each with the field it is about", () => {
    const issue = (v: unknown) => {
      const r = economySchema.safeParse(v);
      return r.success ? null : r.error.issues[0].path[0];
    };
    expect(issue(custom({ dailyEarningCaps: [500, 400, 900, 2500] }))).toBe("dailyEarningCaps");
    expect(issue(custom({ dailyEarningCaps: [0, 400, 900, 2500] }))).toBe("dailyEarningCaps");
    expect(issue(custom({ dailyEarningCaps: [100.5, 400, 900, 2500] }))).toBe("dailyEarningCaps");
    expect(issue(custom({ withdrawalWeeklyLimit: 2000 }))).toBe("withdrawalWeeklyLimit");
    expect(issue(custom({ withdrawalMultipliers: [2, 1, 3, 5] }))).toBe("withdrawalMultipliers");
    expect(issue(custom({ withdrawalMultipliers: [1, 2, 3, 50] }))).toBe("withdrawalMultipliers");
    expect(issue(custom({ withdrawalDailyLimit: 150 }))).toBe("withdrawalDailyLimit");
    // Level 0 could never withdraw the 200-coin minimum.
    expect(issue(custom({ withdrawalDailyLimit: 300, withdrawalMultipliers: [0.5, 1, 2, 3] }))).toBe("withdrawalMultipliers");
    expect(issue(custom({ levelMins: [50, 50, 80] }))).toBe("levelMins");
    expect(issue(custom({ levelMins: [30, 60, 101] }))).toBe("levelMins");
    expect(economySchema.safeParse({ ...custom(), extra: 1 }).success).toBe(false);
    expect(economySchema.safeParse({ ...custom(), levelMins: [30, 60] }).success).toBe(false);
  });
});

describe("reading and saving", () => {
  it("falls back to the code defaults, and EARNING_CAPS still sets the default caps", async () => {
    expect((await readEconomyState()).source).toBe("default");
    expect((await getEconomySettings()).dailyEarningCaps).toEqual([100, 300, 800, 2000]);
    expect((await getEconomySettings()).withdrawalDailyLimit).toBe(WITHDRAWAL_DAILY_LIMIT_COINS);
    process.env.EARNING_CAPS = "10, 20, 30, 40";
    expect(defaultEconomy().dailyEarningCaps).toEqual([10, 20, 30, 40]);
  });

  it("saves, audits before and after with the reason, and a saved value beats EARNING_CAPS", async () => {
    process.env.EARNING_CAPS = "10,20,30,40";
    const res = await saveEconomySettings({ settings: custom(), expectedVersion: 0, reason: "Raise caps for launch", audit });
    expect(res.ok).toBe(true);
    const state = await readEconomyState();
    expect(state).toMatchObject({ source: "saved", version: 1, updatedBy: adminId });
    expect(state.settings).toEqual(custom());
    expect((await getEconomySettings()).dailyEarningCaps).toEqual([150, 400, 900, 2500]);
    const entries = await AuditLog.find({}).lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ action: "settings.economy.update", targetType: "setting", targetId: "economy", reason: "Raise caps for launch", actorId: adminId });
    expect(entries[0].before?.dailyEarningCaps).toEqual([10, 20, 30, 40]);
    expect(entries[0].after?.dailyEarningCaps).toEqual([150, 400, 900, 2500]);
  });

  it("refuses a stale version and leaves no audit entry; two saves at once keep only one", async () => {
    expect((await saveEconomySettings({ settings: custom(), expectedVersion: 0, reason: "first change", audit })).ok).toBe(true);
    const stale = await saveEconomySettings({ settings: custom({ withdrawalDailyLimit: 4000 }), expectedVersion: 0, reason: "second change", audit });
    expect(stale).toEqual({ ok: false, reason: "conflict" });
    expect(await AuditLog.countDocuments()).toBe(1);
    const both = await Promise.all([
      saveEconomySettings({ settings: custom({ withdrawalDailyLimit: 4000 }), expectedVersion: 1, reason: "race a", audit }),
      saveEconomySettings({ settings: custom({ withdrawalDailyLimit: 5000 }), expectedVersion: 1, reason: "race b", audit }),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect((await readEconomyState()).version).toBe(2);
    expect(await AuditLog.countDocuments()).toBe(2);
  });

  it("resets to the defaults and audits it", async () => {
    await saveEconomySettings({ settings: custom(), expectedVersion: 0, reason: "first change", audit });
    expect((await saveEconomySettings({ settings: null, expectedVersion: 1, reason: "back to normal", audit })).ok).toBe(true);
    expect((await readEconomyState()).source).toBe("default");
    expect((await AuditLog.find({ action: "settings.economy.reset" }).lean())).toHaveLength(1);
  });

  it("ignores a stored document that fails the rules, and caches for a short time", async () => {
    await AppSetting.create({ _id: "economy", value: { dailyEarningCaps: [9, 1, 1, 1] }, version: 7, updatedBy: new mongoose.Types.ObjectId(), updatedAt: new Date() });
    expect((await getEconomySettings(1_000)).dailyEarningCaps).toEqual([100, 300, 800, 2000]);
    await AppSetting.deleteMany({});
    await AppSetting.create({ _id: "economy", value: custom() as unknown as Record<string, unknown>, version: 8, updatedBy: new mongoose.Types.ObjectId(), updatedAt: new Date() });
    expect((await getEconomySettings(1_000 + SETTINGS_CACHE_MS - 1)).dailyEarningCaps).toEqual([100, 300, 800, 2000]);
    expect((await getEconomySettings(1_000 + SETTINGS_CACHE_MS)).dailyEarningCaps).toEqual([150, 400, 900, 2500]);
  });
});

describe("the saved numbers are what the platform enforces", () => {
  it("a raised daily cap lets a New worker take more work", async () => {
    const buyer = await createUser(100000);
    const worker = await createUser(0);
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
    const made = [];
    for (let i = 0; i < 2; i++) {
      const r = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: taskInput({ requiredWorkers: 3, payableAmount: 80 }) });
      if (!r.ok) throw new Error("setup");
      made.push(r.task);
    }
    const submit = (id: unknown) => submitWork({ taskId: String(id), worker: { id: String(worker._id), name: "W", email: worker.email }, data: { details: "Done, here are the details.", proofLinks: ["https://example.com/p"] } });
    expect((await submit(made[0]._id)).ok).toBe(true);
    expect(await submit(made[1]._id)).toMatchObject({ ok: false, reason: "daily_cap", cap: 100 });
    await saveEconomySettings({ settings: custom({ dailyEarningCaps: [200, 400, 900, 2500] }), expectedVersion: 0, reason: "raise the cap", audit });
    expect((await submit(made[1]._id)).ok).toBe(true);
    expect(dailyCapFor(0, (await getEconomySettings()).dailyEarningCaps)).toBe(200);
  });

  it("a lowered withdrawal limit is refused where the default allowed it", async () => {
    const u = await createUser(10_000);
    const w = { id: String(u._id), name: "W", email: u.email };
    await saveEconomySettings({ settings: custom({ withdrawalDailyLimit: 400, withdrawalWeeklyLimit: 1000, withdrawalMultipliers: [1, 1, 1, 1] }), expectedVersion: 0, reason: "tighten limits", audit });
    expect(await requestWithdrawal({ worker: w, coins: 500, paymentSystem: "bkash", accountNumber: "01700000000" })).toEqual({ ok: false, reason: "daily_limit" });
    expect((await requestWithdrawal({ worker: w, coins: 400, paymentSystem: "bkash", accountNumber: "01700000000" })).ok).toBe(true);
  });

  it("moved level thresholds change which level a score reaches", () => {
    const input = { approved90: 20, rejected90: 0, approvedTotal: 20, accountAgeDays: 0, emailVerified: false, phoneVerified: false, lostDisputes90: 0, confirmedFlags: 0 };
    const score = computeTrust(input);
    expect(computeTrust(input, [score.score + 1, 90, 95]).level).toBe(0);
    expect(computeTrust(input, [score.score, 90, 95]).level).toBe(1);
  });
});

// --- through the route ---------------------------------------------------------
const SID = "session-1";
const as = (role: string, id = adminId) => authMock.mockResolvedValue(role === "none" ? null : { user: { id, role, email: "a@example.test", sid: SID } });
const req = (method: string, body?: unknown) =>
  new NextRequest("https://app.test/api/v1/admin/settings", { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const put = (settings: unknown, version = 0, reason = "a good reason") => PUT(req("PUT", { settings, version, reason }));

describe("/api/v1/admin/settings", () => {
  it("is for admins: no session is 401, a worker 401, a demo admin may read but not write", async () => {
    as("none");
    expect((await GET()).status).toBe(401);
    as("worker");
    expect((await GET()).status).toBe(401);
    expect((await put(custom())).status).toBe(401);
    as("demo_admin");
    expect((await GET()).status).toBe(200);
    expect((await put(custom())).status).toBe(403);
    expect((await DELETE(req("DELETE", { version: 0, reason: "a good reason" }))).status).toBe(403);
    expect(await AppSetting.countDocuments()).toBe(0);
  });

  it("returns the state, saves, and answers the new state with its version", async () => {
    as("admin");
    const first = await (await GET()).json();
    expect(first).toMatchObject({ source: "default", version: 0 });
    expect(first.defaults).toEqual(defaultEconomy());
    const saved = await put(custom());
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ source: "saved", version: 1, settings: custom() });
  });

  it("answers 400 SETTINGS_INVALID with the fields, for bad numbers, a missing or short reason and unknown fields", async () => {
    as("admin");
    const bad = await put(custom({ dailyEarningCaps: [900, 400, 900, 2500] }));
    expect(bad.status).toBe(400);
    const body = await bad.json();
    expect(body.code).toBe("SETTINGS_INVALID");
    expect(Object.keys(body.fields)).toEqual(["dailyEarningCaps"]);
    expect((await put(custom(), 0, "no")).status).toBe(400);
    expect((await PUT(req("PUT", { settings: custom(), version: 0 }))).status).toBe(400);
    expect((await PUT(req("PUT", { settings: { ...custom(), hax: 1 }, version: 0, reason: "a good reason" }))).status).toBe(400);
    expect((await PUT(new NextRequest("https://app.test/x", { method: "PUT", body: "{" }))).status).toBe(400);
    expect(await AppSetting.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("answers 409 SETTINGS_CONFLICT for a stale version, and DELETE resets", async () => {
    as("admin");
    expect((await put(custom())).status).toBe(200);
    const stale = await put(custom({ withdrawalDailyLimit: 4000 }), 0);
    expect(stale.status).toBe(409);
    expect((await stale.json()).code).toBe("SETTINGS_CONFLICT");
    expect((await DELETE(req("DELETE", { version: 0, reason: "a good reason" }))).status).toBe(409);
    const reset = await DELETE(req("DELETE", { version: 1, reason: "a good reason" }));
    expect(reset.status).toBe(200);
    expect(await reset.json()).toMatchObject({ source: "default" });
  });

  it("needs a two-factor step-up: an expired one is refused with STEP_UP_REQUIRED and nothing changes", async () => {
    process.env.MFA_ENFORCED = "true";
    process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    const a = await User.create({ name: "a", email: "adm@example.test", role: "admin" });
    const id = String(a._id);
    const begun = await beginEnrollment(id, "adm@example.test");
    if (!begun.ok) throw new Error("begin");
    const done = await confirmEnrollment(id, SID, totpForStep(begun.manualKey, currentStep()));
    if (!done.ok) throw new Error("confirm");
    as("admin", id);
    // Reading needs only a verified login.
    await MfaSession.updateOne({ userId: id, sid: SID }, { $set: { stepUpAt: new Date(Date.now() - STEP_UP_WINDOW_MS - 60_000) } });
    expect((await GET()).status).toBe(200);
    const stale = await put(custom());
    expect(stale.status).toBe(403);
    expect((await stale.json()).code).toBe("STEP_UP_REQUIRED");
    expect((await DELETE(req("DELETE", { version: 0, reason: "a good reason" }))).status).toBe(403);
    expect(await AppSetting.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
    await MfaSession.updateOne({ userId: id, sid: SID }, { $set: { stepUpAt: new Date() } });
    expect((await put(custom())).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: "settings.economy.update", actorId: id })).toBe(1);
  });
});
