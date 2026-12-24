import mongoose from "mongoose";
import { badgesOf, evaluateBadges } from "@/lib/gamification/badges";
import { weeklyLeaderboard } from "@/lib/gamification/leaderboard";
import { REFERRAL_REWARD_COINS, HOLD_MS, WORKER_QUALIFY_APPROVALS, summaryOf } from "@/lib/referrals";
import { getEconomySettings } from "@/lib/app-settings";
import { dhakaDayStart, dhakaNextMidnight } from "@/lib/dhaka-day";
import { dailyCapFor } from "@/lib/earning-limits";
import type { DeviceType } from "@/lib/device-type";
import { recommend } from "@/lib/search/hybrid";
import { ensureTrustLevel, recomputeTrust } from "@/lib/trust-data";
import { explainTrust, levelName, levelsFor } from "@/lib/trust";
import { trustLines } from "@/lib/trust-text";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import Submission from "@/models/Submission";
import User from "@/models/User";

/**
 * The data of the dashboard cards. The `/api/v1/...` routes and the server-rendered dashboard pages both call
 * these, so the page can put the card in the first HTML instead of fetching it after hydration. Callers have
 * already checked the session and connected to the database.
 */

/** The worker's own score, explained: components, level, history and what would move them up. */
export async function trustFor(userId: string, locale: Locale = DEFAULT_LOCALE) {
  // Fresh when the worker looks at it.
  const res = await recomputeTrust(userId);
  if (!res) return null;
  const user = await User.findById(userId).select("trustHistory").lean();
  const mins = (await getEconomySettings()).levelMins;
  return {
    score: res.result.score,
    level: res.result.level,
    levelName: levelName(res.result.level),
    components: res.result.components,
    capped: res.result.capped,
    explanation: trustLines(explainTrust(res.result, res.input, mins), locale),
    levels: levelsFor(mins),
    history: user?.trustHistory ?? [],
  };
}

/** What the worker may still take today (earned or waiting for review counts), and when it resets. */
export async function earningLimitsFor(userId: string) {
  const now = new Date();
  const level = await ensureTrustLevel(userId);
  const [row] = await Submission.aggregate<{ total: number }>([
    { $match: { workerId: new mongoose.Types.ObjectId(userId), status: { $in: ["pending", "approved"] }, createdAt: { $gte: dhakaDayStart(now) } } },
    { $group: { _id: null, total: { $sum: "$payableAmount" } } },
  ]);
  const cap = dailyCapFor(level, (await getEconomySettings()).dailyEarningCaps);
  const used = row?.total ?? 0;
  return { level, cap, used, remaining: Math.max(0, cap - used), resetsAt: dhakaNextMidnight(now) };
}

/** "Recommended for you": nearest the worker's taste, or the newest tasks when there is no history yet. */
export async function recommendedFor(userId: string, device?: DeviceType) {
  const level = await ensureTrustLevel(userId);
  return recommend({ userId, level, device });
}

/** The worker's badges and streak. Evaluates the rules first, so a badge earned a moment ago is already there. */
export async function badgesFor(userId: string) {
  const evaluated = await evaluateBadges(userId);
  if (!evaluated) return null;
  return {
    badges: await badgesOf(userId),
    newlyEarned: evaluated.awarded,
    streak: { longest: evaluated.ctx.longestStreak },
  };
}

/** This week's top 10 (Monday to Sunday, Dhaka time) and, for a worker, their own rank. */
export async function weeklyFor(workerId?: string) {
  const board = await weeklyLeaderboard();
  const you = workerId ? board.entries.find((e) => e.userId === workerId) : undefined;
  return {
    weekKey: board.weekKey,
    top: board.entries.slice(0, 10).map(({ rank, name, coins }) => ({ rank, name, coins })),
    qualified: board.entries.length,
    ...(workerId ? { you: you ? { rank: you.rank, coins: you.coins } : null } : {}),
  };
}

/** The user's referral code and link, and how many they invited, how many qualified and what they earned. */
export async function referralsFor(userId: string) {
  const summary = await summaryOf(userId);
  if (!summary) return null;
  return {
    ...summary,
    link: `${process.env.NEXTAUTH_URL ?? ""}/register?ref=${summary.code}`,
    rules: {
      rewardCoins: REFERRAL_REWARD_COINS,
      workerApprovals: WORKER_QUALIFY_APPROVALS,
      workerNeeds: `${WORKER_QUALIFY_APPROVALS} approved submissions`,
      buyerNeeds: "a first paid top-up",
      holdDays: HOLD_MS / 86_400_000,
    },
  };
}
