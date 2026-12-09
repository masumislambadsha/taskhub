import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import {
  approveWithdrawal,
  rejectWithdrawal,
} from "@/lib/ledger/flows/withdrawals";
import { drainOutboxQuietly } from "@/lib/outbox";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";
import { auditContextFrom } from "@/lib/audit";
import { apiError } from "@/lib/api-errors";

export const PATCH = withRequestLogging("/api/v1/withdrawals/[id]/approve", async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const guard = await requireAdmin(session, "write", { stepUp: true });
  if (!guard.ok) return guard.response;

  return withIdempotency(req, guard.userId, async () => {
    await connectDB();
    const { id } = await params;
    const { action, reason } = await req.json();

    let withdrawal;
    if (action === "approve") {
      const result = await approveWithdrawal({
        withdrawalId: id,
        adminId: guard.userId,
        audit: auditContextFrom(req, guard),
      });
      if (!result.ok) {
        if (result.reason === "frozen")
          return NextResponse.json(
            { error: "This withdrawal is frozen because the account was banned with a linked group. Reject it to return the coins." },
            { status: 409 },
          );
        if (result.reason === "insufficient_coins")
          return apiError("WORKER_INSUFFICIENT_COINS", 400);
        return apiError("NOT_FOUND", 404);
      }
      withdrawal = result.withdrawal;
    } else {
      const result = await rejectWithdrawal({
        withdrawalId: id,
        audit: auditContextFrom(req, guard),
        reason: typeof reason === "string" && reason.trim() ? reason.trim() : undefined,
      });
      if (!result.ok)
        return result.reason === "reason_required"
          ? apiError("REASON_REQUIRED", 400)
          : apiError("NOT_FOUND", 404);
      withdrawal = result.withdrawal;
    }

    // The worker's notice was queued with the decision; send it now.
    await drainOutboxQuietly();
    return NextResponse.json(withdrawal);
  });
});
