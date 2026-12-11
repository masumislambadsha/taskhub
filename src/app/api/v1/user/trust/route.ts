import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { trustFor } from "@/lib/dashboard-cards";
import { apiError } from "@/lib/api-errors";

/** The worker's own score, explained: components, level, history and what would move them up. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  if (session.user.role !== "worker") return apiError("TRUST_WORKERS_ONLY", 403);
  await connectDB();
  const data = await trustFor(session.user.id);
  if (!data) return apiError("NOT_FOUND", 404);
  return NextResponse.json(data);
}

export const GET = withAuthGuard(handleGET);
