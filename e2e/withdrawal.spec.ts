import { expect, test } from "./fixtures";
import { adminSignedIn, approveWorker, db, grantCoins, mailTo, notificationsOf, register, signedIn, unique, userDoc } from "./helpers";

/**
 * A worker cashes out: request, confirm from the emailed link, an admin (signed in with two-factor)
 * approves and marks it paid, and the worker sees it. Email is read from the test mail catcher that
 * run.ts starts in place of Resend; there is no Mailpit in this stack.
 */
test("worker requests a withdrawal, confirms by email, admin approves and pays it", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  await grantCoins(worker.email, 300);
  const w = await signedIn(browser, worker);

  // Request 200 of the 300 coins: they leave the balance at once (held for the payout).
  const requested = await w.page.request.post("/api/v1/withdrawals", {
    data: { coinRequested: 200, paymentSystem: "bkash", accountNumber: "01712345678" },
    headers: { "idempotency-key": unique("wd") },
  });
  expect(requested.status(), await requested.text()).toBe(201);
  const created = await requested.json();
  expect(created.status).toBe("awaiting_confirmation");
  expect(created.emailed).toBe(true);
  expect((await userDoc(worker.email))?.coins).toBe(100);

  // The confirmation link only exists in the email. Open it as the worker and press the button.
  const mail = await mailTo(worker.email, "Confirm your TaskHub withdrawal");
  const link = /href="([^"]*\/worker\/withdrawals\/confirm\?[^"]*)"/.exec(mail.html)?.[1];
  expect(link, "the email carries the confirmation link").toBeTruthy();
  await w.page.goto(link!);
  await w.page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(w.page.getByText("Confirmed. An admin will review it and pay you.")).toBeVisible();
  const afterConfirm = await (await db()).collection("withdrawals").findOne({ workerEmail: worker.email });
  expect(afterConfirm?.status).toBe("pending");
  expect(afterConfirm?.confirmTokenHash).toBeUndefined();
  const id = String(afterConfirm!._id);

  // The link is single-use: pressing confirm again with the same token changes nothing.
  const token = new URL(link!).searchParams.get("token")!;
  const again = await w.page.request.post(`/api/v1/withdrawals/${id}/confirm`, { data: { token } });
  expect(again.status()).toBe(404);

  // A worker cannot approve their own withdrawal.
  const selfApprove = await w.page.request.patch(`/api/v1/withdrawals/${id}/approve`, { data: { action: "approve" } });
  expect(selfApprove.status()).toBeGreaterThanOrEqual(401);
  expect((await (await db()).collection("withdrawals").findOne({ workerEmail: worker.email }))?.status).toBe("pending");

  // The admin approves, then pays by hand and records the transaction ID.
  const a = await adminSignedIn(browser, request);
  await a.page.goto("/admin/withdrawals");
  await expect(a.page.getByRole("heading", { name: "Manage Withdrawals" })).toBeVisible();
  const approved = await a.page.request.patch(`/api/v1/withdrawals/${id}/approve`, { data: { action: "approve" }, headers: { "idempotency-key": unique("approve") } });
  expect(approved.status(), await approved.text()).toBe(200);
  expect((await approved.json()).status).toBe("approved");
  const paid = await a.page.request.post(`/api/v1/withdrawals/${id}/pay`, { data: { transactionId: "BKASH-E2E-0001" } });
  expect(paid.status(), await paid.text()).toBe(200);
  const final = await (await db()).collection("withdrawals").findOne({ workerEmail: worker.email });
  expect(final?.status).toBe("paid");
  expect(final?.externalTransactionId).toBe("BKASH-E2E-0001");
  expect((await userDoc(worker.email))?.coins).toBe(100); // the coins were taken at the request, not again

  // Paying twice is refused.
  const twice = await a.page.request.post(`/api/v1/withdrawals/${id}/pay`, { data: { transactionId: "BKASH-E2E-0002" } });
  expect(twice.status()).toBe(404);

  // The worker sees "Paid" and was notified at each step.
  await w.page.goto("/worker/withdrawals");
  await expect(w.page.getByText("Paid", { exact: true }).first()).toBeVisible();
  await expect
    .poll(async () => (await notificationsOf(w.page)).map((n) => n.message), { timeout: 30_000 })
    .toEqual(
      expect.arrayContaining([
        expect.stringContaining("is confirmed and waiting for review"),
        expect.stringContaining("has been approved"),
        expect.stringContaining("was paid. Reference: BKASH-E2E-0001"),
      ]),
    );

  await w.context.close();
  await a.context.close();
});

test("the withdrawal form offers the real payout methods, checks a wallet number and sends on Enter", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  await grantCoins(worker.email, 300);
  const { context, page } = await signedIn(browser, worker);
  await page.goto("/worker/withdrawals");

  const method = page.getByLabel("Payment Method");
  await expect(method.locator("option")).toHaveText(["bKash", "Nagad", "Bank transfer"]);
  await method.selectOption({ label: "Nagad" });

  // Typing and pressing Enter, without leaving the field first. A number that is not a mobile number is refused.
  const account = page.getByLabel("Account / Number");
  await account.pressSequentially("0171234");
  await account.press("Enter");
  await expect(page.getByText("Enter the 11-digit mobile number of the account")).toBeVisible();

  await account.pressSequentially("5678");
  await expect(account).toHaveValue("0171 2345 678");
  await account.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("via Nagad");
  await page.getByRole("button", { name: "Yes, withdraw" }).click();
  await expect(page.getByText("Withdrawal request submitted!")).toBeVisible();
  const saved = await (await db()).collection("withdrawals").findOne({ workerEmail: worker.email });
  expect(saved).toMatchObject({ paymentSystem: "nagad", accountNumber: "0171 2345 678", coinRequested: 200, status: "awaiting_confirmation" });
  await context.close();
});
