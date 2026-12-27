import { createHash } from "node:crypto";
import { connectDB } from "@/lib/db";
import RateLimit from "@/models/RateLimit";

/**
 * Rate-limit counters in MongoDB, for a deployment without Redis whose copies of the app come and go (ADR 0004).
 * The same fixed window as in Redis: the first attempt starts it, and it ends `windowSec` later.
 */

/** Until when this copy refuses a key without asking the database, so a flood of refused requests is not a flood of writes. */
const refused = new Map<string, { until: number; resetAt: number }>();
const REMEMBER_MS = 60_000;

const idOf = (name: string, key: string) => `${name}:${createHash("sha256").update(key).digest("hex")}`;

export async function countInDatabase(name: string, key: string, cost: number, points: number, windowSec: number): Promise<{ count: number; secondsLeft: number }> {
  const id = idOf(name, key);
  const known = refused.get(id);
  if (known && known.until > Date.now()) return { count: points + 1, secondsLeft: secondsUntil(known.resetAt) };
  await connectDB();

  // One atomic update by the clock of the database, so copies of the app cannot both slip under the limit. A counter
  // whose window is over may still be there (MongoDB deletes it a little later): it starts again.
  const running = { $gt: ["$resetAt", "$$NOW"] };
  const update = [
    {
      $set: {
        count: { $cond: [running, { $add: ["$count", cost] }, cost] },
        resetAt: { $cond: [running, "$resetAt", { $dateAdd: { startDate: "$$NOW", unit: "second", amount: windowSec } }] },
      },
    },
  ];
  for (let attempt = 1; ; attempt++) {
    try {
      const doc = await RateLimit.collection.findOneAndUpdate({ _id: id as never }, update, { upsert: true, returnDocument: "after", maxTimeMS: 2000 });
      const { count, resetAt } = doc as unknown as { count: number; resetAt: Date };
      if (count > points) remember(id, resetAt.getTime());
      return { count, secondsLeft: secondsUntil(resetAt.getTime()) };
    } catch (err) {
      // Two first attempts at the same moment: one made the counter, the other adds to it now.
      if (attempt >= 3 || (err as { code?: number }).code !== 11000) throw err;
    }
  }
}

export async function forgetInDatabase(name: string, key: string): Promise<void> {
  const id = idOf(name, key);
  refused.delete(id);
  await connectDB();
  await RateLimit.deleteOne({ _id: id });
}

/** Forgets what this copy remembers about refused keys. For tests. */
export function forgetRefusedKeys(): void {
  refused.clear();
}

const secondsUntil = (time: number) => Math.max(1, Math.ceil((time - Date.now()) / 1000));

function remember(id: string, resetAt: number): void {
  const now = Date.now();
  if (refused.size > 10_000) for (const [k, v] of refused) if (v.until <= now) refused.delete(k);
  refused.set(id, { until: Math.min(resetAt, now + REMEMBER_MS), resetAt });
}
