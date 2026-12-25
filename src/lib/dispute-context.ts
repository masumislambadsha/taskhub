import type mongoose from "mongoose";
import { countingFlags } from "@/lib/fraud/counting-flags";
import Dispute, { ACTIVE_DISPUTE_STATUSES, OPENED_BY_WORKER, type IDisputeDoc } from "@/models/Dispute";
import FraudFlag from "@/models/FraudFlag";
import Submission, { type ISubmissionDoc } from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";

/** A buyer is flagged once at least 3 of their rejections went to an admin and at least half were overturned. */
export const HARSH_MIN_RESOLVED = 3;
export const HARSH_OVERTURNED_RATE = 0.5;

const isHarsh = (overturned: number, upheld: number) =>
  overturned + upheld >= HARSH_MIN_RESOLVED && overturned / (overturned + upheld) >= HARSH_OVERTURNED_RATE;

/**
 * Does an admin check every new rejection of this buyer? The checks count too: with enough upheld rejections it ends by
 * itself.
 */
export async function isHarshReviewer(buyerId: string, session?: mongoose.mongo.ClientSession): Promise<boolean> {
  const overturned = await Dispute.countDocuments({ buyerId, status: "resolved_worker" }, { session });
  // Most buyers have none: one question is enough for them.
  return overturned > 0 && isHarsh(overturned, await Dispute.countDocuments({ buyerId, status: "resolved_buyer" }, { session }));
}

/**
 * When an admin checks a rejection without an appeal, the worker keeps the days they would have had to appeal. Until
 * then nobody can decide against them, unless they wrote their side. Null when there is nothing to wait for.
 */
export function workerCanAnswerUntil(
  dispute: Pick<IDisputeDoc, "openedBy" | "workerStatement" | "status">,
  submission: Pick<ISubmissionDoc, "rejectionHold"> | null,
  now: Date,
): Date | null {
  const until = submission?.rejectionHold?.windowEndsAt;
  const waiting = dispute.openedBy === "system" && !dispute.workerStatement && ACTIVE_DISPUTE_STATUSES.includes(dispute.status);
  return waiting && until && until > now ? until : null;
}

export async function workerHistory(workerId: string) {
  const [total, approved, rejected, won, lost, withdrawn] = await Promise.all([
    Submission.countDocuments({ workerId }),
    Submission.countDocuments({ workerId, status: "approved" }),
    Submission.countDocuments({ workerId, status: "rejected" }),
    Dispute.countDocuments({ workerId, status: "resolved_worker", ...OPENED_BY_WORKER }),
    Dispute.countDocuments({ workerId, status: "resolved_buyer", ...OPENED_BY_WORKER }),
    Dispute.countDocuments({ workerId, status: "withdrawn", ...OPENED_BY_WORKER }),
  ]);
  const decided = approved + rejected;
  return {
    submissions: total,
    approved,
    rejected,
    approvalRate: decided ? approved / decided : null,
    disputes: { won, lost, withdrawn },
  };
}

export async function buyerHistory(buyerId: string) {
  const [approved, rejected, forWorker, forBuyer, withdrawn] = await Promise.all([
    Submission.countDocuments({ taskBuyerId: buyerId, status: "approved" }),
    Submission.countDocuments({ taskBuyerId: buyerId, status: "rejected" }),
    Dispute.countDocuments({ buyerId, status: "resolved_worker" }),
    Dispute.countDocuments({ buyerId, status: "resolved_buyer" }),
    Dispute.countDocuments({ buyerId, status: "withdrawn" }),
  ]);
  const decided = approved + rejected;
  const resolved = forWorker + forBuyer;
  return {
    approved,
    rejected,
    rejectionRate: decided ? rejected / decided : null,
    disputes: { overturned: forWorker, upheld: forBuyer, withdrawn },
    overturnedRate: resolved ? forWorker / resolved : null,
    harshReviewer: isHarsh(forWorker, forBuyer),
  };
}

/** Fraud flags on this person: how many still wait for an admin, and how many an admin confirmed. */
async function fraudFlagsOf(userId: string) {
  const [open, confirmed] = await Promise.all((["open", "confirmed"] as const).map((status) => FraudFlag.countDocuments({ ...countingFlags({ userId }), status })));
  return { open, confirmed };
}

/** What the AI read in the screenshot, for the admin who decides. Not the name of the model. */
function aiCheckOf(check: ISubmissionDoc["aiCheck"]) {
  if (!check) return null;
  const { verdict, confidence, problems, requirements, usernameCheck, detectedUsername, statedUsername } = check;
  return { verdict, confidence, problems: problems ?? [], requirements: requirements ?? [], username: usernameCheck === "mismatch" ? { visible: detectedUsername ?? "", stated: statedUsername ?? "" } : null };
}

/** Everything an admin needs to decide, side by side. No email addresses. */
export async function disputeContext(disputeId: string) {
  const dispute = await Dispute.findById(disputeId).lean();
  if (!dispute) return null;
  const [submission, task, worker, buyer, workerStats, buyerStats, workerFlags, buyerFlags, copied] = await Promise.all([
    Submission.findById(dispute.submissionId).lean(),
    Task.findById(dispute.taskId).select("title details submissionInfo payableAmount status").lean(),
    User.findById(dispute.workerId).select("name").lean(),
    User.findById(dispute.buyerId).select("name").lean(),
    workerHistory(String(dispute.workerId)),
    buyerHistory(String(dispute.buyerId)),
    fraudFlagsOf(String(dispute.workerId)),
    fraudFlagsOf(String(dispute.buyerId)),
    FraudFlag.exists(countingFlags({ submissionId: dispute.submissionId, type: "duplicate_proof" as const })),
  ]);
  return {
    dispute,
    workerCanAnswerUntil: workerCanAnswerUntil(dispute, submission, new Date()),
    task,
    submission: submission && {
      _id: submission._id,
      details: submission.details,
      proofLinks: submission.proofLinks,
      proofImageUrl: submission.proofImageUrl,
      payableAmount: submission.payableAmount,
      rejectionReason: submission.rejectionReason,
      createdAt: submission.createdAt,
      aiCheck: aiCheckOf(submission.aiCheck),
      possibleDuplicateProof: copied !== null,
    },
    worker: { name: worker?.name ?? "Deleted user", history: workerStats, fraudFlags: workerFlags },
    buyer: { name: buyer?.name ?? "Deleted user", history: buyerStats, fraudFlags: buyerFlags },
  };
}
