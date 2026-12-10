import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom } from "@/lib/audit";
import { banGroupAndFreeze } from "@/lib/fraud/ban-group";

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
      not_found: [404, "Not found"],
      not_account_flag: [400, "Only a shared-device or self-dealing flag links accounts"],
      group_too_large: [409, "This group is too large to ban in one step. Review it by hand."],
      includes_actor: [409, "You are in this group, so you cannot ban it"],
    } as const;
    const [status, error] = map[res.reason];
    return NextResponse.json({ error }, { status });
  }
  const { ok, ...summary } = res;
  void ok;
  return NextResponse.json({ ok: true, ...summary });
}

export const POST = withAuthGuard(handlePOST);
