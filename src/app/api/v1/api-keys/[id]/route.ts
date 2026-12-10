import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import ApiKey from "@/models/ApiKey";
import { apiError } from "@/lib/api-errors";

/** Revokes one of your keys. It stops working at once. */
async function handleDELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const res = await ApiKey.updateOne({ _id: id, userId: session.user.id, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
  if (!res.modifiedCount) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true });
}

export const DELETE = withAuthGuard(handleDELETE);
