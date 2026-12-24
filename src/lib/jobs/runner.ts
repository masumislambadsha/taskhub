import { randomUUID } from "node:crypto";
import { connectDB } from "@/lib/db";
import { logger } from "@/lib/logger";
import { SWEEP_EVERY_MS } from "@/lib/queue/auto-approve-queue";
import JobState, { type IJobStateDoc } from "@/models/JobState";
import { inlineJobsEnabled } from "./enabled";
import { WEB_STEPS, type JobStep } from "./steps";

/**
 * The background run of an app without a worker process: the hosted demo (Vercel's free plan has no long-running
 * process). It is started by ordinary requests and once a day by a cron call; see docs/background-jobs.md.
 *
 * One run at a time, however many server instances there are: a run takes a lease in MongoDB (one document, one atomic
 * update), and none starts within 15 minutes of the last. The time limits fit a function that may live for 60 seconds,
 * counting the request that came first. That is the `maxDuration` of every page (the root layout) and of the cron route.
 * Vercel's free plan allows 300, so 60 is well inside it and keeps a stuck run cheap. The two API routes that also start
 * runs do not set it: Vercel packs routes with equal settings into one function, and a setting of their own would move
 * them into another one, with its own cold start. They get the plan's default, 300.
 */
export const JOB_MAX_DURATION_S = 60;
/** No step, and no item inside a step, starts after this. */
export const BUDGET_MS = 30_000;
/** A step that is still going now is not waited for any longer. */
export const HARD_LIMIT_MS = 50_000;
/** Longer than a function can live, so a lease only outlasts a run that died. */
export const LEASE_MS = 2 * JOB_MAX_DURATION_S * 1000;
export const RUN_EVERY_MS = SWEEP_EVERY_MS;

const STATE_ID = "sweep";
const HUNG = Symbol("hung");

export interface StepReport {
  name: string;
  ok: boolean;
  ms: number;
  error?: string;
}
export type RunReport =
  | { status: "disabled" }
  | { status: "not_due"; nextRunAt?: Date }
  | { status: "ran"; ms: number; steps: StepReport[]; notReached: string[] };

/** Takes the lease when a run is due, or returns null. The update is conditional, so of two instances one gets it. */
async function claim(owner: string, now: Date): Promise<{ state: IJobStateDoc } | { nextRunAt?: Date }> {
  const free = { nextRunAt: { $lte: now }, leaseUntil: { $lte: now } };
  // The usual answer is "not yet", and a read is enough for that.
  const current = await JobState.findById(STATE_ID).lean();
  if (current && (current.nextRunAt > now || current.leaseUntil > now)) return { nextRunAt: current.nextRunAt };
  try {
    const state = await JobState.findOneAndUpdate(
      { _id: STATE_ID, ...free },
      { $set: { leaseOwner: owner, leaseUntil: new Date(now.getTime() + LEASE_MS), nextRunAt: new Date(now.getTime() + RUN_EVERY_MS), lastStartedAt: now } },
      { upsert: true, returnDocument: "after" },
    ).lean<IJobStateDoc>();
    return state ? { state } : {};
  } catch (err) {
    // Another instance took it in this moment: the filter no longer matches, and the upsert ran into the document's ID.
    if ((err as { code?: number }).code === 11000) return {};
    throw err;
  }
}

/** The step's result, or `HUNG` when it takes longer than `ms`. What it started goes on; every step is safe to repeat. */
async function within<T>(ms: number, work: Promise<T>): Promise<T | typeof HUNG> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<typeof HUNG>((resolve) => {
    timer = setTimeout(() => resolve(HUNG), Math.max(0, ms));
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/**
 * Does the work that is due, if this app does it at all (`inlineJobsEnabled`) and a run is due.
 *
 * The steps form a ring. A run starts at the first step the last one did not reach and goes round once, so when the time
 * runs out the steps at the end are first in the next run and none is starved. Where to go on is written down before each
 * step runs: a step that brings the whole process down is behind the next run, not in its way.
 * A step that fails is logged and does not stop the others.
 */
export async function runDueJobs(opts: { trigger: "request" | "cron"; steps?: readonly JobStep[]; clock?: () => number }): Promise<RunReport> {
  if (!inlineJobsEnabled()) return { status: "disabled" };
  const steps = opts.steps ?? WEB_STEPS;
  const clock = opts.clock ?? Date.now;
  const log = logger.child({ module: "jobs", trigger: opts.trigger });
  await connectDB();

  const owner = randomUUID();
  const startedAt = clock();
  const claimed = await claim(owner, new Date(startedAt));
  if (!("state" in claimed)) return { status: "not_due", nextRunAt: claimed.nextRunAt };

  const mine = { _id: STATE_ID, leaseOwner: owner };
  const outOfTime = () => clock() - startedAt >= BUDGET_MS;
  const first = Math.max(0, steps.findIndex((s) => s.name === claimed.state.nextStep));
  const ring = [...steps.slice(first), ...steps.slice(0, first)];
  const reports: StepReport[] = [];
  let hung = false;

  for (const [i, step] of ring.entries()) {
    if (hung || outOfTime()) break;
    const kept = await JobState.updateOne(mine, { $set: { nextStep: ring[(i + 1) % ring.length].name } });
    if (kept.matchedCount === 0) {
      log.warn({ step: step.name }, "background run lost its lease and stopped");
      break;
    }
    const began = clock();
    try {
      const result = await within(startedAt + HARD_LIMIT_MS - began, step.run({ outOfTime }));
      hung = result === HUNG;
      if (hung) throw new Error("the step took too long; the run went on without it");
      reports.push({ name: step.name, ok: true, ms: clock() - began });
      log.info({ step: step.name, ms: clock() - began }, "job step finished");
    } catch (err) {
      reports.push({ name: step.name, ok: false, ms: clock() - began, error: (err instanceof Error ? err.message : String(err)).slice(0, 300) });
      log.error({ err, step: step.name, ms: clock() - began }, "job step failed");
    }
  }

  const notReached = ring.slice(reports.length).map((s) => s.name);
  const ms = clock() - startedAt;
  await JobState.updateOne(mine, {
    $set: {
      lastFinishedAt: new Date(clock()),
      lastRun: { trigger: opts.trigger, ms, steps: reports, notReached },
      // A step that hangs may still be working, so its lease is left to run out.
      ...(hung ? {} : { leaseUntil: new Date(clock()) }),
    },
    // After a full round the next run starts at the top again, with what is most urgent.
    $unset: { leaseOwner: "", ...(notReached.length ? {} : { nextStep: "" }) },
  });
  log[notReached.length ? "warn" : "info"]({ ms, steps: reports.length, failed: reports.filter((r) => !r.ok).map((r) => r.name), notReached }, "background run finished");
  return { status: "ran", ms, steps: reports, notReached };
}
