import { notifyOverdueDisputes } from "@/lib/dispute-sla";
import { sealAuditDays } from "@/lib/audit-digest";
import { sweepUnhashedProofs } from "@/lib/fraud/duplicate-proof";
import { refreshGamification } from "@/lib/gamification/badges";
import { awardWeeklyPrizes } from "@/lib/gamification/prizes";
import { HELP_DIR, ingestHelp } from "@/lib/help/ingest";
import { sweepDueSubmissions } from "@/lib/ledger/flows/auto-approve";
import { sweepDueHolds } from "@/lib/ledger/flows/rejection-settlement";
import { closeExpiredTasks } from "@/lib/ledger/flows/tasks";
import { expireUnconfirmedWithdrawals } from "@/lib/ledger/flows/withdrawals";
import { runNightlyReconcile } from "@/lib/ledger/nightly-reconcile";
import { logger } from "@/lib/logger";
import { drainOutbox, drainOutboxQuietly } from "@/lib/outbox";
import { AI_PROOF_CHECK_JOB, AI_TASK_POLICY_JOB, AI_WORKER_PREREVIEW_JOB } from "@/lib/queue/auto-approve-queue";
import { processReferrals } from "@/lib/referrals";
import { getEmbedder } from "@/lib/search/embeddings";
import { refreshProfiles } from "@/lib/search/hybrid";
import { backfillEmbeddings } from "@/lib/search/vector";
import { recomputeStaleTrust } from "@/lib/trust-data";
import { purgeRejectedDocuments } from "@/lib/worker-verification";
import { sweepAi } from "./ai";
import { autoApproveAndNotify, settleAndNotify } from "./decisions";
import { clearDemoKeys } from "./demo-keys";
import { keepDemoTasks } from "./demo-tasks";

/**
 * The background work, one step each. The BullMQ worker and the web app (when there is no worker, see runner.ts) run
 * these same functions, so the two cannot drift apart. Every step is safe to run again and to run twice at once: it picks
 * up what is due from the data, and each change is conditional on the state it found.
 */
export interface StepContext {
  /** Asked between items: true means stop here, the next run goes on. The worker has no time limit and leaves it out. */
  outOfTime?: () => boolean;
}

export interface JobStep {
  name: string;
  run(ctx: StepContext): Promise<unknown>;
  /** A failure does not end the worker's sweep. (In the web app no step ends the others.) */
  mayFail?: boolean;
}

const log = logger;

const trust: JobStep = {
  name: "trust",
  async run({ outOfTime }) {
    // Trust scores are recomputed for everyone about once a day, a batch per sweep.
    const recomputed = await recomputeStaleTrust(undefined, undefined, outOfTime);
    if (recomputed) log.info({ recomputed }, "trust scores recomputed");
    return { recomputed };
  },
};

const embeddings: JobStep = {
  name: "embeddings",
  async run({ outOfTime }) {
    // Semantic search: embed new or re-modelled tasks.
    const embeds = await backfillEmbeddings(undefined, undefined, outOfTime);
    if (embeds.embedded || embeds.failed) log.info(embeds, "task embeddings backfilled");
    return embeds;
  },
};

const profiles: JobStep = {
  name: "profiles",
  // The taste profile of workers with new approvals.
  run: async ({ outOfTime }) => ({ refreshed: await refreshProfiles(undefined, undefined, undefined, outOfTime) }),
};

const gamification: JobStep = {
  name: "gamification",
  // Badges and streaks for workers with approvals in the last day.
  run: async ({ outOfTime }) => ({ refreshed: await refreshGamification(undefined, undefined, outOfTime) }),
};

const referrals: JobStep = {
  name: "referrals",
  async run({ outOfTime }) {
    // Referral rewards: qualify, hold for 7 days, check again and pay through the ledger.
    const res = await processReferrals(undefined, outOfTime);
    if (res.qualified || res.paid || res.blocked) log.info(res, "referrals processed");
    return res;
  },
};

const rejectedDocuments: JobStep = {
  name: "rejected-documents",
  async run({ outOfTime }) {
    const purged = await purgeRejectedDocuments(undefined, outOfTime);
    if (purged) log.info({ purged }, "rejected application documents deleted");
    return { purged };
  },
};

const proofHashes: JobStep = {
  name: "proof-hashes",
  async run({ outOfTime }) {
    const hashed = await sweepUnhashedProofs(undefined, outOfTime);
    if (hashed.checked) log.info(hashed, "proof hash sweep finished");
    return hashed;
  },
};

const rejectionHolds: JobStep = {
  name: "rejection-holds",
  async run({ outOfTime }) {
    const holds = await sweepDueHolds({ settle: (id) => settleAndNotify(id, "window"), outOfTime });
    log.info({ holdsSettled: holds.settled.length, holdsFailed: holds.failed.length }, "dispute-window sweep finished");
    return holds;
  },
};

const expiredTasks: JobStep = {
  name: "expired-tasks",
  async run({ outOfTime }) {
    // Tasks past their deadline are closed and the unfilled slots refunded.
    const closed = await closeExpiredTasks({ outOfTime });
    if (closed.closed) log.info(closed, "expired tasks closed");
    return closed;
  },
};

/** Optional, off unless DEMO_KEEP_TASKS is set. After `expired-tasks`, whose refunds pay for the new ones. */
const demoTasks: JobStep = {
  name: "demo-tasks",
  async run({ outOfTime }) {
    const res = await keepDemoTasks({ outOfTime });
    if ("posted" in res && res.posted) log.info(res, "demo tasks posted");
    return res;
  },
};

