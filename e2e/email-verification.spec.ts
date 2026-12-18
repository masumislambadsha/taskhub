import { expect, test } from "@playwright/test";
import { approveWorker, mailTo, PASSWORD, register, signedIn, unique, userDoc, verificationToken } from "./helpers";

/**
 * Email verification at sign-up (docs/security-review-2.md, "registration never verifies the address"): a new password
 * account has no coins and cannot earn, withdraw or top up until the emailed link is opened. The mail is read from the
 * fake Resend that run.ts starts.
 */
test("a new worker signs up, is held until the link is opened, can ask for a new link, and then gets the sign-up coins", async ({ browser, request }) => {
  const worker = await register(request, "worker", "verify", undefined, { verify: false });
  await approveWorker(worker.email); // the admin's ID check is a separate gate; only the email is under test here
  expect(await userDoc(worker.email)).toMatchObject({ coins: 0, emailVerificationRequired: true });
  const first = await verificationToken(worker.email);

  // Signed in, an unverified worker sees the banner and the server refuses what earns or pays out.
  const w = await signedIn(browser, worker);
  const banner = w.page.getByTestId("email-verification-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Confirm your email address");
  const submit = await w.page.request.post("/api/v1/submissions", {
    data: { taskId: "0123456789abcdef01234567", details: "I did all of it, here is the proof." },
    headers: { "idempotency-key": unique("sub") },
  });
  expect(submit.status()).toBe(403);
  expect(await submit.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
  const withdraw = await w.page.request.post("/api/v1/withdrawals", {
    data: { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01712345678" },
    headers: { "idempotency-key": unique("wd") },
  });
  expect(withdraw.status()).toBe(403);
  expect(await withdraw.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });

  // "Send the link again" sends a new mail, and the first link stops working.
  await banner.getByRole("button", { name: "Send the link again" }).click();
  await expect(w.page.getByText("A new link is on its way.")).toBeVisible();
  await expect.poll(async () => (await verificationToken(worker.email)) !== first).toBe(true);
  const second = await verificationToken(worker.email);
  const stale = await request.post("/api/v1/auth/verify-email", { data: { token: first } });
  expect(stale.status()).toBe(400);

  // Opening the new link in the browser confirms the address.
  await w.page.goto(`/verify-email?token=${second}`);
  await expect(w.page.getByRole("heading", { name: "Email confirmed" })).toBeVisible();
  expect(await userDoc(worker.email)).toMatchObject({ coins: 10 });
  expect((await userDoc(worker.email))?.emailVerifiedAt).toBeTruthy();

  // The link works once; the banner is gone; the guard no longer answers EMAIL_NOT_VERIFIED.
  await w.page.goto(`/verify-email?token=${second}`);
  await expect(w.page.getByRole("heading", { name: "This link did not work" })).toBeVisible();
  expect(await userDoc(worker.email)).toMatchObject({ coins: 10 }); // not paid twice
  await w.page.goto("/worker/dashboard");
  await expect(w.page.getByTestId("email-verification-banner")).toHaveCount(0);
  const after = await w.page.request.post("/api/v1/withdrawals", {
    data: { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01712345678" },
    headers: { "idempotency-key": unique("wd") },
  });
  expect((await after.json()).code).not.toBe("EMAIL_NOT_VERIFIED");
  await w.context.close();
});

test("an unverified buyer cannot top up, and the email and banner follow the language", async ({ browser, request }) => {
  const id = unique("verify-bn");
  const email = `${id}@e2e.test`;
  const res = await request.post("/api/v1/auth/register", {
    data: { name: `E2E ${id}`, email, password: PASSWORD, confirmPassword: PASSWORD, role: "buyer" },
    headers: { "x-device-id": `e2e-device-${id}`, "accept-language": "bn" },
  });
  expect(res.status(), await res.text()).toBe(201);
  const mail = await mailTo(email, "টাস্কহাব");
  expect(mail.subject).toBe("আপনার টাস্কহাব ইমেইল ঠিকানা নিশ্চিত করুন");

  const b = await signedIn(browser, { name: `E2E ${id}`, email, role: "buyer" });
  await b.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await b.page.goto("/buyer/dashboard");
  await expect(b.page.getByTestId("email-verification-banner")).toContainText("ইমেইল ঠিকানা নিশ্চিত করুন");
  const top = await b.page.request.post("/api/v1/payments/create-session", {
    data: { packageId: "pkg_10", gateway: "stripe" },
    headers: { "idempotency-key": unique("top") },
  });
  expect(top.status()).toBe(403);
  expect(await top.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });

  // Confirmed through the link, the buyer gets the 50 starter coins.
  await b.page.goto(`/verify-email?token=${await verificationToken(email, "আপনার টাস্কহাব ইমেইল ঠিকানা নিশ্চিত করুন")}`);
  await expect(b.page.getByRole("heading", { name: "ইমেইল নিশ্চিত হয়েছে" })).toBeVisible();
  expect(await userDoc(email)).toMatchObject({ coins: 50 });
  await b.context.close();
});

test("a taken address gets the same sign-up answer and its owner is emailed instead", async ({ request }) => {
  const owner = await register(request, "worker", "taken");
  const again = await request.post("/api/v1/auth/register", {
    data: { name: "Someone Else", email: owner.email, password: PASSWORD, confirmPassword: PASSWORD, role: "buyer" },
    headers: { "x-device-id": `e2e-device-${unique("again")}` },
  });
  expect(again.status()).toBe(201);
  expect(await again.json()).toEqual({ ok: true, verificationRequired: true });
  const mail = await mailTo(owner.email, "Someone tried to sign up");
  expect(mail.html).toContain("already");
  expect(await userDoc(owner.email)).toMatchObject({ role: "worker", coins: 10 }); // the account was not touched
});
