import type { Frame, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { db, register, signedIn, userDoc } from "./helpers";

/**
 * Nightly: a buyer pays with Stripe's REAL test mode (card 4242 4242 4242 4242, no money moves). Only runs with
 * `E2E_REAL_STRIPE=1` and a test key (see e2e/stripe-mode.ts and .github/workflows/stripe-nightly.yml); otherwise it
 * is skipped, so CI and local runs never need a key. What it adds over topup.spec.ts, which uses the fake API: the
 * real Checkout Session create and retrieve calls, the real hosted page and the real return to the app.
 *
 * First run against Stripe (23 Dec 2026) found that the hosted page no longer has plain `#cardNumber`-style fields: the
 * card, contact and billing inputs live in a Stripe Elements iframe and are found by their accessible names ("Card
 * number", "Expiration (MM/YY)", "Security code", "Name on card", "ZIP code"), and the page offers Link ("Save my
 * information for faster checkout"), which would ask for a phone number, so the test turns it off. Stripe changes this
 * page without notice; if the nightly run fails here, look at the uploaded report first.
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

  // The hosted page: the Stripe test card, any future date, any CVC. The inputs are inside an Elements iframe.
  const page = b.page;
  const card = await stripeCardFrame(page);
  const email = card.getByRole("textbox", { name: "Email" });
  if (await email.count()) await email.fill(buyer.email);
  await card.getByRole("textbox", { name: "Card number" }).fill("4242424242424242");
  await card.getByRole("textbox", { name: /Expiration/ }).fill("12 / 34");
  await card.getByRole("textbox", { name: "Security code" }).fill("123");
  const name = card.getByRole("textbox", { name: "Name on card" });
  if (await name.count()) await name.fill("E2E Buyer");
  const zip = card.getByRole("textbox", { name: /ZIP|Postal/i });
  if (await zip.count()) await zip.fill("10001");
  // Link ("save my information") would ask for a phone number; this test does not want an account at Link.
  const save = card.getByRole("checkbox", { name: /Save my information/i });
  if ((await save.count()) && (await save.isChecked())) await save.uncheck();
  // The Pay button is inside the same frame (accessible name exactly "Pay"; the Link button is "Pay securely with Link").
  await card.getByRole("button", { name: "Pay", exact: true }).click();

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

/** The Stripe Elements frame that holds the card form: the one in which the "Card number" input exists. */
async function stripeCardFrame(page: Page): Promise<Frame> {
  let found: Frame | undefined;
  await expect
    .poll(
      async () => {
        for (const frame of page.frames()) {
          if (frame === page.mainFrame()) continue;
          if ((await frame.getByRole("textbox", { name: "Card number" }).count()) > 0) {
            found = frame;
            return true;
          }
        }
        return false;
      },
      { timeout: 60_000, message: "Stripe's card form (an iframe with a 'Card number' input) did not appear" },
    )
    .toBe(true);
  return found!;
}
