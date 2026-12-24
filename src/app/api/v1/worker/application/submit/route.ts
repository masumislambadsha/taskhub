import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { submitApplication } from "@/lib/worker-verification";
import { apiError } from "@/lib/api-errors";
import { refuseSharedDemo } from "@/lib/shared-demo";

/** Sends the finished application for review (status becomes pending). A rejected worker may apply again, up to 3 times. */
async function handlePOST() {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  // The next visitor of a shared demo account would see what was typed, and an ID photo has no place there at all.
  const shared = refuseSharedDemo(session.user.email, "DEMO_NO_PERSONAL_DETAILS");
  if (shared) return shared;
  await connectDB();
  const res = await submitApplication(session.user.id);
  if (res.ok) return NextResponse.json({ ok: true });
  if (res.reason === "incomplete") return apiError("APPLICATION_INCOMPLETE", 400, { error: `Still missing: ${res.missing?.join(", ")}.`, missing: res.missing });
  if (res.reason === "too_many_attempts") return apiError("TOO_MANY_ATTEMPTS", 403);
  return apiError("APPLICATION_NOT_SUBMITTABLE", 409);
}

export const POST = withAuthGuard(handlePOST);
