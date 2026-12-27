import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { requireMfaSubject } from "@/lib/mfa-route";
import { authenticationOptions } from "@/lib/passkeys";

/** Starts the two-factor step with a passkey instead of a code. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  const subject = requireMfaSubject(session);
  if (!subject.ok) return subject.response;
  await connectDB();
  const options = await authenticationOptions(req, { id: subject.userId, sid: subject.sid });
  if (!options) return apiError("NOT_FOUND", 404);
  return NextResponse.json(options);
}

export const POST = withAuthGuard(handlePOST);
