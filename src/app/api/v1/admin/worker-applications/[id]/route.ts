import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { signDocumentUrl } from "@/lib/worker-verification";
import WorkerApplication from "@/models/WorkerApplication";
import User from "@/models/User";
import { apiError } from "@/lib/api-errors";

/** One application with the form answers and short-lived signed links to the documents (valid 5 minutes, for this admin only). */
async function handleGET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const app = await WorkerApplication.findById(id).lean();
  if (!app) return apiError("NOT_FOUND", 404);
  const user = await User.findById(app.userId).select("name email createdAt").lean();
  return NextResponse.json({
    _id: app._id,
    status: app.status,
    attempts: app.attempts,
    submittedAt: app.submittedAt,
    user: { name: user?.name, email: user?.email, createdAt: user?.createdAt },
    profile: app.profile ?? null,
    payout: app.payout ?? null,
    skillsNote: app.skillsNote ?? null,
    idDocumentUrl: app.idDocumentId ? signDocumentUrl(String(app.idDocumentId), guard.userId) : null,
    selfieUrl: app.selfieId ? signDocumentUrl(String(app.selfieId), guard.userId) : null,
    // A draft from the AI pre-review (null when AI is off or has not run). Never a decision.
    aiSummary: app.aiReview?.summary ?? null,
    aiReview: app.aiReview ?? null,
  });
}

export const GET = withAuthGuard(handleGET);
