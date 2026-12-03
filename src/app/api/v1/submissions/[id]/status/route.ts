import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import { decideSubmission } from "@/lib/submission-actions";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";

export const PATCH = withRequestLogging("/api/v1/submissions/[id]/status", async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
      if (!exists) return NextResponse.json({ error: "Not found" }, { status: 404 });
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const result = await decideSubmission({ submissionId: id, buyerId: session.user.id, action, reason });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: result.status });
    const submission = result.submission;
    return NextResponse.json(submission);
  });
});
