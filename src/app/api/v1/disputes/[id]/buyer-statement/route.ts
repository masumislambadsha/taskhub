import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { addBuyerStatement } from "@/lib/ledger/flows/disputes";
import { refuseDemoAdmin } from "@/lib/roles";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

/** The buyer's one reply to an appeal, within 48 hours. */
export const POST = withRequestLogging(
  "/api/v1/disputes/[id]/buyer-statement",
  async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await auth();
    const demo = refuseDemoAdmin(session);
    if (demo) return demo;
    if (!session || session.user.role !== "buyer")
      return apiError("UNAUTHORIZED", 401);

    const { statement } = (await req.json().catch(() => ({}))) as { statement?: unknown };
    if (typeof statement !== "string")
      return apiError("VALIDATION_FAILED", 400, { error: "statement is required" });

    await connectDB();
    const res = await addBuyerStatement({
      disputeId: (await params).id,
      buyerId: session.user.id,
      statement,
    });
    if (!res.ok) {
      const map = {
        not_found: ["NOT_FOUND", 404],
        too_late: ["REPLY_WINDOW_CLOSED", 409],
        already_answered: ["ALREADY_REPLIED", 409],
        statement_too_short: ["REPLY_TOO_SHORT", 400],
      } as const;
      const [code, status] = map[res.reason];
      return apiError(code, status);
    }
    return NextResponse.json(res.dispute);
  },
);
