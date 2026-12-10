import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { dailyCapFor, dhakaDayStart, dhakaNextMidnight } from "@/lib/earning-limits";
import { ensureTrustLevel } from "@/lib/trust-data";
import Submission from "@/models/Submission";
import { apiError } from "@/lib/api-errors";

/** What the worker may still take today (earned or waiting for review counts), and when it resets. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const now = new Date();
  const level = await ensureTrustLevel(session.user.id);
  const [row] = await Submission.aggregate<{ total: number }>([
    { $match: { workerId: new mongoose.Types.ObjectId(session.user.id), status: { $in: ["pending", "approved"] }, createdAt: { $gte: dhakaDayStart(now) } } },
    { $group: { _id: null, total: { $sum: "$payableAmount" } } },
  ]);
  const cap = dailyCapFor(level);
  const used = row?.total ?? 0;
  return NextResponse.json({ level, cap, used, remaining: Math.max(0, cap - used), resetsAt: dhakaNextMidnight(now) });
}

export const GET = withAuthGuard(handleGET);
