import { describe, expect, it } from "vitest";
import { latinDigits } from "@/lib/digits";
import { formatWeek } from "@/lib/format";
import { mobileNumber } from "@/lib/payout-methods";
import { withdrawalSchema } from "@/lib/validators/withdrawal";
import { normalizeAccountNumber } from "@/lib/withdrawal-risk";

describe("numbers typed on a Bangla keyboard", () => {
  it("become the same number in English digits, and nothing else changes", () => {
    expect(latinDigits("০১২৩৪৫৬৭৮৯")).toBe("0123456789");
    expect(latinDigits("কোড ৪২, code 42")).toBe("কোড 42, code 42");
  });

  it("are the same payout number", () => {
    expect(mobileNumber("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
    expect(mobileNumber("+৮৮ ০১৭১২-৩৪৫৬৭৮")).toBe(mobileNumber("+88 01712-345678"));
    expect(normalizeAccountNumber("০১৭১২ ৩৪৫৬৭৮")).toBe(normalizeAccountNumber("01712345678"));
  });

  it("are stored as English digits, whoever calls the API", () => {
    const request = { coinRequested: 200, paymentSystem: "bkash", accountNumber: "০১৭১২৩৪৫৬৭৮" };
    expect(withdrawalSchema.parse(request).accountNumber).toBe("01712345678");
  });
});

describe("formatWeek", () => {
  it("names the days of a leaderboard week, Monday to Sunday", () => {
    expect(formatWeek("2026-W52", "en").replace(/\s/g, " ")).toBe("Dec 21 – 27, 2026");
    expect(formatWeek("2026-W52", "bn")).toMatch(/২১.*২৭ ডিসে.*২০২৬/);
  });

  it("is right where the year changes, and leaves another text as it is", () => {
    expect(formatWeek("2026-W53", "en").replace(/\s/g, " ")).toBe("Dec 28, 2026 – Jan 3, 2027");
    expect(formatWeek("2026-W01", "en").replace(/\s/g, " ")).toBe("Dec 29, 2025 – Jan 4, 2026");
    expect(formatWeek("last week", "en")).toBe("last week");
  });
});
