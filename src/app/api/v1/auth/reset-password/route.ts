import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { hashResetToken } from "@/lib/reset-token";
import { apiError } from "@/lib/api-errors";
import { markEmailProven } from "@/lib/email-verification";

/** Sets a new password from an emailed token. A token works once (it is deleted by the same query that finds it). */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token = body?.token;
  const password = body?.password;
  if (typeof token !== "string" || typeof password !== "string" || password.length < 6 || password.length > 128) {
    return apiError("VALIDATION_FAILED", 400);
  }
  const limit = await consume("password_reset_ip", clientIp(req.headers));
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  await connectDB();
  // Find and delete in one step, so two requests with the same token cannot both succeed.
  const record = await PasswordResetToken.findOneAndDelete({ tokenHash: hashResetToken(token), expiresAt: { $gt: new Date() } });
  if (!record) {
    return apiError("RESET_TOKEN_INVALID", 400);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  // Receiving the link proves the address, and a reset signs every other session and mobile token out (a stolen
  // session must not survive the password change).
  const now = new Date();
  const user = await User.findOneAndUpdate({ email: record.email }, { passwordHash, emailProvedAt: now, tokensInvalidBefore: now }, { projection: "emailVerifiedAt emailVerificationRequired" }).lean();
  // The link reached the inbox, so a sign-up still waiting for its verification link is confirmed too.
  if (user && !user.emailVerifiedAt && user.emailVerificationRequired) await markEmailProven(String(user._id));
  return NextResponse.json({ ok: true });
}
