import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { createUserWithBonus, isDuplicateKeyError } from "@/lib/ledger/flows/users";
import { WORKER_INITIAL_COINS } from "@/lib/constants";
import { markEmailProven } from "@/lib/email-verification";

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
    try {
      await createUserWithBonus({
        data: {
          name: user.name!,
          email: user.email!,
          photoUrl: user.image ?? undefined,
          role: "worker",
          emailProvedAt: new Date(),
          emailVerifiedAt: new Date(),
        },
        bonus: WORKER_INITIAL_COINS,
      });
    } catch (err) {
      // A concurrent first sign-in already created the user.
      if (!isDuplicateKeyError(err)) throw err;
    }
    return;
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
