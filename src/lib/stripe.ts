import Stripe from "stripe";

/**
 * Test-only: `E2E_STRIPE_API_URL` points the client at a fake Stripe API on this machine, so the
 * browser tests can pay without a real account (see docs/e2e.md). It is ignored unless the key is a
 * test key (`sk_test_...`) and the address is a plain-HTTP loopback one, so a live key can never
 * be sent to it, and it is set nowhere in the compose files or env examples.
 */
export function stripeClientOptions(env: NodeJS.ProcessEnv = process.env): Partial<Stripe.StripeConfig> {
  const raw = env.E2E_STRIPE_API_URL;
  if (!raw || !env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) return {};
  try {
    const url = new URL(raw);
    const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "http:" || !loopback || !url.port) return {};
    return { host: url.hostname, port: url.port, protocol: "http" };
  } catch {
    return {};
  }
}

// Created on first use so `next build` doesn't need STRIPE_SECRET_KEY.
let stripeClient: Stripe | undefined;
export function getStripe(): Stripe {
  return (stripeClient ??= new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: "2026-02-25.clover",
    ...stripeClientOptions(),
  }));
}
