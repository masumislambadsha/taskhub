import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { chooseLocale, isLocale, LOCALE_COOKIE } from "./config";

export default getRequestConfig(async () => {
  const [c, h] = await Promise.all([cookies(), headers()]);
  const cookie = c.get(LOCALE_COOKIE)?.value;
  // A signed-in user's saved setting counts when this browser has no cookie yet (a new device).
  let user: string | null = null;
  if (!isLocale(cookie)) {
    try {
      const session = await auth();
      if (session?.user?.id) {
        await connectDB();
        user = (await User.findById(session.user.id).select("locale").lean())?.locale ?? null;
      }
    } catch {
      user = null;
    }
  }
  const locale = chooseLocale({ user, cookie, acceptLanguage: h.get("accept-language") });
  return {
    locale,
    timeZone: "Asia/Dhaka",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
