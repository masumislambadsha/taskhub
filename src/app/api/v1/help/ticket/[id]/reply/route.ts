import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { apiError } from "@/lib/api-errors";
import { addFollowUp } from "@/lib/support-tickets";
import { drainOutboxQuietly } from "@/lib/outbox";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({ message: z.string().trim().min(2).max(2000) });

/** The user answers support on their own open ticket. 20 an hour; at most 20 follow-ups per ticket. */
async function handlePOST(req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("MESSAGE_REQUIRED", 400);
  const limit = await consume("support_follow_up", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const result = await addFollowUp((await params).id, session.user.id, parsed.data.message);
  if (!result.ok) {
    if (result.reason === "not_found") return apiError("NOT_FOUND", 404);
    return result.reason === "closed" ? apiError("TICKET_CLOSED_FOR_USER", 409) : apiError("TICKET_FOLLOW_UP_LIMIT", 409);
  }
  await drainOutboxQuietly();
  return NextResponse.json({ ok: true }, { status: 201 });
}

export const POST = withAuthGuard(handlePOST);
