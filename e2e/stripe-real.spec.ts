import { expect, test } from "@playwright/test";
import { db, register, signedIn, userDoc } from "./helpers";

/**
 * Nightly: a buyer pays with Stripe's REAL test mode (card 4242 4242 4242 4242, no money moves). Only runs with
 * `E2E_REAL_STRIPE=1` and a test key (see e2e/stripe-mode.ts and .github/workflows/stripe-nightly.yml); otherwise it
 * is skipped, so CI and local runs never need a key. What it adds over topup.spec.ts, which uses the fake API: the
 * real Checkout Session create and retrieve calls, the real hosted page and the real return to the app.
 *
 * Not yet run against Stripe by the author (no key was available when it was written): the field selectors below are
 * Stripe's hosted Checkout ids as far as known and may need a first fix when the workflow runs.
 */
test.skip(process.env.E2E_REAL_STRIPE !== "1", "needs E2E_REAL_STRIPE=1 and a Stripe test key");
test.setTimeout(180_000);

test("a buyer pays on Stripe's hosted test checkout and the coins arrive exactly once", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  await b.page.goto("/buyer/coins");
  await b.page.getByRole("button", { name: "Buy Now" }).nth(1).click();
  await b.page.waitForURL(/checkout\.stripe\.com/, { timeout: 60_000 });
  const payment = await (await db()).collection("payments").findOne({ userEmail: buyer.email });
  expect(payment).toMatchObject({ status: "pending", gateway: "stripe", coinsPurchased: 150 });
  expect(String(payment!.stripeSessionId)).toMatch(/^cs_test_/);

  // Nothing is credited before the payment, even if the browser asks.
  const early = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId: String(payment!._id) } });
  expect((await early.json()).status).toBe("pending");
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  // The hosted page: the Stripe test card, any future date, any CVC.
  const page = b.page;
  const email = page.locator("#email");
  if (await email.count()) await email.fill(buyer.email);
  await page.locator("#cardNumber").fill("4242424242424242");
  await page.locator("#cardExpiry").fill("12 / 34");
  await page.locator("#cardCvc").fill("123");
  const name = page.locator("#billingName");
  if (await name.count()) await name.fill("E2E Buyer");
  const zip = page.locator("#billingPostalCode");
  if (await zip.count()) await zip.fill("10001");
  await page.locator('[data-testid="hosted-payment-submit-button"]').click();

  // Stripe sends the browser back; the page confirms with Stripe and shows the result.
  await page.waitForURL(/\/buyer\/coins\?success=1/, { timeout: 120_000 });
  await expect(page.getByText("150 coins added to your account!")).toBeVisible({ timeout: 60_000 });
  expect((await userDoc(buyer.email))?.coins).toBe(200);

  // Exactly once.
  const repeat = await page.request.post("/api/v1/payments/confirm", { data: { paymentId: String(payment!._id) } });
  expect((await repeat.json()).status).toBe("success");
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await (await db()).collection("payments").countDocuments({ userEmail: buyer.email, status: "success" })).toBe(1);

  await b.context.close();
});
