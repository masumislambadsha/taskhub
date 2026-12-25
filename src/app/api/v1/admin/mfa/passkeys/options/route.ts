import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { hasAuthenticatorApp, registrationOptions } from "@/lib/passkeys";

/** Starts adding a passkey: what the browser needs to make one. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  const guard = await requireAdmin(session, "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  await connectDB();
  if (!(await hasAuthenticatorApp(guard.userId))) return apiError("MFA_SETUP_REQUIRED", 403);
  return NextResponse.json(await registrationOptions(req, { id: guard.userId, sid: (session?.user as { sid?: string } | undefined)?.sid, email: session?.user?.email ?? guard.userId }));
}

export const POST = withAuthGuard(handlePOST);
