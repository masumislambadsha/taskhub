import type { Locale } from "@/i18n/config";

const INTL: Record<Locale, string> = { en: "en-BD", bn: "bn-BD" };
const TZ = "Asia/Dhaka";

/** The `Intl` tag of a language, for the parts of the interface that format dates by themselves (the calendars). */
export const intlTag = (locale: Locale) => INTL[locale];

/** Numbers, dates and money with `Intl`: Bangla digits for `bn`, and all times in Dhaka. */
export function formatNumber(n: number, locale: Locale, opts?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(INTL[locale], opts).format(n);
}
export function formatCoins(n: number, locale: Locale) {
  return formatNumber(n, locale, { maximumFractionDigits: 0 });
}
/** An amount in US dollars, always with cents: "$0.50". */
export function formatUsd(n: number, locale: Locale) {
  return `$${formatNumber(n, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export function formatBdt(n: number, locale: Locale) {
  return formatNumber(n, locale, { style: "currency", currency: "BDT", maximumFractionDigits: 2 });
}
export function formatDate(d: Date | string | number, locale: Locale, opts?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(INTL[locale], { timeZone: TZ, dateStyle: "medium", ...opts }).format(new Date(d));
}
export function formatDateTime(d: Date | string | number, locale: Locale) {
  return new Intl.DateTimeFormat(INTL[locale], { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(d));
}
export function formatTime(d: Date | string | number, locale: Locale) {
  return new Intl.DateTimeFormat(INTL[locale], { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));
}
/** A leaderboard week such as `2026-W52` as the days it covers, Monday to Sunday: "Dec 21 – 27, 2026". */
export function formatWeek(weekKey: string, locale: Locale) {
  const [, year, week] = /^(\d{4})-W(\d{2})$/.exec(weekKey) ?? [];
  if (!year) return weekKey;
  const day = 86_400_000;
  const jan4 = Date.UTC(Number(year), 0, 4); // always in week 1
  const monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * day + (Number(week) - 1) * 7 * day;
  return new Intl.DateTimeFormat(INTL[locale], { dateStyle: "medium", timeZone: "UTC" }).formatRange(monday, monday + 6 * day);
}
