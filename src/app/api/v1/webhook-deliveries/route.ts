import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import WebhookDelivery from "@/models/WebhookDelivery";
import { apiError } from "@/lib/api-errors";

/** The delivery log of your endpoints, newest first (kept 30 days). */
async function handleGET(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const deliveries = await WebhookDelivery.find({ userId: session.user.id }).sort({ createdAt: -1 }).limit(Math.min(100, Number(new URL(req.url).searchParams.get("limit")) || 50))
    .select("endpointId event status attempts redeliveries lastStatus lastError lastAttemptAt deliveredAt createdAt").lean();
  return NextResponse.json({ deliveries });
}

export const GET = withAuthGuard(handleGET);
