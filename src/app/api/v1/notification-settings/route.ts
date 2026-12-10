import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { refuseDemoAdmin } from "@/lib/roles";
import User from "@/models/User";
import { prefsSchema, resolvePrefs } from "@/lib/web-push";
import { apiError } from "@/lib/api-errors";

/** Which kinds of push notification this user wants, with the defaults filled in. */
async function handleGET() {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const user = await User.findById(session.user.id).select("notificationPrefs").lean();
  return NextResponse.json({ prefs: resolvePrefs(user?.notificationPrefs) });
}

async function handlePATCH(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const refused = refuseDemoAdmin(session);
  if (refused) return refused;
  const parsed = prefsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_SETTINGS" }, { status: 400 });
  await connectDB();
  const set = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [`notificationPrefs.${k}`, v]));
  const user = await User.findByIdAndUpdate(session.user.id, { $set: set }, { returnDocument: "after" }).select("notificationPrefs").lean();
  return NextResponse.json({ prefs: resolvePrefs(user?.notificationPrefs) });
}

export const GET = withAuthGuard(handleGET);
export const PATCH = withAuthGuard(handlePATCH);
