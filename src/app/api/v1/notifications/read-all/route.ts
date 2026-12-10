import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Notification from "@/models/Notification";
import { apiError } from "@/lib/api-errors";

async function handlePOST() {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);
  await connectDB();
  await Notification.updateMany(
    { toUserId: session.user.id, isRead: false },
    { isRead: true },
  );
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
