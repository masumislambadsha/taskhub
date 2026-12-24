/**
 * True when none of the configured payment gateways can move real money. A gateway without a key cannot be used, so it
 * does not count. bKash and SSLCommerz use separate hosts for their test systems, Stripe a prefix in the key.
 */
export function paymentsAreTest(env: Record<string, string | undefined> = process.env): boolean {
  const stripe = env.STRIPE_SECRET_KEY;
  if (stripe && !/^(sk|rk)_test_/.test(stripe)) return false;
  if (env.BKASH_APP_KEY && !/sandbox/i.test(env.BKASH_BASE_URL ?? "")) return false;
  if (env.SSLCOMMERZ_STORE_ID && !/sandbox/i.test(env.SSLCOMMERZ_BASE_URL ?? "")) return false;
  return true;
}
