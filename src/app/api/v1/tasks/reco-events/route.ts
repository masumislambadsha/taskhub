import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import RecoEvent from "@/models/RecoEvent";
import { apiError } from "@/lib/api-errors";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";

const body = z.object({
  list: z.enum(["recommended", "latest"]),
  type: z.enum(["impression", "click"]),
  taskIds: z.array(z.string().refine((s) => mongoose.isValidObjectId(s))).min(1).max(20),
});

/** Logs which list a task was shown in and clicked from, so "Recommended" can be compared with "Latest". */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  const limit = await consume("task_events", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: "Invalid event" });
  await connectDB();
  await RecoEvent.insertMany(parsed.data.taskIds.map((taskId) => ({ userId: session.user.id, list: parsed.data.list, type: parsed.data.type, taskId })), { ordered: false });
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
