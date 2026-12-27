import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { IDEA_MAX_CHARS, writeTaskDraft } from "@/lib/ai/task-writer";
import { allowanceOf, rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

const bodySchema = z.object({ idea: z.string().trim().min(10, "Describe the idea in a few words").max(IDEA_MAX_CHARS) });

/** "Write with AI": returns an editable draft. It never creates a task. */
export const POST = withRequestLogging("/api/v1/tasks/draft", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError("IDEA_TOO_SHORT", 400, { error: parsed.error.issues[0]?.message ?? "Invalid idea" });
  }
  await connectDB();
  const out = await writeTaskDraft(session.user.id, parsed.data.idea, { allowance: allowanceOf(session.user, req.headers) });
  switch (out.status) {
    case "draft":
      return NextResponse.json({ draft: out.draft });
    case "policy":
      return NextResponse.json({ policyIssue: out.policyIssue });
    case "rate_limited":
      return rateLimitedResponse(out.retryAfterSeconds);
    case "disabled":
    case "budget":
      return apiError("AI_UNAVAILABLE", 503);
    default:
      return apiError("AI_FAILED", 502);
  }
});
