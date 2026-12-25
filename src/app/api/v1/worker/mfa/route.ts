import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auditContextFrom, recordAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { withAuthGuard } from "@/lib/auth-unavailable";
import { connectDB } from "@/lib/db";
import { beginEnrollment, confirmEnrollment, resetMfa } from "@/lib/mfa";
import { mfaConfigError, readCode } from "@/lib/mfa-route";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { refuseSharedDemo } from "@/lib/shared-demo";
import { withdrawalCodeOn, workerCodeProblem } from "@/lib/worker-mfa";

/** A worker's own two-step code for withdrawals: look (GET), start (POST), confirm (PUT), switch off (DELETE). */
async function worker() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return { ok: false as const, response: apiError("UNAUTHORIZED", 401) };
  return { ok: true as const, userId: session.user.id, email: session.user.email ?? session.user.id };
}

async function handleGET() {
  const who = await worker();
  if (!who.ok) return who.response;
  await connectDB();
  return NextResponse.json({ on: await withdrawalCodeOn(who.userId) });
}

async function handlePOST() {
  const who = await worker();
  if (!who.ok) return who.response;
  // Anyone can sign in to the demo worker, so one visitor would lock out the next.
  const shared = refuseSharedDemo(who.email);
  if (shared) return shared;
  await connectDB();
  try {
    const res = await beginEnrollment(who.userId, who.email);
    if (!res.ok) return apiError("MFA_ALREADY_SET_UP", 409);
    return NextResponse.json({ manualKey: res.manualKey, otpauthUri: res.otpauthUri, qrDataUrl: res.qrDataUrl });
  } catch (err) {
    const configured = mfaConfigError(err);
    if (configured) return configured;
    throw err;
  }
}

async function handlePUT(req: NextRequest) {
  const who = await worker();
  if (!who.ok) return who.response;
  const code = await readCode(req);
  if (!code) return apiError("VALIDATION_FAILED", 400, { error: "A code is required" });
  const limit = await consume("mfa", who.userId);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  let res;
  try {
    res = await confirmEnrollment(who.userId, undefined, code);
  } catch (err) {
    const configured = mfaConfigError(err);
    if (configured) return configured;
    throw err;
  }
  if (!res.ok) {
    const map = { invalid: ["MFA_CODE_WRONG", 400], no_setup: ["MFA_SETUP_NOT_STARTED", 409], already_enrolled: ["MFA_ALREADY_SET_UP", 409] } as const;
    const [name, status] = map[res.reason];
    return apiError(name, status);
  }
  await recordAudit(auditContextFrom(req, { userId: who.userId, role: "worker" }), { action: "mfa.enroll", targetType: "user", targetId: who.userId });
  return NextResponse.json({ recoveryCodes: res.recoveryCodes });
}

async function handleDELETE(req: NextRequest) {
  const who = await worker();
  if (!who.ok) return who.response;
  const code = await readCode(req);
  await connectDB();
  const problem = await workerCodeProblem(who.userId, code);
  if (problem) return problem;
  await resetMfa(who.userId);
  await recordAudit(auditContextFrom(req, { userId: who.userId, role: "worker" }), { action: "mfa.disable", targetType: "user", targetId: who.userId });
  return NextResponse.json({ ok: true });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
export const PUT = withAuthGuard(handlePUT);
export const DELETE = withAuthGuard(handleDELETE);
