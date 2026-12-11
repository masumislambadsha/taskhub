import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { recommendedFor } from "@/lib/dashboard-cards";
import { apiError } from "@/lib/api-errors";

/** "Recommended for you": nearest the worker's taste, or the newest tasks when there is no history yet. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  return NextResponse.json(await recommendedFor(session.user.id));
}

export const GET = withAuthGuard(handleGET);
