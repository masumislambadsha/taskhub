import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AiUsage from "@/models/AiUsage";
import { startTestDb } from "@/lib/payments/test-utils";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { aiSpendReport } from "./spend";
import { GET } from "@/app/api/v1/admin/ai-spend/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_ai_spend_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await AiUsage.deleteMany({});
});
afterEach(() => vi.unstubAllEnvs());

const use = (feature: string, at: string, costUsd: number, inputTokens = 100, outputTokens = 10) =>
  AiUsage.create({ feature, model: "m", inputTokens, outputTokens, cacheReadTokens: 5, costUsd, createdAt: new Date(at) });

// 2026-03-10 12:00 in Dhaka (06:00 UTC).
const NOW = new Date("2026-03-10T06:00:00Z");

describe("aiSpendReport", () => {
  it("is empty and zero-filled when nothing is logged", async () => {
    const r = await aiSpendReport(NOW);
    expect(r.days).toHaveLength(30);
    expect(r.days[29].day).toBe("2026-03-10");
    expect(r.days[0].day).toBe("2026-02-09");
    expect(r.features).toEqual([]);
    expect(r.total.requests).toBe(0);
    expect(r.budget.usedFraction).toBeNull();
  });

  it("buckets by Dhaka day: 18:30 UTC is already the next day in Dhaka", async () => {
    await use("help-bot", "2026-03-09T17:59:00Z", 1); // 23:59 Dhaka, Mar 9
    await use("help-bot", "2026-03-09T18:01:00Z", 2); // 00:01 Dhaka, Mar 10
    await use("help-bot", "2026-03-10T03:00:00Z", 4); // 09:00 Dhaka, Mar 10
    const r = await aiSpendReport(NOW);
    const day = (d: string) => r.days.find((x) => x.day === d)!;
    expect(day("2026-03-09")).toMatchObject({ requests: 1, costUsd: 1 });
    expect(day("2026-03-10")).toMatchObject({ requests: 2, costUsd: 6, inputTokens: 200, outputTokens: 20 });
  });

  it("sums per feature, sorts by cost, and totals everything", async () => {
    await use("proof-check", "2026-03-10T01:00:00Z", 0.5, 1000, 100);
    await use("proof-check", "2026-03-08T01:00:00Z", 0.25, 500, 50);
    await use("help-bot", "2026-03-10T02:00:00Z", 0.1, 200, 20);
    await use("navigator", "2026-03-10T02:00:00Z", 0, 10, 1);
    const r = await aiSpendReport(NOW);
    expect(r.features.map((f) => f.feature)).toEqual(["proof-check", "help-bot", "navigator"]);
    expect(r.features[0]).toMatchObject({ requests: 2, inputTokens: 1500, outputTokens: 150, cacheReadTokens: 10, costUsd: 0.75 });
    expect(r.total).toMatchObject({ requests: 4, inputTokens: 1710, outputTokens: 171 });
    expect(r.total.costUsd).toBeCloseTo(0.85, 10);
  });

  it("leaves out calls older than 30 Dhaka days", async () => {
    await use("help-bot", "2026-02-08T17:59:00Z", 9); // 23:59 Dhaka Feb 8, day 31 back
    await use("help-bot", "2026-02-08T18:01:00Z", 1); // Feb 9 Dhaka, first day shown
    const r = await aiSpendReport(NOW);
    expect(r.total).toMatchObject({ requests: 1, costUsd: 1 });
    expect(r.days[0]).toMatchObject({ day: "2026-02-09", requests: 1 });
  });

  it("reports today's budget use (UTC day, as the budget check does)", async () => {
    vi.stubEnv("AI_DAILY_BUDGET_USD", "2");
    vi.stubEnv("AI_PRICE_INPUT_PER_MTOK", "1");
    vi.stubEnv("AI_PRICE_OUTPUT_PER_MTOK", "5");
    await use("proof-check", "2026-03-10T01:00:00Z", 0.5);
    await use("proof-check", "2026-03-09T23:00:00Z", 7); // yesterday in UTC
    const r = await aiSpendReport(NOW);
    expect(r.budget).toMatchObject({ dailyUsd: 2, spentTodayUsd: 0.5, usedFraction: 0.25, pricesConfigured: true });
  });

  it("says so when no budget or prices are configured", async () => {
    vi.stubEnv("AI_DAILY_BUDGET_USD", "");
    vi.stubEnv("AI_PRICE_INPUT_PER_MTOK", "");
    vi.stubEnv("AI_PRICE_OUTPUT_PER_MTOK", "");
    const r = await aiSpendReport(NOW);
    expect(r.budget).toMatchObject({ dailyUsd: 0, usedFraction: null, pricesConfigured: false });
  });
});

describe("GET /api/v1/admin/ai-spend", () => {
  it("is for admins and the read-only demo admin, not for others", async () => {
    authMock.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: "6b0000000000000000000a01", role: "buyer" } });
    expect((await GET()).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: "6b0000000000000000000a01", role: "demo_admin" } });
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await res.json()).days).toHaveLength(30);
  });
});