const demoKeys: JobStep = {
  name: "demo-keys",
  async run() {
    const deleted = await clearDemoKeys();
    if (deleted.keys || deleted.webhooks) log.info(deleted, "API keys and webhooks of the demo accounts deleted");
    return deleted;
  },
};

const reconcile: JobStep = {
  name: "reconcile",
  // The ledger check runs about once a day; a failure here must not stop the rest of the sweep.
  mayFail: true,
  run: () => runNightlyReconcile(),
};

const auditDigest: JobStep = {
  name: "audit-digest",
  // Fingerprints of the audit log, one per ended day.
  mayFail: true,
  async run({ outOfTime }) {
    const res = await sealAuditDays(undefined, outOfTime);
    if (res.sealed) log.info(res, "audit log days sealed");
    return res;
  },
};

const unconfirmedWithdrawals: JobStep = {
  name: "unconfirmed-withdrawals",
  async run({ outOfTime }) {
    // The workers' notices are queued with each cancellation.
    const expired = await expireUnconfirmedWithdrawals(undefined, outOfTime);
    if (expired.length) log.info({ count: expired.length }, "unconfirmed withdrawals cancelled");
    return { cancelled: expired.length };
  },
};

const overdueDisputes: JobStep = {
  name: "overdue-disputes",
  async run({ outOfTime }) {
    const overdue = await notifyOverdueDisputes(undefined, outOfTime);
    if (overdue.length) log.info({ count: overdue.length }, "admins reminded about overdue disputes");
    return { reminded: overdue.length };
  },
};

const dueSubmissions: JobStep = {
  name: "due-submissions",
  async run({ outOfTime }) {
    const result = await sweepDueSubmissions({ approve: autoApproveAndNotify, outOfTime });
    log.info(
      {
        backfilled: result.backfilled,
        approved: result.approved.length,
        blocked: result.blocked.length,
        failed: result.failed.length,
      },
      "auto-approve sweep finished",
    );
    return result;
  },
};

/** Queued notifications, emails and webhooks. The worker also runs it on its own every 30 seconds. */
export const outbox: JobStep = {
  name: "outbox",
  async run({ outOfTime }) {
    const drained = await drainOutbox({ outOfTime });
    if (drained.sent || drained.retried || drained.failed) log.info(drained, "outbox drained");
    return drained;
  },
};

/** Pays last week's leaderboard prizes when an admin has switched them on. A week is paid once, however often this runs. */
export const weeklyPrizes: JobStep = {
  name: "weekly-prizes",
  async run() {
    const res = await awardWeeklyPrizes();
    if (res.status === "paid") log.info({ weekKey: res.weekKey, winners: res.awards.length, totalCoins: res.totalCoins }, "weekly leaderboard prizes paid");
    // The winners' notices were queued with the payments.
    await drainOutboxQuietly();
    return { status: res.status };
  },
};

/** The help articles are part of the deploy: embeds what changed (nothing happens when they are the same). */
export const helpArticles: JobStep = {
  name: "help-articles",
  async run({ outOfTime }) {
    const res = await ingestHelp(HELP_DIR, getEmbedder(), outOfTime);
    if (res.reembedded.length || res.removed.length) log.info(res, "help articles ingested");
    return res;
  },
};

/** The 15-minute sweep of the BullMQ worker, in the order it runs. */
export const SWEEP_STEPS: readonly JobStep[] = [
  trust,
  embeddings,
  profiles,
  gamification,
  referrals,
  rejectedDocuments,
  demoKeys,
  proofHashes,
  rejectionHolds,
  expiredTasks,
  demoTasks,
  reconcile,
  auditDigest,
  unconfirmedWithdrawals,
  overdueDisputes,
  dueSubmissions,
  outbox,
];

/** Runs the worker's sweep: every step in order. A step that throws ends it, and BullMQ tries the job again. */
export async function runSweep(): Promise<unknown> {
  let approvals: unknown;
  for (const step of SWEEP_STEPS) {
    try {
      const result = await step.run({});
      if (step === dueSubmissions) approvals = result;
    } catch (err) {
      if (!step.mayFail) throw err;
      log.error({ err, step: step.name }, "sweep step could not run");
    }
  }
  return approvals;
}

// ---------------------------------------------------------------- the web app's list

/** Without a queue the AI checks of an event run after the response; these find the ones that were missed. */
const aiSteps: readonly JobStep[] = ([AI_TASK_POLICY_JOB, AI_PROOF_CHECK_JOB, AI_WORKER_PREREVIEW_JOB] as const).map((job) => ({
  name: job,
  async run({ outOfTime }) {
    const res = await sweepAi(job, outOfTime);
    if (res.tried) log.info({ job, ...res }, "AI checks caught up");
    return res;
  },
}));

/** What people wait for comes first (coins, deadlines, then the notices about them), in case the time runs out. */
const URGENT: readonly JobStep[] = [dueSubmissions, rejectionHolds, expiredTasks, demoTasks, unconfirmedWithdrawals, overdueDisputes, referrals, weeklyPrizes, outbox];

/**
 * Everything the worker process does, for an app that has none: the whole sweep (built from `SWEEP_STEPS`, so a step
 * added there is never missing here), and what the worker does outside its sweep.
 */
export const WEB_STEPS: readonly JobStep[] = [...URGENT, helpArticles, ...SWEEP_STEPS.filter((s) => !URGENT.includes(s)), ...aiSteps];
