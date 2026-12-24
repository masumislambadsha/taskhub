import { expect, test, type Page } from "./fixtures";
import { db, register, signedIn, userDoc } from "./helpers";

/**
 * Buyer top-up through the fake bKash and SSLCommerz APIs that run.ts starts (see docs/e2e.md). The app's real
 * code runs: it creates the payment with the gateway, the browser goes to the gateway's page, and coins are
 * credited only after the app asks the gateway whether the payment is complete. The 150-coin package costs
 * $10, which the app charges as 1,100 BDT.
 */
const gatewayButton = (page: Page, gateway: "bkash" | "sslcommerz") => page.locator("div.flex.gap-3.flex-wrap > button").nth(gateway === "bkash" ? 1 : 2);

async function startPayment(page: Page, gateway: "bkash" | "sslcommerz") {
  await page.goto("/buyer/coins");
  await gatewayButton(page, gateway).click();
  await page.getByRole("button", { name: "Buy Now" }).nth(1).click();
  await page.waitForURL(/\/pay\//);
}

async function eventOf(provider: string) {
  return (await db()).collection("paymentevents").find({ provider }).sort({ receivedAt: -1 }).next();
}

test("a buyer pays with bKash: coins arrive once, a repeated callback adds nothing, and cancelling credits nothing", async ({ browser, request }) => {
  test.skip(process.env.E2E_REAL_BKASH === "1", "this test pays on the fake bKash; bkash-real.spec.ts covers the real sandbox");
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);

  // Cancel first: the buyer leaves the bKash page, nothing is credited and the payment stays pending.
  await startPayment(b.page, "bkash");
  await expect(b.page.getByRole("heading", { name: "Fake bKash checkout" })).toBeVisible();
  await expect(b.page.getByText("1100.00 BDT")).toBeVisible();
  await b.page.getByRole("button", { name: "Cancel payment" }).click();
  await b.page.waitForURL(/\/buyer\/coins/);
  expect((await userDoc(buyer.email))?.coins).toBe(50);
  expect(await (await db()).collection("payments").countDocuments({ userEmail: buyer.email, status: "success" })).toBe(0);

  // Pay: bKash sends the browser back to /api/bkash/callback, which executes the payment with bKash and credits it.
  await startPayment(b.page, "bkash");
  await b.page.getByRole("button", { name: "Confirm payment" }).click();
  await expect(b.page.getByText("150 coins added to your account!")).toBeVisible();
  await expect.poll(async () => (await userDoc(buyer.email))?.coins).toBe(200);
  const paid = await (await db()).collection("payments").findOne({ userEmail: buyer.email, gateway: "bkash", status: "success" });
  expect(paid).toMatchObject({ coinsPurchased: 150, currency: "bdt" });
  expect(String(paid!.gatewayTransactionId)).toMatch(/^E2E/);

  // Exactly once: the same callback delivered again (a refresh, a retry) adds nothing, and still tells the buyer that they
  // paid, although bKash refuses to execute a payment twice.
  const event = await eventOf("bkash");
  const again = await b.page.request.get(`/api/bkash/callback?paymentID=${event!.eventId}&status=success`, { maxRedirects: 0 });
  expect(new URL(again.headers()["location"]).search).toBe(`?success=1&paymentId=${paid!._id}`);
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await (await db()).collection("payments").countDocuments({ userEmail: buyer.email, status: "success" })).toBe(1);

  await b.context.close();
});

test("a buyer pays with SSLCommerz: coins arrive once, a replayed IPN adds nothing, a forged one is refused, failing credits nothing", async ({ browser, request }) => {
  test.skip(process.env.E2E_REAL_SSLCOMMERZ === "1", "this test pays on the fake SSLCommerz; sslcommerz-real.spec.ts covers the real sandbox");
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);

  // Failing: the gateway sends the browser to fail_url, which the app does not treat as paid.
  await startPayment(b.page, "sslcommerz");
  await expect(b.page.getByRole("heading", { name: "Fake SSLCommerz checkout" })).toBeVisible();
  await expect(b.page.getByText("1100.00 BDT")).toBeVisible();
  await b.page.getByRole("button", { name: "Fail payment" }).click();
  await b.page.waitForURL(/\/buyer\/coins/);
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  // Paying: the gateway's IPN and the browser's success redirect both arrive; coins are credited once.
  await startPayment(b.page, "sslcommerz");
  await b.page.getByRole("button", { name: "Pay now" }).click();
  await expect.poll(async () => (await userDoc(buyer.email))?.coins).toBe(200);
  await b.page.waitForURL(/\/buyer\/coins/);
  const paid = await (await db()).collection("payments").findOne({ userEmail: buyer.email, gateway: "sslcommerz", status: "success" });
  expect(paid).toMatchObject({ coinsPurchased: 150, currency: "bdt" });
  const tranId = String(paid!._id);
  const valId = String((await eventOf("sslcommerz"))!.payload.val_id);

  // Exactly once: replaying the IPN adds nothing.
  const replay = await b.page.request.post("/api/sslcommerz/ipn", { form: { tran_id: tranId, val_id: valId, status: "VALID" } });
  expect(replay.status()).toBe(200);
  expect((await userDoc(buyer.email))?.coins).toBe(200);

  // A forged IPN: a second payment is left unpaid, and an IPN names it with a made-up val_id and with the val_id of
  // the first payment. The app asks SSLCommerz, which does not know the first, and says the other is a different payment.
  await startPayment(b.page, "sslcommerz");
  const second = (await (await db()).collection("payments").find({ userEmail: buyer.email, gateway: "sslcommerz", status: "pending" }).toArray()).at(-1)!;
  for (const forged of ["E2EVAL-made-up", valId]) {
    await b.page.request.post("/api/sslcommerz/ipn", { form: { tran_id: String(second._id), val_id: forged, status: "VALID" } });
  }
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await (await db()).collection("payments").countDocuments({ userEmail: buyer.email, status: "success" })).toBe(1);

  await b.context.close();
});

test("a buyer who uses Bangla comes back from SSLCommerz in Bangla and on the same device", async ({ browser, request }) => {
  test.skip(process.env.E2E_REAL_SSLCOMMERZ === "1", "this test pays on the fake SSLCommerz; sslcommerz-real.spec.ts covers the real sandbox");
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  const deviceCookie = async () => (await b.context.cookies()).find((c) => c.name === "th_device")?.value;
  const device = await deviceCookie();
  expect(device).toBeTruthy();
  expect((await b.page.request.post("/api/v1/locale", { data: { locale: "bn" } })).ok()).toBe(true);

  // SSLCommerz returns the buyer with a form post from its own site, and browsers leave our cookies out of that.
  await b.page.goto("/buyer/coins");
  await gatewayButton(b.page, "sslcommerz").click();
  await b.page.getByRole("button", { name: "এখনই কিনুন" }).nth(1).click();
  await b.page.getByRole("button", { name: "Pay now" }).click();
  await expect(b.page.getByText("পেমেন্ট সফল হয়েছে! কয়েন যোগ হয়েছে।")).toBeVisible();
  await expect(b.page.locator("html")).toHaveAttribute("lang", "bn");
  expect(await deviceCookie()).toBe(device);

  await b.context.close();
});
