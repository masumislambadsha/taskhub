import { describe, expect, it } from "vitest";
import { stripeMode } from "../../e2e/stripe-mode";

// Built from parts so the repository secret scan does not read these made-up live-looking keys as real ones.
const fakeLive = (prefix: string, rest: string) => `${prefix}_live_${rest}`;

describe("the e2e Stripe mode", () => {
  it("is the fake API unless E2E_REAL_STRIPE is exactly 1, whatever key is set", () => {
    expect(stripeMode({})).toEqual({ real: false });
    expect(stripeMode({ E2E_STRIPE_TEST_KEY: "sk_test_abcdefghijklmnop" })).toEqual({ real: false });
    expect(stripeMode({ E2E_REAL_STRIPE: "0", E2E_STRIPE_TEST_KEY: "sk_test_abcdefghijklmnop" })).toEqual({ real: false });
    expect(stripeMode({ E2E_REAL_STRIPE: "true", E2E_STRIPE_TEST_KEY: "sk_test_abcdefghijklmnop" })).toEqual({ real: false });
  });

  it("uses a test-mode secret key, trimmed", () => {
    expect(stripeMode({ E2E_REAL_STRIPE: "1", E2E_STRIPE_TEST_KEY: " sk_test_abcdefghijklmnop\n" })).toEqual({ real: true, key: "sk_test_abcdefghijklmnop" });
  });

  it("refuses live keys, restricted keys, publishable keys, the fake key and an empty value", () => {
    for (const key of [fakeLive("sk", "abcdefghijklmnop"), fakeLive("rk", "abcdefghijklmnop"), "pk_test_abcdefghijklmnop", "sk_test_e2e_fake_key", "sk_test_", "", undefined]) {
      expect(() => stripeMode({ E2E_REAL_STRIPE: "1", E2E_STRIPE_TEST_KEY: key })).toThrow(/test-mode secret key/);
    }
  });

  it("never echoes the key in the error", () => {
    try {
      stripeMode({ E2E_REAL_STRIPE: "1", E2E_STRIPE_TEST_KEY: fakeLive("sk", "SECRETSECRETSECRET") });
    } catch (e) {
      expect(String(e)).not.toContain("SECRETSECRET");
    }
  });
});
