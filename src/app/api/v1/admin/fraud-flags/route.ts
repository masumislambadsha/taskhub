import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";

/**
 * The fraud queue, highest severity first, then oldest. `?status=all` shows every flag, `?status=dismissed|confirmed`
 * reviewed ones, the newest decision first.
 */
async function handleGET(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();

  const status = new URL(req.url).searchParams.get("status");
  const shown: "open" | "dismissed" | "confirmed" = status === "dismissed" || status === "confirmed" ? status : "open";
  const reviewed = shown !== "open";
  const filter = status === "all" ? {} : { status: shown };
  const flags = await FraudFlag.find(filter).sort(reviewed ? { reviewedAt: -1 } : { createdAt: 1 }).limit(300).lean();
  if (!reviewed) {
    const severityRank = { high: 0, medium: 1, low: 2 } as const;
    flags.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.createdAt.getTime() - b.createdAt.getTime());
  }

  const subIds = flags.flatMap((f) => [f.submissionId, f.evidence.otherSubmissionId].filter((id): id is NonNullable<typeof id> => Boolean(id)));
  const userIds = flags.flatMap((f) => (f.evidence.otherUserId ? [f.userId, f.evidence.otherUserId] : [f.userId]));
  const taskIds = flags.flatMap((f) => (f.taskId ? [f.taskId] : []));
  const [subs, users, tasks] = await Promise.all([
    Submission.find({ _id: { $in: subIds } }).select("taskTitle proofImageUrl workerName createdAt").lean(),
    User.find({ _id: { $in: userIds } }).select("name").lean(),
    taskIds.length ? Task.find({ _id: { $in: taskIds } }).select("title").lean() : Promise.resolve([]),
  ]);
  const taskBy = new Map(tasks.map((t) => [String(t._id), t.title]));
  const subBy = new Map(subs.map((s) => [String(s._id), s]));
  const userBy = new Map(users.map((u) => [String(u._id), u.name]));

  return NextResponse.json({
    flags: flags.map((f) => ({
      ...f,
      userName: userBy.get(String(f.userId)) ?? null,
      otherUserName: f.evidence.otherUserId ? (userBy.get(String(f.evidence.otherUserId)) ?? null) : null,
      taskTitle: f.taskId ? (taskBy.get(String(f.taskId)) ?? null) : null,
      submission: f.submissionId ? (subBy.get(String(f.submissionId)) ?? null) : null,
      otherSubmission: f.evidence.otherSubmissionId ? (subBy.get(String(f.evidence.otherSubmissionId)) ?? null) : null,
    })),
  });
}

export const GET = withAuthGuard(handleGET);
