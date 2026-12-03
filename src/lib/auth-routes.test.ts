// @vitest-environment node
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import Contact from "@/models/Contact";
import PasswordResetToken from "@/models/PasswordResetToken";
import User from "@/models/User";
import { startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { hashResetToken } from "@/lib/reset-token";

const sendMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => undefined));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/email", () => ({ sendPasswordResetEmail: sendMock }));

import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route";
import { POST as resetPost } from "@/app/api/v1/auth/reset-password/route";
import { POST as contactPost } from "@/app/api/v1/contact/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  process.env.NEXTAUTH_SECRET = "test-secret-test-secret-test-secret-123456";
  process.env.NEXTAUTH_URL = "http://localhost:3000";
  db = await startTestDb("taskhub_auth_routes_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([PasswordResetToken.deleteMany({}), Contact.deleteMany({})]);
  resetMemoryLimits();
  sendMock.mockClear();
  sendMock.mockResolvedValue(undefined);
});

const post = (handler: (r: NextRequest) => Promise<Response>, body: unknown, ip = "198.51.100.7") =>
  handler(new NextRequest("https://app.test/api", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip }, body: JSON.stringify(body) }));
const makeUser = async (email = "person@example.test", password = "right-password") =>
  User.create({ name: "P", email, passwordHash: await bcrypt.hash(password, 4), role: "worker", coins: 10 });

describe("mobile login", () => {
  it("signs in with the right password and returns a token", async () => {
    await makeUser();
    const res = await post(loginPost, { email: "person@example.test", password: "right-password" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.token).toBe("string");
    expect(body.user).toMatchObject({ email: "person@example.test", role: "worker" });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash/);
  });

  it("is rate limited like the web form: 5 wrong guesses in a row lock the account, even from other IPs", async () => {
    await makeUser();
    for (let i = 0; i < 5; i++) {
      expect((await post(loginPost, { email: "person@example.test", password: `wrong-guess-${i}` }, `203.0.113.${i + 1}`)).status).toBe(401);
    }
    const locked = await post(loginPost, { email: "person@example.test", password: "right-password" }, "203.0.113.99");
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("treats an unknown email like a wrong password, refuses a suspended account, and rejects malformed bodies", async () => {
    expect((await post(loginPost, { email: "nobody@example.test", password: "whatever-1" })).status).toBe(401);
    await User.create({ name: "S", email: "sus@example.test", passwordHash: await bcrypt.hash("right-password", 4), role: "worker", status: "suspended" });
    expect((await post(loginPost, { email: "sus@example.test", password: "right-password" })).status).toBe(403);
    expect((await post(loginPost, { email: "not-an-email" })).status).toBe(400);
    expect((await loginPost(new NextRequest("https://app.test/api", { method: "POST", body: "{{{" }))).status).toBe(400);
  });
});

describe("forgot and reset password", () => {
  it("answers the same for a registered and an unknown address, and when the email cannot be sent", async () => {
    await makeUser();
    const known = await post(forgotPost, { email: "person@example.test" });
    const unknown = await post(forgotPost, { email: "nobody@example.test" });
    expect([known.status, await known.json()]).toEqual([unknown.status, await unknown.json()]);
    expect(sendMock).toHaveBeenCalledTimes(1);

    sendMock.mockRejectedValueOnce(new Error("smtp down"));
    resetMemoryLimits();
    const failed = await post(forgotPost, { email: "person@example.test" });
    expect(failed.status).toBe(200); // the same as before: nothing here reveals the account
    expect((await failed.json()).ok).toBe(true);
  });

  it("limits to 3 emails an hour per address and 10 per IP, and validates the address", async () => {
    await makeUser();
    for (let i = 0; i < 3; i++) expect((await post(forgotPost, { email: "person@example.test" }, `192.0.2.${i + 1}`)).status).toBe(200);
    expect((await post(forgotPost, { email: "person@example.test" }, "192.0.2.50")).status).toBe(429);
    expect(sendMock).toHaveBeenCalledTimes(3);
    resetMemoryLimits();
    for (let i = 0; i < 10; i++) expect((await post(forgotPost, { email: `n${i}@example.test` }, "192.0.2.77")).status).toBe(200);
    expect((await post(forgotPost, { email: "n11@example.test" }, "192.0.2.77")).status).toBe(429);
    expect((await post(forgotPost, { email: { $ne: "" } })).status).toBe(400);
    expect((await post(forgotPost, {})).status).toBe(400);
  });

  it("stores only a hash of the token, and the emailed token resets the password exactly once", async () => {
    await makeUser();
    await post(forgotPost, { email: "person@example.test" });
    const url = sendMock.mock.calls[0][1] as string;
    const token = new URL(url).searchParams.get("token")!;
    const stored = await PasswordResetToken.findOne({}).lean();
    expect(stored?.tokenHash).toBe(hashResetToken(token));
    expect(JSON.stringify(stored)).not.toContain(token); // a database leak does not reveal a usable token

    expect((await post(resetPost, { token, password: "brand-new-pass" })).status).toBe(200);
    const user = await User.findOne({ email: "person@example.test" });
    expect(await bcrypt.compare("brand-new-pass", user!.passwordHash!)).toBe(true);
    expect((await post(resetPost, { token, password: "another-pass-1" })).status).toBe(400); // used up
    expect(await bcrypt.compare("brand-new-pass", (await User.findOne({ email: "person@example.test" }))!.passwordHash!)).toBe(true);
  });

  it("two requests with the same token at the same moment change the password once", async () => {
    await makeUser();
    await post(forgotPost, { email: "person@example.test" });
    const token = new URL(sendMock.mock.calls[0][1] as string).searchParams.get("token")!;
    const results = await Promise.all([post(resetPost, { token, password: "first-pass-1" }), post(resetPost, { token, password: "second-pass-2" })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it("rejects expired, wrong, plaintext-looking and malformed tokens or passwords", async () => {
    await makeUser();
    await post(forgotPost, { email: "person@example.test" });
    const token = new URL(sendMock.mock.calls[0][1] as string).searchParams.get("token")!;
    expect((await post(resetPost, { token: hashResetToken(token), password: "brand-new-pass" })).status).toBe(400); // the stored hash is not a token
    expect((await post(resetPost, { token: "0".repeat(64), password: "brand-new-pass" })).status).toBe(400);
    expect((await post(resetPost, { token, password: "short" })).status).toBe(400);
    expect((await post(resetPost, { token: { $ne: "" }, password: "brand-new-pass" })).status).toBe(400);
    expect((await post(resetPost, { token, password: { toString: "x" } })).status).toBe(400);
    await PasswordResetToken.collection.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await post(resetPost, { token, password: "brand-new-pass" })).status).toBe(400);
  });
});

describe("contact form", () => {
  it("stores a message, and is limited to 5 an hour per IP", async () => {
    const msg = { name: "Rahim", email: "rahim@example.test", subject: "Hello there", message: "A question about my account please." };
    for (let i = 0; i < 5; i++) expect((await post(contactPost, msg, "198.18.0.1")).status).toBe(201);
    expect((await post(contactPost, msg, "198.18.0.1")).status).toBe(429);
    expect((await post(contactPost, msg, "198.18.0.2")).status).toBe(201); // another IP is unaffected
    expect(await Contact.countDocuments()).toBe(6);
  });
});
