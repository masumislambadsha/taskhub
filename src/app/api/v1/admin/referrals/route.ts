import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { listReferrals, referralReport } from "@/lib/referral-report";
import { REFERRAL_STATUSES } from "@/models/Referral";
import { withRequestLogging } from "@/lib/with-request-logging";

/**
 * Admin and demo admin. The referral programme: counts by status, why rewards were refused, what it costs in coins, and
 * the invited people, newest first. Query: `status`, `page`. Names only, no email addresses.
 */
export const GET = withRequestLogging("/api/v1/admin/referrals", async function GET(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;

  const params = new URL(req.url).searchParams;
  const wanted = params.get("status");
  const status = REFERRAL_STATUSES.find((s) => s === wanted);
  const page = Number(params.get("page") ?? 1);
  if ((wanted && !status) || !Number.isSafeInteger(page) || page < 1) return apiError("VALIDATION_FAILED", 400);

  await connectDB();
  const [report, list] = await Promise.all([referralReport(), listReferrals({ status, page })]);
  return NextResponse.json({ ...report, ...list });
});
