import type { Types } from "mongoose";
import User from "@/models/User";
import { normalizeEmail } from "@/lib/fraud/signals";

export interface BackfillResult {
  /** Accounts looked at (those without `emailNormalized`). */
  scanned: number;
  /** Accounts that got the field (or would get it, in a dry run). */
  updated: number;
  /** Accounts left alone because another account already holds, or would hold, the same normalized inbox. */
  collisions: { userId: string; emailNormalized: string }[];
}

/**
 * Sets `emailNormalized` on accounts made before the field existed, so one inbox
 * cannot hold two accounts (roadmap 3.2). Uses the same `normalizeEmail` as sign-up.
 *
 * - Idempotent: only accounts without the field are read, and each update is
 *   conditional on the field still being absent, so reruns and concurrent runs are safe.
 * - Batched: pages through `_id` order, `batchSize` accounts at a time, never loading
 *   the collection. Only `_id` and `email` are read.
 * - Two old accounts that normalize to the same inbox hit the unique index. The second
 *   is left without the field and reported in `collisions` for a person to look at
 *   (this script never merges, suspends or deletes accounts).
 * - `dryRun` writes nothing. It reports collisions with accounts that already have the
 *   field and within one batch; two old accounts in different batches are only seen to
 *   collide in a real run (the unique index decides).
 */
export async function backfillEmailNormalized(
  opts: { dryRun?: boolean; batchSize?: number; onBatch?: (r: BackfillResult) => void } = {},
): Promise<BackfillResult> {
  const dryRun = opts.dryRun ?? false;
  const batchSize = Math.max(1, Math.min(opts.batchSize ?? 500, 5000));
  const result: BackfillResult = { scanned: 0, updated: 0, collisions: [] };
  let after: Types.ObjectId | null = null;

  for (;;) {
    const page: { _id: Types.ObjectId; email: string }[] = await User.find({
      emailNormalized: { $exists: false },
      email: { $type: "string" },
      ...(after ? { _id: { $gt: after } } : {}),
    })
      .select("_id email")
      .sort({ _id: 1 })
      .limit(batchSize)
      .lean();
    if (page.length === 0) break;
    after = page[page.length - 1]._id;
    result.scanned += page.length;
    const rows = page.map((u) => ({ id: u._id, normalized: normalizeEmail(u.email) }));

    if (dryRun) {
      const taken = new Set(
        (await User.find({ emailNormalized: { $in: rows.map((r) => r.normalized) } }).select("emailNormalized").lean()).map(
          (u) => u.emailNormalized,
        ),
      );
      for (const r of rows) {
        if (taken.has(r.normalized)) result.collisions.push({ userId: String(r.id), emailNormalized: r.normalized });
        else {
          taken.add(r.normalized);
          result.updated += 1;
        }
      }
    } else {
      // One by one, so a duplicate on one account does not stop the others.
      for (const r of rows) {
        try {
          const res = await User.updateOne({ _id: r.id, emailNormalized: { $exists: false } }, { $set: { emailNormalized: r.normalized } });
          result.updated += res.modifiedCount;
        } catch (err) {
          if ((err as { code?: number }).code === 11000) result.collisions.push({ userId: String(r.id), emailNormalized: r.normalized });
          else throw err;
        }
      }
    }
    opts.onBatch?.(result);
    // Collided accounts stay without the field; the _id cursor moves past them, so the loop ends.
  }
  return result;
}
