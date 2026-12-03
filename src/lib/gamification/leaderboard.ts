import { Types } from "mongoose";
import { dhakaWeekKey, dhakaWeekStart } from "@/lib/earning-limits";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";

const WEEK_MS = 7 * 86_400_000;

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  coins: number;
}

export interface WeeklyLeaderboard {
  weekKey: string;
  /** Everyone who qualifies, best first (callers show the top of it). */
  entries: LeaderboardEntry[];
}

/**
 * Coins earned this week (Monday to Sunday, Dhaka time) from approved submissions, ranked.
 * Anti-gaming, enforced here:
 * - only workers at level Regular (L1) or above appear (new accounts cannot top the board),
 * - suspended workers and workers with an open or confirmed fraud flag do not appear,
 * - coins from a buyer linked to the worker (an open or confirmed self-dealing flag) do not count.
 * It is computed from the approved submissions themselves rather than kept as a running counter,
 * because approvals happen on several paths (buyer, automatic, dispute win) and a counter updated
 * on each of them would drift; a query cannot.
 */
export async function computeWeeklyLeaderboard(now = new Date()): Promise<WeeklyLeaderboard> {
  const start = dhakaWeekStart(now);
  const end = new Date(start.getTime() + WEEK_MS);

  const [rows, flags] = await Promise.all([
    Submission.aggregate<{ _id: { w: Types.ObjectId; b: Types.ObjectId }; coins: number }>([
      { $match: { status: "approved", decidedAt: { $gte: start, $lt: end } } },
      { $group: { _id: { w: "$workerId", b: "$taskBuyerId" }, coins: { $sum: "$payableAmount" } } },
    ]),
    FraudFlag.find({ status: { $in: ["open", "confirmed"] } }).select("userId type evidence.otherUserId").lean(),
  ]);

  const flagged = new Set(flags.map((f) => String(f.userId)));
  // A self-dealing flag sits on whichever of the two accounts was being checked, so the pair counts in both directions.
  const linked = new Set(
    flags
      .filter((f) => f.type === "self_dealing" && f.evidence?.otherUserId)
      .flatMap((f) => [`${f.userId}|${f.evidence.otherUserId}`, `${f.evidence.otherUserId}|${f.userId}`]),
  );

  const totals = new Map<string, number>();
  for (const r of rows) {
    const w = String(r._id.w);
    if (flagged.has(w) || linked.has(`${w}|${r._id.b}`)) continue;
    totals.set(w, (totals.get(w) ?? 0) + r.coins);
  }
  if (totals.size === 0) return { weekKey: dhakaWeekKey(now), entries: [] };

  const users = await User.find({ _id: { $in: [...totals.keys()] }, role: "worker", status: "active", "trust.level": { $gte: 1 } })
    .select("name")
    .lean();
  const entries = users
    .map((u) => ({ userId: String(u._id), name: u.name, coins: totals.get(String(u._id)) ?? 0 }))
    .sort((a, b) => b.coins - a.coins || a.userId.localeCompare(b.userId))
    .map((e, i) => ({ rank: i + 1, ...e }));
  return { weekKey: dhakaWeekKey(now), entries };
}

const CACHE_MS = 60_000;
let cached: { at: number; weekKey: string; value: WeeklyLeaderboard } | null = null;

/** The leaderboard, recomputed at most once a minute per process (it is public, so it must not be a way to load the database). */
export async function weeklyLeaderboard(now = new Date()): Promise<WeeklyLeaderboard> {
  const key = dhakaWeekKey(now);
  if (cached && cached.weekKey === key && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = await computeWeeklyLeaderboard(now);
  cached = { at: Date.now(), weekKey: key, value };
  return value;
}

export function resetLeaderboardCache(): void {
  cached = null;
}
