import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { beginEnrollment } from "@/lib/mfa";
import { mfaConfigError, requireMfaSubject } from "@/lib/mfa-route";

/** Starts enrollment: returns a QR code and the manual key. Nothing counts until a code is confirmed at /enable. */
async function handlePOST() {
  const session = await auth();
  const subject = requireMfaSubject(session);
  if (!subject.ok) return subject.response;
  await connectDB();
  let res;
  try {
    res = await beginEnrollment(subject.userId, subject.email);
  } catch (err) {
    const configured = mfaConfigError(err);
    if (configured) return configured;
    throw err;
  }
  if (!res.ok) {
    return apiError("MFA_ALREADY_SET_UP", 409);
  }
  return NextResponse.json({
    manualKey: res.manualKey,
    otpauthUri: res.otpauthUri,
    qrDataUrl: res.qrDataUrl,
  });
}

export const POST = withAuthGuard(handlePOST);
