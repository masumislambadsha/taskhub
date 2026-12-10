import { NextRequest, NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import { loginSchema } from "@/lib/validators/auth";
import { authorizeCredentials, LoginRateLimited } from "@/lib/credentials-login";
import { rateLimitedResponse } from "@/lib/ratelimit";
import { logger } from "@/lib/logger";
import { apiError } from "@/lib/api-errors";
import { rejectOversizedBody } from "@/lib/body-limits";
import { isDatabaseError, serviceUnavailableResponse } from "@/lib/auth-unavailable";

function getJwtSalt(): string {
  const url = process.env.NEXTAUTH_URL || "http://localhost:3000";
  return url.startsWith("https://") ? "__Secure-authjs.session-token" : "authjs.session-token";
}

/**
 * Token sign-in for the mobile app. It goes through the same `authorizeCredentials` as the web
 * form, so it has the same limits (5 tries per account and 30 per IP in 15 minutes), the same
 * suspended-account check and the same device and IP recording. Without that, this endpoint
 * would let anyone guess passwords without limit.
 */
export async function POST(req: NextRequest) {
  const tooLarge = rejectOversizedBody(req);
  if (tooLarge) return tooLarge;
  try {
    const text = await req.text();
    let body: unknown = {};
    try {
      body = JSON.parse(text);
    } catch {
      // handled by the schema below
    }
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    let user;
    try {
      user = await authorizeCredentials(parsed.data, { headers: req.headers });
    } catch (err) {
      if (err instanceof LoginRateLimited) return rateLimitedResponse(err.retryAfterSeconds);
      if (err instanceof Error && err.message === "Account suspended") {
        return apiError("ACCOUNT_SUSPENDED", 403);
      }
      throw err;
    }
    if (!user) return apiError("INVALID_CREDENTIALS", 401);

    const token = await encode({
      salt: getJwtSalt(),
      secret: process.env.NEXTAUTH_SECRET!,
      token: { id: user.id, name: user.name, email: user.email, role: user.role, coins: user.coins, picture: user.image },
    });

    return NextResponse.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, photoUrl: user.image, role: user.role, coins: user.coins },
    });
  } catch (error) {
    // The database could not check the credentials: say "try again", not "wrong password" or "server error".
    if (isDatabaseError(error)) {
      logger.warn({ err: error }, "mobile login: database unavailable");
      return serviceUnavailableResponse();
    }
    logger.error({ err: error }, "mobile login failed");
    return apiError("UNKNOWN", 500);
  }
}
