import { describe, expect, it } from "vitest";
import { timeAgo, timeLeft } from "./time-ago";

const now = Date.parse("2026-12-24T12:00:00Z");
const HOUR = 3_600_000;
const before = (hours: number) => new Date(now - hours * HOUR);
const after = (hours: number) => new Date(now + hours * HOUR).toISOString();

describe("timeAgo", () => {
  it("names the largest unit that fits, in the reader's language", () => {
    expect([0, 0.1, 1, 47, 24 * 29, 24 * 217, 24 * 800].map((h) => timeAgo(before(h), "en", now))).toEqual([
      "now", "6 minutes ago", "1 hour ago", "1 day ago", "29 days ago", "7 months ago", "2 years ago",
    ]);
    expect([0, 1, 24 * 217].map((h) => timeAgo(before(h), "bn", now))).toEqual(["এখন", "১ ঘণ্টা আগে", "৭ মাস আগে"]);
  });

  it("does not speak of the future when a phone's clock is behind", () => {
    expect(timeAgo(after(2), "en", now)).toBe("now");
  });
});

describe("timeLeft", () => {
  it("rounds down, but never to nothing", () => {
    expect([0.001, 5.9, 47, 24 * 13].map((h) => timeLeft(after(h), "en", now))).toEqual(["1 minute", "5 hours", "1 day", "13 days"]);
    expect(timeLeft(after(24 * 13), "bn", now)).toBe("১৩ দিন");
  });

  it("is null when the time is over, and for a date that is none", () => {
    expect(timeLeft(new Date(now), "en", now)).toBeNull();
    expect(timeLeft(before(24 * 270), "en", now)).toBeNull();
    expect(timeLeft("no date", "en", now)).toBeNull();
  });
});
