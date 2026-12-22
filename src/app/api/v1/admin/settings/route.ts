import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom } from "@/lib/audit";
import { economySchema, readEconomyState, saveEconomySettings } from "@/lib/app-settings";

const reason = z.string().trim().min(5).max(300);
const putBody = z.strictObject({ settings: economySchema, version: z.number().int().min(0), reason });
const deleteBody = z.strictObject({ version: z.number().int().min(0), reason });

/** Zod issues as `{ field: message }` (the first problem of each setting), for the form. */
function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path.filter((p) => p !== "settings")[0] ?? "_")] ??= issue.message;
  return out;
}

/** The settings in force, the defaults, and the version to send back when saving. */
async function handleGET() {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  const state = await readEconomyState();
  return NextResponse.json(state);
}

/**
 * Saves the economy settings. Admin write with a two-factor step-up; `version` must be the one the admin was
 * looking at (409 otherwise); a reason is required; the change and its audit entry commit together.
 */
async function handlePUT(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const parsed = putBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("SETTINGS_INVALID", 400, { fields: fieldErrors(parsed.error) });
  await connectDB();
  const result = await saveEconomySettings({
    settings: parsed.data.settings,
    expectedVersion: parsed.data.version,
    reason: parsed.data.reason,
    audit: auditContextFrom(req, guard),
  });
  if (!result.ok) return apiError("SETTINGS_CONFLICT", 409);
  return NextResponse.json(result.state);
}

/** Goes back to the defaults (the saved settings are deleted). Same checks as saving. */
async function handleDELETE(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "write", { stepUp: true });
  if (!guard.ok) return guard.response;
  const parsed = deleteBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("SETTINGS_INVALID", 400, { fields: fieldErrors(parsed.error) });
  await connectDB();
  const result = await saveEconomySettings({ settings: null, expectedVersion: parsed.data.version, reason: parsed.data.reason, audit: auditContextFrom(req, guard) });
  if (!result.ok) return apiError("SETTINGS_CONFLICT", 409);
  return NextResponse.json(result.state);
}

export const GET = withAuthGuard(handleGET);
export const PUT = withAuthGuard(handlePUT);
export const DELETE = withAuthGuard(handleDELETE);
