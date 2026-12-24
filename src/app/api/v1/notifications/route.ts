import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Notification from "@/models/Notification";
import { apiError } from "@/lib/api-errors";
import { startDueJobs } from "@/lib/jobs/after-response";

async function handleGET() {
  // Every signed-in page asks for this again each 30 seconds, also when nobody loads a new page.
  startDueJobs();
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
