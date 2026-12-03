import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { badgesOf, evaluateBadges } from "@/lib/gamification/badges";

/** The worker's badges and streak. Evaluates the rules first, so a badge earned a moment ago is already there. */
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const evaluated = await evaluateBadges(session.user.id);
  if (!evaluated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    badges: await badgesOf(session.user.id),
    newlyEarned: evaluated.awarded,
    streak: { longest: evaluated.ctx.longestStreak },
  });
}
