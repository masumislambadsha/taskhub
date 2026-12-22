import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { apiError } from "@/lib/api-errors";
import { findOwnTicket, ticketForUser } from "@/lib/support-tickets";

type Ctx = { params: Promise<{ id: string }> };

/** One of the signed-in user's own support requests with its whole thread. Someone else's ticket is a 404. Reading does not mark it read (POST .../read does). */
async function handleGET(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const row = await findOwnTicket((await params).id, session.user.id);
  if (!row) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ticket: ticketForUser(row) }, { headers: { "Cache-Control": "private, no-store" } });
}

export const GET = withAuthGuard(handleGET);
