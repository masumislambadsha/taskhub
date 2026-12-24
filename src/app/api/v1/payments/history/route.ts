import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdminRole } from "@/lib/roles";
import { mfaProblem, mfaResponse } from "@/lib/admin-guard";
import { maskEmailFields } from "@/lib/privacy";
import { connectDB } from "@/lib/db";
import Payment from "@/models/Payment";
import { apiError } from "@/lib/api-errors";

async function handleGET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  if (isAdminRole(session.user.role)) {
    const problem = await mfaProblem(session);
    if (problem) return mfaResponse(problem);
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = 10;

  const query =
    isAdminRole(session.user.role) ? {} : { userId: session.user.id };
  const [payments, total] = await Promise.all([
    // `meta` is the gateway's own answer, for our records: bKash's used to be
    // stored with the payer's phone number. `bkashPaymentId` is all it takes to
    // call bKash's callback, which would use up a payment still being made.
    Payment.find(query)
      .select("-meta -bkashPaymentId")
      .sort("-createdAt")
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payment.countDocuments(query),
  ]);

  return NextResponse.json({
    payments: maskEmailFields(payments, ["userEmail"], session.user),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export const GET = withAuthGuard(handleGET);
