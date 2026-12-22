import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { createUserWithBonus, isDuplicateKeyError } from "@/lib/ledger/flows/users";
import { WORKER_INITIAL_COINS } from "@/lib/constants";
import { isEmailVerified, markEmailProven } from "@/lib/email-verification";
import { normalizeEmail } from "@/lib/fraud/signals";

/**
 * Runs after Google has vouched for an address: creates the account the first time, and closes a pre-registration
 * takeover. Sign-up with a password does not check the address, so anyone could register someone else's address
 * with a password they know and wait for the owner to sign in with Google, which lands in that same account. When
 * Google proves the address for an account whose address was never proven, the password (which only the squatter
 * can know) is removed, and every session and mobile token issued so far stops working. The owner sets a password
 * again with "forgot password" if they want one.
 */
export async function ensureGoogleUser(user: { email?: string | null; name?: string | null; image?: string | null }): Promise<void> {
  await connectDB();
  const existing = await User.findOne({ email: user.email! });
  if (!existing) {
    // One inbox, one account (sign-up enforces this with `emailNormalized`; a Gmail address with dots or a +tag is the
    // same inbox). A Google account claims its inbox the same way, so a later sign-up with another spelling is "taken".
    // If a password account already holds the inbox under another spelling, this account cannot take the claim (the
    // index is unique), and the bonus is withheld when that account is verified (the inbox already got its bonus). An
    // unverified holder does not count: anyone can register an address they do not own, and the real owner must not
    // lose their bonus to it.
    const emailNormalized = normalizeEmail(user.email!);
    const holder = await User.findOne({ emailNormalized }).select("emailVerifiedAt emailVerificationRequired").lean();
    const bonusPaidToInbox = Boolean(holder) && isEmailVerified(holder);
    const create = (claim: boolean) =>
      createUserWithBonus({
        data: {
          name: user.name!,
          email: user.email!,
          ...(claim ? { emailNormalized } : {}),
          photoUrl: user.image ?? undefined,
          role: "worker",
          emailProvedAt: new Date(),
          emailVerifiedAt: new Date(),
        },
        bonus: bonusPaidToInbox ? 0 : WORKER_INITIAL_COINS,
      });
    try {
      await create(!holder);
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      // Either a concurrent first sign-in already created this user, or a sign-up took the inbox's claim a moment ago:
      // in the second case the account is still created, without the claim.
      if (!(await User.exists({ email: user.email! }))) await create(false);
    }
    return;
  }
  // Google accounts made before inboxes were claimed get their claim now, if nobody else holds it.
  if (!existing.emailNormalized) {
    await User.updateOne({ _id: existing._id, emailNormalized: { $exists: false } }, { $set: { emailNormalized: normalizeEmail(user.email!) } }).catch((err) => {
      if (!isDuplicateKeyError(err)) throw err;
    });
  }
  if (!existing.emailProvedAt) {
    const now = new Date();
    await User.updateOne(
      { _id: existing._id, emailProvedAt: { $exists: false } },
      { $set: { emailProvedAt: now, tokensInvalidBefore: now }, $unset: { passwordHash: "" } },
    );
  }
  // Google proved the address, so a password sign-up that was waiting for its link is verified now (and gets its bonus).
  if (!existing.emailVerifiedAt && existing.emailVerificationRequired) await markEmailProven(String(existing._id));
}

/**
 * Google only vouches for an address when the profile says `email_verified: true` (a Workspace account on a domain
 * whose ownership changed can carry `false`). Anything else, including a missing claim, is refused.
 */
export function googleEmailVerified(profile: { email_verified?: unknown } | null | undefined): boolean {
  return profile?.email_verified === true;
}
