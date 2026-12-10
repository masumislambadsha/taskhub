import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import Category from "@/models/Category";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { apiError } from "@/lib/api-errors";

async function handleDELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const guard = await requireAdmin(session, "write");
  if (!guard.ok) return guard.response;
  await connectDB();
  const { id } = await params;
  const audit = auditContextFrom(req, guard);
  const deleted = await inLedgerTransaction(async (session) => {
    const removed = await Category.findByIdAndDelete(id, { session });
    if (removed) {
      await recordAudit(
        audit,
        {
          action: "category.delete",
          targetType: "category",
          targetId: id,
          before: { name: removed.name, icon: removed.icon },
        },
        session,
      );
    }
    return removed;
  });
  if (!deleted) {
    return apiError("NOT_FOUND", 404);
  }
  return NextResponse.json({ success: true });
}

async function handlePATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const guard = await requireAdmin(session, "write");
  if (!guard.ok) return guard.response;
  await connectDB();
  const { id } = await params;
  const { name, icon } = await req.json();
  if (!name?.trim()) {
    return apiError("NAME_REQUIRED", 400);
  }
  const audit = auditContextFrom(req, guard);
  const updated = await inLedgerTransaction(async (session) => {
    const before = await Category.findById(id).session(session).lean();
    if (!before) return null;
    const next = await Category.findByIdAndUpdate(
      id,
      { name: name.trim(), icon: icon ?? "category" },
      { returnDocument: "after", session },
    );
    await recordAudit(
      audit,
      {
        action: "category.update",
        targetType: "category",
        targetId: id,
        before: { name: before.name, icon: before.icon },
        after: { name: next?.name, icon: next?.icon },
      },
      session,
    );
    return next;
  });
  if (!updated) {
    return apiError("NOT_FOUND", 404);
  }
  return NextResponse.json({ category: updated });
}

export const DELETE = withAuthGuard(handleDELETE);
export const PATCH = withAuthGuard(handlePATCH);
