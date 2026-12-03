import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { vapidPublicKey } from "@/lib/web-push";

/** The public VAPID key the browser needs to subscribe, or null when push is not set up on this server. */
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ publicKey: vapidPublicKey() });
}
