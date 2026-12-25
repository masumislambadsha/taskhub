import { withAuthGuard } from "@/lib/auth-unavailable";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import { deleteFundedTask, updateFundedTask } from "@/lib/ledger/flows/tasks";
import { redactEmailFields } from "@/lib/privacy";
import { taskSchema } from "@/lib/validators/task";
import { aiEnabled } from "@/lib/ai/client";
import { apiError } from "@/lib/api-errors";

async function handleGET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await connectDB();
  const { id } = await params;
  if (!mongoose.isValidObjectId(id))
    return apiError("NOT_FOUND", 404);
  const task = await Task.findById(id).lean();
  if (!task) return apiError("NOT_FOUND", 404);
  const session = await auth();
  const [safe] = redactEmailFields([task], ["buyerEmail"], session?.user, "buyerId");
  // The page offers "Translate" only where an AI model is set up and someone is signed in.
  return NextResponse.json({ ...safe, canTranslate: Boolean(session) && aiEnabled() });
}

async function handlePUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }
  await connectDB();
  const { id } = await params;
  if (!mongoose.isValidObjectId(id))
    return apiError("NOT_FOUND", 404);

  const body = await req.json();
  const parsed = taskSchema.safeParse(body);
  if (!parsed.success)
    return apiError("VALIDATION_FAILED", 400, { error: parsed.error.flatten() });

  const result = await updateFundedTask({
    taskId: id,
    buyerId: session.user.id,
    data: parsed.data,
  });
  if (!result.ok) {
    if (result.reason === "insufficient_coins")
      return NextResponse.json({ error: "INSUFFICIENT_COINS" }, { status: 400 });
    if (result.reason === "escrow_insufficient")
      return apiError("ESCROW_OUT_OF_BALANCE", 409);
    if (result.reason === "reward_locked") return apiError("REWARD_LOCKED", 409);
    if (result.reason === "finished") return apiError("TASK_FINISHED", 409);
    return apiError("NOT_FOUND", 404);
  }
  return NextResponse.json(result.task);
}

async function handleDELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }
  await connectDB();
  const { id } = await params;
  if (!mongoose.isValidObjectId(id))
    return apiError("TASK_NOT_DELETABLE", 404);
  const result = await deleteFundedTask({ taskId: id, buyerId: session.user.id });
  if (!result.ok)
    return apiError("TASK_NOT_DELETABLE", 404);
  return NextResponse.json({ ok: true });
}

export const GET = withAuthGuard(handleGET);
export const PUT = withAuthGuard(handlePUT);
export const DELETE = withAuthGuard(handleDELETE);
