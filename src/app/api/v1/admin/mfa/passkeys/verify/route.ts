import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { requireMfaSubject } from "@/lib/mfa-route";
import { verifyPasskey } from "@/lib/passkeys";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";

/** Checks the passkey's answer. Like a right code, it verifies the login and renews the step-up. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  const subject = requireMfaSubject(session);
  if (!subject.ok) return subject.response;
  const body = (await req.json().catch(() => null)) as { response?: Parameters<typeof verifyPasskey>[2] } | null;
  if (!body?.response?.id) return apiError("VALIDATION_FAILED", 400, { error: "A passkey answer is required" });
  // Counted with the codes.
  const limit = await consume("mfa", subject.userId);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  if (!(await verifyPasskey(req, { id: subject.userId, sid: subject.sid }, body.response))) return apiError("PASSKEY_FAILED", 401);
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
