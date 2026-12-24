import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { saveStep } from "@/lib/worker-verification";
import { apiError } from "@/lib/api-errors";
import { refuseSharedDemo } from "@/lib/shared-demo";

/** Saves one step of the form (profile, payout or skills) on its own. */
async function handlePUT(req: NextRequest, { params }: { params: Promise<{ step: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  // The next visitor of a shared demo account would see what was typed, and an ID photo has no place there at all.
  const shared = refuseSharedDemo(session.user.email, "DEMO_NO_PERSONAL_DETAILS");
  if (shared) return shared;
  const { step } = await params;
  if (step !== "profile" && step !== "payout" && step !== "skills") return apiError("NOT_FOUND", 404);
  await connectDB();
  const res = await saveStep(session.user.id, step, await req.json().catch(() => null));
  if (res.ok) return NextResponse.json({ ok: true });
  if (res.reason === "not_editable") return apiError("APPLICATION_NOT_EDITABLE", 409);
  return apiError("VALIDATION_FAILED", 400, { error: "Please check the form.", issues: res.issues });
}

export const PUT = withAuthGuard(handlePUT);
