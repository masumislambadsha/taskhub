/**
 * Which Stripe the e2e run talks to. The default is the fake API that run.ts starts. With `E2E_REAL_STRIPE=1` the
 * run uses Stripe's real test mode instead, with the key in `E2E_STRIPE_TEST_KEY` (the nightly workflow takes it from a
 * GitHub secret). Only a test-mode secret key is ever accepted: a live key (`sk_live_`, `rk_live_`) or any other
 * value stops the run before anything starts, so a mistyped secret cannot charge a real card.
 */
export type StripeMode = { real: false } | { real: true; key: string };

export function stripeMode(env: Record<string, string | undefined>): StripeMode {
  if (env.E2E_REAL_STRIPE !== "1") return { real: false };
  const key = (env.E2E_STRIPE_TEST_KEY ?? "").trim();
  if (!/^sk_test_[A-Za-z0-9]{10,}$/.test(key)) {
    throw new Error("E2E_REAL_STRIPE=1 needs E2E_STRIPE_TEST_KEY to be a Stripe test-mode secret key (sk_test_...). Live keys are refused.");
  }
  return { real: true, key };
}
