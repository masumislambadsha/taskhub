import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { badgesOf, evaluateBadges } from "@/lib/gamification/badges";
import { apiError } from "@/lib/api-errors";

/** The worker's badges and streak. Evaluates the rules first, so a badge earned a moment ago is already there. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const evaluated = await evaluateBadges(session.user.id);
  if (!evaluated) return apiError("NOT_FOUND", 404);
  return NextResponse.json({
    badges: await badgesOf(session.user.id),
    newlyEarned: evaluated.awarded,
    streak: { longest: evaluated.ctx.longestStreak },
  });
}

export const GET = withAuthGuard(handleGET);
