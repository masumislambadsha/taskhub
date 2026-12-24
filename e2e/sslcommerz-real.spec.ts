import { expect, test, type Page } from "./fixtures";
import { register, signedIn, userDoc } from "./helpers";
import { SANDBOX_PAGES } from "./payments-mode";
import { newestPayment, reportPage, topupCount, typeSecret } from "./sandbox-page";

/**
 * A buyer pays on SSLCommerz's REAL sandbox page (a test card, no money moves). Only runs with `E2E_REAL_SSLCOMMERZ=1`
 * and the sandbox values (see e2e/payments-mode.ts and docs/e2e.md); otherwise it is skipped, so CI never needs them.
 * What it adds over topup-bd.spec.ts, which uses a fake: the real session and validation calls, the real hosted page and
 * bank page, and the real return, a form POST from another site.
 *
 * Only that browser return is tested. SSLCommerz also calls the app's server (the IPN), but it cannot reach localhost;
 * topup-bd.spec.ts covers the IPN with the fake.
 */
test.skip(process.env.E2E_REAL_SSLCOMMERZ !== "1", "needs E2E_REAL_SSLCOMMERZ=1 and the SSLCommerz sandbox values (docs/e2e.md)");
// No trace or screenshot: they would hold what is typed (see sandbox-page.ts). A field that is gone fails in a minute.
test.use({ trace: "off", screenshot: "off", actionTimeout: 60_000 });
test.setTimeout(240_000);

let current: Page | undefined;
test.afterEach(async ({}, testInfo) => reportPage(current, testInfo));

/** Starts a top-up of 150 coins ($10, charged as 1,100 BDT) and waits for SSLCommerz's page. */
async function startPayment(page: Page) {
  await page.goto("/buyer/coins");
  await page.getByRole("button", { name: "SSLCommerz" }).click();
  await page.getByRole("button", { name: "Buy Now" }).nth(1).click();
  // Nothing is typed anywhere but on the sandbox's own page.
  await expect.poll(() => new URL(page.url()).origin, { message: "SSLCommerz's sandbox page", timeout: 60_000 }).toBe(SANDBOX_PAGES.sslcommerz);
}

/** Fills in the test card and presses Pay, which leads to the sandbox's stand-in for the bank's code page. */
async function submitCard(page: Page) {
  await typeSecret(page, page.getByPlaceholder("Enter Card Number"), process.env.SSLCOMMERZ_TEST_CARD!.replaceAll(" ", ""));
  // Any future date will do, so this never expires.
  await page.getByPlaceholder("MM/YY").fill(`12/${String(new Date().getFullYear() + 3).slice(-2)}`);
  await typeSecret(page, page.getByPlaceholder("CVC/CVV"), process.env.SSLCOMMERZ_TEST_CVV!);
  await page.getByPlaceholder("Card Holder Name").fill("E2E Buyer");
  await page.getByRole("button", { name: /^Pay/ }).click();
  // The sandbox takes any six digits as the bank's one-time code.
  await page.locator("input[name=otp]").fill("111111");
}

test("cancelling, or a payment the bank refuses, credits nothing on SSLCommerz's sandbox", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  current = b.page;

  await startPayment(b.page);
  await b.page.getByRole("link", { name: "Cancel this transaction" }).click();
  await b.page.getByRole("button", { name: "Yes, Cancel" }).click();
  await expect(b.page.getByText("Payment cancelled.")).toBeVisible({ timeout: 60_000 });
  const cancelled = await newestPayment(buyer.email);

  await startPayment(b.page);
  await submitCard(b.page);
  await b.page.getByRole("button", { name: "Failed" }).click();
  await expect(b.page.getByText("Payment cancelled.")).toBeVisible({ timeout: 60_000 });
  const failed = await newestPayment(buyer.email);

  expect(String(failed!._id)).not.toBe(String(cancelled!._id));
  for (const payment of [cancelled, failed]) {
    expect(payment).toMatchObject({ status: "pending", gateway: "sslcommerz", coinsPurchased: 150 });
    expect(await topupCount(String(payment!._id))).toBe(0);
  }
  expect((await userDoc(buyer.email))?.coins).toBe(50);
  await b.context.close();
});

test("a buyer pays on SSLCommerz's sandbox page and the coins arrive exactly once", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  current = b.page;
  const deviceCookie = async () => (await b.context.cookies()).find((c) => c.name === "th_device")?.value;
  const device = await deviceCookie();
  expect(device).toBeTruthy();

  await startPayment(b.page);
  const paymentId = String((await newestPayment(buyer.email))!._id);
  // Nothing is credited before the payment, even if the browser asks.
  const early = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId } });
  expect((await early.json()).status).toBe("pending");
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  await submitCard(b.page);
  const [back] = await Promise.all([
    b.page.waitForRequest((r) => new URL(r.url()).pathname === "/api/sslcommerz/success", { timeout: 60_000 }),
    b.page.getByRole("button", { name: "Success", exact: true }).click(),
  ]);
  const returned = new URLSearchParams(back.postData() ?? "");

  // SSLCommerz sent the browser back; the app asked its validation API and shows the result.
  await expect(b.page.getByText("Payment successful! Coins added.")).toBeVisible({ timeout: 60_000 });
  const payment = await newestPayment(buyer.email);
  expect(payment).toMatchObject({ status: "success", gateway: "sslcommerz", coinsPurchased: 150, creditedVia: "sslcommerz", gatewayValidationId: returned.get("val_id") });
  expect(String(payment!._id)).toBe(paymentId);
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await topupCount(paymentId)).toBe(1);
  // The gateway's post came without our cookies (another site sent it); the app must not have replaced this one.
  expect(await deviceCookie()).toBe(device);

  // Exactly once: the same return delivered again (a refresh, a retry), and the same notice on the IPN address, add nothing.
  const form = { tran_id: returned.get("tran_id")!, val_id: returned.get("val_id")!, status: returned.get("status")! };
  const again = await b.page.request.post("/api/sslcommerz/success", { form, maxRedirects: 0 });
  expect(new URL(again.headers()["location"]).search).toBe(`?status=success&paymentId=${paymentId}`);
  expect((await b.page.request.post("/api/sslcommerz/ipn", { form })).status()).toBe(200);
  const confirm = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId } });
  expect(await confirm.json()).toEqual({ status: "success", coins: 150 });
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await topupCount(paymentId)).toBe(1);

  await b.context.close();
});
