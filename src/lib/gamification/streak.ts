import { dhakaDateKey } from "@/lib/earning-limits";
import Submission from "@/models/Submission";
import User from "@/models/User";

const DAY_MS = 86_400_000;
const addDays = (key: string, n: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * DAY_MS).toISOString().slice(0, 10);

export interface StreakResult {
  current: number;
  longest: number;
  lastActiveDate: string | null;
}

/**
 * Streaks from the days (Asia/Dhaka) that had at least one approved submission. The current
 * streak counts back from today, or from yesterday when today has none yet, so it does not
 * reset until a whole day has passed with nothing approved.
 */
export function computeStreak(activeDates: string[], today: string): StreakResult {
  const days = [...new Set(activeDates)].sort();
  if (days.length === 0) return { current: 0, longest: 0, lastActiveDate: null };
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === addDays(days[i - 1], 1) ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const last = days[days.length - 1];
  let current = 0;
  if (last === today || last === addDays(today, -1)) {
    current = 1;
    for (let i = days.length - 1; i > 0 && days[i - 1] === addDays(days[i], -1); i--) current++;
  }
  return { current, longest: Math.max(longest, current), lastActiveDate: last };
}

/** The Dhaka dates on which a worker had an approved submission (decision time). */
export async function activeDatesOf(workerId: string): Promise<string[]> {
  const rows = await Submission.find({ workerId, status: "approved", decidedAt: { $exists: true } }).select("decidedAt").lean();
  return rows.map((r) => dhakaDateKey(r.decidedAt!));
}

/** Recomputes and stores the worker's streak. */
export async function recomputeStreak(workerId: string, now = new Date()): Promise<StreakResult> {
  const result = computeStreak(await activeDatesOf(workerId), dhakaDateKey(now));
  await User.updateOne({ _id: workerId }, { $set: { streak: { ...result, computedAt: now } } });
  return result;
}
