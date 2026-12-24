import { withTraceContext } from "@/lib/tracing";
import { aiEnabled } from "@/lib/ai/client";
import { runAfterResponse } from "@/lib/jobs/after-response";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { logger } from "@/lib/logger";
import { traceRedis } from "@/lib/otel/redis";
import { bullmqTelemetry } from "@/lib/otel/bullmq";

export const AUTO_APPROVE_QUEUE = "auto-approve";
export const AUTO_APPROVE_JOB = "auto-approve";
export const DISPUTE_WINDOW_JOB = "dispute-window";
export const SWEEP_JOB = "sweep";
export const PROOF_HASH_JOB = "proof-hash";
export const AI_PROOF_CHECK_JOB = "ai-proof-check";
export const AI_TASK_POLICY_JOB = "ai-task-policy";
export const AI_WORKER_PREREVIEW_JOB = "ai-worker-prereview";
export const EMBED_TASK_JOB = "embed-task";
/** Pays the weekly leaderboard prizes: repeats every Monday just after midnight in Dhaka, and once at worker start (a missed run is caught up; a week is paid once). */
export const WEEKLY_PRIZES_JOB = "weekly-prizes";
export const WEEKLY_PRIZES_CRON = { pattern: "10 0 * * 1", tz: "Asia/Dhaka" } as const;
/** Wait a moment after the submission so the image host has the file. */
export const PROOF_HASH_DELAY_MS = 2000;
export const OUTBOX_DRAIN_JOB = "outbox-drain";
export const OUTBOX_EVERY_MS = 30 * 1000;
export const SWEEP_EVERY_MS = 15 * 60 * 1000;
/** A queue call that takes longer than this is given up on; the sweep covers the gap. */
const ENQUEUE_TIMEOUT_MS = 3000;

/** BullMQ job IDs must not contain colons. */
export function autoApproveJobId(submissionId: string): string {
  return `auto-approve-${submissionId}`;
}

/** BullMQ job IDs must not contain colons. */
export function disputeWindowJobId(submissionId: string): string {
  return `dispute-window-${submissionId}`;
}

export const defaultJobOptions = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: { age: 7 * 24 * 3600 },
};

let producer: { queue: Queue; connection: Redis } | null = null;

function getProducer(): Queue | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!producer) {
    // Fail fast when Redis is down: the request must not hang on a queue call.
    const connection = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });
    connection.on("error", () => {});
    traceRedis(connection);
    const queue = new Queue(AUTO_APPROVE_QUEUE, { connection, defaultJobOptions, telemetry: bullmqTelemetry() });
    // Every job carries the trace context of the request that queued it, so the worker continues the same trace.
    const add = queue.add.bind(queue);
    queue.add = ((name: string, data: unknown, opts?: unknown) => add(name, withTraceContext(data), opts as never)) as typeof queue.add;
    producer = { connection, queue };
  }
  return producer.queue;
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("queue timeout")), ENQUEUE_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Schedules the automatic approval of a submission. The job ID is fixed per
 * submission, so adding it twice schedules it once. Never throws: if Redis is
 * unreachable or not configured, the 15-minute sweep approves the submission
 * on time anyway. Call it after the submission is committed.
 */
export async function scheduleAutoApprove(
  submissionId: string,
  runAt: Date,
): Promise<boolean> {
  const queue = getProducer();
  if (!queue) return false;
  try {
    await withTimeout(
      queue.add(
        AUTO_APPROVE_JOB,
        { submissionId },
        {
          jobId: autoApproveJobId(submissionId),
          delay: Math.max(0, runAt.getTime() - Date.now()),
        },
      ),
    );
    return true;
  } catch (err) {
    logger.warn({ err, submissionId }, "could not schedule auto-approve; the sweep will cover it");
    return false;
  }
}

/** Schedules the end of a rejection's dispute window. One job per submission; never throws (the sweep covers a miss). */
export async function scheduleDisputeWindow(submissionId: string, runAt: Date): Promise<boolean> {
  const queue = getProducer();
  if (!queue) return false;
  try {
    await withTimeout(
      queue.add(
        DISPUTE_WINDOW_JOB,
        { submissionId },
        {
          jobId: disputeWindowJobId(submissionId),
          delay: Math.max(0, runAt.getTime() - Date.now()),
        },
      ),
    );
    return true;
  } catch (err) {
    logger.warn({ err, submissionId }, "could not schedule dispute window; the sweep will cover it");
    return false;
  }
}

/** BullMQ job IDs must not contain colons. */
export function proofHashJobId(submissionId: string): string {
  return `proof-hash-${submissionId}`;
}

// The jobs below follow an event and have no date to wait for. In an app without Redis they run right after the response
// instead (`runAfterResponse`), and its own background run finds what that missed (src/lib/jobs/).

