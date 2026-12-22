import { expect, test } from "@playwright/test";
import { createTask, db, register, signedIn, userDoc } from "./helpers";

/**
 * Buyer top-up through the fake Stripe that run.ts starts (see docs/e2e.md). The app's real code runs:
 * it creates a Checkout Session, the browser leaves for the checkout page, and coins are credited only
 * after the app asks "Stripe" whether the session is paid.
 */
test.skip(process.env.E2E_REAL_STRIPE === "1", "this spec pays on the fake Stripe; stripe-real.spec.ts covers the real test mode");

test("a buyer buys 150 coins through the fake payment provider and the coins arrive exactly once", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  // Pick the second package (150 coins, $10) and go to checkout.
  await b.page.goto("/buyer/coins");
  await b.page.getByRole("button", { name: "Buy Now" }).nth(1).click();
  await b.page.waitForURL(/\/pay\/cs_test_e2e_/);
  await expect(b.page.getByRole("heading", { name: "Fake checkout" })).toBeVisible();
  const payment = await (await db()).collection("payments").findOne({ userEmail: buyer.email });
  expect(payment).toMatchObject({ status: "pending", gateway: "stripe", coinsPurchased: 150 });

  // Confirming before paying credits nothing: the server asks the provider, not the browser.
  const early = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId: String(payment!._id) } });
  expect((await early.json()).status).toBe("pending");
  expect((await userDoc(buyer.email))?.coins).toBe(50);

  // Pay: the checkout sends the browser back to the app, which confirms and shows the result.
  await b.page.getByRole("button", { name: "Pay" }).click();
  await expect(b.page.getByText("150 coins added to your account!")).toBeVisible();
  expect((await userDoc(buyer.email))?.coins).toBe(200);

  // Exactly once: confirming again (a reload, a second tab) adds nothing.
  const repeat = await b.page.request.post("/api/v1/payments/confirm", { data: { paymentId: String(payment!._id) } });
  expect((await repeat.json()).status).toBe("success");
  expect((await userDoc(buyer.email))?.coins).toBe(200);
  expect(await (await db()).collection("payments").countDocuments({ userEmail: buyer.email, status: "success" })).toBe(1);

  // The new balance is usable: a task that needs more than the starting 50 coins can now be funded.
  await createTask(b.page, { requiredWorkers: 10, payableAmount: 10 });
  expect((await userDoc(buyer.email))?.coins).toBe(100);

  await b.context.close();
});
