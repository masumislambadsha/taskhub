import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { earningLimitsFor } from "@/lib/dashboard-cards";
import { apiError } from "@/lib/api-errors";

/** What the worker may still take today (earned or waiting for review counts), and when it resets. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  return NextResponse.json(await earningLimitsFor(session.user.id));
}

export const GET = withAuthGuard(handleGET);
