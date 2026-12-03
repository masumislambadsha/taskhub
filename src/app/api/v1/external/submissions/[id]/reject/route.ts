import { apiRoute, isId, json, submissionView } from "@/lib/external-api";
import { withIdempotency } from "@/lib/idempotency";
import { problem } from "@/lib/problem";
import { decideSubmission } from "@/lib/submission-actions";

/**
 * Rejects a pending submission on your task. The reward stays held for the dispute window, so the worker can
 * appeal. Body: `{ "reason": "..." }` (recommended). Scope `submissions:review`. Send an `Idempotency-Key`.
 */
export const POST = apiRoute<{ id: string }>("/api/v1/external/submissions/[id]/reject", "submissions:review", async (req, ctx, { id }) =>
  withIdempotency(req, ctx.userId, async () => {
    if (!isId(id)) return problem(404, "not_found", "Not found");
    const body = await req.json().catch(() => ({}));
    const reason = typeof body?.reason === "string" ? body.reason.slice(0, 500) : undefined;
    const r = await decideSubmission({ submissionId: id, buyerId: ctx.userId, action: "reject", reason });
    if (!r.ok) return problem(404, "not_found", "Not found", "No pending submission with that ID on your tasks.");
    return json(submissionView(r.submission.toObject() as never));
  }),
);
