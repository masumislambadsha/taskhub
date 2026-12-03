import AiUsage from "@/models/AiUsage";
import { metrics } from "@/lib/metrics";
import { dailyBudgetUsd } from "./budget";

/** Start of the current UTC day (the same day the budget uses). */
const dayStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/**
 * Sets today's AI spend and call counts per feature from `ai_usage`. Gauges are reset first, so a feature with no
 * calls today reads zero instead of keeping yesterday's number.
 */
export async function refreshAiMetrics(now = new Date()): Promise<void> {
  const rows = await AiUsage.aggregate<{ _id: string; cost: number; n: number }>([
    { $match: { createdAt: { $gte: dayStart(now) } } },
    { $group: { _id: "$feature", cost: { $sum: "$costUsd" }, n: { $sum: 1 } } },
  ]);
  const m = metrics();
  m.aiSpendToday.reset();
  m.aiRequestsToday.reset();
  for (const r of rows) {
    m.aiSpendToday.set({ feature: r._id }, r.cost);
    m.aiRequestsToday.set({ feature: r._id }, r.n);
  }
  m.aiBudget.set(dailyBudgetUsd());
}
