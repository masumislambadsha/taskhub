import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import HelpFeedback from "@/models/HelpFeedback";
import { apiError } from "@/lib/api-errors";

const body = z.object({ question: z.string().trim().min(1).max(600), answer: z.string().trim().min(1).max(4000), helpful: z.boolean() });

/** Thumbs up or down on one answer. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: "Invalid feedback" });
  await connectDB();
  await HelpFeedback.create({ userId: session.user.id, ...parsed.data });
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
