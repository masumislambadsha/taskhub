import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";

export interface TopWorker {
  id: string;
  name: string;
  photoUrl?: string;
  /** Approved submissions. */
  tasks: number;
  /** Coins earned from them. The balance of a worker is private and never part of this list. */
  coins: number;
  /** Approved out of all reviewed submissions, in percent. */
  approvalRate: number;
  /** An admin approved the worker's application. Accounts from before that existed may work, but nobody checked them. */
  verified: boolean;
}

const MOST = 100;

/**
 * Everyone who has earned coins from approved work, best first. Suspended and deleted accounts and workers with an open
 * or confirmed fraud flag are left out, as on the weekly board. Names and photos are the current ones of the account.
 */
export async function computeTopWorkers(): Promise<TopWorker[]> {
  await connectDB();
  const flagged = await FraudFlag.distinct("userId", { status: { $in: ["open", "confirmed"] } });
  const rows = await Submission.aggregate<{ _id: Types.ObjectId; tasks: number; reviewed: number; coins: number; user: { name: string; photoUrl?: string; workerStatus?: string } }>([
    { $match: { status: { $in: ["approved", "rejected"] }, workerId: { $nin: flagged } } },
    {
      $group: {
        _id: "$workerId",
        reviewed: { $sum: 1 },
        tasks: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
        coins: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, "$payableAmount", 0] } },
      },
    },
    { $match: { tasks: { $gt: 0 } } },
    { $sort: { coins: -1, _id: 1 } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "_id",
        foreignField: "_id",
        pipeline: [{ $match: { role: "worker", status: "active" } }, { $project: { name: 1, photoUrl: 1, workerStatus: 1 } }],
        as: "user",
      },
    },
    { $unwind: "$user" },
    { $limit: MOST },
  ]);
  return rows.map((r) => ({
    id: String(r._id),
    name: r.user.name,
    photoUrl: r.user.photoUrl || undefined,
    tasks: r.tasks,
    coins: r.coins,
    approvalRate: Math.round((r.tasks / r.reviewed) * 100),
    verified: r.user.workerStatus === "approved",
  }));
}

const CACHE_MS = 60_000;
let cached: { at: number; value: Promise<TopWorker[]> } | null = null;

/** The first `limit` of them, recomputed at most once a minute per process: these pages are public and must not load the database. */
export async function topWorkers(limit: number, now = Date.now()): Promise<TopWorker[]> {
  if (!cached || now - cached.at >= CACHE_MS) {
    const value = computeTopWorkers();
    cached = { at: now, value };
    // A failed query is not kept, so the next visitor tries again.
    value.catch(() => {
      if (cached?.value === value) cached = null;
    });
  }
  return (await cached.value).slice(0, limit);
}

/** For tests. */
export function resetTopWorkersCache() {
  cached = null;
}
