import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { REFERRAL_REWARD_COINS, HOLD_MS, WORKER_QUALIFY_APPROVALS, summaryOf } from "@/lib/referrals";

/** The user's referral code and link, and how many they invited, how many qualified and what they earned. */
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const summary = await summaryOf(session.user.id);
  if (!summary) return NextResponse.json({ error: "Not found" }, { status: 404 });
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
