import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { redeliver } from "@/lib/webhooks";
import { apiError } from "@/lib/api-errors";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";

/** Sends a delivery again: once now, and with a fresh set of attempts when that fails. */
async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  const limit = await consume("webhook_redeliver", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const outcome = await redeliver(session.user.id, id);
  if (!outcome) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true, ...outcome });
}

export const POST = withAuthGuard(handlePOST);
