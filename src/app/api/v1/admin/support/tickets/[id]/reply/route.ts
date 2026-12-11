import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { replyToTicket } from "@/lib/admin-support";
import { drainOutboxQuietly } from "@/lib/outbox";
import { withRequestLogging } from "@/lib/with-request-logging";
import { apiError } from "@/lib/api-errors";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({ message: z.string().trim().min(2).max(2000) });

/**
 * Answers a support ticket. The reply is stored on the ticket and sent to the user as an in-app notification and an email, and shown on their support page.
 * Admin only (the read-only demo admin is refused); audit-logged. The reply text is not copied into the audit entry.
 */
export const POST = withRequestLogging("/api/v1/admin/support/tickets/[id]/reply", async function POST(req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("SUPPORT_REPLY_INVALID", 400);
  await connectDB();
  const { id } = await params;
  const result = await replyToTicket(id, guard.userId, parsed.data.message);
  if (!result.ok) return result.reason === "closed" ? apiError("TICKET_CLOSED", 409) : apiError("NOT_FOUND", 404);
  await recordAudit(auditContextFrom(req, guard), {
    action: "support.ticket_reply",
    targetType: "support_ticket",
    targetId: id,
    after: { length: parsed.data.message.length },
  });
  // Send the notification and the email now; the worker retries them if this fails.
  await drainOutboxQuietly();
  return NextResponse.json({ ok: true });
});
