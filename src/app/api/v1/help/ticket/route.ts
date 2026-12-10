import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import SupportTicket from "@/models/SupportTicket";
import { apiError } from "@/lib/api-errors";

const body = z.object({
  message: z.string().trim().min(5).max(2000),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(20).default([]),
});

/** "Talk to a human": a support ticket with the help chat attached. Limited to 5 an hour. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("MESSAGE_REQUIRED", 400);
  const limit = await consume("support_ticket", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const ticket = await SupportTicket.create({ userId: session.user.id, email: session.user.email ?? "", ...parsed.data });
  return NextResponse.json({ ok: true, ticketId: String(ticket._id) }, { status: 201 });
}

export const POST = withAuthGuard(handlePOST);
