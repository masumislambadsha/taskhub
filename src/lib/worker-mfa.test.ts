import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import MfaCredential from "@/models/MfaCredential";
import User from "@/models/User";
import Withdrawal from "@/models/Withdrawal";
import { startTestDb } from "@/lib/payments/test-utils";
import { resetRateLimits } from "@/lib/rate-limit-memory";
import { currentStep, totpForStep } from "@/lib/totp";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/email", () => ({ sendWithdrawalConfirmationEmail: vi.fn(async () => undefined) }));

import { DELETE as off, GET as status, POST as setUp, PUT as confirm } from "@/app/api/v1/worker/mfa/route";
import { POST as requestPost } from "@/app/api/v1/withdrawals/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  process.env.MFA_ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
  process.env.MFA_BCRYPT_COST = "4";
  db = await startTestDb("taskhub_worker_mfa_test");
  await MfaCredential.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([Withdrawal.deleteMany({}), MfaCredential.deleteMany({})]);
  resetRateLimits();
});

const send = (method: string, body?: unknown, headers: Record<string, string> = {}, path = "/api/v1/worker/mfa") =>
  new NextRequest(`https://app.test${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const request = (headers: Record<string, string> = {}) =>
  requestPost(send("POST", { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01700000000" }, headers, "/api/v1/withdrawals"), undefined);

async function worker(email = `w${Math.random()}@example.test`) {
  const u = await User.create({ name: "Worker", email, role: "worker", coins: 1000 });
  authMock.mockResolvedValue({ user: { id: String(u._id), role: "worker", email, name: "Worker" } });
  return u;
}

/** Sets the code up, as the settings page does. Codes work once, so each later one is from a further time step. */
async function turnOn() {
  const { manualKey } = await (await setUp()).json();
  let step = currentStep() - 1;
  const next = () => totpForStep(manualKey, step++);
  const res = await confirm(send("PUT", { code: next() }));
  expect(res.status).toBe(200);
  expect((await res.json()).recoveryCodes).toHaveLength(10);
  return next;
}

describe("a worker's code for withdrawals", () => {
  it("is asked for once switched on, and a repeat of a finished request needs no new one", async () => {
    await worker();
    expect(await (await status()).json()).toEqual({ on: false });
    const next = await turnOn();
    expect(await (await status()).json()).toEqual({ on: true });

    const missing = await request();
    expect([missing.status, (await missing.json()).code]).toEqual([403, "MFA_REQUIRED"]);
    const wrong = await request({ "x-mfa-code": "000000" });
    expect([wrong.status, (await wrong.json()).code]).toEqual([400, "MFA_CODE_WRONG"]);
    expect(await Withdrawal.countDocuments()).toBe(0);

    const code = next();
    const key = { "idempotency-key": "withdraw-once-1" };
    expect((await request({ ...key, "x-mfa-code": code })).status).toBe(201);
    const again = await request(key);
    expect([again.status, again.headers.get("Idempotent-Replay")]).toEqual([201, "true"]);
    // The same code does not work a second time.
    expect((await request({ "x-mfa-code": code })).status).toBe(400);
    expect(await Withdrawal.countDocuments()).toBe(1);
  });

  it("is switched off only with a code, and both changes are on the record", async () => {
    const w = await worker();
    const next = await turnOn();
    expect((await off(send("DELETE", { code: "000000" }))).status).toBe(400);
    expect((await off(send("DELETE", { code: next() }))).status).toBe(200);
    expect(await (await status()).json()).toEqual({ on: false });
    expect((await request()).status).toBe(201);
    expect((await AuditLog.find({ targetId: String(w._id) }).sort({ createdAt: 1 }).lean()).map((e) => e.action)).toEqual(["mfa.enroll", "mfa.disable"]);
  });

  it("is not offered to the shared demo worker, or to other roles", async () => {
    await worker("worker@taskhub.com");
    expect((await setUp()).status).toBe(403);
    authMock.mockResolvedValue({ user: { id: "665000000000000000000009", role: "buyer", email: "b@example.test" } });
    expect((await setUp()).status).toBe(401);
    expect((await status()).status).toBe(401);
  });
});
