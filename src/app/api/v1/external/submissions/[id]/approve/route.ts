import { apiRoute, isId, json, submissionView } from "@/lib/external-api";
import { withIdempotency } from "@/lib/idempotency";
import { problem } from "@/lib/problem";
import { decideSubmission } from "@/lib/submission-actions";

/** Approves a pending submission on your task and pays the worker from escrow, once. Scope `submissions:review`. Send an `Idempotency-Key`. */
export const POST = apiRoute<{ id: string }>("/api/v1/external/submissions/[id]/approve", "submissions:review", async (req, ctx, { id }) =>
  withIdempotency(req, ctx.userId, async () => {
    if (!isId(id)) return problem(404, "not_found", "Not found");
    const r = await decideSubmission({ submissionId: id, buyerId: ctx.userId, action: "approve" });
    if (!r.ok) return r.status === 404 ? problem(404, "not_found", "Not found", "No pending submission with that ID on your tasks.") : problem(409, "conflict", "Cannot approve", r.message);
    return json(submissionView(r.submission.toObject() as never));
  }),
);
