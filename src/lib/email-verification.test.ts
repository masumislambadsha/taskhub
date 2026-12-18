// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import User from "@/models/User";
import Referral from "@/models/Referral";
import EmailVerificationToken from "@/models/EmailVerificationToken";
import Withdrawal from "@/models/Withdrawal";
import LedgerTransaction from "@/models/LedgerTransaction";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { BUYER_INITIAL_COINS, WORKER_INITIAL_COINS } from "@/lib/constants";

const authMock = vi.hoisted(() => vi.fn());
const verifyMail = vi.hoisted(() => vi.fn<(to: string, url: string) => Promise<void>>(async () => {}));
const takenMail = vi.hoisted(() => vi.fn<(to: string, url: string) => Promise<void>>(async () => {}));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/email", () => ({ sendEmailVerificationEmail: verifyMail, sendAlreadyRegisteredEmail: takenMail, sendWithdrawalConfirmationEmail: vi.fn() }));
vi.mock("@/lib/queue/auto-approve-queue", () => ({
  scheduleAutoApprove: vi.fn(async () => true),
  scheduleProofHash: vi.fn(async () => true),
  scheduleAiProofCheck: vi.fn(async () => true),
  scheduleDisputeWindow: vi.fn(async () => true),
  cancelDisputeWindow: vi.fn(async () => undefined),
  cancelAutoApprove: vi.fn(async () => undefined),
}));

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { GET as statusGet, POST as resendPost } from "@/app/api/v1/auth/email-verification/route";
import { POST as submitPost } from "@/app/api/v1/submissions/route";
import { POST as withdrawPost } from "@/app/api/v1/withdrawals/route";
import { POST as topUpPost } from "@/app/api/v1/payments/create-session/route";
import { POST as resetPost } from "@/app/api/v1/auth/reset-password/route";
import PasswordResetToken from "@/models/PasswordResetToken";
import { hashResetToken } from "@/lib/reset-token";
import { ensureGoogleUser } from "@/lib/google-signin";
import { hashVerificationToken, isEmailVerified, requireVerifiedEmail } from "@/lib/email-verification";
import { backfillEmailVerified } from "@/lib/backfill-email-verified";
import { processReferrals, HOLD_MS } from "@/lib/referrals";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  process.env.NEXTAUTH_URL = "https://app.test";
  db = await startTestDb("taskhub_email_verification_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([EmailVerificationToken.deleteMany({}), Referral.deleteMany({}), PasswordResetToken.deleteMany({})]);
  resetMemoryLimits();
  vi.clearAllMocks();
});

let n = 0;
const req = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`https://app.test${url}`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "198.51.100.9", ...headers }, body: JSON.stringify(body) });
const signUp = (over: Record<string, unknown> = {}, headers: Record<string, string> = {}) => {
  n += 1;
  return registerPost(
    req("/api/v1/auth/register", { name: "New Person", email: `new${n}@example.test`, password: "secret-pass-1", confirmPassword: "secret-pass-1", role: "worker", ...over }, { "x-device-id": `device-${n}-aaaaaaaa`, ...headers }),
  );
};
/** The token in the link of the latest verification email. */
const lastToken = () => {
  const url = verifyMail.mock.calls.at(-1)![1] as string;
  return new URL(url).searchParams.get("token")!;
};
const verify = (token: string) => verifyPost(req("/api/v1/auth/verify-email", { token }));
const asUser = (u: { _id: unknown; role: string; email: string }) => authMock.mockResolvedValue({ user: { id: String(u._id), role: u.role, email: u.email, name: "X" } });
const coinsOf = async (email: string) => (await User.findOne({ email }).lean())!.coins;

