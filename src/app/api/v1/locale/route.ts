import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { isLocale, LOCALE_COOKIE, LOCALES } from "@/i18n/config";

const bodySchema = z.object({ locale: z.enum(LOCALES) });

/** Switch language: sets the cookie and, for a signed-in user, remembers it on their account. */
async function handlePOST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isLocale(parsed.data.locale)) {
    return NextResponse.json({ error: "INVALID_LOCALE" }, { status: 400 });
  }
  const session = await auth();
  if (session?.user?.id) {
    await connectDB();
    await User.updateOne({ _id: session.user.id }, { $set: { locale: parsed.data.locale } });
  }
  const res = NextResponse.json({ locale: parsed.data.locale });
  res.cookies.set(LOCALE_COOKIE, parsed.data.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return res;
}

export const POST = withAuthGuard(handlePOST);
