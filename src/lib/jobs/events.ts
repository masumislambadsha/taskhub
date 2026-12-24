import { checkSubmissionProof } from "@/lib/fraud/duplicate-proof";
import { runProofCheck } from "@/lib/ai/proof-check";
import { runTaskPolicyCheck } from "@/lib/ai/task-policy";
import { runWorkerPrereview } from "@/lib/ai/worker-prereview";
import { AI_PROOF_CHECK_JOB, AI_TASK_POLICY_JOB, AI_WORKER_PREREVIEW_JOB, EMBED_TASK_JOB, PROOF_HASH_JOB } from "@/lib/queue/auto-approve-queue";
import { embedTask } from "@/lib/search/vector";

export type EventJobName = typeof EMBED_TASK_JOB | typeof PROOF_HASH_JOB | typeof AI_PROOF_CHECK_JOB | typeof AI_TASK_POLICY_JOB | typeof AI_WORKER_PREREVIEW_JOB;

interface EventJob {
  /** The field of a queued job's data that holds the item's ID. */
  idField: "taskId" | "submissionId" | "applicationId";
  /** Does the work for one item. Throws when it should be tried again. `timeoutMs` limits a model call. */
  run(id: string, opts?: { timeoutMs?: number }): Promise<Record<string, unknown>>;
}

/**
 * The work that follows one event (a task posted, a submission or an application sent). With Redis each is a BullMQ job
 * that the worker runs; without it the web app runs the same function after the response (see after-response.ts).
 */
export const EVENT_JOBS: Record<EventJobName, EventJob> = {
  [EMBED_TASK_JOB]: {
    idField: "taskId",
    run: async (id) => ({ embedded: await embedTask(id) }),
  },
  [PROOF_HASH_JOB]: {
    idField: "submissionId",
    async run(id) {
      const res = await checkSubmissionProof(id);
      // A download that failed is tried again by the caller, then by the sweep.
      if (res.status === "failed") throw new Error(`proof check failed: ${res.reason}`);
      return { status: res.status };
    },
  },
  [AI_PROOF_CHECK_JOB]: {
    idField: "submissionId",
    async run(id, opts) {
      const res = await runProofCheck(id, { ...opts });
      if (res.status === "failed") throw new Error(`AI proof check failed: ${res.reason}`);
      return { status: res.status };
    },
  },
  [AI_TASK_POLICY_JOB]: {
    idField: "taskId",
    async run(id) {
      // It has its own time limit (POLICY_TIMEOUT_MS), queue or not.
      const res = await runTaskPolicyCheck(id);
      if (res.status === "failed") throw new Error(`AI task policy check failed: ${res.reason}`);
      return { status: res.status };
    },
  },
  [AI_WORKER_PREREVIEW_JOB]: {
    idField: "applicationId",
    async run(id, opts) {
      const res = await runWorkerPrereview(id, { ...opts });
      if (res.status === "failed") throw new Error(`AI worker pre-review failed: ${res.reason}`);
      return { status: res.status };
    },
  },
};

export function isEventJob(name: string): name is EventJobName {
  return Object.hasOwn(EVENT_JOBS, name);
}
