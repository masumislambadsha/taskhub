import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { claimDispute } from "@/lib/ledger/flows/disputes";
import { apiError } from "@/lib/api-errors";

/** Marks the dispute `under_review` by this admin, so two admins do not work the same one. */
async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  await connectDB();
  const ok = await claimDispute({ disputeId: (await params).id, adminId: guard.userId });
  if (!ok) return apiError("NOT_FOUND", 404, { error: "Not found or already claimed" });
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
