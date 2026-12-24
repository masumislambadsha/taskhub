import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom } from "@/lib/audit";
import { banGroupAndFreeze } from "@/lib/fraud/ban-group";
import { apiError } from "@/lib/api-errors";

/**
 * Ban the group of linked accounts behind an account-level fraud flag and freeze their
 * withdrawals (roadmap 3.2). Needs the two-factor step-up like suspending a user. No money moves.
 */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const { id } = await params;
  await connectDB();

  const res = await banGroupAndFreeze({ flagId: id, actorId: guard.userId, audit: auditContextFrom(req, guard) });
  if (!res.ok) {
    const map = {
      not_found: apiError("NOT_FOUND", 404),
      not_account_flag: apiError("FLAG_NOT_A_GROUP", 400),
      group_too_large: apiError("GROUP_TOO_LARGE", 409),
      includes_actor: apiError("GROUP_INCLUDES_YOU", 409),
    };
    return map[res.reason];
  }
  const { ok, ...summary } = res;
  void ok;
  return NextResponse.json({ ok: true, ...summary });
}

export const POST = withAuthGuard(handlePOST);
