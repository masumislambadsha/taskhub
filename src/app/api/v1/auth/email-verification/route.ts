import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { isEmailVerified, issueVerificationEmail } from "@/lib/email-verification";
import { apiError } from "@/lib/api-errors";
import { logger } from "@/lib/logger";

/** Whether the signed-in account has confirmed its address (the banner reads this). Read from the database, not the session. */
export async function GET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const user = await User.findById(session.user.id).select("emailVerifiedAt emailVerificationRequired").lean();
  return NextResponse.json({ verified: isEmailVerified(user) });
}

/** Sends the signed-in account a new verification link (the old one stops working). 3 per hour per account. */
export async function POST() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const limit = await consume("email_verification", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const user = await User.findById(session.user.id).select("email emailVerifiedAt emailVerificationRequired").lean();
  if (!user) return apiError("UNAUTHORIZED", 401);
  if (isEmailVerified(user)) return apiError("ALREADY_VERIFIED", 409);
  try {
    await issueVerificationEmail(user);
  } catch (err) {
    logger.error({ err }, "verification email failed");
    return apiError("EMAIL_SEND_FAILED", 502);
  }
  return NextResponse.json({ ok: true });
}
