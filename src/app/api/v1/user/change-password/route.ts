import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { refuseDemoAdmin } from "@/lib/roles";
import { refuseSharedDemo } from "@/lib/shared-demo";
import bcrypt from "bcryptjs";
import { apiError } from "@/lib/api-errors";

async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);
  // The demo accounts are shared: whoever changed a password would lock every other visitor out.
  const refused = refuseDemoAdmin(session) ?? refuseSharedDemo(session.user.email);
  if (refused) return refused;

  const { currentPassword, newPassword } = await req.json();

  if (!currentPassword || !newPassword || newPassword.length < 6)
    return apiError("VALIDATION_FAILED", 400);

  await connectDB();
  const user = await User.findById(session.user.id);
  if (!user)
    return apiError("NOT_FOUND", 404, { error: "User not found" });

  const shared = refuseSharedDemo(user.email);
  if (shared) return shared;

  if (!user.passwordHash)
    return apiError("NO_PASSWORD_SET", 400);

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid)
    return apiError("CURRENT_PASSWORD_INCORRECT", 400);

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
