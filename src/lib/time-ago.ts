import type { Locale } from "@/i18n/config";
import { formatNumber, intlTag } from "@/lib/format";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The largest first. A month is 30 days and a year 365: close enough to say how long ago something was. */
const UNITS = [["year", 365 * DAY], ["month", 30 * DAY], ["day", DAY], ["hour", 60 * MINUTE], ["minute", MINUTE]] as const;

/** The largest unit that fits, rounded down: 47 hours are 1 day. */
function inUnits(ms: number) {
  const [unit, size] = UNITS.find(([, length]) => ms >= length) ?? UNITS[UNITS.length - 1];
  return { unit, n: Math.floor(ms / size) };
}

/** How long ago: "3 days ago", "৩ দিন আগে", and "now" in the first minute. */
export function timeAgo(when: Date | string, locale: Locale, now = Date.now()): string {
  const ms = now - new Date(when).getTime();
  if (ms < MINUTE) return new Intl.RelativeTimeFormat(intlTag(locale), { numeric: "auto" }).format(0, "second");
  const { unit, n } = inUnits(ms);
  return new Intl.RelativeTimeFormat(intlTag(locale)).format(-n, unit);
}

/** How long there is left: "3 days", "৩ দিন". Null when the time is over. */
export function timeLeft(until: Date | string, locale: Locale, now = Date.now()): string | null {
  const ms = new Date(until).getTime() - now;
  if (!(ms > 0)) return null;
  const { unit, n } = inUnits(Math.max(ms, MINUTE));
  return formatNumber(n, locale, { style: "unit", unit, unitDisplay: "long" });
}
