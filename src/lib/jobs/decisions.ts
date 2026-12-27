import { logger } from "@/lib/logger";
import { autoApproveSubmission, type AutoApproveResult } from "@/lib/ledger/flows/auto-approve";
import { settleRejection, type SettleRejectionResult } from "@/lib/ledger/flows/submissions";
import { drainOutboxQuietly } from "@/lib/outbox";
import { submissionEventData } from "@/lib/submission-actions";
import { emitTaskCompletedIfDone, emitWebhookEvent } from "@/lib/webhooks";

const log = logger;

/**
 * Approves one submission and tells both people. Notification failures never
 * undo or retry the approval: the coins have moved.
 */
export async function autoApproveAndNotify(
  submissionId: string,
  opts: { now?: Date; toleranceMs?: number } = {},
): Promise<AutoApproveResult> {
  const res = await autoApproveSubmission(submissionId, opts);

  if (res.status === "blocked") {
    log.warn({ submissionId, reason: res.reason }, "auto-approve blocked; needs a person");
    return res;
  }
  if (res.status === "skipped") {
    if (res.reason === "not_due") {
      // Not due even with tolerance: let BullMQ retry later.
      throw new Error(`submission ${submissionId} is not due yet`);
    }
    return res;
  }

  const s = res.submission;
  log.info(
    { submissionId, taskId: String(s.taskId), workerId: String(s.workerId), coins: s.payableAmount },
    "submission auto-approved",
  );
  // The worker's and the buyer's notices were queued with the approval.
  await drainOutboxQuietly();
  await emitWebhookEvent(String(s.taskBuyerId), "submission.approved", submissionEventData(s), `${submissionId}:approved`);
  await emitTaskCompletedIfDone(String(s.taskId));
  return res;
}

/**
 * Settles one rejection hold and tells the worker. When no place opens again (the task was shortened or is
 * over-subscribed), this can be the last decision of the task, so the buyer's webhooks hear about its end.
 * Notification failures never undo the settlement.
 */
export async function settleAndNotify(
  submissionId: string,
  via: "accepted" | "window" | "buyer_won",
): Promise<SettleRejectionResult> {
  const res = await settleRejection({ submissionId, via });
  if (!res.ok) {
    if (res.reason === "buyer_missing") {
      log.warn({ submissionId }, "rejection hold cannot settle: the buyer's account is gone");
    }
    return res;
  }
  log.info({ submissionId, outcome: res.outcome, via }, "rejection settled");
  // The worker's "now final" notice was queued with the settlement.
  await drainOutboxQuietly();
  await emitTaskCompletedIfDone(String(res.submission.taskId));
  return res;
}
