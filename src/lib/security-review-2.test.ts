// @vitest-environment node
// Regression tests for the findings in docs/security-review-2.md. Each one failed against the code as it was
// at the start of the review (main at f84a4b8) and passes with the fix.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import type { JWT } from "next-auth/jwt";
import User from "@/models/User";
import Submission from "@/models/Submission";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";

const authMock = vi.hoisted(() => vi.fn());
const planMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/queue/auto-approve-queue", () => ({
  scheduleAutoApprove: vi.fn(async () => true),
  scheduleProofHash: vi.fn(async () => true),
  scheduleAiProofCheck: vi.fn(async () => true),
  scheduleDisputeWindow: vi.fn(async () => true),
  cancelDisputeWindow: vi.fn(async () => undefined),
  cancelAutoApprove: vi.fn(async () => undefined),
}));
vi.mock("@/lib/navigator/plan", async (orig) => ({ ...(await orig<typeof import("@/lib/navigator/plan")>()), planNavigation: planMock }));

import { POST as submitPost, GET as submissionsGet } from "@/app/api/v1/submissions/route";
import { PATCH as profilePatch } from "@/app/api/v1/user/profile/route";
import { POST as navigatorPost } from "@/app/api/v1/navigator/route";
import { authorizeCredentials } from "@/lib/credentials-login";
import { clientIp as auditClientIp } from "@/lib/audit";
import { submissionSchema } from "@/lib/validators/submission";
import { taskSchema } from "@/lib/validators/task";
import { registerSchema } from "@/lib/validators/auth";
import { withdrawalSchema } from "@/lib/validators/withdrawal";
import { ensureGoogleUser } from "@/lib/google-signin";
import { refreshToken } from "@/lib/auth-session";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_security_review_2_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
});

async function openTask() {
  const buyer = await createUser(1000);
  const worker = await createUser(0);
  await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
  const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: taskInput({ requiredWorkers: 5, payableAmount: 5 }) });
  if (!res.ok) throw new Error("setup failed");
  authMock.mockResolvedValue({ user: { id: String(worker._id), role: "worker", name: "W", email: worker.email } });
  return { worker, buyer, taskId: String(res.task._id) };
}
const submit = (body: Record<string, unknown>) =>
  submitPost(
    new NextRequest("https://app.test/api/v1/submissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    undefined as never,
  );

describe("finding 4 (and 8): a worker can plant a script URL in the link a buyer or admin clicks", () => {
  it("proof links must be http(s)", async () => {
    const { taskId } = await openTask();
    for (const bad of ["javascript:alert(document.cookie)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "file:///etc/passwd"]) {
      const res = await submit({ taskId, details: "I did the thing, here is how it went.", proofLinks: [bad] });
      expect(res.status, bad).toBe(400);
    }
    expect(await Submission.countDocuments({})).toBe(0);
  });

  it("the validators for proof links, proof image, task image and sign-up photo only take http(s) URLs", () => {
    const base = { details: "I did the thing, here is how it went.", proofLinks: ["https://example.com/p"] };
    expect(submissionSchema.safeParse(base).success).toBe(true);
    expect(submissionSchema.safeParse({ ...base, proofLinks: ["javascript:alert(1)"] }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...base, proofImageUrl: "javascript:alert(1)" }).success).toBe(false);
    const task = { ...taskInput(), imageUrl: "https://example.com/x.png" };
    expect(taskSchema.safeParse(task).success).toBe(true);
    expect(taskSchema.safeParse({ ...task, imageUrl: "javascript:alert(1)" }).success).toBe(false);
    const reg = { name: "Ann Lee", email: "a@example.test", password: "secret1", confirmPassword: "secret1", role: "worker" as const };
    expect(registerSchema.safeParse({ ...reg, photoUrl: "javascript:alert(1)" }).success).toBe(false);
  });

  it("a profile picture must be an http(s) URL and the profile fields have limits and types", async () => {
    const u = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(u._id), role: "buyer" } });
    const patch = (body: unknown) =>
      profilePatch(new NextRequest("https://app.test/api/v1/user/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    expect((await patch({ name: "Ann", image: "javascript:alert(1)" })).status).toBe(400);
    expect((await patch({ name: { $ne: "x" } })).status).toBe(400);
    expect((await patch({ name: "x".repeat(50_000) })).status).toBe(400);
    expect((await patch({ name: "Ann", about: 5 })).status).toBe(400);
    expect((await patch({ name: "Ann", image: "https://example.com/me.png", about: "hi" })).status).toBe(200);
    expect((await User.findById(u._id).lean())?.name).toBe("Ann");
  });
});

