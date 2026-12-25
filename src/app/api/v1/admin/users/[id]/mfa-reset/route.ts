import { withAuthGuard } from "@/lib/auth-unavailable";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { requireAdmin } from "@/lib/admin-guard";
import { resetMfa } from "@/lib/mfa";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { apiError } from "@/lib/api-errors";

/**
 * Lost phone: an admin who has verified and just stepped up can clear another
 * admin's second factor (they set it up again at their next login), or the one a
 * worker switched on for withdrawals.
 * Nobody can reset their own (the fix for the only admin is the
 * `npm run mfa:reset` script on the server). Always audit-logged.
 */
async function handlePOST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const guard = await requireAdmin(session, "write", { stepUp: true });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  if (id === guard.userId) {
    return apiError("MFA_RESET_SELF", 400);
  }
  if (!mongoose.isValidObjectId(id)) {
    return apiError("NOT_FOUND", 404);
  }

  await connectDB();
  const target = await User.findById(id).select("role email").lean();
  if (!target || (target.role !== "admin" && target.role !== "worker")) {
    return apiError("NOT_FOUND", 404);
  }
  const removed = await resetMfa(id);
  if (!removed) {
    return apiError("MFA_NOT_SET_UP", 404);
  }
  await recordAudit(auditContextFrom(req, guard), {
    action: "mfa.reset",
    targetType: "user",
    targetId: id,
    before: { mfa: "enabled" },
    after: { mfa: "reset" },
  });
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
