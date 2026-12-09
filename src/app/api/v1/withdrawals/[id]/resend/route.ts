import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { reissueConfirmation } from "@/lib/ledger/flows/withdrawals";
import { sendWithdrawalConfirmationEmail } from "@/lib/email";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { refuseDemoAdmin } from "@/lib/roles";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

/** Sends a fresh confirmation link (the old one stops working). Limited to 3 a minute. */
export const POST = withRequestLogging(
  "/api/v1/withdrawals/[id]/resend",
  async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await auth();
    const demo = refuseDemoAdmin(session);
    if (demo) return demo;
    if (!session || session.user.role !== "worker")
      return apiError("UNAUTHORIZED", 401);

    const limit = await consume("withdraw_resend", session.user.id);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

    await connectDB();
    const { id } = await params;
    const res = await reissueConfirmation({ withdrawalId: id, workerId: session.user.id });
    if (!res.ok) return apiError("NOT_FOUND", 404, { error: "Not found, or already confirmed" });

    const url = `${process.env.NEXTAUTH_URL ?? ""}/worker/withdrawals/confirm?id=${id}&token=${res.confirmToken}`;
    try {
      await sendWithdrawalConfirmationEmail(res.withdrawal.workerEmail, url, {
        coins: res.withdrawal.coinRequested,
        paymentSystem: res.withdrawal.paymentSystem,
      });
    } catch {
      return apiError("EMAIL_SEND_FAILED", 502);
    }
    return NextResponse.json({ ok: true });
  },
);
