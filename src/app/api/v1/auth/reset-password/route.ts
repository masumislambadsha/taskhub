import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { hashResetToken } from "@/lib/reset-token";

/** Sets a new password from an emailed token. A token works once (it is deleted by the same query that finds it). */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token = body?.token;
  const password = body?.password;
  if (typeof token !== "string" || typeof password !== "string" || password.length < 6 || password.length > 128) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const limit = await consume("password_reset_ip", clientIp(req.headers));
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  await connectDB();
  // Find and delete in one step, so two requests with the same token cannot both succeed.
  const record = await PasswordResetToken.findOneAndDelete({ tokenHash: hashResetToken(token), expiresAt: { $gt: new Date() } });
  if (!record) {
    return NextResponse.json({ error: "Token is invalid or has expired" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne({ email: record.email }, { passwordHash });
  return NextResponse.json({ ok: true });
}
