import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Notification from "@/models/Notification";
import { apiError } from "@/lib/api-errors";

async function handleGET() {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  await connectDB();
  const notifications = await Notification.find({ toUserId: session.user.id })
    .sort("-createdAt")
    .limit(20)
    .lean();

  return NextResponse.json(notifications);
}

export const GET = withAuthGuard(handleGET);
