import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { addPasskey, hasAuthenticatorApp } from "@/lib/passkeys";
import Passkey from "@/models/Passkey";

const body = z.object({ name: z.string().trim().min(1).max(60), response: z.looseObject({ id: z.string() }) });

/** The signed-in admin's own passkeys (GET), and adding one (POST, after /passkeys/options). */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  await connectDB();
  const rows = await Passkey.find({ userId: guard.userId }).sort({ createdAt: 1 }).select("name createdAt lastUsedAt").lean();
  return NextResponse.json({ passkeys: rows });
}

async function handlePOST(req: NextRequest) {
  const session = await auth();
  const guard = await requireAdmin(session, "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400, { error: parsed.error.flatten() });
  await connectDB();
  if (!(await hasAuthenticatorApp(guard.userId))) return apiError("MFA_SETUP_REQUIRED", 403);
  const response = parsed.data.response as unknown as Parameters<typeof addPasskey>[2];
  const res = await addPasskey(req, { id: guard.userId, sid: (session?.user as { sid?: string } | undefined)?.sid }, response, parsed.data.name);
  if (!res.ok) return apiError(res.reason === "full" ? "PASSKEY_LIMIT" : "PASSKEY_FAILED", 400);
  await recordAudit(auditContextFrom(req, guard), { action: "mfa.passkey_add", targetType: "user", targetId: guard.userId, after: { passkey: parsed.data.name } });
  return NextResponse.json({ id: res.id }, { status: 201 });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
