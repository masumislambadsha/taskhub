import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import { decideSubmission } from "@/lib/submission-actions";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";
import { apiError } from "@/lib/api-errors";

export const PATCH = withRequestLogging("/api/v1/submissions/[id]/status", async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }

  return withIdempotency(req, session.user.id, async () => {
    await connectDB();
    const { id } = await params;
    const { action, reason } = await req.json(); 

    if (action !== "approve" && action !== "reject") {
      // Same outcome as before for an unknown action on a pending submission,
      // but without touching anything.
      const exists = await Submission.exists({
        _id: id,
        taskBuyerId: session.user.id,
        status: "pending",
      });
      if (!exists) return apiError("NOT_FOUND", 404);
      return apiError("INVALID_ACTION", 400);
    }

    const result = await decideSubmission({ submissionId: id, buyerId: session.user.id, action, reason });
    if (!result.ok) return apiError(result.code, result.status, { error: result.message });
    const submission = result.submission;
    return NextResponse.json(submission);
  });
});
