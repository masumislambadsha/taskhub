import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { referralsFor } from "@/lib/dashboard-cards";
import { apiError } from "@/lib/api-errors";

/** The user's referral code and link, and how many they invited, how many qualified and what they earned. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const data = await referralsFor(session.user.id);
  if (!data) return apiError("NOT_FOUND", 404);
  return NextResponse.json(data);
}

export const GET = withAuthGuard(handleGET);
