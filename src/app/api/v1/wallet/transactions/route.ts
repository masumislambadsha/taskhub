import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { getWalletHistory, InvalidCursorError } from "@/lib/ledger/history";
import { apiError } from "@/lib/api-errors";

/**
 * The signed-in user's own coin history, newest first. Query: `limit`
 * (default 20, max 50) and `cursor` (the `nextCursor` of the previous page).
 * Returns `{ items: [{ id, type, amount, createdAt, taskId?, paymentId?,
 * withdrawalId?, submissionId? }], nextCursor }`.
 */
async function handleGET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  const { searchParams } = new URL(req.url);
  const limitParam = searchParams.get("limit");
  const limit = limitParam === null ? undefined : Number(limitParam);
  if (limit !== undefined && !Number.isFinite(limit))
    return apiError("VALIDATION_FAILED", 400, { error: "Invalid limit" });

  await connectDB();
  try {
    const page = await getWalletHistory(session.user.id, {
      limit,
      cursor: searchParams.get("cursor"),
    });
    return NextResponse.json(page);
  } catch (err) {
    if (err instanceof InvalidCursorError)
      return apiError("VALIDATION_FAILED", 400, { error: "Invalid cursor" });
    throw err;
  }
}

export const GET = withAuthGuard(handleGET);
