import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { confirmWithdrawal } from "@/lib/ledger/flows/withdrawals";
import { drainOutboxQuietly } from "@/lib/outbox";
import { workerWithdrawalView } from "@/lib/withdrawal-view";
import { refuseDemoAdmin } from "@/lib/roles";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

/** The worker, signed in, confirms a withdrawal with the token from the email link. */
export const POST = withRequestLogging(
  "/api/v1/withdrawals/[id]/confirm",
  async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await auth();
    const demo = refuseDemoAdmin(session);
    if (demo) return demo;
    if (!session || session.user.role !== "worker")
      return apiError("UNAUTHORIZED", 401);

    const { token } = (await req.json().catch(() => ({}))) as { token?: unknown };
    if (typeof token !== "string" || !token)
      return apiError("VALIDATION_FAILED", 400, { error: "token is required" });

    await connectDB();
    const res = await confirmWithdrawal({
      withdrawalId: (await params).id,
      workerId: session.user.id,
      token,
    });
    if (!res.ok) {
      const map = {
        not_found: apiError("WITHDRAWAL_ALREADY_CONFIRMED", 404),
        invalid_token: apiError("CONFIRM_LINK_INVALID", 400),
        expired: apiError("CONFIRM_LINK_EXPIRED", 410),
      };
      return map[res.reason];
    }
    await drainOutboxQuietly();
    return NextResponse.json(workerWithdrawalView(res.withdrawal));
  },
);
