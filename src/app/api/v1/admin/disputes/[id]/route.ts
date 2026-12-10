import { withAuthGuard } from "@/lib/auth-unavailable";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { disputeContext } from "@/lib/dispute-context";
import { apiError } from "@/lib/api-errors";

/** One dispute with the task, the proof, both statements and both users' history. */
async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const context = await disputeContext(id);
  if (!context) return apiError("NOT_FOUND", 404);
  return NextResponse.json(context);
}

export const GET = withAuthGuard(handleGET);
