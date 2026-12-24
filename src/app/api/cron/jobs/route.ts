import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { runDueJobs } from "@/lib/jobs/runner";
import { logger } from "@/lib/logger";
import { withRequestLogging } from "@/lib/with-request-logging";

export const dynamic = "force-dynamic";
/** See JOB_MAX_DURATION_S in src/lib/jobs/runner.ts. Next.js only accepts a plain number here. */
export const maxDuration = 60;

/** True when the header is `Bearer <CRON_SECRET>`. Compared as hashes, in constant time, so the length does not show either. */
function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    logger.warn("CRON_SECRET is not set, so the scheduled job call is refused");
    return false;
  }
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(header ?? ""), digest(`Bearer ${secret}`));
}

/**
 * Runs the background work of an app without a worker process (src/lib/jobs/runner.ts). Vercel Cron calls it once a day
 * (vercel.json) with `Authorization: Bearer $CRON_SECRET`, for the days when no visitor starts a run. Calling it more
 * often is harmless: a run only starts when one is due, and with Redis (a real worker) it does nothing.
 * Answers 500 when a step failed, so the scheduler's own log shows it; the reason is in the app's log.
 */
export const GET = withRequestLogging("/api/cron/jobs", async function GET(req: NextRequest) {
  if (!authorized(req.headers.get("authorization"))) return apiError("UNAUTHORIZED", 401);
  const report = await runDueJobs({ trigger: "cron" });
  const headers = { "Cache-Control": "no-store" };
  if (report.status !== "ran") return NextResponse.json(report, { headers });
  const failed = report.steps.filter((s) => !s.ok).map((s) => s.name);
  const body = { status: report.status, ms: report.ms, done: report.steps.filter((s) => s.ok).map((s) => s.name), failed, notReached: report.notReached };
  return NextResponse.json(body, { status: failed.length ? 500 : 200, headers });
});
