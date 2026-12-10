import { describe, expect, it } from "vitest";
import { COIN_PACKAGES, COINS_PER_DOLLAR_BUY, COINS_PER_DOLLAR_WITHDRAW, MIN_WITHDRAWAL_COINS } from "@/lib/constants";
import { BADGES } from "@/lib/gamification/badges";
import { posts, readMinutes } from "./posts";

const text = posts.map((p) => [p.title, p.excerpt, ...p.body, ...(p.tips ?? [])].join(" ")).join("\n");

describe("blog posts", () => {
  it("name no invented people and make no claims the code does not back", () => {
    for (const p of posts) expect(Object.keys(p)).not.toContain("author");
    expect(text).not.toMatch(/thousands|Top Task Master|hundred-day|compounds|unlock the moment|nothing is hidden/i);
  });

  it("quote the prices and limits the code uses", () => {
    expect(text).toContain(`${COINS_PER_DOLLAR_BUY} coins for 1 US dollar`);
    expect(text).toContain(`${COINS_PER_DOLLAR_WITHDRAW} coins per US dollar`);
    expect(text).toContain(`${MIN_WITHDRAWAL_COINS} coins`);
    const basic = COIN_PACKAGES.find((c) => c.label === "Basic")!;
    expect(text).toContain(`${basic.coins} coins for $${basic.price}`);
  });

  it("name only badges that exist", () => {
    for (const name of ["First Task", "100 Approved", "30-Day Streak", "Zero Disputes in 90 Days", "Top 10 This Week"]) {
      expect(BADGES.map((b) => b.name)).toContain(name);
    }
  });

  it("have unique slugs and a read time", () => {
    expect(new Set(posts.map((p) => p.slug)).size).toBe(posts.length);
    for (const p of posts) expect(readMinutes(p)).toBeGreaterThanOrEqual(1);
  });
});
