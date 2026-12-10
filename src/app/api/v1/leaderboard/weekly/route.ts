import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { weeklyLeaderboard } from "@/lib/gamification/leaderboard";

/**
 * This week's top 10 (Monday to Sunday, Dhaka time) and, for a signed-in worker, their own rank.
 * Only level Regular and above appear, and coins from linked buyers do not count.
 */
async function handleGET() {
  await connectDB();
  const [board, session] = await Promise.all([weeklyLeaderboard(), auth()]);
  const you = session?.user?.role === "worker" ? board.entries.find((e) => e.userId === session.user.id) : undefined;
  return NextResponse.json({
    weekKey: board.weekKey,
    top: board.entries.slice(0, 10).map(({ rank, name, coins }) => ({ rank, name, coins })),
    qualified: board.entries.length,
    ...(session?.user?.role === "worker" ? { you: you ? { rank: you.rank, coins: you.coins } : null } : {}),
  });
}

export const GET = withAuthGuard(handleGET);
