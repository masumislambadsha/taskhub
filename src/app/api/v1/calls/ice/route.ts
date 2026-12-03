import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { iceServersFor } from "@/lib/turn";
import { withRequestLogging } from "@/lib/with-request-logging";

/** STUN and short-lived TURN credentials for a call. Signed-in users only; the TURN secret is never sent. */
export const GET = withRequestLogging("/api/v1/calls/ice", async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json(iceServersFor(session.user.id), { headers: { "cache-control": "no-store" } });
});
