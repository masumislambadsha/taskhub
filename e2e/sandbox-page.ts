/**
 * Helpers for the specs that pay on a real bKash or SSLCommerz sandbox page (bkash-real.spec.ts, sslcommerz-real.spec.ts).
 *
 * This repository is public and so are its workflow logs and artifacts, while the sandbox values are not ours to
 * publish. Playwright writes typed text into step titles, error logs, traces and screenshots, so these specs turn traces
 * and screenshots off, type the values with `typeSecret`, and describe a page that surprised them in redacted text.
 */
import { writeFileSync } from "node:fs";
import type { Locator, Page, TestInfo } from "@playwright/test";
import { expect } from "./fixtures";
import { db } from "./helpers";
import { paymentsMode, redact } from "./payments-mode";

/** Types a value into a field as a keyboard would, through a DevTools command, whose arguments Playwright does not record. */
export async function typeSecret(page: Page, field: Locator, value: string): Promise<void> {
  await field.click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.insertText", { text: value });
  await cdp.detach();
  const digits = (s: string) => s.replace(/\D/g, "").length;
  await expect.poll(async () => digits(await field.inputValue()), { message: "digits in the field" }).toBe(digits(value));
}

/**
 * When a test failed, saves what the gateway's page (still open) looks like as `sandbox-page.txt`: its outline and its
 * fields, which is what a changed selector needs. The values and all digits are blanked. Also printed, so the workflow
 * log is enough to read it.
 */
export async function reportPage(page: Page | undefined, testInfo: TestInfo): Promise<void> {
  if (!page || page.isClosed() || testInfo.status === testInfo.expectedStatus) return;
  const parts: string[] = [];
  for (const frame of page.frames()) {
    const url = new URL(frame.url() || "about:blank");
    const outline = await frame.locator("body").ariaSnapshot({ timeout: 5_000 }).catch(() => "(no outline)");
    const fields = await frame
      .evaluate(() =>
        [...document.querySelectorAll("input, button, select")].map((el) => {
          const copy = el.cloneNode(false) as HTMLElement;
          copy.removeAttribute("value");
          return copy.outerHTML;
        }),
      )
      .catch(() => []);
    parts.push(`== ${url.host}${url.pathname}`, outline, "-- fields", ...fields);
  }
  // Session keys in addresses and hidden fields are long runs of letters and digits.
  const text = redact(parts.join("\n").replace(/[A-Za-z0-9]{24,}/g, "<id>"), paymentsMode(process.env).secrets);
  const file = testInfo.outputPath("sandbox-page.txt");
  writeFileSync(file, text);
  await testInfo.attach("the page when the test failed", { path: file, contentType: "text/plain" });
  console.log(`The page when the test failed:\n${text}`);
}

/** The buyer's newest payment, without `meta` (the gateway's own answer), so a failed check cannot print it. */
export async function newestPayment(email: string) {
  return (await db()).collection("payments").find({ userEmail: email }, { projection: { meta: 0 } }).sort({ createdAt: -1 }).next();
}

/** The app's record of a callback, by the gateway's own ID for it: whether the payment was credited and, if not, why. */
export async function paymentEvent(eventId: string) {
  return (await db()).collection("paymentevents").findOne({ eventId });
}

/** How many ledger transactions added coins for this payment: the ledger is the record the balance comes from. */
export async function topupCount(paymentId: string): Promise<number> {
  return (await db()).collection("ledger_transactions").countDocuments({ type: "topup", "meta.paymentId": paymentId });
}
