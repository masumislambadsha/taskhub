import AiUsage from "@/models/AiUsage";
import { dailyBudgetUsd, spentToday } from "./budget";

const DAY_MS = 86_400_000;
const DHAKA_OFFSET_MS = 6 * 3_600_000; // Asia/Dhaka is UTC+6 all year, no daylight saving.
export const SPEND_DAYS = 30;

export interface SpendTotals {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costUsd: number;
}
export interface SpendFeatureRow extends SpendTotals {
  feature: string;
}
export interface SpendDayRow extends SpendTotals {
  /** Dhaka calendar day, YYYY-MM-DD. */
  day: string;
}

const zero = (): SpendTotals => ({ requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0 });
const add = (a: SpendTotals, b: SpendTotals) => {
  a.requests += b.requests;
  a.inputTokens += b.inputTokens;
  a.outputTokens += b.outputTokens;
  a.cacheReadTokens += b.cacheReadTokens;
  a.costUsd += b.costUsd;
};

/** Dhaka midnight (as a UTC instant) of the day that contains `d`. */
function dhakaDayStart(d: Date): Date {
  return new Date(Math.floor((d.getTime() + DHAKA_OFFSET_MS) / DAY_MS) * DAY_MS - DHAKA_OFFSET_MS);
}
const dhakaKey = (start: Date) => new Date(start.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);

/**
 * What `ai_usage` holds for the last 30 Dhaka days: totals per feature, totals per day (days with no calls are
 * zero rows, oldest first), the overall total, and the daily budget against today's spend. The budget check in
 * `budget.ts` counts a UTC day, so `budget.spentToday` does too; the day rows are Dhaka days.
 * Costs are the `costUsd` stored with each call; nothing is priced here.
 */
export async function aiSpendReport(now = new Date()) {
  const from = new Date(dhakaDayStart(now).getTime() - (SPEND_DAYS - 1) * DAY_MS);
  const rows = await AiUsage.aggregate<{ _id: { day: string; feature: string } } & SpendTotals>([
    { $match: { createdAt: { $gte: from } } },
    {
      $group: {
        _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Dhaka" } }, feature: "$feature" },
        requests: { $sum: 1 },
        inputTokens: { $sum: "$inputTokens" },
        outputTokens: { $sum: "$outputTokens" },
        cacheReadTokens: { $sum: "$cacheReadTokens" },
        costUsd: { $sum: "$costUsd" },
      },
    },
  ]);

  const days = new Map<string, SpendDayRow>();
  for (let i = 0; i < SPEND_DAYS; i++) {
    const day = dhakaKey(new Date(from.getTime() + i * DAY_MS));
    days.set(day, { day, ...zero() });
  }
  const features = new Map<string, SpendFeatureRow>();
  const total = zero();
  for (const r of rows) {
    const cell: SpendTotals = {
      requests: r.requests,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      cacheReadTokens: r.cacheReadTokens,
      costUsd: r.costUsd,
    };
    const day = days.get(r._id.day);
    if (day) add(day, cell);
    const f = features.get(r._id.feature) ?? { feature: r._id.feature, ...zero() };
    add(f, cell);
    features.set(r._id.feature, f);
    add(total, cell);
  }

  const budgetUsd = dailyBudgetUsd();
  const spent = await spentToday(now);
  return {
    from: dhakaKey(from),
    days: [...days.values()],
    features: [...features.values()].sort((a, b) => b.costUsd - a.costUsd || b.requests - a.requests || a.feature.localeCompare(b.feature)),
    total,
    budget: {
      dailyUsd: budgetUsd,
      spentTodayUsd: spent,
      usedFraction: budgetUsd > 0 ? spent / budgetUsd : null,
      pricesConfigured: Number(process.env.AI_PRICE_INPUT_PER_MTOK) > 0 && Number(process.env.AI_PRICE_OUTPUT_PER_MTOK) > 0,
    },
  };
}
