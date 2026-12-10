import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import Referral from "@/models/Referral";

/** Admin view of the referral programme: counts by status, why referrals were blocked, and the total cost in coins. */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  const [byStatus, blocked, cost] = await Promise.all([
    Referral.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Referral.aggregate<{ _id: string; n: number }>([{ $match: { status: "blocked" } }, { $group: { _id: "$blockReason", n: { $sum: 1 } } }]),
    Referral.aggregate<{ _id: null; coins: number }>([{ $match: { status: "paid" } }, { $group: { _id: null, coins: { $sum: { $multiply: ["$rewardCoins", 2] } } } }]),
  ]);
  return NextResponse.json({
    byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.n])),
    blockedReasons: Object.fromEntries(blocked.map((r) => [r._id ?? "unknown", r.n])),
    totalCostCoins: cost[0]?.coins ?? 0,
  });
}

export const GET = withAuthGuard(handleGET);
