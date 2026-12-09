import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Notification from "@/models/Notification";
import { apiError } from "@/lib/api-errors";

export async function GET() {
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
