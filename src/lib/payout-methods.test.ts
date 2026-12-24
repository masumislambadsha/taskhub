// @vitest-environment node
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { payoutMethodIn } from "./notification-text";
import { mobileNumber, OLD_PAYOUT_METHODS, PAYOUT_METHODS } from "./payout-methods";
import { withdrawalSchema } from "./validators/withdrawal";
import { normalizeAccountNumber } from "./withdrawal-risk";

const ok = (paymentSystem: string, accountNumber: string) => withdrawalSchema.safeParse({ coinRequested: 200, paymentSystem, accountNumber }).success;

describe("payout methods", () => {
  it("workers are paid by bKash, Nagad or bank, and every method has a name in both languages", () => {
    expect(PAYOUT_METHODS).toEqual(["bkash", "nagad", "bank"]);
    for (const m of [...PAYOUT_METHODS, ...OLD_PAYOUT_METHODS]) {
      expect((en.payoutMethods as Record<string, string>)[m], m).toBeTruthy();
      expect((bn.payoutMethods as Record<string, string>)[m], m).toBeTruthy();
    }
    expect(payoutMethodIn("en", "bank")).toBe("Bank transfer");
    expect(payoutMethodIn("bn", "bkash")).toBe("বিকাশ");
    expect(payoutMethodIn("en", "cheque")).toBe("cheque");
  });

  it("a bKash or Nagad account is a Bangladeshi mobile number, however it is written", () => {
    for (const n of ["01712345678", "0171 2345 678", "+880 1712-345678", "8801712345678"]) expect(mobileNumber(n), n).toBe("01712345678");
    for (const n of ["", "0171234567", "017123456789", "01212345678", "1712345678"]) expect(mobileNumber(n), n).toBeNull();
    expect(ok("bkash", "+880 1712-345678")).toBe(true);
    expect(ok("nagad", "0171 2345 678")).toBe(true);
    expect(ok("nagad", "12345")).toBe(false);
    expect(ok("bank", "1234 5678 9012 345")).toBe(true);
  });

  it("the API still takes the two old values, and nothing else", () => {
    expect(ok("stripe", "4242 4242")).toBe(true);
    expect(ok("sslcommerz", "4242 4242")).toBe(true);
    expect(ok("paypal", "4242 4242")).toBe(false);
  });

  it("the same number with and without the country code counts as one account", () => {
    expect(normalizeAccountNumber("+880 1712-345678")).toBe(normalizeAccountNumber("0171 2345 678"));
    expect(normalizeAccountNumber("AB-12 34")).toBe("ab1234");
  });
});
