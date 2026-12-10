import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { listFeedback } from "@/lib/admin-support";

/** Help-bot thumbs up or down, newest first (`?helpful=yes|no&answered=answered|declined&page=`). Holds no emails. */
async function handleGET(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  return NextResponse.json(await listFeedback(new URL(req.url).searchParams));
}

export const GET = withAuthGuard(handleGET);
