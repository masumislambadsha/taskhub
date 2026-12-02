import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { IDEA_MAX_CHARS, writeTaskDraft } from "@/lib/ai/task-writer";
import { rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";

const bodySchema = z.object({ idea: z.string().trim().min(10, "Describe the idea in a few words").max(IDEA_MAX_CHARS) });

/** "Write with AI": returns an editable draft. It never creates a task. */
export const POST = withRequestLogging("/api/v1/tasks/draft", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid idea" }, { status: 400 });
  }
  await connectDB();
  const out = await writeTaskDraft(session.user.id, parsed.data.idea);
  switch (out.status) {
    case "draft":
      return NextResponse.json({ draft: out.draft });
    case "policy":
      return NextResponse.json({ policyIssue: out.policyIssue });
    case "rate_limited":
      return rateLimitedResponse(out.retryAfterSeconds);
    case "disabled":
    case "budget":
      return NextResponse.json({ error: "The AI writer is not available right now. You can fill in the form yourself." }, { status: 503 });
    default:
      return NextResponse.json({ error: "The AI could not write a draft this time. Please try again or fill in the form yourself." }, { status: 502 });
  }
});
