import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import User from "@/models/User";
import Withdrawal from "@/models/Withdrawal";
import SupportTicket from "@/models/SupportTicket";
import WorkerApplication from "@/models/WorkerApplication";
import { DEMO_ACCOUNTS, isSharedDemoEmail } from "@/lib/demo-accounts";
import { createPendingSubmission, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { resetRateLimits } from "@/lib/rate-limit-memory";

const authMock = vi.hoisted(() => vi.fn());
const sent = vi.hoisted(() => [] as Array<{ to: string }>);
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: async (mail: { to: string }) => (sent.push(mail), { error: null }) };
  },
}));

import { POST as changePassword } from "@/app/api/v1/user/change-password/route";
import { PATCH as changeProfile } from "@/app/api/v1/user/profile/route";
import { GET as listWithdrawals, POST as requestWithdrawal } from "@/app/api/v1/withdrawals/route";
import { POST as uploadDocument } from "@/app/api/v1/worker/application/document/route";
import { PUT as saveStep } from "@/app/api/v1/worker/application/step/[step]/route";
import { POST as submitApplication } from "@/app/api/v1/worker/application/submit/route";
import { POST as forgotPassword } from "@/app/api/v1/auth/forgot-password/route";
import { POST as openTicket } from "@/app/api/v1/help/ticket/route";
import { sendRawEmail } from "@/lib/email";
import { authorizeCredentials, LoginRateLimited } from "@/lib/credentials-login";
import { evaluateLinks, recordSighting } from "@/lib/fraud/signals";
import { createFundedTask } from "@/lib/ledger/flows/tasks";

let db: Awaited<ReturnType<typeof startTestDb>>;

beforeAll(async () => {
  db = await startTestDb("taskhub_shared_demo_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([Withdrawal.deleteMany({}), WorkerApplication.deleteMany({}), DeviceSighting.deleteMany({}), FraudFlag.deleteMany({}), SupportTicket.deleteMany({})]);
  resetRateLimits();
  sent.length = 0;
});

const send = (method: "POST" | "PATCH", path: string, body: unknown) =>
  new NextRequest(`https://app.test${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function signIn(email: string, role: "worker" | "buyer" = "worker") {
  const user = await User.create({ name: "Worker", email, role, coins: 1000, passwordHash: await bcrypt.hash("121212", 4) });
  authMock.mockResolvedValue({ user: { id: String(user._id), role, name: "Worker", email } });
  return user._id;
}
const DEMO = "worker@taskhub.com";
const OWN = "somebody@example.test";

describe("isSharedDemoEmail", () => {
  it("knows the accounts behind the login buttons and the demo seed, in any spelling", () => {
    for (const a of DEMO_ACCOUNTS) expect(isSharedDemoEmail(a.email)).toBe(true);
    expect(isSharedDemoEmail(" Worker@TaskHub.com ")).toBe(true);
    expect(isSharedDemoEmail("worker1@demo.taskhub.local")).toBe(true);
  });

  it("does not take in anybody else", () => {
    for (const e of [OWN, "a.worker@taskhub.com", "worker@taskhub.com.example.test", "x@notdemo.taskhub.local.example.test", "", null, undefined])
      expect(isSharedDemoEmail(e)).toBe(false);
  });
});

describe("a shared demo account", () => {
  it("keeps its password", async () => {
    const id = await signIn(DEMO);
    const res = await changePassword(send("POST", "/api/v1/user/change-password", { currentPassword: "121212", newPassword: "mine-now" }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("DEMO_ACCOUNT_SHARED");
    expect(await bcrypt.compare("121212", (await User.findById(id))!.passwordHash!)).toBe(true);
  });

  it("keeps its name and photo", async () => {
    const id = await signIn("buyer@taskhub.com", "buyer");
    const res = await changeProfile(send("PATCH", "/api/v1/user/profile", { name: "Rude words", image: "https://example.test/x.png" }));
    expect(res.status).toBe(403);
    const user = await User.findById(id);
    expect(user!.name).toBe("Worker");
    expect(user!.photoUrl ?? "").not.toContain("example.test");
  });

  it("cannot ask for a withdrawal, so no visitor leaves a phone number behind", async () => {
    await signIn(DEMO);
    const res = await requestWithdrawal(send("POST", "/api/v1/withdrawals", { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01700000000" }), undefined);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("DEMO_NO_PERSONAL_DETAILS");
    expect(await Withdrawal.countDocuments()).toBe(0);
    expect((await User.findOne({ email: DEMO }))!.coins).toBe(1000);
  });

  it("cannot fill in the worker application, which asks for a name, a number and an ID photo", async () => {
    await signIn(DEMO);
    const step = (name: string, body: unknown) =>
      saveStep(new NextRequest(`https://app.test/api/v1/worker/application/step/${name}`, { method: "PUT", body: JSON.stringify(body) }), { params: Promise.resolve({ step: name }) });
    const form = new FormData();
    form.set("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "id.jpg", { type: "image/jpeg" }));
    const answers = [
      await step("profile", { fullName: "A Visitor", country: "Bangladesh" }),
      await step("payout", { paymentSystem: "bkash", accountNumber: "01700000000" }),
      await uploadDocument(new NextRequest("https://app.test/api/v1/worker/application/document?kind=id", { method: "POST", body: form })),
      await submitApplication(),
    ];
    for (const res of answers) {
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("DEMO_NO_PERSONAL_DETAILS");
    }
    expect(await WorkerApplication.countDocuments()).toBe(0);
  });

  it("shows the numbers of earlier withdrawals masked, and everybody else their own in full", async () => {
    const list = async (email: string) => {
      const workerId = await signIn(email);
      await Withdrawal.create({ workerId, workerEmail: email, workerName: "Worker", coinRequested: 200, amount: 10, paymentSystem: "bkash", accountNumber: "01700000123", status: "approved" });
      const body = await (await listWithdrawals(new NextRequest("https://app.test/api/v1/withdrawals"))).json();
      return body.withdrawals.map((w: { accountNumber: string }) => w.accountNumber);
    };
    expect(await list(DEMO)).toEqual(["017•••••123"]);
    expect(await list(OWN)).toEqual(["01700000123"]);
  });

  it("gives every visitor an allowance of their own, while an ordinary account has one wherever it signs in from", async () => {
    const ask = async (ip: string) =>
      (await openTicket(new NextRequest("https://app.test/api/v1/help/ticket", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip }, body: JSON.stringify({ message: "Can a person help me?" }) }))).status;
    for (const [email, secondVisitor] of [[DEMO, 201], [OWN, 429]] as const) {
      await signIn(email);
      for (let i = 0; i < 5; i++) expect(await ask("203.0.113.5")).toBe(201);
      expect(await ask("203.0.113.5")).toBe(429);
      expect(await ask("203.0.113.6")).toBe(secondVisitor);
    }
  });

  it("gets no email: its address is on a domain that is not ours, and a reset link would hand the account over", async () => {
    await signIn(DEMO);
    const res = await forgotPassword(send("POST", "/api/v1/auth/forgot-password", { email: DEMO }));
    expect(res.status).toBe(200);
    await sendRawEmail({ to: DEMO, subject: "s", html: "h" });
    expect(sent).toEqual([]);
  });
});