describe("finding 3: the duplicate-screenshot check only reads images on the upload host", () => {
  it("a proof image on any other host is refused, so it cannot dodge fingerprinting", async () => {
    const { taskId } = await openTask();
    const res = await submit({ taskId, details: "I did the thing, here is how it went.", proofLinks: ["https://example.com/p"], proofImageUrl: "https://attacker.example/copied.png" });
    expect(res.status).toBe(400);
    expect(await Submission.countDocuments({})).toBe(0);
  });

  it("a proof image uploaded through the app (imgbb) is accepted", async () => {
    const { taskId } = await openTask();
    const res = await submit({ taskId, details: "I did the thing, here is how it went.", proofLinks: ["https://example.com/p"], proofImageUrl: "https://i.ibb.co/abc123/proof.png" });
    expect(res.status).toBe(201);
  });
});

describe("finding 5: sign-in accepted query operators in place of the email", () => {
  it("an object in the email field is not a valid email", async () => {
    const a = await User.create({ name: "A", email: "first@example.test", role: "worker", passwordHash: await bcrypt.hash("a-password", 4) });
    await User.create({ name: "B", email: "second@example.test", role: "worker", passwordHash: await bcrypt.hash("b-password", 4) });
    // No email at all: `{ $ne: "" }` matches whichever account is first in the collection.
    const user = await authorizeCredentials({ email: { $ne: "" }, password: "a-password" });
    expect(user).toBeNull();
    // The real thing still works.
    expect((await authorizeCredentials({ email: "first@example.test", password: "a-password" }))?.id).toBe(String(a._id));
  });

  it("an object in the password field is not a password", async () => {
    await User.create({ name: "A", email: "first@example.test", role: "worker", passwordHash: await bcrypt.hash("[object Object]", 4) });
    expect(await authorizeCredentials({ email: "first@example.test", password: { toString: "x" } })).toBeNull();
  });
});

describe("finding 7: anonymous AI limits and audit IPs trusted a header the client controls", () => {
  it("the navigator limit key for a signed-out caller does not change with X-Forwarded-For", async () => {
    authMock.mockResolvedValue(null);
    planMock.mockResolvedValue({ status: "unavailable" });
    const call = (xff: string) =>
      navigatorPost(
        new NextRequest("https://app.test/api/v1/navigator", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `${xff}, 203.0.113.9`, "x-real-ip": "203.0.113.9" }, body: JSON.stringify({ text: "take me to wallet" }) }),
        undefined as never,
      );
    await call("1.1.1.1");
    await call("2.2.2.2");
    const keys = planMock.mock.calls.map((c) => c[0].userId);
    expect(new Set(keys).size).toBe(1);
  });

  it("the audit log takes the address the proxy saw, not the first X-Forwarded-For entry", () => {
    const h = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9", "x-real-ip": "203.0.113.9" });
    expect(auditClientIp(h)).toBe("203.0.113.9");
    expect(auditClientIp(new Headers({ "x-forwarded-for": "198.51.100.4" }))).toBe("198.51.100.4");
  });
});

