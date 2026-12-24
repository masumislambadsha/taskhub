import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { formatWeek } from "@/lib/format";
import { payoutMethodName } from "@/lib/payout-methods";
import User from "@/models/User";

const MESSAGES = { en, bn } as const;

/** The language a user wants notifications in (their saved setting, else English). */
export async function localeOfUser(userId: string): Promise<Locale> {
  const user = await User.findById(userId).select("locale").lean();
  return isLocale(user?.locale) ? user.locale : DEFAULT_LOCALE;
}

/**
 * The text of a notification in a language. `key` is a message in `notifications.*`; when it is missing or
 * cannot be formatted, the English `fallback` the caller wrote is used, so a bad key never loses a notification.
 */
export function notificationText(locale: Locale, key: string | undefined, params: Record<string, string | number> | undefined, fallback: string): string {
  if (!key) return fallback;
  try {
    const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "notifications", timeZone: "Asia/Dhaka", onError: (e) => { throw e; } });
    // Typed keys are not needed here: an unknown key throws below and the fallback is used.
    return (t as unknown as (k: string, p?: Record<string, string | number>) => string)(key, params?.week ? { ...params, week: formatWeek(String(params.week), locale) } : params);
  } catch {
    return fallback;
  }
}

/** The language of the account with this email address (English when there is none or it has no saved setting). */
export async function localeOfEmail(email: string): Promise<Locale> {
  const user = await User.findOne({ email: email.toLowerCase() }).select("locale").lean();
  return isLocale(user?.locale) ? user.locale : DEFAULT_LOCALE;
}

/** A translator for the `emails.*` messages in one language. */
export function emailTranslator(locale: Locale) {
  return createTranslator({ locale, messages: MESSAGES[locale], namespace: "emails", timeZone: "Asia/Dhaka" }) as unknown as (key: string, params?: Record<string, string | number>) => string;
}

/** The name of a payout method ("bank" is "Bank transfer") in one language, for emails. */
export function payoutMethodIn(locale: Locale, method: string): string {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "payoutMethods", timeZone: "Asia/Dhaka" });
  return payoutMethodName(t as unknown as Parameters<typeof payoutMethodName>[0], method);
}
