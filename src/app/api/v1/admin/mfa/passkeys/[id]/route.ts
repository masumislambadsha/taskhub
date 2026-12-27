import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import Passkey from "@/models/Passkey";

/** Removes one of the signed-in admin's own passkeys. */
async function handleDELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return apiError("NOT_FOUND", 404);
  await connectDB();
  const removed = await Passkey.findOneAndDelete({ _id: id, userId: guard.userId }).lean();
  if (!removed) return apiError("NOT_FOUND", 404);
  await recordAudit(auditContextFrom(req, guard), { action: "mfa.passkey_remove", targetType: "user", targetId: guard.userId, before: { passkey: removed.name } });
  return NextResponse.json({ ok: true });
}

export const DELETE = withAuthGuard(handleDELETE);
