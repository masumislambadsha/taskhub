import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { answerQuestion, QUESTION_MAX_CHARS } from "@/lib/help/answer";
import { allowanceOf, rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

const body = z.object({ question: z.string().trim().min(3, "Ask a question").max(QUESTION_MAX_CHARS) });

/** The help bot. Answers come only from the help articles, with citations, or it says it does not know. */
export const POST = withRequestLogging("/api/v1/help/ask", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: parsed.error.issues[0]?.message ?? "Invalid question" });
  await connectDB();
  const out = await answerQuestion(session.user.id, parsed.data.question, { allowance: allowanceOf(session.user, req.headers) });
  switch (out.status) {
    case "answer":
      return NextResponse.json({ text: out.text, citations: out.citations, declined: out.declined });
    case "rate_limited":
      return rateLimitedResponse(out.retryAfterSeconds);
    case "disabled":
    case "budget":
      return apiError("AI_UNAVAILABLE", 503, { error: "The help assistant is not available right now. You can contact support." });
    default:
      return apiError("AI_FAILED", 502, { error: "Something went wrong. Please try again or contact support." });
  }
});