describe("finding 9a: GET /submissions page size", () => {
  it("limit is capped at 100 and a garbage page or limit does not crash", async () => {
    const { worker, buyer, taskId } = await openTask();
    await Submission.insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        taskId, taskTitle: "T", taskBuyerId: buyer._id, taskBuyerName: "B", workerId: worker._id, workerName: "W", workerEmail: worker.email,
        payableAmount: 5, details: `Done number ${i}.`, status: "approved",
      })),
    );
    const get = (qs: string) => submissionsGet(new NextRequest(`https://app.test/api/v1/submissions${qs}`));
    expect((await get("?limit=abc&page=-4")).status).toBe(200);
    const body = await (await get("?limit=100000")).json();
    expect(body.submissions.length).toBe(100);
    expect(body.pages).toBe(2);
  });
});

describe("finding 2: pre-registered password account taken over by a later Google sign-in", () => {
  it("signing in with Google over an account made with an unproven email removes the password and ends old sessions", async () => {
    // The attacker registers the victim's address with a password they know. There is no email check at sign-up.
    const hash = await bcrypt.hash("attacker-knows-this", 4);
    const squatted = await User.create({ name: "Victim", email: "victim@example.test", role: "worker", passwordHash: hash });
    const attackerToken = { id: String(squatted._id), role: "worker", iat: Math.floor(Date.now() / 1000) - 60 } as JWT;
    expect(await refreshToken({ ...attackerToken })).not.toBeNull();

    // The real owner later signs in with Google (which proves the address).
    await ensureGoogleUser({ email: "victim@example.test", name: "Victim", image: null });

    const after = await User.findById(squatted._id).select("+passwordHash").lean();
    expect(after?.passwordHash).toBeUndefined();
    expect(await authorizeCredentials({ email: "victim@example.test", password: "attacker-knows-this" })).toBeNull();
    // The attacker's session cookie stops working.
    expect(await refreshToken({ ...attackerToken })).toBeNull();
    // A session created after the sign-in is fine.
    expect(await refreshToken({ id: String(squatted._id), role: "worker", iat: Math.floor(Date.now() / 1000) + 1 } as JWT)).not.toBeNull();
  });

  it("a Google sign-in for a new address creates the account, and an account whose email was proven keeps its password", async () => {
    await ensureGoogleUser({ email: "new@example.test", name: "New", image: null });
    expect(await User.countDocuments({ email: "new@example.test" })).toBe(1);

    const proven = await User.create({ name: "P", email: "proven@example.test", role: "worker", passwordHash: await bcrypt.hash("pw-123456", 4), emailProvedAt: new Date() });
    await ensureGoogleUser({ email: "proven@example.test", name: "P", image: null });
    expect((await User.findById(proven._id).select("+passwordHash").lean())?.passwordHash).toBeTruthy();
  });
});

describe("finding 9b: withdrawal text fields had no length limit", () => {
  it("the payment system and the account number are bounded", () => {
    const ok = { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01700000000" };
    expect(withdrawalSchema.safeParse(ok).success).toBe(true);
    expect(withdrawalSchema.safeParse({ ...ok, paymentSystem: "x".repeat(100_000) }).success).toBe(false);
    expect(withdrawalSchema.safeParse({ ...ok, accountNumber: "9".repeat(100_000) }).success).toBe(false);
  });
});

describe("finding 6: an admin with only a password could list every submission", () => {
  it("GET /submissions asks an admin for the second factor like every admin route", async () => {
    const admin = await User.create({ name: "Root", email: "root@example.test", role: "admin" });
    authMock.mockResolvedValue({ user: { id: String(admin._id), role: "admin", sid: "s1" } });
    const prev = process.env.MFA_ENFORCED;
    process.env.MFA_ENFORCED = "true";
    try {
      const res = await submissionsGet(new NextRequest("https://app.test/api/v1/submissions"));
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("MFA_SETUP_REQUIRED");
    } finally {
      process.env.MFA_ENFORCED = prev;
    }
    // With two-factor off (tests and local development) the admin can read, as before.
    expect((await submissionsGet(new NextRequest("https://app.test/api/v1/submissions"))).status).toBe(200);
  });
});