/** Schedules the screenshot fingerprint check. One job per submission; never throws (the sweep covers a miss). */
export async function scheduleProofHash(submissionId: string): Promise<boolean> {
  const queue = getProducer();
  if (!queue) return runAfterResponse(PROOF_HASH_JOB, submissionId, PROOF_HASH_DELAY_MS);
  try {
    await withTimeout(
      queue.add(PROOF_HASH_JOB, { submissionId }, { jobId: proofHashJobId(submissionId), delay: PROOF_HASH_DELAY_MS }),
    );
    return true;
  } catch (err) {
    logger.warn({ err, submissionId }, "could not schedule proof hashing; the sweep will cover it");
    return false;
  }
}

/** Schedules the embedding of a new or edited task (semantic search). Never throws; the sweep backfills a miss. */
export async function scheduleEmbedTask(taskId: string): Promise<boolean> {
  const queue = getProducer();
  if (!queue) return runAfterResponse(EMBED_TASK_JOB, taskId);
  try {
    // A new job ID per call, so an edit after an earlier embed is embedded again.
    await withTimeout(queue.add(EMBED_TASK_JOB, { taskId }, { jobId: `embed-task-${taskId}-${Date.now()}`, delay: 1000 }));
    return true;
  } catch (err) {
    logger.warn({ err, taskId }, "could not schedule task embedding; the sweep will cover it");
    return false;
  }
}

/** Schedules the AI proof check. Does nothing unless AI is configured; never throws, and a miss only means no badge. */
export async function scheduleAiProofCheck(submissionId: string): Promise<boolean> {
  if (!aiEnabled()) return false;
  const queue = getProducer();
  if (!queue) return runAfterResponse(AI_PROOF_CHECK_JOB, submissionId, PROOF_HASH_DELAY_MS);
  try {
    await withTimeout(
      queue.add(AI_PROOF_CHECK_JOB, { submissionId }, { jobId: `ai-proof-check-${submissionId}`, delay: PROOF_HASH_DELAY_MS, attempts: 2, backoff: { type: "exponential", delay: 60_000 } }),
    );
    return true;
  } catch (err) {
    logger.warn({ err, submissionId }, "could not schedule the AI proof check");
    return false;
  }
}

/** Schedules the policy check of a newly posted task. Does nothing unless AI is configured; never throws, and a miss only means no check. */
export async function scheduleAiTaskPolicy(taskId: string): Promise<boolean> {
  if (!aiEnabled()) return false;
  const queue = getProducer();
  if (!queue) return runAfterResponse(AI_TASK_POLICY_JOB, taskId);
  try {
    await withTimeout(queue.add(AI_TASK_POLICY_JOB, { taskId }, { jobId: `ai-task-policy-${taskId}`, delay: 1000, attempts: 2, backoff: { type: "exponential", delay: 60_000 } }));
    return true;
  } catch (err) {
    logger.warn({ err, taskId }, "could not schedule the AI task policy check");
    return false;
  }
}

/** Schedules the AI pre-review of a worker application. Does nothing unless AI is configured; never throws. */
export async function scheduleWorkerPrereview(applicationId: string): Promise<boolean> {
  if (!aiEnabled()) return false;
  const queue = getProducer();
  if (!queue) return runAfterResponse(AI_WORKER_PREREVIEW_JOB, applicationId);
  try {
    await withTimeout(
      queue.add(AI_WORKER_PREREVIEW_JOB, { applicationId }, { jobId: `ai-worker-prereview-${applicationId}-${Date.now()}`, attempts: 2, backoff: { type: "exponential", delay: 60_000 } }),
    );
    return true;
  } catch (err) {
    logger.warn({ err, applicationId }, "could not schedule the AI worker pre-review");
    return false;
  }
}

/** Removes the window job once the hold is settled some other way. Never throws. */
export async function cancelDisputeWindow(submissionId: string): Promise<void> {
  const queue = getProducer();
  if (!queue) return;
  try {
    await withTimeout(queue.remove(disputeWindowJobId(submissionId)));
  } catch (err) {
    logger.warn({ err, submissionId }, "could not cancel dispute window job");
  }
}

/** Removes the delayed job once a person has decided. Never throws. */
export async function cancelAutoApprove(submissionId: string): Promise<void> {
  const queue = getProducer();
  if (!queue) return;
  try {
    await withTimeout(queue.remove(autoApproveJobId(submissionId)));
  } catch (err) {
    // The job finds the submission already decided and does nothing.
    logger.warn({ err, submissionId }, "could not cancel auto-approve job");
  }
}

/** Closes the producer connection. For tests and shutdown. */
export async function closeAutoApproveProducer(): Promise<void> {
  if (!producer) return;
  const { queue, connection } = producer;
  producer = null;
  await queue.close().catch(() => {});
  connection.disconnect();
}
