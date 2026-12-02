import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import SupportTicket from "@/models/SupportTicket";

const body = z.object({
  message: z.string().trim().min(5).max(2000),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(20).default([]),
});

/** "Talk to a human": a support ticket with the help chat attached. Limited to 5 an hour. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a short message for support" }, { status: 400 });
  const limit = await consume("support_ticket", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const ticket = await SupportTicket.create({ userId: session.user.id, email: session.user.email ?? "", ...parsed.data });
  return NextResponse.json({ ok: true, ticketId: String(ticket._id) }, { status: 201 });
}
