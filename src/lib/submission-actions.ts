import { approveSubmission, rejectSubmission } from "@/lib/ledger/flows/submissions";
import { drainOutboxQuietly } from "@/lib/outbox";
import { cancelAutoApprove, scheduleDisputeWindow } from "@/lib/queue/auto-approve-queue";
import { emitTaskCompletedIfDone, emitWebhookEvent } from "@/lib/webhooks";
import type { ErrorCode } from "@/lib/error-codes";
import type { IDisputeDoc } from "@/models/Dispute";
import Submission, { type ISubmissionDoc } from "@/models/Submission";
import { REJECT_REASON_MIN, rejectReason } from "@/lib/validators/submission";

/** What a webhook receiver is told about a submission. No email addresses. */
export function submissionEventData(s: Pick<ISubmissionDoc, "_id" | "taskId" | "taskTitle" | "workerId" | "workerName" | "status" | "payableAmount" | "createdAt"> & Partial<Pick<ISubmissionDoc, "rejectionReason" | "decidedBy" | "decidedAt">>): Record<string, unknown> {
  return {
    submissionId: String(s._id),
    taskId: String(s.taskId),
    taskTitle: s.taskTitle,
    workerId: String(s.workerId),
    workerName: s.workerName,
    status: s.status,
    payableAmount: s.payableAmount,
    submittedAt: s.createdAt,
    // The reason stays on a submission that an admin approved after an appeal, but there it no longer says anything.
    ...(s.status === "rejected" && s.rejectionReason ? { rejectionReason: s.rejectionReason } : {}),
    ...(s.decidedBy ? { decidedBy: s.decidedBy } : {}),
    ...(s.decidedAt ? { decidedAt: s.decidedAt } : {}),
  };
}

export type DecisionResult =
  | { ok: true; submission: ISubmissionDoc }
  | { ok: false; status: 400 | 404 | 409; message: string; code: ErrorCode };

/**
 * A buyer approves or rejects a submission of theirs. Used by the buyer's screen and by the API-key
 * endpoints, so both do exactly the same things: the ledger flow (pay out, or hold the reward), cancel
 * the automatic approval, start the dispute window after a rejection, send the worker's notice, and
 * queue the webhook event. A rejection needs a reason.
 */
export async function decideSubmission(args: { submissionId: string; buyerId: string; action: "approve" | "reject"; reason?: unknown }): Promise<DecisionResult> {
  const { submissionId, buyerId, action } = args;
  let submission: ISubmissionDoc;
  if (action === "approve") {
    const result = await approveSubmission({ submissionId, buyerId });
    if (!result.ok) {
      if (result.reason === "not_found") return { ok: false, status: 404, message: "Not found", code: "NOT_FOUND" };
      if (result.reason === "worker_missing") return { ok: false, status: 409, message: "The worker's account no longer exists", code: "WORKER_MISSING" };
      return { ok: false, status: 409, message: "Task escrow is out of balance; contact support", code: "ESCROW_OUT_OF_BALANCE" };
    }
    submission = result.submission;
    await cancelAutoApprove(submissionId);
  } else {
    const reason = rejectReason(args.reason);
    if (!reason) return { ok: false, status: 400, message: `Tell the worker why: a reason of at least ${REJECT_REASON_MIN} characters is required`, code: "REJECT_REASON_REQUIRED" };
    const result = await rejectSubmission({ submissionId, buyerId, reason });
    if (!result.ok) return { ok: false, status: 404, message: "Not found", code: "NOT_FOUND" };
    submission = result.submission;
    await cancelAutoApprove(submissionId);
    // The reward is held until the window ends. If Redis is down, the sweep settles it.
    if (submission.rejectionHold && !submission.rejectionHold.settledAt) {
      await scheduleDisputeWindow(submissionId, submission.rejectionHold.windowEndsAt);
    }
  }
  // The worker's notice was queued with the decision; send it now.
  await drainOutboxQuietly();
  await emitWebhookEvent(buyerId, action === "approve" ? "submission.approved" : "submission.rejected", submissionEventData(submission), `${submissionId}:${action === "approve" ? "approved" : "rejected"}`);
  await emitTaskCompletedIfDone(String(submission.taskId));
  return { ok: true, submission };
}

/**
 * Tells the buyer's webhooks how an appeal ended: `submission.approved` when the worker won, because the reward was
 * paid after all, and `task.completed` when this was the last open decision of the task.
 */
export async function announceAppealDecision(dispute: Pick<IDisputeDoc, "submissionId" | "taskId">, winner: "worker" | "buyer"): Promise<void> {
  if (winner === "worker") {
    const s = await Submission.findById(dispute.submissionId).lean();
    // Who decided is an admin; which one is nobody's business.
    if (s) await emitWebhookEvent(String(s.taskBuyerId), "submission.approved", { ...submissionEventData(s), decidedBy: "admin" }, `${s._id}:approved`);
  }
  await emitTaskCompletedIfDone(String(dispute.taskId));
}
