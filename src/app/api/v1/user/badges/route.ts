import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { badgesFor } from "@/lib/dashboard-cards";
import { apiError } from "@/lib/api-errors";

/** The worker's badges and streak. Evaluates the rules first, so a badge earned a moment ago is already there. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const data = await badgesFor(session.user.id);
  if (!data) return apiError("NOT_FOUND", 404);
  return NextResponse.json(data);
}

export const GET = withAuthGuard(handleGET);
