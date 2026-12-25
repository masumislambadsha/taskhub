import type { Types } from "mongoose";
import FraudFlag from "@/models/FraudFlag";

/**
 * The fraud flags that say something about the person they are on: open or confirmed by an admin. A dismissed flag does
 * not count, and neither does the "original" side of a copied screenshot, whose owner is probably the one who was copied.
 */
export function countingFlags<T extends object>(where: T) {
  return {
    ...where,
    status: { $in: ["open", "confirmed"] as Array<"open" | "confirmed"> },
    "evidence.role": { $ne: "original" as const },
  };
}

/** The counting flags on these people. A flag that links two accounts is on both of them. */
export function flagsOn(...people: Array<Types.ObjectId | string>) {
  return countingFlags({ $or: [{ userId: { $in: people } }, { accountLevel: true, "evidence.otherUserId": { $in: people } }] });
}

/** Everyone who has such a flag. */
export async function flaggedPeople(): Promise<Types.ObjectId[]> {
  const flags = await FraudFlag.find(countingFlags({})).select("userId accountLevel evidence.otherUserId").lean();
  return flags.flatMap((f) => (f.accountLevel && f.evidence.otherUserId ? [f.userId, f.evidence.otherUserId] : [f.userId]));
}
