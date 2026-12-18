import { NextRequest, NextResponse } from "next/server";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { consumeVerificationToken } from "@/lib/email-verification";
import { apiError } from "@/lib/api-errors";

/**
 * Confirms an address from the emailed link's token. A POST (the page sends it), not a GET, so a mail scanner that
 * opens the link cannot use it up. The token works once; a valid one also posts the sign-up bonus.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token = body?.token;
  if (typeof token !== "string" || token.length < 16 || token.length > 200) return apiError("VERIFICATION_TOKEN_INVALID", 400);
  const limit = await consume("email_verification_ip", clientIp(req.headers));
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  if (!(await consumeVerificationToken(token))) return apiError("VERIFICATION_TOKEN_INVALID", 400);
  return NextResponse.json({ ok: true });
}