describe("signing in to a shared demo account", () => {
  const visitor = (email: string, password: string, device = "visitor-device-1") =>
    authorizeCredentials({ email, password }, { headers: new Headers({ "x-device-id": device, "x-forwarded-for": "203.0.113.5" }) });

  it("still works after somebody typed wrong passwords, while an ordinary account is locked after five", async () => {
    await signIn(DEMO);
    await signIn(OWN);
    for (const email of [DEMO, OWN]) for (let i = 0; i < 5; i++) expect(await visitor(email, "wrong")).toBeNull();
    expect((await visitor(DEMO, "121212"))?.email).toBe(DEMO);
    await expect(visitor(OWN, "121212")).rejects.toThrow(LoginRateLimited);
  });

  it("links nobody: a visitor can try both demo roles and then use an account of their own", async () => {
    const workerId = await signIn(DEMO);
    const buyerId = await signIn("buyer@taskhub.com", "buyer");
    await signIn(OWN);
    const task = await createFundedTask({ buyerId: String(buyerId), buyerName: "B", buyerEmail: "buyer@taskhub.com", data: taskInput({ requiredWorkers: 2, payableAmount: 5 }) });
    if (!task.ok) throw new Error("setup failed");
    await createPendingSubmission(task.task, workerId);
    for (const email of [DEMO, "buyer@taskhub.com", OWN]) expect(await visitor(email, "121212")).not.toBeNull();
    expect(await DeviceSighting.countDocuments()).toBe(1); // only the visitor's own account
    expect(await FraudFlag.countDocuments()).toBe(0);

    // Sightings from before this rule do not count either.
    for (const id of [workerId, buyerId]) await recordSighting(String(id), new Headers({ "x-device-id": "visitor-device-1" }), "login");
    for (const u of await User.find().lean()) await evaluateLinks(String(u._id));
    expect(await FraudFlag.countDocuments()).toBe(0);
  });
});

describe("everybody else", () => {
  it("can still change a password and a name, withdraw, and get the emails", async () => {
    const id = await signIn(OWN);
    expect((await changePassword(send("POST", "/api/v1/user/change-password", { currentPassword: "121212", newPassword: "mine-now" }))).status).toBe(200);
    expect(await bcrypt.compare("mine-now", (await User.findById(id))!.passwordHash!)).toBe(true);
    expect((await changeProfile(send("PATCH", "/api/v1/user/profile", { name: "New name" }))).status).toBe(200);
    expect((await User.findById(id))!.name).toBe("New name");
    expect((await requestWithdrawal(send("POST", "/api/v1/withdrawals", { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01700000000" }), undefined)).status).toBe(201);
    expect((await forgotPassword(send("POST", "/api/v1/auth/forgot-password", { email: OWN }))).status).toBe(200);
    expect(sent.map((m) => m.to)).toEqual([OWN, OWN]);
  });
});
