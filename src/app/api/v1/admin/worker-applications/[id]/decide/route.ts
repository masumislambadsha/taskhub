import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { auditContextFrom } from "@/lib/audit";
import { connectDB } from "@/lib/db";
import { decideApplication } from "@/lib/worker-verification";
import { drainOutboxQuietly } from "@/lib/outbox";
import { apiError } from "@/lib/api-errors";

/** Approve or reject. Needs the admin's two-factor step-up and writes an audit entry in the same transaction. A rejection needs a reason. */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => null);
  if (body?.decision !== "approved" && body?.decision !== "rejected") {
    return apiError("INVALID_DECISION", 400);
  }
  await connectDB();
  const res = await decideApplication({
    applicationId: (await params).id,
    decision: body.decision,
    reason: typeof body.reason === "string" ? body.reason : undefined,
    ctx: auditContextFrom(req, { userId: guard.userId, role: guard.role }),
  });
  if (res.ok) {
    await drainOutboxQuietly();
    return NextResponse.json({ ok: true });
  }
  if (res.reason === "reason_required") return apiError("REASON_REQUIRED", 400, { error: "Give a reason of at least 5 characters." });
  if (res.reason === "not_pending") return apiError("ALREADY_DECIDED", 409);
  return apiError("NOT_FOUND", 404);
}

export const POST = withAuthGuard(handlePOST);
