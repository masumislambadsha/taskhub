import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { aiSpendReport } from "@/lib/ai/spend";

/** AI usage and cost for the last 30 days from `ai_usage`, per feature and per day. Holds no personal data, so the demo admin may read it. */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  return NextResponse.json(await aiSpendReport());
}

export const GET = withAuthGuard(handleGET);
