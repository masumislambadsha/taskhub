import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { apiError } from "@/lib/api-errors";
import { markTicketRead } from "@/lib/support-tickets";

type Ctx = { params: Promise<{ id: string }> };

/** Marks the replies on the user's own ticket as read. Safe to repeat. */
async function handlePOST(_req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  if (!(await markTicketRead((await params).id, session.user.id))) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
