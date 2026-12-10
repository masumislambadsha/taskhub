import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { getTicket, setTicketStatus } from "@/lib/admin-support";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

type Ctx = { params: Promise<{ id: string }> };

/** One ticket with the help chat the user attached. The demo admin reads it with the email masked. */
export const GET = withRequestLogging("/api/v1/admin/support/tickets/[id]", async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  const ticket = await getTicket((await params).id, guard.viewer);
  if (!ticket) return apiError("NOT_FOUND", 404);
  return NextResponse.json({ ticket });
});

const body = z.object({ status: z.enum(["open", "closed"]) });

/** Marks a ticket resolved (closed) or open again. Admin only; audit-logged. */
export const PATCH = withRequestLogging("/api/v1/admin/support/tickets/[id]", async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400);
  await connectDB();
  const { id } = await params;
  const result = await setTicketStatus(id, parsed.data.status);
  if (!result) return apiError("NOT_FOUND", 404);
  await recordAudit(auditContextFrom(req, guard), {
    action: "support.ticket_status",
    targetType: "support_ticket",
    targetId: id,
    before: { status: result.before },
    after: { status: result.after },
  });
  return NextResponse.json({ ok: true, status: result.after });
});
