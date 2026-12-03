// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import AiUsage from "@/models/AiUsage";
import { startTestDb } from "@/lib/payments/test-utils";
import { metrics } from "@/lib/metrics";
import { refreshAiMetrics } from "./metrics";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_ai_metrics_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await AiUsage.deleteMany({});
  process.env.AI_DAILY_BUDGET_USD = "5";
});

const row = (feature: string, costUsd: number, createdAt: Date) => ({ feature, model: "m", inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, ms: 1, costUsd, verdict: "ok", createdAt });

describe("AI spend metrics", () => {
  it("sums today's cost and calls per feature, leaves out yesterday, and exposes the budget", async () => {
    const now = new Date("2026-03-10T12:00:00Z");
    await AiUsage.create([
      row("navigator", 0.002, new Date("2026-03-10T01:00:00Z")),
      row("navigator", 0.003, new Date("2026-03-10T09:00:00Z")),
      row("proof-check", 0.01, new Date("2026-03-10T10:00:00Z")),
      row("proof-check", 9, new Date("2026-03-09T23:59:00Z")), // yesterday
    ]);
    await refreshAiMetrics(now);
    const text = await metrics().registry.metrics();
    expect(text).toMatch(/taskhub_ai_spend_usd_today\{feature="navigator",service="web"\} 0\.005/);
    expect(text).toMatch(/taskhub_ai_spend_usd_today\{feature="proof-check",service="web"\} 0\.01\b/);
    expect(text).toMatch(/taskhub_ai_requests_today\{feature="navigator",service="web"\} 2/);
    expect(text).toMatch(/taskhub_ai_budget_usd\{service="web"\} 5/);
  });

  it("a feature with no calls today drops back to nothing instead of keeping an old number", async () => {
    await AiUsage.create(row("task-writer", 0.5, new Date("2026-03-10T08:00:00Z")));
    await refreshAiMetrics(new Date("2026-03-10T12:00:00Z"));
    expect(await metrics().registry.metrics()).toMatch(/feature="task-writer"/);
    await refreshAiMetrics(new Date("2026-03-11T12:00:00Z"));
    expect(await metrics().registry.metrics()).not.toMatch(/taskhub_ai_spend_usd_today\{feature="task-writer"/);
  });
});
