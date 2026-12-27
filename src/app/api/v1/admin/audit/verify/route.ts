import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { verifyAuditLog } from "@/lib/audit-digest";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";

/** Compares every sealed day of the audit log with its fingerprint. Refused to the demo admin, like the log itself. */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  await connectDB();
  return NextResponse.json(await verifyAuditLog());
}

export const GET = withAuthGuard(handleGET);
