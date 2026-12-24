import { expect, test, type Page } from "./fixtures";
import { register, signedIn, userDoc } from "./helpers";
import { SANDBOX_PAGES } from "./payments-mode";
import { newestPayment, paymentEvent, reportPage, topupCount, typeSecret } from "./sandbox-page";

/**
 * A buyer pays on bKash's REAL sandbox page (test wallets, no money moves). Only runs with `E2E_REAL_BKASH=1` and the
 * sandbox values (see e2e/payments-mode.ts and docs/e2e.md); otherwise it is skipped, so CI never needs them. What it
 * adds over topup-bd.spec.ts, which uses a fake: the real token, create and execute calls, the real hosted page with its
 * number, code and PIN steps, and what bKash really answers when the same payment is executed twice.
 */
test.skip(process.env.E2E_REAL_BKASH !== "1", "needs E2E_REAL_BKASH=1 and the bKash sandbox values (docs/e2e.md)");
// No trace or screenshot: they would hold what is typed (see sandbox-page.ts). A field that is gone fails in a minute.
test.use({ trace: "off", screenshot: "off", actionTimeout: 60_000 });
test.setTimeout(420_000);

let current: Page | undefined;
test.afterEach(async ({}, testInfo) => reportPage(current, testInfo));

/** Starts a top-up of 10 coins ($1, charged as 110 BDT: the wallets are shared and hold little) and waits for bKash's page. */
async function startPayment(page: Page) {
  await page.goto("/buyer/coins");
  await page.getByRole("button", { name: "bKash" }).click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  // Nothing is typed anywhere but on the sandbox's own page.
  await expect.poll(() => new URL(page.url()).origin, { message: "bKash's sandbox page", timeout: 60_000 }).toBe(SANDBOX_PAGES.bkash);
}

/** bKash's own sandbox page: account number, code, PIN. Resolves with the address bKash sends the browser back to and, if it refused, why. */
async function payWith(page: Page, wallet: string): Promise<{ callback: URL; reason: string }> {
  const confirm = page.getByRole("button", { name: "Confirm" });
  await typeSecret(page, page.locator("#WALLET").or(page.getByRole("textbox", { name: /^Your bKash Account Number/ })), wallet);
  await confirm.click();
  await typeSecret(page, page.locator("#OTP").or(page.getByRole("textbox", { name: /Verification Code/ })), process.env.BKASH_TEST_OTP!);
  await confirm.click();
  await typeSecret(page, page.locator("#PIN").or(page.getByRole("textbox", { name: /^Enter PIN/ })), process.env.BKASH_TEST_PIN!);
  // A refusal is shown for five seconds before bKash sends the browser back.
  const refusal = page.getByText("Payment Failed").locator("xpath=..").innerText().catch(() => "no reason shown");
  const [request] = await Promise.all([page.waitForRequest((r) => new URL(r.url()).pathname === "/api/bkash/callback", { timeout: 60_000 }), confirm.click()]);
  const callback = new URL(request.url());
  return { callback, reason: callback.searchParams.get("status") === "success" ? "" : (await refusal).replace(/\s+/g, " ").replace(/ Redirecting.*/, "") };
}

test("cancelling on bKash's sandbox page credits nothing", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  current = b.page;

  await startPayment(b.page);
  await b.page.getByRole("button", { name: "Cancel" }).click();
  await b.page.getByRole("button", { name: "Yes" }).click();
  await expect(b.page.getByText("Payment cancelled.")).toBeVisible({ timeout: 60_000 });

  const payment = await newestPayment(buyer.email);
  expect(payment).toMatchObject({ status: "pending", gateway: "bkash", coinsPurchased: 10 });
  expect(await topupCount(String(payment!._id))).toBe(0);
  expect((await userDoc(buyer.email))?.coins).toBe(50);
  await b.context.close();
});

test("a buyer pays on bKash's sandbox page and the coins arrive exactly once", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  current = b.page;

  // The published sandbox wallets are shared by every bKash developer, so any of them can be locked or empty today, and
  // bKash can still refuse the money after its page said yes (the same amount from the same wallet a few minutes ago). A
  // payment that fails must credit nothing; then the next wallet is tried.
  const wallets = process.env.BKASH_TEST_WALLETS!.split(",").map((w) => w.trim());
  const refused: string[] = [];
  let callback: URL | undefined;
  for (const [i, wallet] of wallets.entries()) {
    await startPayment(b.page);
    // Nothing is credited before the payment, even if the browser asks.
    const early = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId: String((await newestPayment(buyer.email))!._id) } });
    expect((await early.json()).status).toBe("pending");

    const attempt = await payWith(b.page, wallet);
    const added = b.page.getByText("10 coins added to your account!");
    const notPaid = b.page.getByText(/Payment cancelled\.|Payment is still being confirmed/);
    await expect(added.or(notPaid)).toBeVisible({ timeout: 60_000 });
    if (await added.isVisible()) {
      callback = attempt.callback;
      break;
    }
    if (attempt.callback.searchParams.get("status") === "success") {
      // Only bKash's own answer may be the reason, not a check of ours that failed.
      const event = await paymentEvent(attempt.callback.searchParams.get("paymentID")!);
      expect(["not_paid", "unconfirmed"]).toContain(event?.outcome);
      attempt.reason = `accepted on the page, then not executed (${event?.outcome})`;
    }
    refused.push(`wallet ${i + 1}: ${attempt.reason}`);
    expect((await userDoc(buyer.email))?.coins).toBe(50);
  }
  if (refused.length) console.log(`bKash took no money from ${refused.length} of its sandbox wallets: ${refused.join("; ")}`);
  if (!callback) throw new Error("No sandbox wallet in BKASH_TEST_WALLETS could pay (reasons above). That is the state of bKash's shared test wallets, not of this app: wait a few minutes or add another wallet.");

  // bKash sent the browser back and the app executed the payment with bKash.
  const payment = await newestPayment(buyer.email);
  const paymentId = String(payment!._id);
  expect(payment).toMatchObject({ status: "success", gateway: "bkash", coinsPurchased: 10, creditedVia: "bkash" });
  expect(payment!.gatewayTransactionId, "bKash's transaction ID").toMatch(/^[A-Z0-9]{8,}$/);
  expect((await userDoc(buyer.email))?.coins).toBe(60);
  expect(await topupCount(paymentId)).toBe(1);

  // Exactly once: bKash's callback delivered again (a refresh, a retry). bKash refuses to execute a payment twice, but
  // the buyer has paid, so the app must still say so, and add nothing.
  const again = await b.page.request.get(callback.toString(), { maxRedirects: 0 });
  expect(new URL(again.headers()["location"]).search).toBe(`?success=1&paymentId=${paymentId}`);
  const confirm = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId } });
  expect(await confirm.json()).toEqual({ status: "success", coins: 10 });
  expect((await userDoc(buyer.email))?.coins).toBe(60);
  expect(await topupCount(paymentId)).toBe(1);

  await b.context.close();
});
