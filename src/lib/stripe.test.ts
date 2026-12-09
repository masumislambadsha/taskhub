import { describe, expect, it } from "vitest";
import { stripeClientOptions } from "@/lib/stripe";

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

describe("stripeClientOptions (the test-only fake Stripe address)", () => {
  it("does nothing when E2E_STRIPE_API_URL is not set, which is every real deployment", () => {
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "sk_test_abc" }))).toEqual({});
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "sk_live_abc" }))).toEqual({});
    expect(stripeClientOptions(env({}))).toEqual({});
  });

  it("points a test key at a loopback http address", () => {
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "sk_test_abc", E2E_STRIPE_API_URL: "http://localhost:3103" }))).toEqual({
      host: "localhost",
      port: "3103",
      protocol: "http",
    });
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "sk_test_abc", E2E_STRIPE_API_URL: "http://127.0.0.1:3103" })).host).toBe("127.0.0.1");
  });

  it("never redirects a live key, even if the variable is set by mistake", () => {
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "sk_live_abc", E2E_STRIPE_API_URL: "http://localhost:3103" }))).toEqual({});
    expect(stripeClientOptions(env({ STRIPE_SECRET_KEY: "rk_live_abc", E2E_STRIPE_API_URL: "http://localhost:3103" }))).toEqual({});
    expect(stripeClientOptions(env({ E2E_STRIPE_API_URL: "http://localhost:3103" }))).toEqual({});
  });

  it("refuses a non-loopback, https or malformed address", () => {
    const key = { STRIPE_SECRET_KEY: "sk_test_abc" };
    for (const url of ["http://evil.example.com:80", "https://localhost:3103", "http://localhost", "not a url"]) {
      expect(stripeClientOptions(env({ ...key, E2E_STRIPE_API_URL: url }))).toEqual({});
    }
  });
});
