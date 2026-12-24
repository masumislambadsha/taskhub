import { budgetExhausted } from "@/lib/ai/budget";
import { aiEnabled } from "@/lib/ai/client";
import { logger } from "@/lib/logger";
import { AI_PROOF_CHECK_JOB, AI_TASK_POLICY_JOB, AI_WORKER_PREREVIEW_JOB } from "@/lib/queue/auto-approve-queue";
import AiUsage from "@/models/AiUsage";
import JobAttempt from "@/models/JobAttempt";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import WorkerApplication from "@/models/WorkerApplication";
import { EVENT_JOBS, type EventJobName } from "./events";

/**
 * The AI checks in an app without a queue. Each runs once after the response of the request that caused it, and the
 * background run looks for the ones that were missed (the function was stopped, the provider was busy). Nothing is sent
 * to a model unless AI is configured and today's budget has something left, and one item is tried a few times at most.
 */
export type AiJobName = typeof AI_TASK_POLICY_JOB | typeof AI_PROOF_CHECK_JOB | typeof AI_WORKER_PREREVIEW_JOB;

/** A model that has not answered by now is given up on, so one call cannot use up the time of a whole run. */
export const AI_CALL_TIMEOUT_MS = 15_000;
/** Tries per item, counting the one after the response. (BullMQ allows two.) */
export const MAX_AI_ATTEMPTS = 3;
/** A try this recent may still be running in another process. */
const RETRY_AFTER_MS = 5 * 60_000;
/** Items sent to the model in one run, per kind of check. */
export const AI_BATCH = 3;
/** Older items are left alone: switching AI on must not send the whole history to the model. */
const LOOK_BACK_MS = 48 * 60 * 60_000;
/** Longer than the look-back, so an item that failed is not forgotten while it can still be found. */
const REMEMBER_MS = 72 * 60 * 60_000;

const log = logger;
const keyOf = (job: AiJobName, id: string) => `${job}:${id}`;

/** Counts one try, atomically. False when the item has used its tries or was tried a moment ago. */
async function claimAttempt(key: string, now: Date): Promise<boolean> {
  try {
    await JobAttempt.updateOne(
      { _id: key, attempts: { $lt: MAX_AI_ATTEMPTS }, lastAt: { $lte: new Date(now.getTime() - RETRY_AFTER_MS) } },
      { $inc: { attempts: 1 }, $set: { lastAt: now, expireAt: new Date(now.getTime() + REMEMBER_MS) } },
      { upsert: true },
    );
    return true;
  } catch (err) {
    // The document exists but did not match, so the upsert ran into its own ID.
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}

/** Runs one AI check. Throws when it failed; it is tried again later unless it has used up its tries. */
export async function runAiJob(job: AiJobName, id: string, now = new Date()): Promise<string> {
  if (!aiEnabled()) return "disabled";
  if (await budgetExhausted()) return "budget";
  const key = keyOf(job, id);
  if (!(await claimAttempt(key, now))) return "not_now";
  const res = await EVENT_JOBS[job].run(id, { timeoutMs: AI_CALL_TIMEOUT_MS });
  // The result is stored on the item itself, so it will not be picked again; a later application starts fresh.
  if (res.status === "checked" || res.status === "reviewed") await JobAttempt.deleteOne({ _id: key });
  return String(res.status);
}

/** Items of the last two days that should have a result and have none, oldest first. */
const MISSING: Record<AiJobName, (since: Date) => Promise<string[]>> = {
  async [AI_TASK_POLICY_JOB](since) {
    // A check is recorded in ai_usage, not on the task, and always later than the task was posted.
    const checked = await AiUsage.find({ feature: "task-policy", createdAt: { $gte: since } }).distinct("taskId");
    const rows = await Task.find({ status: "open", createdAt: { $gte: since }, _id: { $nin: checked } }).sort({ createdAt: 1 }).limit(200).select("_id").lean();
    return rows.map((r) => String(r._id));
  },
  async [AI_PROOF_CHECK_JOB](since) {
    const rows = await Submission.find({ status: "pending", proofImageUrl: { $exists: true, $ne: "" }, aiCheck: { $exists: false }, createdAt: { $gte: since } })
      .sort({ createdAt: 1 })
      .limit(200)
      .select("_id")
      .lean();
    return rows.map((r) => String(r._id));
  },
  async [AI_WORKER_PREREVIEW_JOB](since) {
    const rows = await WorkerApplication.find({ status: "pending", idDocumentId: { $exists: true }, aiReview: { $exists: false }, submittedAt: { $gte: since } })
      .sort({ submittedAt: 1 })
      .limit(200)
      .select("_id")
      .lean();
    return rows.map((r) => String(r._id));
  },
};

/** Checks up to `AI_BATCH` missed items of one kind. */
export async function sweepAi(job: AiJobName, outOfTime?: () => boolean, now = new Date()): Promise<{ tried: number; failed: number }> {
  const result = { tried: 0, failed: 0 };
  if (!aiEnabled() || (await budgetExhausted())) return result;
  const missing = await MISSING[job](new Date(now.getTime() - LOOK_BACK_MS));
  if (missing.length === 0) return result;
  // Items that have to wait are left out here, so a few that always fail cannot keep the others from their turn.
  const waiting = new Set(
    await JobAttempt.find({
      _id: { $in: missing.map((id) => keyOf(job, id)) },
      $or: [{ attempts: { $gte: MAX_AI_ATTEMPTS } }, { lastAt: { $gt: new Date(now.getTime() - RETRY_AFTER_MS) } }],
    }).distinct("_id"),
  );
  for (const id of missing.filter((x) => !waiting.has(keyOf(job, x))).slice(0, AI_BATCH)) {
    if (outOfTime?.()) break;
    try {
      const status = await runAiJob(job, id, now);
      if (status === "budget") break;
      if (status !== "not_now") result.tried++;
    } catch (err) {
      result.tried++;
      result.failed++;
      log.warn({ err, job, id }, "AI check failed; it is tried again later");
    }
  }
  return result;
}

const AI_JOBS: readonly string[] = [AI_TASK_POLICY_JOB, AI_PROOF_CHECK_JOB, AI_WORKER_PREREVIEW_JOB];
const isAiJob = (job: string): job is AiJobName => AI_JOBS.includes(job);

/** One event's work, for a process without a queue. AI checks go through the budget and the count of tries. */
export async function runEventJob(job: EventJobName, id: string): Promise<unknown> {
  return isAiJob(job) ? runAiJob(job, id) : EVENT_JOBS[job].run(id);
}
