import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { checkBooks } from "@/lib/ledger/nightly-reconcile";
import { reconcile } from "@/lib/ledger/reconcile";
import { withRequestLogging } from "@/lib/with-request-logging";

/**
 * Admin and demo admin (read-only). Recomputes every ledger balance from the journal and returns the
 * mismatches (account IDs and amounts only). `ok: true` means zero mismatches
 * and all balances sum to 0.
 */
export const GET = withRequestLogging(
  "/api/v1/admin/ledger/reconcile",
  async function GET() {
    const session = await auth();
    const guard = await requireAdmin(session, "read");
    if (!guard.ok) return guard.response;
    await connectDB();
    return NextResponse.json(await reconcile());
  },
);

/**
 * Admin only. The same check, stored like the daily one, so that the warning on the admin dashboard goes away as soon
 * as the books are right again. It changes no balance.
 */
export const POST = withRequestLogging(
  "/api/v1/admin/ledger/reconcile",
  async function POST() {
    const guard = await requireAdmin(await auth(), "write");
    if (!guard.ok) return guard.response;
    await connectDB();
    return NextResponse.json(await checkBooks());
  },
);
