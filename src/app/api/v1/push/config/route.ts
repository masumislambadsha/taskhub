import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { vapidPublicKey } from "@/lib/web-push";
import { apiError } from "@/lib/api-errors";

/** The public VAPID key the browser needs to subscribe, or null when push is not set up on this server. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  return NextResponse.json({ publicKey: vapidPublicKey() });
}

export const GET = withAuthGuard(handleGET);
