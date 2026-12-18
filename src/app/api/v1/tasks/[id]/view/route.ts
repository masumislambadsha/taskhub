import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import TaskView from "@/models/TaskView";
import { apiError } from "@/lib/api-errors";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";

/**
 * A worker opened the task. Records the first time only (the minimum time on
 * task counts from then), so reopening or refreshing never restarts the clock.
 */
async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  const limit = await consume("task_events", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  if (!(await Task.exists({ _id: id }))) return apiError("NOT_FOUND", 404);

  await TaskView.updateOne(
    { taskId: id, workerId: session.user.id },
    { $setOnInsert: { viewedAt: new Date() } },
    { upsert: true },
  );
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
