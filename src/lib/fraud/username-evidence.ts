import { Types } from "mongoose";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import { compareUsernames } from "@/lib/ai/username";

/**
 * Roadmap 3.1 with 3.5: on tasks where everyone screenshots the same page, honest
 * proofs look alike. When the AI proof check read a different username in each of
 * two screenshots a duplicate flag points at, the pair is weaker evidence: the flag
 * stays open for an admin but drops to low severity and says so. Nothing is
 * dismissed or penalised here, and a name the model could not read changes nothing.
 * Safe to run from either side and more than once; whichever finishes last applies it.
 * Returns how many flags were lowered.
 */
export async function applyUsernameEvidence(submissionId: string): Promise<number> {
  const id = new Types.ObjectId(submissionId);
  const flags = await FraudFlag.find({
    type: "duplicate_proof",
    status: "open",
    "evidence.usernamesDiffer": { $ne: true },
    $or: [{ submissionId: id }, { "evidence.otherSubmissionId": id }],
  })
    .select("submissionId evidence.otherSubmissionId")
    .lean();
  let lowered = 0;
  for (const f of flags) {
    if (!f.submissionId || !f.evidence.otherSubmissionId) continue;
    const subs = await Submission.find({ _id: { $in: [f.submissionId, f.evidence.otherSubmissionId] } })
      .select("aiCheck.detectedUsername")
      .lean();
    if (subs.length !== 2) continue;
    const [a, b] = subs.map((s) => s.aiCheck?.detectedUsername ?? null);
    if (compareUsernames(a, b) !== "mismatch") continue;
    const res = await FraudFlag.updateOne({ _id: f._id, status: "open" }, { $set: { severity: "low", "evidence.usernamesDiffer": true } });
    if (res.modifiedCount) lowered++;
  }
  return lowered;
}
