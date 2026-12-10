import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import WebhookEndpoint from "@/models/WebhookEndpoint";
import { apiError } from "@/lib/api-errors";

/** Removes one of your endpoints. Deliveries still queued for it are dropped when they come up. */
async function handleDELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const res = await WebhookEndpoint.deleteOne({ _id: id, userId: session.user.id });
  if (!res.deletedCount) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true });
}

export const DELETE = withAuthGuard(handleDELETE);
