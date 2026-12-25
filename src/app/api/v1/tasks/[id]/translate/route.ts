import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { translateTask } from "@/lib/ai/translate";
import { allowanceOf, rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

const bodySchema = z.object({ to: z.enum(["en", "bn"]) });

/** "Translate": the task's text in the reader's language. The buyer's own text is never changed. */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: parsed.error.flatten() });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const out = await translateTask(id, parsed.data.to, allowanceOf(session.user, req.headers));
  switch (out.status) {
    case "translated":
      return NextResponse.json(out.text);
    case "not_found":
      return apiError("NOT_FOUND", 404);
    case "too_long":
      return apiError("TRANSLATE_TOO_LONG", 400);
    case "rate_limited":
      return rateLimitedResponse(out.retryAfterSeconds);
    case "disabled":
    case "budget":
      return apiError("AI_UNAVAILABLE", 503);
    default:
      return apiError("AI_FAILED", 502);
  }
}

export const POST = withRequestLogging("/api/v1/tasks/[id]/translate", withAuthGuard(handlePOST));
