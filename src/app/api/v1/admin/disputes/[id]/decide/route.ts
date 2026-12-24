import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { decideDispute } from "@/lib/ledger/flows/disputes";
import { auditContextFrom } from "@/lib/audit";
import { drainOutboxQuietly } from "@/lib/outbox";
import { announceAppealDecision } from "@/lib/submission-actions";
import { withRequestLogging } from "@/lib/with-request-logging";

/**
 * Decides an appeal: `{ winner: "worker" | "buyer", note }`. Admin only, needs a
 * two-factor code from the last 15 minutes, and a note of at least 10
 * characters. Deciding twice is refused, and so is a decision against a worker
 * who can still add their side to a check that started without an appeal.
 */
export const POST = withRequestLogging(
  "/api/v1/admin/disputes/[id]/decide",
  async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const guard = await requireAdmin(await auth(), "write", { stepUp: true });
    if (!guard.ok) return guard.response;

    const body = (await req.json().catch(() => ({}))) as { winner?: unknown; note?: unknown };
    if ((body.winner !== "worker" && body.winner !== "buyer") || typeof body.note !== "string")
      return apiError("DISPUTE_DECISION_INVALID", 400);

    await connectDB();
    const res = await decideDispute({
      disputeId: (await params).id,
      winner: body.winner,
      note: body.note,
      adminId: guard.userId,
      audit: auditContextFrom(req, guard),
    });
    if (!res.ok) {
      const map = {
        not_found: apiError("ALREADY_DECIDED", 404, { error: "Not found or already decided" }),
        note_too_short: apiError("NOTE_TOO_SHORT", 400),
        worker_can_answer: apiError("WORKER_CAN_STILL_ANSWER", 409),
        buyer_missing: apiError("BUYER_MISSING", 409),
        worker_missing: apiError("WORKER_MISSING", 409),
      };
      return map[res.reason];
    }

    // Both notices were queued with the decision; send them now.
    await drainOutboxQuietly();
    await announceAppealDecision(res.dispute, res.winner);
    return NextResponse.json({ ok: true, winner: res.winner, outcome: res.outcome });
  },
);
