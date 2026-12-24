import { describe, expect, it } from "vitest";
import { paymentsAreTest } from "./test-mode";

const bkash = { BKASH_APP_KEY: "k", BKASH_BASE_URL: "https://tokenized.sandbox.bka.sh/v1.2.0-beta" };
const ssl = { SSLCOMMERZ_STORE_ID: "s", SSLCOMMERZ_BASE_URL: "https://sandbox.sslcommerz.com" };

describe("paymentsAreTest", () => {
  it("is true while every configured gateway is a test system", () => {
    expect(paymentsAreTest({ STRIPE_SECRET_KEY: "sk_test_1", ...bkash, ...ssl })).toBe(true);
    expect(paymentsAreTest({ STRIPE_SECRET_KEY: "rk_test_1" })).toBe(true);
    expect(paymentsAreTest({})).toBe(true);
  });

  it("is false as soon as one of them can take real money", () => {
    expect(paymentsAreTest({ STRIPE_SECRET_KEY: "sk_live_1", ...bkash, ...ssl })).toBe(false);
    expect(paymentsAreTest({ STRIPE_SECRET_KEY: "sk_test_1", ...bkash, BKASH_BASE_URL: "https://tokenized.pay.bka.sh/v1.2.0-beta" })).toBe(false);
    expect(paymentsAreTest({ ...ssl, SSLCOMMERZ_BASE_URL: "https://securepay.sslcommerz.com" })).toBe(false);
    // A key without an address: nobody knows where it goes, so do not promise anything.
    expect(paymentsAreTest({ BKASH_APP_KEY: "k" })).toBe(false);
  });
});
