import { describe, expect, it } from "vitest";
import { computeTrust, explainTrust, levelForScore, MIN_DECIDED_FOR_RATE, type TrustInput } from "./trust";
import { trustLines } from "./trust-text";

const base: TrustInput = {
  approved90: 0,
  rejected90: 0,
  approvedTotal: 0,
  accountAgeDays: 0,
  emailVerified: false,
  phoneVerified: false,
  lostDisputes90: 0,
  confirmedFlags: 0,
};
const score = (o: Partial<TrustInput>) => computeTrust({ ...base, ...o });

describe("trust components", () => {
  it("a brand new account has only the clean-record points", () => {
    const r = score({});
    expect(r.components).toEqual({ approvalRate: 0, volume: 0, accountAge: 0, verified: 0, disputes: 10, fraud: 15 });
    expect(r.score).toBe(25);
    expect(r.level).toBe(0);
  });

  it("approval rate counts only after 10 reviewed submissions, and is worth up to 40", () => {
    expect(score({ approved90: 9, rejected90: 0 }).components.approvalRate).toBe(0);
    expect(score({ approved90: MIN_DECIDED_FOR_RATE, rejected90: 0 }).components.approvalRate).toBe(40);
    expect(score({ approved90: 15, rejected90: 5 }).components.approvalRate).toBe(30);
    expect(score({ approved90: 0, rejected90: 20 }).components.approvalRate).toBe(0);
  });

  it("volume grows on a log scale up to 15", () => {
    const at = (n: number) => score({ approvedTotal: n }).components.volume;
    expect(at(0)).toBe(0);
    expect(at(10)).toBeGreaterThan(4);
    expect(at(10)).toBeLessThan(7);
    expect(at(200)).toBe(15);
    expect(at(100000)).toBe(15);
    expect(at(20) - at(10)).toBeLessThan(at(10) - at(0)); // the first approvals count most
  });

  it("account age grows linearly over 180 days up to 10", () => {
    expect(score({ accountAgeDays: 0 }).components.accountAge).toBe(0);
    expect(score({ accountAgeDays: 90 }).components.accountAge).toBe(5);
    expect(score({ accountAgeDays: 400 }).components.accountAge).toBe(10);
  });

  it("verified email and phone are 5 each", () => {
    expect(score({ emailVerified: true }).components.verified).toBe(5);
    expect(score({ emailVerified: true, phoneVerified: true }).components.verified).toBe(10);
  });

  it("each lost dispute costs 5 of the 10 dispute points", () => {
    expect(score({ lostDisputes90: 1 }).components.disputes).toBe(5);
    expect(score({ lostDisputes90: 2 }).components.disputes).toBe(0);
    expect(score({ lostDisputes90: 5 }).components.disputes).toBe(0);
  });

  it("a confirmed fraud flag removes the fraud points and caps the score at 20", () => {
    const perfect = { approved90: 50, approvedTotal: 500, accountAgeDays: 400, emailVerified: true, phoneVerified: true };
    expect(score(perfect).score).toBe(100);
    const flagged = score({ ...perfect, confirmedFlags: 1 });
    expect(flagged.components.fraud).toBe(0);
    expect(flagged.score).toBe(20);
    expect(flagged.capped).toBe(true);
    expect(flagged.level).toBe(0);
  });
});

describe("levels", () => {
  it("L0 below 35, L1 35-59, L2 60-79, L3 80+", () => {
    expect([0, 34, 35, 59, 60, 79, 80, 100].map((s) => levelForScore(s))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("a verified email alone does not lift a new worker out of the New level; the first approvals do", () => {
    expect(score({ emailVerified: true })).toMatchObject({ score: 30, level: 0 });
    expect(score({ emailVerified: true, approvedTotal: 5, approved90: 5 })).toMatchObject({ level: 1 });
  });

  it("an active, reliable worker reaches Trusted without verification", () => {
    const r = score({ approved90: 100, rejected90: 2, approvedTotal: 300, accountAgeDays: 200 });
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(r.level).toBe(3);
  });
});

describe("explainTrust", () => {
  const hints = (input: TrustInput) => explainTrust(computeTrust(input), input);
  const words = (input: TrustInput, locale: "en" | "bn" = "en") => trustLines(hints(input), locale);

  it("says what the worker needs for the next level, and why the rate is not counted yet", () => {
    const lines = words({ ...base, approved90: 3, rejected90: 1 });
    expect(lines[0]).toBe("Your level: New (25). 10 more points to reach Regular.");
    expect(lines[1]).toBe("Your approval rate counts after 10 reviewed submissions in 90 days (you have 4). It is worth up to 40 points.");
  });

  it("asks for the email only while it is not confirmed; the phone points are not available yet", () => {
    expect(words(base)).toContain("Confirm your email address to get 5 points.");
    expect(hints({ ...base, emailVerified: true }).map((h) => h.key)).toEqual(["next", "rateLater", "phone"]);
    expect(words({ ...base, emailVerified: true }).at(-1)).toBe("Phone verification is worth 5 points, but it is not available yet.");
  });

  it("mentions lost disputes and a fraud cap, and the top level", () => {
    const input = { ...base, approved90: 100, approvedTotal: 300, accountAgeDays: 300, confirmedFlags: 1 };
    expect(words({ ...input, lostDisputes90: 1 })).toContain("Lost disputes in the last 90 days: 1. They cost you 5 points and stop counting after 90 days.");
    expect(words(input).at(-1)).toMatch(/caps your score at 20/);
    const top = { ...base, approved90: 100, approvedTotal: 300, accountAgeDays: 300, emailVerified: true, phoneVerified: true };
    expect(words(top)).toEqual(["Your level: Trusted (100). This is the top level.", "Approval rate: 100% over the last 90 days (up to 40 points)."]);
  });

  it("two lost disputes cost all 10 points, and more do not cost more than that", () => {
    expect(hints({ ...base, lostDisputes90: 5 })).toContainEqual({ key: "disputes", count: 5, points: 10 });
  });

  it("speaks Bangla to a worker who reads Bangla, with Bangla digits and level names", () => {
    const lines = words({ ...base, approved90: 8, rejected90: 4, lostDisputes90: 1, confirmedFlags: 1 }, "bn");
    expect(lines).toHaveLength(6);
    for (const line of lines) expect(line).not.toMatch(/[A-Za-z]/);
    expect(lines[0]).toContain("নতুন (২০)");
    expect(lines[1]).toContain("৬৭%");
  });
});
