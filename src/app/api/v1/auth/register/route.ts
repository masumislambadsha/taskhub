import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { registerSchema } from "@/lib/validators/auth";
import {
  createUserWithBonus,
  isDuplicateKeyError,
} from "@/lib/ledger/flows/users";
import { fromAcceptLanguage, isLocale } from "@/i18n/config";
import { issueVerificationEmail } from "@/lib/email-verification";
import { sendAlreadyRegisteredEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { deviceIdFrom, evaluateLinks, normalizeEmail, recordSighting } from "@/lib/fraud/signals";
import { attachReferral } from "@/lib/referrals";

export async function POST(req: NextRequest) {
  // Per IP and device: a shared carrier IP is not blocked by one person's signups,
  // and one device cannot make accounts in bulk.
  // The server-issued cookie ID wins; the header is only the fallback for clients without cookies.
  const device = deviceIdFrom(req.headers) || "none"; // a malformed header is not a key: it would let anyone rotate the limit
  const limit = await consume("signup", `${clientIp(req.headers)}:${device}`);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  const body = await req.json();
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  await connectDB();
  const { name, email, password, role, photoUrl, ref } = parsed.data;

  // Hashed before anything is looked up, so a taken address costs the same time as a new one.
  const passwordHash = await bcrypt.hash(password, 12);

  // The answer is the same whether or not the address is registered, so sign-up cannot be used to find out who has an
  // account (forgot-password already works this way). The owner of a taken address is told by email instead.
  // One inbox, one account: a Gmail address with dots or a +tag is the same inbox.
  const emailNormalized = normalizeEmail(email);
  const answer = () => NextResponse.json({ ok: true, verificationRequired: true }, { status: 201 });
  const taken = async () => {
    const mailLimit = await consume("signup_taken_mail", emailNormalized);
    if (mailLimit.ok) {
      try {
        await sendAlreadyRegisteredEmail(email, `${process.env.NEXTAUTH_URL}/login`);
      } catch (err) {
        logger.error({ err }, "already-registered email failed");
      }
    }
    return answer();
  };
  if ((await User.exists({ email })) || (await User.exists({ emailNormalized }))) return taken();

  // The sign-up bonus is not paid here: it is posted when the address is confirmed (src/lib/email-verification.ts), so a
  // throwaway address earns nothing and cannot be used to take over someone else's.
  // The language of the email: the language cookie, else the browser's (the same order the pages use for a visitor).
  const localeCookie = req.cookies.get("NEXT_LOCALE")?.value;
  const locale = isLocale(localeCookie) ? localeCookie : fromAcceptLanguage(req.headers.get("accept-language"));

  let userId: string;
  try {
    ({ userId } = await createUserWithBonus({
      // New workers must be approved by an admin before they can earn (roadmap 3.7).
      data: {
        name, email, emailNormalized, passwordHash, photoUrl, role,
        emailVerificationRequired: true,
        ...(locale ? { locale } : {}),
        ...(role === "worker" ? { workerStatus: "unverified" as const } : {}),
      },
      bonus: 0,
    }));
  } catch (err) {
    // Two sign-ups with the same email at once: the unique index picks one.
    if (isDuplicateKeyError(err)) return answer();
    throw err;
  }
  await attachReferral(userId, role, ref);
  await recordSighting(userId, req.headers, "register");
  await evaluateLinks(userId);
  try {
    await issueVerificationEmail({ _id: userId, email });
  } catch (err) {
    // The account exists; the banner's "send again" button retries.
    logger.error({ err }, "verification email failed");
  }
  return answer();
}
