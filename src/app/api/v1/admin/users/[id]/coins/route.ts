import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { IdempotencyConflictError } from "@/lib/ledger/errors";
import { adjustUserCoins } from "@/lib/ledger/flows/users";
import { drainOutboxQuietly } from "@/lib/outbox";
import { coinAdjustmentSchema } from "@/lib/validators/coin-adjustment";
import { withRequestLogging } from "@/lib/with-request-logging";

/**
 * Corrects a user's balance through the ledger (`system:adjustments`). Admins only, with a fresh two-factor code. The
 * reason goes into the journal, the audit log and the notice the user gets. An admin cannot change their own balance.
 */
export const POST = withRequestLogging(
  "/api/v1/admin/users/[id]/coins",
  async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const guard = await requireAdmin(await auth(), "write", { stepUp: true });
    if (!guard.ok) return guard.response;

    const { id } = await params;
    if (id === guard.userId) return apiError("CANNOT_ADJUST_SELF", 400);
    if (!mongoose.isObjectIdOrHexString(id)) return apiError("NOT_FOUND", 404);

    const parsed = coinAdjustmentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const onlyReason = parsed.error.issues.every((i) => i.path[0] === "reason");
      return onlyReason ? apiError("REASON_REQUIRED", 400) : apiError("VALIDATION_FAILED", 400, { error: parsed.error.flatten() });
    }

    await connectDB();
    try {
      const result = await adjustUserCoins({ userId: id, ...parsed.data, adminId: guard.userId, audit: auditContextFrom(req, guard) });
      if (!result.ok) return result.reason === "user_not_found" ? apiError("NOT_FOUND", 404) : apiError("USER_INSUFFICIENT_COINS", 409);
      await drainOutboxQuietly();
      return NextResponse.json({ ok: true, coins: result.coins });
    } catch (err) {
      if (err instanceof IdempotencyConflictError) return apiError("IDEMPOTENCY_KEY_REUSED", 409);
      throw err;
    }
  },
);
