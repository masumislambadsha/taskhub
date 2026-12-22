import crypto from "node:crypto";
import type { Types } from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import EmailVerificationToken from "@/models/EmailVerificationToken";
import { BUYER_INITIAL_COINS, WORKER_INITIAL_COINS } from "@/lib/constants";
import { verifyEmailAndGrantBonus } from "@/lib/ledger/flows/users";
import { sendEmailVerificationEmail } from "@/lib/email";
import { apiError } from "@/lib/api-errors";
import { logger } from "@/lib/logger";

/** A verification link works for 24 hours, once. */
export const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** The stored form of a verification token. The emailed token itself is never saved. */
export const hashVerificationToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** The sign-up bonus a role gets once its address is proven (it used to be paid at registration). */
export const signupBonusFor = (role: string): number =>
  role === "buyer" ? BUYER_INITIAL_COINS : role === "worker" ? WORKER_INITIAL_COINS : 0;

/**
 * Whether the account counts as verified: it has `emailVerifiedAt`, or it predates verification (no
 * `emailVerificationRequired` flag), so deploying this never locks out an existing account before the backfill runs.
 */
export function isEmailVerified(u: { emailVerifiedAt?: Date | null; emailVerificationRequired?: boolean | null } | null | undefined): boolean {
  if (!u) return true;
  return Boolean(u.emailVerifiedAt) || !u.emailVerificationRequired;
}

/**
 * The one guard for what an unverified account may not do (earn by submitting, withdraw, top up): returns a 403
 * `EMAIL_NOT_VERIFIED` response, or null when the account is verified. Read from the database, not the session, so
 * clicking the link takes effect without signing in again. Roles that are not workers or buyers are never held.
 */
export async function requireVerifiedEmail(userId: string): Promise<NextResponse | null> {
  const u = await User.findById(userId).select("role emailVerifiedAt emailVerificationRequired").lean();
  if (!u || (u.role !== "worker" && u.role !== "buyer")) return null;
  return isEmailVerified(u) ? null : apiError("EMAIL_NOT_VERIFIED", 403);
}

export function verificationUrl(token: string): string {
  return `${process.env.NEXTAUTH_URL}/verify-email?token=${token}`;
}

/** Replaces any earlier link with a new one and emails it. Throws when the email could not be sent. */
export async function issueVerificationEmail(user: { _id: Types.ObjectId | string; email: string }): Promise<void> {
  await connectDB();
  await EmailVerificationToken.deleteMany({ userId: user._id });
  const token = crypto.randomBytes(32).toString("hex");
  await EmailVerificationToken.create({ userId: user._id, tokenHash: hashVerificationToken(token), expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS) });
  await sendEmailVerificationEmail(user.email, verificationUrl(token));
}

/** Marks the address proven (a Google sign-in, a reset link) and pays the sign-up bonus that was waiting. No-op for a verified account. */
export async function markEmailProven(userId: string): Promise<void> {
  try {
    await verifyEmailAndGrantBonus(userId, signupBonusFor);
    await EmailVerificationToken.deleteMany({ userId });
  } catch (err) {
    logger.error({ err, userId }, "could not mark the email verified");
    throw err;
  }
}

/**
 * Uses a link. The token is deleted by the query that finds it, so two requests with the same token cannot both
 * succeed. Returns false for an unknown, used or expired token.
 */
export async function consumeVerificationToken(token: string): Promise<boolean> {
  await connectDB();
  const record = await EmailVerificationToken.findOneAndDelete({ tokenHash: hashVerificationToken(token), expiresAt: { $gt: new Date() } });
  if (!record) return false;
  const res = await verifyEmailAndGrantBonus(String(record.userId), signupBonusFor);
  if (!res.ok) return false;
  await EmailVerificationToken.deleteMany({ userId: record.userId });
  return true;
}
