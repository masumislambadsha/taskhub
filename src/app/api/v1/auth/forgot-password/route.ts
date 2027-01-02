import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import { sendPasswordResetEmail } from "@/lib/email";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { logger } from "@/lib/logger";
import { hashResetToken } from "@/lib/reset-token";
import { apiError } from "@/lib/api-errors";
import { chooseLocale, isLocale, LOCALE_COOKIE } from "@/i18n/config";

/**
 * Sends a reset link. The answer is the same whether or not the address has an account (and
 * whether or not the email could be sent), so this cannot be used to find out who is registered.
 * Limited to 3 emails an hour per address and 10 requests an hour per IP.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254) {
    return apiError("EMAIL_REQUIRED", 400);
  }

  const [byIp, byEmail] = await Promise.all([consume("password_reset_ip", clientIp(req.headers)), consume("password_reset", email)]);
  if (!byIp.ok || !byEmail.ok) return rateLimitedResponse(Math.max(byIp.retryAfterSeconds, byEmail.retryAfterSeconds));

  await connectDB();
  const user = await User.findOne({ email });
  if (user) {
    await PasswordResetToken.deleteMany({ email });
    const token = crypto.randomBytes(32).toString("hex");
    await PasswordResetToken.create({ email, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
    // In the language of the page that asked, chosen as for a page: the cookie, the account's setting, the browser's.
    const cookie = req.cookies.get(LOCALE_COOKIE)?.value;
    const locale = isLocale(cookie) ? cookie : chooseLocale({ user: user.locale, acceptLanguage: req.headers.get("accept-language") });
    try {
      await sendPasswordResetEmail(email, `${process.env.NEXTAUTH_URL}/reset-password?token=${token}`, locale);
    } catch (err) {
      // Not shown to the caller: a different answer here would reveal that the account exists.
      logger.error({ err }, "password reset email failed");
    }
  }
  return NextResponse.json({ ok: true });
}
