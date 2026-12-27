import { connectDB } from "@/lib/db";
import { oncePer } from "@/lib/once-per";
import Task from "@/models/Task";

export interface OpenTaskStats {
  /** Tasks in the public list. */
  open: number;
  /** Places in them that nobody has taken yet. */
  places: number;
  /** Rewards in coins of the newest ones, newest first. */
  newest: number[];
}

/** What the home page says about the task list. The same condition as the public list itself (`GET /api/v1/tasks`). */
export async function computeOpenTaskStats(): Promise<OpenTaskStats> {
  await connectDB();
  const [sums, newest] = await Promise.all([
    Task.aggregate<{ open: number; places: number }>([
      { $match: { status: "open" } },
      { $group: { _id: null, open: { $sum: 1 }, places: { $sum: { $max: [0, { $subtract: ["$requiredWorkers", "$filledWorkers"] }] } } } },
    ]),
    Task.find({ status: "open" }).sort({ createdAt: -1 }).limit(6).select("payableAmount").lean(),
  ]);
  return { open: sums[0]?.open ?? 0, places: sums[0]?.places ?? 0, newest: newest.map((t) => t.payableAmount) };
}

const cached = oncePer(60_000, computeOpenTaskStats);

/** The numbers above, at most a minute old. */
export const openTaskStats = cached.get;
export const resetOpenTaskStatsCache = cached.reset;
