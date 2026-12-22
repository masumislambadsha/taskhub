import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom } from "@/lib/audit";
import { prizeSchema, readPrizeState, savePrizeSettings } from "@/lib/gamification/prizes";

const reason = z.string().trim().min(5).max(300);
const putBody = z.strictObject({ settings: prizeSchema, version: z.number().int().min(0), reason });
const deleteBody = z.strictObject({ version: z.number().int().min(0), reason });

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path.filter((p) => p !== "settings")[0] ?? "_")] ??= issue.message;
  return out;
}

/** The weekly prize settings in force, the defaults, and the version to send back when saving. */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  return NextResponse.json(await readPrizeState());
}

/** Saves the prize settings: admin write with a two-factor step-up, a reason, a version check, and an audit entry in the same transaction. */
async function handlePUT(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const parsed = putBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("SETTINGS_INVALID", 400, { fields: fieldErrors(parsed.error) });
  await connectDB();
  const result = await savePrizeSettings({ settings: parsed.data.settings, expectedVersion: parsed.data.version, reason: parsed.data.reason, audit: auditContextFrom(req, guard) });
  if (!result.ok) return apiError("SETTINGS_CONFLICT", 409);
  return NextResponse.json(result.state);
}

/** Back to the defaults (prizes off). Same checks as saving. */
async function handleDELETE(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const parsed = deleteBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("SETTINGS_INVALID", 400, { fields: fieldErrors(parsed.error) });
  await connectDB();
  const result = await savePrizeSettings({ settings: null, expectedVersion: parsed.data.version, reason: parsed.data.reason, audit: auditContextFrom(req, guard) });
  if (!result.ok) return apiError("SETTINGS_CONFLICT", 409);
  return NextResponse.json(result.state);
}

export const GET = withAuthGuard(handleGET);
export const PUT = withAuthGuard(handlePUT);
export const DELETE = withAuthGuard(handleDELETE);
