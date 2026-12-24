import { describe, expect, it } from "vitest";
import { maskCommands, paymentsMode, redact } from "../../e2e/payments-mode";

// Made-up values throughout. The real sandbox ones are not written down in this repository.
const BKASH = {
  BKASH_BASE_URL: "https://tokenized.sandbox.bka.sh/v1.2.0-beta",
  BKASH_USERNAME: "made-up-user",
  BKASH_PASSWORD: "made-up@pass%1",
  BKASH_APP_KEY: "made-up-key",
  BKASH_APP_SECRET: "made-up-secret",
  BKASH_TEST_WALLETS: "01000000001, 01000000002",
  BKASH_TEST_OTP: "000001",
  BKASH_TEST_PIN: "00002",
};
const SSL = {
  SSLCOMMERZ_BASE_URL: "https://sandbox.sslcommerz.com",
  SSLCOMMERZ_STORE_ID: "made-up-store",
  SSLCOMMERZ_STORE_PASSWORD: "made-up-store-pass",
  SSLCOMMERZ_TEST_CARD: "0000 0000 0000 0003",
  SSLCOMMERZ_TEST_CVV: "004",
};
const real = { E2E_REAL_BKASH: "1", E2E_REAL_SSLCOMMERZ: "1", ...BKASH, ...SSL };
const errorOf = (env: Record<string, string | undefined>) => {
  try {
    paymentsMode(env);
  } catch (e) {
    return String(e);
  }
  return "";
};

describe("the e2e bKash and SSLCommerz mode", () => {
  it("uses the fakes unless a flag is exactly 1, whatever values are set", () => {
    const fakes = { bkash: { real: false }, sslcommerz: { real: false }, secrets: [] };
    expect(paymentsMode({})).toEqual(fakes);
    expect(paymentsMode({ ...BKASH, ...SSL })).toEqual(fakes);
    expect(paymentsMode({ ...real, E2E_REAL_BKASH: "true", E2E_REAL_SSLCOMMERZ: "0" })).toEqual(fakes);
  });

  it("switches each gateway on its own, and gives the app only what it needs", () => {
    const mode = paymentsMode({ ...real, E2E_REAL_BKASH: undefined });
    expect(mode.bkash).toEqual({ real: false });
    expect(mode.sslcommerz).toEqual({
      real: true,
      app: { SSLCOMMERZ_BASE_URL: SSL.SSLCOMMERZ_BASE_URL, SSLCOMMERZ_STORE_ID: SSL.SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD: SSL.SSLCOMMERZ_STORE_PASSWORD },
      buyer: { SSLCOMMERZ_TEST_CARD: SSL.SSLCOMMERZ_TEST_CARD, SSLCOMMERZ_TEST_CVV: SSL.SSLCOMMERZ_TEST_CVV },
    });
    expect(paymentsMode({ ...real, E2E_REAL_SSLCOMMERZ: undefined })).toMatchObject({ bkash: { real: true }, sslcommerz: { real: false } });
  });

  it("refuses the live hosts and every address that is not the sandbox over https", () => {
    const bad = {
      BKASH_BASE_URL: ["https://tokenized.pay.bka.sh/v1.2.0-beta", "https://tokenized.sandbox.bka.sh.evil.test/v1", "https://evil.test/tokenized.sandbox.bka.sh", "https://tokenized.sandbox.bka.sh@evil.test/", "https://user:pass@tokenized.sandbox.bka.sh/", "https://sandbox.sslcommerz.com"],
      SSLCOMMERZ_BASE_URL: ["https://securepay.sslcommerz.com", "https://sandbox.sslcommerz.com:8443", "https://sandbox.sslcommerz.com/?next=https://securepay.sslcommerz.com", "https://tokenized.sandbox.bka.sh"],
    };
    for (const [name, urls] of Object.entries(bad)) {
      for (const url of [...urls, real[name as keyof typeof bad].replace("https:", "http:"), "http://127.0.0.1:3104", "not a url", "", undefined]) {
        expect(errorOf({ ...real, [name]: url }), `${name}=${url}`).toContain("Live hosts and every other address are refused");
      }
    }
  });

  it("keeps the sandbox address's path and drops a slash at the end", () => {
    const { bkash } = paymentsMode({ ...real, BKASH_BASE_URL: ` ${BKASH.BKASH_BASE_URL}/ ` });
    expect(bkash).toMatchObject({ app: { BKASH_BASE_URL: BKASH.BKASH_BASE_URL } });
  });

  it("names what is missing or malformed, and never repeats a value", () => {
    expect(errorOf({ ...real, BKASH_APP_KEY: "", BKASH_TEST_PIN: undefined })).toContain("BKASH_APP_KEY, BKASH_TEST_PIN");
    for (const [name, value] of Object.entries({ BKASH_TEST_WALLETS: "01000000001 01000000002", BKASH_TEST_OTP: "12", SSLCOMMERZ_TEST_CARD: "made-up-card", SSLCOMMERZ_TEST_CVV: "abc", BKASH_BASE_URL: "https://made-up-host.test" })) {
      const error = errorOf({ ...real, [name]: value });
      expect(error).toContain(name);
      expect(error).not.toContain(value);
    }
  });

  it("reads the same values from the dotenv lines of PAYMENTS_SANDBOX_ENV, ignoring lines it does not know", () => {
    const lines = ["# sandbox", "", ...Object.entries({ ...BKASH, ...SSL }).map(([k, v]) => `${k}=${v}`), "SSLCOMMERZ_IS_LIVE=false"].join("\r\n");
    expect(paymentsMode({ E2E_REAL_BKASH: "1", E2E_REAL_SSLCOMMERZ: "1", PAYMENTS_SANDBOX_ENV: lines })).toEqual(paymentsMode(real));
  });
});

describe("keeping the values out of logs and reports", () => {
  const { secrets } = paymentsMode(real);

  it("lists every value except the sandbox addresses, also as they are typed: each wallet, the card without spaces", () => {
    for (const [name, value] of Object.entries({ ...BKASH, ...SSL })) expect(secrets.includes(value), name).toBe(!name.endsWith("_BASE_URL"));
    expect(secrets).toEqual(expect.arrayContaining(["01000000001", "01000000002", "0000000000000003"]));
  });

  it("masks them for GitHub Actions, escaping the percent sign as its commands need", () => {
    expect(maskCommands(["plain", "50%off"])).toEqual(["::add-mask::plain", "::add-mask::50%25off"]);
  });

  it("cuts them out of a page's text, along with every other digit", () => {
    expect(redact("made-up-store: code sent to 010 ** *** 001, card 0000 0000 0000 0003", secrets)).toBe("<secret>: code sent to ### ** *** ###, card <secret>");
  });
});
