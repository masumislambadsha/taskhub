import { apiRoute, isId, json } from "@/lib/external-api";
import { withIdempotency } from "@/lib/idempotency";
import { deleteFundedTask } from "@/lib/ledger/flows/tasks";
import { problem } from "@/lib/problem";

/** Closes one of your open tasks and returns the coins of its unfilled slots, as the website's delete does. Scope `tasks:write`. */
export const POST = apiRoute<{ id: string }>("/api/v1/external/tasks/[id]/close", "tasks:write", async (req, ctx, { id }) =>
  withIdempotency(req, ctx.userId, async () => {
    if (!isId(id)) return problem(404, "not_found", "Not found");
    const result = await deleteFundedTask({ taskId: id, buyerId: ctx.userId });
    if (!result.ok) return problem(404, "not_found", "Not found", "The task does not exist, is not yours, or is no longer open.");
    return json({ ok: true });
  }),
);
