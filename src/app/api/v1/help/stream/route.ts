import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { prepareHelp, QUESTION_MAX_CHARS, streamHelpAnswer } from "@/lib/help/answer";
import { SSE_HEADERS, sseBody } from "@/lib/help/sse";
import { allowanceOf, rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

const body = z.object({ question: z.string().trim().min(3, "Ask a question").max(QUESTION_MAX_CHARS) });

/**
 * The help bot, streamed as Server-Sent Events: `delta` (text), `reset`, `citations`, `done` (final text and usage) or
 * `error` (a code from error-codes.ts). The same checks as `/api/v1/help/ask` run first and fail with the same HTTP
 * statuses, before any stream is opened; only what happens after the model starts is reported as an event.
 */
export const POST = withRequestLogging("/api/v1/help/stream", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: parsed.error.issues[0]?.message ?? "Invalid question" });
  await connectDB();
  const prep = await prepareHelp(session.user.id, parsed.data.question, { allowance: allowanceOf(session.user, req.headers) });
  if (prep.status === "early") {
    const out = prep.outcome;
    switch (out.status) {
      case "rate_limited":
        return rateLimitedResponse(out.retryAfterSeconds);
      case "disabled":
      case "budget":
        return apiError("AI_UNAVAILABLE", 503, { error: "The help assistant is not available right now. You can contact support." });
      case "failed":
        return apiError("AI_FAILED", 502, { error: "Something went wrong. Please try again or contact support." });
    }
  }
  return new Response(sseBody(streamHelpAnswer(prep, { signal: req.signal })), { status: 200, headers: SSE_HEADERS });
});
