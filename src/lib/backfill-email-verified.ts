import type { Types } from "mongoose";
import User from "@/models/User";

export interface EmailVerifiedBackfillResult {
  /** Accounts looked at: no `emailVerifiedAt` and not created under verification. */
  scanned: number;
  /** Accounts that got `emailVerifiedAt` (or would, in a dry run). */
  updated: number;
}

/**
 * Marks accounts that predate email verification as verified (they are grandfathered: nobody is asked to confirm an
 * address they have been using, and nobody loses access when verification ships).
 *
 * Safe to run at any time, before or after the deploy, and as often as you like:
 * - It only touches accounts with no `emailVerifiedAt` AND no `emailVerificationRequired` flag. Every password
 *   sign-up since verification shipped carries that flag, so a genuinely unverified account is never marked
 *   verified, not even by a run that starts after new people signed up. Google accounts and accounts made before
 *   verification have no flag.
 * - Each update repeats the condition, so a run that overlaps with someone clicking their link changes nothing.
 * - It is batched by `_id` and only reads `_id`. It writes only `emailVerifiedAt`; it posts no coins (those
 *   accounts already got their sign-up bonus when they registered).
 * - `dryRun` writes nothing.
 * The app also counts an account without the flag as verified, so the order of deploy and backfill does not matter.
 */
export async function backfillEmailVerified(
  opts: { dryRun?: boolean; batchSize?: number; now?: Date; onBatch?: (r: EmailVerifiedBackfillResult) => void } = {},
): Promise<EmailVerifiedBackfillResult> {
  const dryRun = opts.dryRun ?? false;
  const batchSize = Math.max(1, Math.min(opts.batchSize ?? 500, 5000));
  const now = opts.now ?? new Date();
  const eligible = { emailVerifiedAt: { $exists: false }, emailVerificationRequired: { $ne: true } };
  const result: EmailVerifiedBackfillResult = { scanned: 0, updated: 0 };
  let after: Types.ObjectId | null = null;

  for (;;) {
    const page: { _id: Types.ObjectId }[] = await User.find({ ...eligible, ...(after ? { _id: { $gt: after } } : {}) })
      .select("_id")
      .sort({ _id: 1 })
      .limit(batchSize)
      .lean();
    if (page.length === 0) break;
    after = page[page.length - 1]._id;
    result.scanned += page.length;
    if (dryRun) result.updated += page.length;
    else {
      const res = await User.updateMany({ _id: { $in: page.map((u) => u._id) }, ...eligible }, { $set: { emailVerifiedAt: now } });
      result.updated += res.modifiedCount;
    }
    opts.onBatch?.({ ...result });
  }
  return result;
}
