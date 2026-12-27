import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { trialBalance } from "@/lib/ledger/books";
import { lastReconcile } from "@/lib/ledger/nightly-reconcile";
import { withRequestLogging } from "@/lib/with-request-logging";

/** The trial balance right now and the result of the last stored check of the books. Admin and demo admin. */
export const GET = withRequestLogging("/api/v1/admin/ledger/overview", async function GET() {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  const [balance, last] = await Promise.all([trialBalance(), lastReconcile()]);
  return NextResponse.json({
    balance,
    lastCheck: last && { checkedAt: last.checkedAt.toISOString(), ok: last.ok, mismatches: last.mismatches, sample: last.sample },
  });
});
