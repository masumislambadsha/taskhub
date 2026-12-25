import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom } from "@/lib/audit";
import { groupProblem } from "@/lib/fraud/group-problem";
import { answerGroup } from "@/lib/fraud/linked-group";
import { groupBanSchema } from "@/lib/validators/fraud-group";
import { apiError } from "@/lib/api-errors";

/**
 * Ban the group of linked accounts behind an account-level fraud flag and freeze their
 * withdrawals (roadmap 3.2). Needs the two-factor step-up like suspending a user. No money moves.
 */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const body = groupBanSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError("VALIDATION_FAILED", 400);
  await connectDB();
  const res = await answerGroup({ flagId: (await params).id, action: "ban", ...body.data, actorId: guard.userId, audit: auditContextFrom(req, guard) });
  return res.ok ? NextResponse.json(res) : groupProblem(res.reason);
}

export const POST = withAuthGuard(handlePOST);
