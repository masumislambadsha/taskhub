import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import FraudFlag from "@/models/FraudFlag";
import Task from "@/models/Task";
import { drainOutboxQuietly, queueNotification } from "@/lib/outbox";
import { apiError } from "@/lib/api-errors";

/**
 * Reviews a flag: dismiss it (it never fires again for that pair, because flags are unique per pair) or confirm it. A
 * confirmed flag can still be dismissed, for people who could explain it. `from` is the status the admin saw (open
 * unless it says otherwise), so of two admins at the same moment only one decides. The decision and its audit entry are
 * written together.
 */
async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const status = body?.status;
  const from = body?.from ?? "open";
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  if (!["open>dismissed", "open>confirmed", "confirmed>dismissed"].includes(`${from}>${status}`)) {
    return apiError("INVALID_FLAG_STATUS", 400);
  }
  await connectDB();

  const ctx = auditContextFrom(req, { userId: guard.userId, role: guard.role });
  const session = await mongoose.startSession();
  try {
    let done = false;
    await session.withTransaction(async () => {
      const res = await FraudFlag.findOneAndUpdate(
        { _id: id, status: from },
        { $set: { status, reviewedBy: guard.userId, reviewedAt: new Date() } },
        { session, returnDocument: "after" },
      );
      done = Boolean(res);
      if (res) {
        await recordAudit(ctx, { action: `fraud_flag.${status}`, targetType: "fraud_flag", targetId: id, before: { status: from }, after: { status, type: res.type } }, session);
        // The buyer hears about a confirmed task policy flag, queued with the decision. Nothing happens to the task itself.
        if (status === "confirmed" && res.type === "task_policy" && res.taskId) {
          const task = await Task.findById(res.taskId, { title: 1, buyerId: 1, buyerEmail: 1 }, { session }).lean();
          if (task) {
            await queueNotification(
              {
                toUserId: String(task.buyerId),
                toEmail: task.buyerEmail,
                message: `Your task "${task.title}" was flagged by an automatic check and an admin confirmed it breaks the posting rules. Please edit it or contact support.`,
                key: "taskPolicyConfirmed",
                params: { task: task.title },
                actionRoute: "/buyer/tasks",
                type: "warning",
              },
              `task-policy-confirmed:${id}`,
              session,
            );
          }
        }
      }
    });
    if (!done) return apiError("NOT_FOUND", 404, { error: "Not found or already reviewed" });
    await drainOutboxQuietly();
    return NextResponse.json({ ok: true });
  } finally {
    await session.endSession();
  }
}

export const PATCH = withAuthGuard(handlePATCH);
