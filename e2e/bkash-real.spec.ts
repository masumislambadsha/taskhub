import { expect, test, type Page } from "./fixtures";
import { register, signedIn, userDoc } from "./helpers";
import { SANDBOX_PAGES } from "./payments-mode";
import { newestPayment, reportPage, topupCount, typeSecret } from "./sandbox-page";

/**
 * A buyer pays on bKash's REAL sandbox page (test wallets, no money moves). Only runs with `E2E_REAL_BKASH=1` and the
 * sandbox values (see e2e/payments-mode.ts and docs/e2e.md); otherwise it is skipped, so CI never needs them. What it
 * adds over topup-bd.spec.ts, which uses a fake: the real token, create and execute calls, the real hosted page with its
 * number, code and PIN steps, and what bKash really answers when the same payment is executed twice.
 */
test.skip(process.env.E2E_REAL_BKASH !== "1", "needs E2E_REAL_BKASH=1 and the bKash sandbox values (docs/e2e.md)");
test.use({ trace: "off", screenshot: "off" });
test.setTimeout(420_000);

let page: Page | undefined;
// Playwright needs the empty object: the first argument is where fixtures go.
test.afterEach(async ({}, testInfo) => reportPage(page, testInfo));

/** Starts a top-up of 10 coins ($1, charged as 110 BDT: the wallets are shared and hold little) and waits for bKash's page. */
async function startPayment(page: Page) {
  await page.goto("/buyer/coins");
  await page.getByRole("button", { name: "bKash" }).click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  // Nothing is typed anywhere but on the sandbox's own page.
  await expect.poll(() => new URL(page.url()).origin, { message: "bKash's sandbox page", timeout: 60_000 }).toBe(SANDBOX_PAGES.bkash);
}

/** bKash's own sandbox page: account number, code, PIN. Resolves with the address bKash sends the browser back to, and why it failed, if it did. */
async function payWith(page: Page, wallet: string): Promise<{ callback: URL; reason: string }> {
  const confirm = page.getByRole("button", { name: "Confirm" });
  const back = page.waitForRequest((r) => new URL(r.url()).pathname === "/api/bkash/callback", { timeout: 180_000 });
  const failed = page.getByText("Payment Failed").locator("xpath=..");
  let reason = "";
  void failed.innerText({ timeout: 180_000 }).then((t) => (reason = t.replace(/\s+/g, " ")), () => undefined);

  await typeSecret(page, page.locator("#WALLET").or(page.getByRole("textbox", { name: /^Your bKash Account Number/ })), wallet);
  await confirm.click();
  await typeSecret(page, page.locator("#OTP").or(page.getByRole("textbox", { name: /Verification Code/ })), process.env.BKASH_TEST_OTP!);
  await confirm.click();
  await typeSecret(page, page.locator("#PIN").or(page.getByRole("textbox", { name: /^Enter PIN/ })), process.env.BKASH_TEST_PIN!);
  await confirm.click();
  return { callback: new URL((await back).url()), reason };
}

test("cancelling on bKash's sandbox page credits nothing", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  page = b.page;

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
  page = b.page;

  // The published sandbox wallets are shared by every bKash developer, so any of them can be locked or empty today. A
  // payment that fails that way must credit nothing; then the next wallet is tried.
  const wallets = process.env.BKASH_TEST_WALLETS!.split(",").map((w) => w.trim());
  const refused: string[] = [];
  let callback: URL | undefined;
  for (const [i, wallet] of wallets.entries()) {
    await startPayment(b.page);
    // Nothing is credited before the payment, even if the browser asks.
    const early = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId: String((await newestPayment(buyer.email))!._id) } });
    expect((await early.json()).status).toBe("pending");
    const result = await payWith(b.page, wallet);
    if (result.callback.searchParams.get("status") === "success") {
      callback = result.callback;
      break;
    }
    refused.push(`wallet ${i + 1}: ${result.reason || "no reason shown"}`);
    await expect(b.page.getByText("Payment cancelled.")).toBeVisible({ timeout: 60_000 });
    expect((await userDoc(buyer.email))?.coins).toBe(50);
  }
  if (refused.length) console.log(`bKash refused ${refused.length} of its sandbox wallets: ${refused.join("; ")}`);
  if (!callback) throw new Error("No sandbox wallet in BKASH_TEST_WALLETS could pay (reasons above). That is the state of bKash's shared test wallets, not of this app: add another wallet.");

  // bKash sent the browser back; the app executed the payment with bKash and shows the result.
  await expect(b.page.getByText("10 coins added to your account!")).toBeVisible({ timeout: 60_000 });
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
