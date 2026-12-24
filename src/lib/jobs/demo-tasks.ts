import { randomUUID } from "node:crypto";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { dhakaDayStart } from "@/lib/earning-limits";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { logger } from "@/lib/logger";
import { taskSchema } from "@/lib/validators/task";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { DEMO_TASKS } from "./demo-task-list";
import { returnLease, takeLease } from "./lease";

/**
 * Keeps the public demo usable (optional, off unless `DEMO_KEEP_TASKS` is a number above 0). The login page offers a demo
 * worker and a demo buyer; without fresh tasks the demo worker soon has nothing left to submit to. This posts tasks as
 * the demo buyer until the demo worker has `DEMO_KEEP_TASKS` of them to choose from.
 *
 * The tasks are ordinary ones: `createFundedTask` takes the coins from the demo buyer and puts them in escrow, the
 * deadline refunds what was not used, and anybody may take them. It reads and spends for the demo buyer only.
 */

/** The accounts behind the buttons on the login page. */
const emailOf = (role: "buyer" | "worker") => DEMO_ACCOUNTS.find((a) => a.role === role)!.email;
export const DEMO_BUYER_EMAIL = emailOf("buyer");
export const DEMO_WORKER_EMAIL = emailOf("worker");

/** The most `DEMO_KEEP_TASKS` can ask for: half the list, so a finished task is not back at once with the same title. */
export const MAX_KEEP = DEMO_TASKS.length / 2;
/** Tasks posted in one day (Dhaka) at most, however fast visitors work through them. */
export const POSTS_PER_DAY = 12;
/** Nothing is posted that would leave the demo buyer with less, so a visitor can still post a task of their own. */
export const COINS_TO_LEAVE = 100;
/** Deadlines are 13 to 15 days ahead, so tasks posted together do not all end together. */
const DAYS_AHEAD = [14, 13, 15];
/** A task that ends sooner is not counted any more: its replacement is there before it goes, also with one run a day. */
const MIN_DAYS_LEFT = 2;

const DAY_MS = 86_400_000;
const LEASE_ID = "demo-tasks";
const TITLES = DEMO_TASKS.map((t) => t.title);

/** How many tasks to keep, or 0 for off (unset, 0, or not a whole number). */
export function demoKeepTasks(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.DEMO_KEEP_TASKS?.trim() || 0);
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_KEEP) : 0;
}

export type KeepDemoTasksResult =
  | { status: "off" | "busy" | "no_demo_accounts" }
  | { status: "enough" | "posted" | "daily_limit" | "low_coins" | "out_of_time"; available: number; posted: number };

export async function keepDemoTasks(opts: { now?: Date; outOfTime?: () => boolean } = {}): Promise<KeepDemoTasksResult> {
  const keep = demoKeepTasks();
  if (keep === 0) return { status: "off" };
  // One at a time: two that count at the same moment would both post what is missing.
  const owner = randomUUID();
  const lease = await takeLease(LEASE_ID, owner, new Date(), { leaseMs: 2 * 60_000 });
  if (!("state" in lease)) return { status: "busy" };
  try {
    return await topUp(keep, opts.now ?? new Date(), opts.outOfTime);
  } finally {
    await returnLease(LEASE_ID, owner);
  }
}

async function topUp(keep: number, now: Date, outOfTime?: () => boolean): Promise<KeepDemoTasksResult> {
  const buyer = await User.findOne({ email: DEMO_BUYER_EMAIL, role: "buyer", status: "active" }).select("name email").lean();
  const worker = await User.findOne({ email: DEMO_WORKER_EMAIL, role: "worker", status: "active" }).select("_id").lean();
  if (!buyer || !worker) return { status: "no_demo_accounts" };

  // What the demo worker can take today: the demo buyer's open tasks with a free slot, for a new account on any device.
  const open = await Task.find({
    buyerId: buyer._id,
    status: "open",
    completionDate: { $gt: new Date(now.getTime() + MIN_DAYS_LEFT * DAY_MS) },
    $expr: { $lt: ["$filledWorkers", "$requiredWorkers"] },
    $and: [{ $or: [{ minLevel: { $exists: false } }, { minLevel: 0 }] }, { $or: [{ devices: { $exists: false } }, { devices: { $size: 0 } }] }],
  })
    .select("title")
    .lean();
  const done = new Set((await Submission.find({ workerId: worker._id, taskId: { $in: open.map((t) => t._id) } }).distinct("taskId")).map(String));
  const available = open.filter((t) => !done.has(String(t._id)));
  const result = (status: "enough" | "posted" | "daily_limit" | "low_coins" | "out_of_time", posted: number) => ({ status, available: available.length + posted, posted });
  const missing = keep - available.length;
  if (missing <= 0) return result("enough", 0);

  // The least recently used texts first, and none that is on offer already.
  const used = await Task.aggregate<{ _id: string; at: Date }>([{ $match: { buyerId: buyer._id, title: { $in: TITLES } } }, { $group: { _id: "$title", at: { $max: "$createdAt" } } }]);
  const lastUsed = new Map(used.map((u) => [u._id, u.at.getTime()]));
  const onOffer = new Set(available.map((t) => t.title));
  const next = DEMO_TASKS.filter((t) => !onOffer.has(t.title)).sort((a, b) => (lastUsed.get(a.title) ?? 0) - (lastUsed.get(b.title) ?? 0));
  const today = await Task.countDocuments({ buyerId: buyer._id, title: { $in: TITLES }, createdAt: { $gte: dhakaDayStart(now) } });

  let posted = 0;
  for (const t of next.slice(0, missing)) {
    if (today + posted >= POSTS_PER_DAY) return result("daily_limit", posted);
    if (outOfTime?.()) return result("out_of_time", posted);
    // Read again before each task: a visitor may be spending the same coins.
    const coins = (await User.findById(buyer._id).select("coins").lean())?.coins ?? 0;
    const created =
      coins - t.reward * t.workers >= COINS_TO_LEAVE &&
      (await createFundedTask({
        buyerId: String(buyer._id),
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        // The same rules as the form.
        data: taskSchema.parse({
          title: t.title,
          details: t.details,
          category: t.category,
          submissionInfo: t.submissionInfo,
          payableAmount: t.reward,
          requiredWorkers: t.workers,
          completionDate: new Date(now.getTime() + DAYS_AHEAD[posted % DAYS_AHEAD.length] * DAY_MS).toISOString().slice(0, 10),
        }),
      })).ok;
    if (!created) {
      logger.warn({ coins, posted }, "demo tasks: the demo buyer's coins are low, so no more are posted");
      return result("low_coins", posted);
    }
    posted++;
  }
  return result("posted", posted);
}
