import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { refuseDemoAdmin } from "@/lib/roles";
import User from "@/models/User";
import { prefsSchema, resolvePrefs } from "@/lib/web-push";

/** Which kinds of push notification this user wants, with the defaults filled in. */
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const user = await User.findById(session.user.id).select("notificationPrefs").lean();
  return NextResponse.json({ prefs: resolvePrefs(user?.notificationPrefs) });
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const refused = refuseDemoAdmin(session);
  if (refused) return refused;
  const parsed = prefsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_SETTINGS" }, { status: 400 });
  await connectDB();
  const set = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [`notificationPrefs.${k}`, v]));
  const user = await User.findByIdAndUpdate(session.user.id, { $set: set }, { returnDocument: "after" }).select("notificationPrefs").lean();
  return NextResponse.json({ prefs: resolvePrefs(user?.notificationPrefs) });
}
