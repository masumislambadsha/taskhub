import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { REFERRAL_REWARD_COINS, HOLD_MS, WORKER_QUALIFY_APPROVALS, summaryOf } from "@/lib/referrals";
import { apiError } from "@/lib/api-errors";

/** The user's referral code and link, and how many they invited, how many qualified and what they earned. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const summary = await summaryOf(session.user.id);
  if (!summary) return apiError("NOT_FOUND", 404);
  return NextResponse.json({
    ...summary,
    link: `${process.env.NEXTAUTH_URL ?? ""}/register?ref=${summary.code}`,
    rules: {
      rewardCoins: REFERRAL_REWARD_COINS,
      workerApprovals: WORKER_QUALIFY_APPROVALS,
      workerNeeds: `${WORKER_QUALIFY_APPROVALS} approved submissions`,
      buyerNeeds: "a first paid top-up",
      holdDays: HOLD_MS / 86_400_000,
    },
  });
}

export const GET = withAuthGuard(handleGET);
