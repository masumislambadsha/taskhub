import { runJobInTrace } from "@/lib/tracing";
import { Worker, Queue, type Job } from "bullmq";
import type Redis from "ioredis";
import { createLogger } from "@/lib/logger";
import { autoApproveAndNotify, settleAndNotify } from "@/lib/jobs/decisions";
import { EVENT_JOBS, isEventJob } from "@/lib/jobs/events";
import { outbox, runSweep, weeklyPrizes } from "@/lib/jobs/steps";
import {
  AUTO_APPROVE_JOB,
  DISPUTE_WINDOW_JOB,
  OUTBOX_DRAIN_JOB,
  OUTBOX_EVERY_MS,
  WEEKLY_PRIZES_JOB,
  WEEKLY_PRIZES_CRON,
  AUTO_APPROVE_QUEUE,
  SWEEP_EVERY_MS,
  SWEEP_JOB,
  defaultJobOptions,
} from "@/lib/queue/auto-approve-queue";
import { bullmqTelemetry } from "@/lib/otel/bullmq";

// What each job does lives in src/lib/jobs/, shared with the web app (which does the same work when there is no worker).
export { autoApproveAndNotify, settleAndNotify };

const log = createLogger("worker");

/** A delayed job may fire a little before the web server's clock says it is due. */
const DUE_TOLERANCE_MS = 60_000;

export function processAutoApproveJob(job: Job): Promise<unknown> {
  return runJobInTrace(job, () => runAutoApproveJob(job));
}

async function runAutoApproveJob(job: Job): Promise<unknown> {
  if (job.name === DISPUTE_WINDOW_JOB) {
    const id = (job.data as { submissionId?: string }).submissionId;
    if (!id) return { skipped: "no submissionId" };
    const res = await settleAndNotify(id, "window");
    return { ok: res.ok };
  }
  if (isEventJob(job.name)) {
    const { idField, run } = EVENT_JOBS[job.name];
    const id = (job.data as Record<string, string | undefined>)[idField];
    if (!id) return { skipped: `no ${idField}` };
    return run(id); // a failure throws, and BullMQ retries
  }
  if (job.name === SWEEP_JOB) return runSweep();
  if (job.name === WEEKLY_PRIZES_JOB) return weeklyPrizes.run({});
  if (job.name === OUTBOX_DRAIN_JOB) return outbox.run({});

  const submissionId = (job.data as { submissionId?: string }).submissionId;
  if (!submissionId) return { skipped: "no submissionId" };
  const res = await autoApproveAndNotify(submissionId, { toleranceMs: DUE_TOLERANCE_MS });
  return { status: res.status };
}

export interface AutoApproveRuntime {
  worker: Worker;
  queue: Queue;
  close(): Promise<void>;
}

/**
 * Starts the worker that processes auto-approve jobs and registers the
 * repeating sweep. `connection` must have `maxRetriesPerRequest: null`.
 */
export async function startAutoApproveWorker(connection: Redis): Promise<AutoApproveRuntime> {
  const queue = new Queue(AUTO_APPROVE_QUEUE, { connection, defaultJobOptions, telemetry: bullmqTelemetry() });
  const worker = new Worker(AUTO_APPROVE_QUEUE, processAutoApproveJob, {
    connection,
    concurrency: 5,
    telemetry: bullmqTelemetry(),
  });
  worker.on("failed", (job, err) =>
    log.error({ err, jobId: job?.id, attemptsMade: job?.attemptsMade }, "auto-approve job failed"),
  );
  worker.on("error", (err) => log.error({ err }, "auto-approve worker error"));

  // One repeating job, however many workers start. Also runs once soon after
  // start, so submissions that came due while the worker was down are caught.
  await queue.upsertJobScheduler(SWEEP_JOB, { every: SWEEP_EVERY_MS }, { name: SWEEP_JOB });
  await queue.add(SWEEP_JOB, {}, { jobId: `${SWEEP_JOB}-startup-${Date.now()}`, removeOnComplete: true });
  // Weekly prizes: Monday 00:10 in Dhaka, and once now in case the worker was down on Monday. Paying is idempotent per week.
  await queue.upsertJobScheduler(WEEKLY_PRIZES_JOB, WEEKLY_PRIZES_CRON, { name: WEEKLY_PRIZES_JOB });
  await queue.add(WEEKLY_PRIZES_JOB, {}, { jobId: `${WEEKLY_PRIZES_JOB}-startup-${Date.now()}`, removeOnComplete: true });
  // Sends queued notifications, emails and webhooks every 30 seconds.
  await queue.upsertJobScheduler(OUTBOX_DRAIN_JOB, { every: OUTBOX_EVERY_MS }, { name: OUTBOX_DRAIN_JOB });

  return {
    worker,
    queue,
    async close() {
      await worker.close();
      await queue.close();
    },
  };
}

export { AUTO_APPROVE_JOB };
