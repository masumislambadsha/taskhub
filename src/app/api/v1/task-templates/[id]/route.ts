import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import TaskTemplate from "@/models/TaskTemplate";

async function handleDELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  await connectDB();
  const res = await TaskTemplate.deleteOne({ _id: id, ownerId: session.user.id });
  if (res.deletedCount === 0) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export const DELETE = withAuthGuard(handleDELETE);
