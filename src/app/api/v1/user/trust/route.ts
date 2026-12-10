import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { recomputeTrust } from "@/lib/trust-data";
import { LEVELS, explainTrust, levelName } from "@/lib/trust";
import User from "@/models/User";
import { apiError } from "@/lib/api-errors";

/** The worker's own score, explained: components, level, history and what would move them up. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  if (session.user.role !== "worker") return apiError("TRUST_WORKERS_ONLY", 403);
  await connectDB();

  // Fresh when the worker looks at it.
  const res = await recomputeTrust(session.user.id);
  if (!res) return apiError("NOT_FOUND", 404);
  const user = await User.findById(session.user.id).select("trustHistory").lean();
  return NextResponse.json({
    score: res.result.score,
    level: res.result.level,
    levelName: levelName(res.result.level),
    components: res.result.components,
    capped: res.result.capped,
    explanation: explainTrust(res.result, res.input),
    levels: LEVELS,
    history: user?.trustHistory ?? [],
  });
}

export const GET = withAuthGuard(handleGET);
