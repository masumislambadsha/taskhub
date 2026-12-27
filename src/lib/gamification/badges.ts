import Dispute, { OPENED_BY_WORKER } from "@/models/Dispute";
import Submission from "@/models/Submission";
import UserBadge from "@/models/UserBadge";
import { gatherTrustInput } from "@/lib/trust-data";
import { weeklyLeaderboard } from "./leaderboard";
import { recomputeStreak } from "./streak";

export interface BadgeContext {
  approvedTotal: number;
  approved90: number;
  longestStreak: number;
  disputesOpened90: number;
  confirmedFlags: number;
  weeklyRank: number | null;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  earned: (c: BadgeContext) => boolean;
}

/** The badges, as plain rules. Approvals from linked accounts never count (they are left out of `approvedTotal`). */
export const BADGES: BadgeDef[] = [
  { id: "first_task", name: "First Task", description: "Your first approved submission.", earned: (c) => c.approvedTotal >= 1 },
  { id: "approved_100", name: "100 Approved", description: "100 approved submissions.", earned: (c) => c.approvedTotal >= 100 },
  { id: "streak_30", name: "30-Day Streak", description: "An approved submission on 30 days in a row (Dhaka time).", earned: (c) => c.longestStreak >= 30 },
  {
    id: "zero_disputes_90",
    name: "Zero Disputes in 90 Days",
    description: "At least 10 approved submissions in the last 90 days and no appeals opened.",
    earned: (c) => c.approved90 >= 10 && c.disputesOpened90 === 0,
  },
  { id: "top10_week", name: "Top 10 This Week", description: "Among the ten top earners of the current week.", earned: (c) => c.weeklyRank !== null && c.weeklyRank <= 10 },
];

/** A worker with a confirmed fraud flag earns no badges. */
export function earnedBadgeIds(c: BadgeContext): string[] {
  if (c.confirmedFlags > 0) return [];
  return BADGES.filter((b) => b.earned(c)).map((b) => b.id);
}

export async function badgeContext(workerId: string, now = new Date()): Promise<{ ctx: BadgeContext; streak: Awaited<ReturnType<typeof recomputeStreak>> } | null> {
  const input = await gatherTrustInput(workerId, now);
  if (!input) return null;
  const [streak, disputesOpened90, board] = await Promise.all([
    recomputeStreak(workerId, now),
    Dispute.countDocuments({ workerId, createdAt: { $gte: new Date(now.getTime() - 90 * 86_400_000) }, ...OPENED_BY_WORKER }),
    weeklyLeaderboard(now),
  ]);
  const rank = board.entries.find((e) => e.userId === workerId)?.rank ?? null;
  return {
    streak,
    ctx: {
      approvedTotal: input.approvedTotal,
      approved90: input.approved90,
      longestStreak: streak.longest,
      disputesOpened90,
      confirmedFlags: input.confirmedFlags,
      weeklyRank: rank,
    },
  };
}

/**
 * Evaluates every rule for a worker and awards what is newly earned. Safe to run any number of
 * times: the unique index on (user, badge) means a badge is awarded once. Returns the new ones.
 */
export async function evaluateBadges(workerId: string, now = new Date()): Promise<{ awarded: string[]; ctx: BadgeContext } | null> {
  const got = await badgeContext(workerId, now);
  if (!got) return null;
  const awarded: string[] = [];
  for (const id of earnedBadgeIds(got.ctx)) {
    const res = await UserBadge.updateOne({ userId: workerId, badge: id }, { $setOnInsert: { awardedAt: now } }, { upsert: true });
    if (res.upsertedCount) awarded.push(id);
  }
  return { awarded, ctx: got.ctx };
}

/** The worker's badges: every badge with whether and when it was earned. */
export async function badgesOf(workerId: string) {
  const mine = await UserBadge.find({ userId: workerId }).lean();
  const when = new Map(mine.map((b) => [b.badge, b.awardedAt]));
  return BADGES.map((b) => ({ id: b.id, name: b.name, description: b.description, earned: when.has(b.id), awardedAt: when.get(b.id) ?? null }));
}

/** Run by the sweep: re-evaluates workers with an approval in the last day. `outOfTime` ends it early. */
export async function refreshGamification(limit = 200, now = new Date(), outOfTime?: () => boolean): Promise<number> {
  const ids = (await Submission.find({ status: "approved", decidedAt: { $gte: new Date(now.getTime() - 86_400_000) } }).distinct("workerId")).slice(0, limit);
  let done = 0;
  for (const id of ids) {
    if (outOfTime?.()) break;
    await evaluateBadges(String(id), now);
    done++;
  }
  return done;
}