describe("sign-up", () => {
  it("creates the account with no coins, emails a link, and stores only a hash of the token", async () => {
    const res = await signUp({ email: "alice@example.test" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, verificationRequired: true });
    const user = await User.findOne({ email: "alice@example.test" }).lean();
    expect(user).toMatchObject({ coins: 0, emailVerificationRequired: true });
    expect(user?.emailVerifiedAt).toBeUndefined();
    expect(await LedgerTransaction.countDocuments({ type: "signup_bonus" })).toBe(0);
    expect(verifyMail).toHaveBeenCalledTimes(1);
    expect(verifyMail.mock.calls[0][0]).toBe("alice@example.test");
    const token = lastToken();
    const stored = await EmailVerificationToken.findOne({}).lean();
    expect(stored?.tokenHash).toBe(hashVerificationToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * 3600 * 1000);
  });

  it("saves the language from the cookie for the email", async () => {
    await signUp({ email: "bn@example.test" }, { cookie: "NEXT_LOCALE=bn" });
    expect((await User.findOne({ email: "bn@example.test" }).lean())?.locale).toBe("bn");
    await signUp({ email: "bn2@example.test" }, { "accept-language": "bn-BD,bn;q=0.9,en;q=0.5" });
    expect((await User.findOne({ email: "bn2@example.test" }).lean())?.locale).toBe("bn");
    await signUp({ email: "en@example.test" });
    expect((await User.findOne({ email: "en@example.test" }).lean())?.locale).toBeUndefined();
  });

  it("still succeeds when the email cannot be sent (the banner's button retries)", async () => {
    verifyMail.mockRejectedValueOnce(new Error("resend down"));
    expect((await signUp({ email: "down@example.test" })).status).toBe(201);
    expect(await User.countDocuments({ email: "down@example.test" })).toBe(1);
  });

  it("answers the same for a taken address and emails its owner instead (same inbox included)", async () => {
    const fresh = await signUp({ email: "owner@gmail.com" });
    const sameAddress = await signUp({ email: "owner@gmail.com" });
    const sameInbox = await signUp({ email: "o.wner+x@gmail.com" });
    const unknown = await signUp({ email: "someone-else@example.test" });
    expect([sameAddress.status, sameInbox.status]).toEqual([201, 201]);
    const shape = async (r: Response) => await r.json();
    expect(await shape(sameAddress)).toEqual(await shape(fresh));
    expect(await shape(sameInbox)).toEqual(await shape(unknown));
    expect(await User.countDocuments({ emailNormalized: "owner@gmail.com" })).toBe(1);
    expect(takenMail.mock.calls.map((c) => c[0])).toEqual(["owner@gmail.com", "o.wner+x@gmail.com"]);
    expect(verifyMail).toHaveBeenCalledTimes(2); // the first sign-up and the unknown address; none for the taken ones
  });

  it("does not let a taken address be used to flood its owner (3 notices an hour per inbox)", async () => {
    await signUp({ email: "flood@example.test" });
    for (let i = 0; i < 6; i++) {
      await signUp({ email: "flood@example.test" }, { "x-real-ip": `192.0.2.${i + 1}` });
    }
    expect(takenMail.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

describe("the link", () => {
  it("confirms once, pays the sign-up bonus once, and a second use fails", async () => {
    await signUp({ email: "w@example.test", role: "worker" });
    await signUp({ email: "b@example.test", role: "buyer" });
    const [wTok, bTok] = [verifyMail.mock.calls[0][1], verifyMail.mock.calls[1][1]].map((u) => new URL(u as string).searchParams.get("token")!);
    expect((await verify(wTok)).status).toBe(200);
    expect(await coinsOf("w@example.test")).toBe(WORKER_INITIAL_COINS);
    expect((await verify(bTok)).status).toBe(200);
    expect(await coinsOf("b@example.test")).toBe(BUYER_INITIAL_COINS);
    const again = await verify(wTok);
    expect(again.status).toBe(400);
    expect(await again.json()).toMatchObject({ code: "VERIFICATION_TOKEN_INVALID" });
    expect(await coinsOf("w@example.test")).toBe(WORKER_INITIAL_COINS);
    expect(await LedgerTransaction.countDocuments({ type: "signup_bonus" })).toBe(2);
    expect((await User.findOne({ email: "w@example.test" }).lean())?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("two requests with one token at once pay the bonus once", async () => {
    await signUp({ email: "race@example.test" });
    const token = lastToken();
    const results = await Promise.all([verify(token), verify(token), verify(token)]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await coinsOf("race@example.test")).toBe(WORKER_INITIAL_COINS);
    expect(await LedgerTransaction.countDocuments({ type: "signup_bonus" })).toBe(1);
  });

  it("refuses an unknown, malformed or expired token, and a new link replaces the old one", async () => {
    expect((await verify("x".repeat(64))).status).toBe(400);
    expect((await verifyPost(req("/api/v1/auth/verify-email", {}))).status).toBe(400);
    expect((await verifyPost(req("/api/v1/auth/verify-email", { token: { $ne: "" } }))).status).toBe(400);
    await signUp({ email: "exp@example.test" });
    const old = lastToken();
    await EmailVerificationToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await verify(old)).status).toBe(400);
    expect(await coinsOf("exp@example.test")).toBe(0);

    const user = (await User.findOne({ email: "exp@example.test" }).lean())!;
    asUser(user);
    expect((await resendPost()).status).toBe(200);
    const fresh = lastToken();
    expect(fresh).not.toBe(old);
    expect(await EmailVerificationToken.countDocuments({ userId: user._id })).toBe(1);
    expect((await verify(fresh)).status).toBe(200);
  });
});

describe("what an unverified account cannot do", () => {
  it("cannot submit, withdraw or top up, and can after the link", async () => {
    await signUp({ email: "stuck@example.test", role: "worker" });
    const worker = (await User.findOne({ email: "stuck@example.test" }).lean())!;
    await User.updateOne({ _id: worker._id }, { $set: { workerStatus: "approved" } });
    asUser({ ...worker, role: "worker" });
    const submit = () => submitPost(req("/api/v1/submissions", { taskId: String(new mongoose.Types.ObjectId()), details: "Done it all properly." }), undefined as never);
    const refused = await submit();
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    const wd = await withdrawPost(req("/api/v1/withdrawals", { coins: 500, paymentSystem: "bkash", accountNumber: "01700000000" }), undefined as never);
    expect(wd.status).toBe(403);
    expect(await Withdrawal.countDocuments()).toBe(0);

    await signUp({ email: "buyer-stuck@example.test", role: "buyer" });
    const buyer = (await User.findOne({ email: "buyer-stuck@example.test" }).lean())!;
    asUser({ ...buyer, role: "buyer" });
    const top = await topUpPost(req("/api/v1/payments/create-session", { packageId: "pkg_10", gateway: "stripe" }), undefined as never);
    expect(top.status).toBe(403);
    expect(await top.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });

    // After the link the same calls get past the guard (they then fail on their own rules, not with 403 EMAIL_NOT_VERIFIED).
    await User.updateOne({ _id: worker._id }, { $set: { emailVerifiedAt: new Date() } });
    asUser({ ...worker, role: "worker" });
    const next = await submit();
    expect((await next.json()).code).not.toBe("EMAIL_NOT_VERIFIED");
  });

  it("an account from before verification, and a Google account, are never held", async () => {
    const legacy = await createUser(100);
    expect(await requireVerifiedEmail(String(legacy._id))).toBeNull();
    await ensureGoogleUser({ email: "g@example.test", name: "G", image: null });
    const g = (await User.findOne({ email: "g@example.test" }).lean())!;
    expect(isEmailVerified(g)).toBe(true);
    expect(g.coins).toBe(WORKER_INITIAL_COINS);
    expect(await requireVerifiedEmail(String(g._id))).toBeNull();
  });

  it("the guard reads the database, and admins are not held", async () => {
    await signUp({ email: "adm@example.test" });
    const u = (await User.findOne({ email: "adm@example.test" }).lean())!;
    expect((await requireVerifiedEmail(String(u._id)))?.status).toBe(403);
    await User.updateOne({ _id: u._id }, { $set: { role: "admin" } });
    expect(await requireVerifiedEmail(String(u._id))).toBeNull();
  });
});

describe("the banner endpoints", () => {
  it("status reflects the database and the resend is limited to 3 an hour", async () => {
    await signUp({ email: "ban@example.test" });
    const u = (await User.findOne({ email: "ban@example.test" }).lean())!;
    asUser(u);
    expect(await (await statusGet()).json()).toEqual({ verified: false });
    for (let i = 0; i < 3; i++) expect((await resendPost()).status).toBe(200);
    expect((await resendPost()).status).toBe(429);
    authMock.mockResolvedValue(null);
    expect((await statusGet()).status).toBe(401);
    expect((await resendPost()).status).toBe(401);
    await User.updateOne({ _id: u._id }, { $set: { emailVerifiedAt: new Date() } });
    asUser(u);
    expect(await (await statusGet()).json()).toEqual({ verified: true });
    resetMemoryLimits();
    const done = await resendPost();
    expect(done.status).toBe(409);
    expect(await done.json()).toMatchObject({ code: "ALREADY_VERIFIED" });
  });
});

describe("other ways the address gets proven", () => {
  it("Google sign-in verifies a waiting password sign-up and pays its bonus once", async () => {
    await signUp({ email: "goo@example.test" });
    expect(await coinsOf("goo@example.test")).toBe(0);
    await ensureGoogleUser({ email: "goo@example.test", name: "Goo", image: null });
    await ensureGoogleUser({ email: "goo@example.test", name: "Goo", image: null });
    const u = (await User.findOne({ email: "goo@example.test" }).lean())!;
    expect(u.coins).toBe(WORKER_INITIAL_COINS);
    expect(u.emailVerifiedAt).toBeInstanceOf(Date);
    expect(u.passwordHash).toBeUndefined(); // the pre-registration takeover fix still applies
  });

  it("a password-reset link verifies it too", async () => {
    await signUp({ email: "rst@example.test" });
    await PasswordResetToken.create({ email: "rst@example.test", tokenHash: hashResetToken("reset-token-1"), expiresAt: new Date(Date.now() + 60_000) });
    expect((await resetPost(req("/api/v1/auth/reset-password", { token: "reset-token-1", password: "another-pass-1" }))).status).toBe(200);
    expect(await coinsOf("rst@example.test")).toBe(WORKER_INITIAL_COINS);
  });
});

describe("referral rewards wait for both addresses", () => {
  it("does not pay while the referrer or the referred is unverified", async () => {
    const referrer = await createUser(0);
    const referred = await createUser(0);
    await User.updateOne({ _id: referred._id }, { $set: { role: "worker", emailVerificationRequired: true } });
    const now = new Date();
    const r = await Referral.create({ referrerId: referrer._id, referredId: referred._id, referredRole: "worker", status: "qualified", qualifiedAt: now, payableAt: new Date(now.getTime() - 1) });
    expect(await processReferrals(new Date(now.getTime() + HOLD_MS))).toMatchObject({ paid: 0, blocked: 0 });
    expect((await Referral.findById(r._id).lean())?.status).toBe("qualified"); // waiting, not blocked
    await User.updateOne({ _id: referred._id }, { $set: { emailVerifiedAt: new Date() } });
    expect(await processReferrals(new Date(now.getTime() + HOLD_MS))).toMatchObject({ paid: 1 });
  });
});

describe("the backfill", () => {
  it("marks only accounts from before verification, is idempotent, and honours --dry-run", async () => {
    const old1 = await createUser(5);
    const old2 = await createUser(5);
    await signUp({ email: "newbie@example.test" });
    const google = await User.create({ name: "G", email: "gg@example.test", role: "worker", emailProvedAt: new Date() });

    const dry = await backfillEmailVerified({ dryRun: true });
    expect(dry).toEqual({ scanned: 3, updated: 3 });
    expect(await User.countDocuments({ emailVerifiedAt: { $exists: true } })).toBe(0);

    const run = await backfillEmailVerified({ batchSize: 2 });
    expect(run).toEqual({ scanned: 3, updated: 3 });
    for (const id of [old1._id, old2._id, google._id]) expect((await User.findById(id).lean())?.emailVerifiedAt).toBeInstanceOf(Date);
    const newbie = (await User.findOne({ email: "newbie@example.test" }).lean())!;
    expect(newbie.emailVerifiedAt).toBeUndefined(); // a real unverified sign-up is never grandfathered
    expect(newbie.coins).toBe(0);

    expect(await backfillEmailVerified()).toEqual({ scanned: 0, updated: 0 });
    expect(await LedgerTransaction.countDocuments({ type: "signup_bonus" })).toBe(0); // it posts no coins
  });
});

