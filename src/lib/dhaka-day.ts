/** Dhaka is UTC+6 all year (no daylight saving). */
const DHAKA_OFFSET_MS = 6 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

/** The start of the current day in Dhaka (midnight there), as an instant. */
export function dhakaDayStart(now = new Date()): Date {
  const local = now.getTime() + DHAKA_OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS - DHAKA_OFFSET_MS);
}

/** When today's limit resets: the next midnight in Dhaka. */
export function dhakaNextMidnight(now = new Date()): Date {
  return new Date(dhakaDayStart(now).getTime() + DAY_MS);
}

/** The Dhaka calendar date of an instant, as YYYY-MM-DD. */
export function dhakaDateKey(d: Date): string {
  return new Date(d.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight in Dhaka at the start of a date (`YYYY-MM-DD`), as an instant. */
export function dayStart(date: string): Date {
  return new Date(`${date}T00:00:00+06:00`);
}

/** The last `count` days in Dhaka as YYYY-MM-DD, the oldest first and today last. */
export function lastDhakaDays(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => dhakaDateKey(new Date(now.getTime() - (count - 1 - i) * DAY_MS)));
}

/** Monday 00:00 in Dhaka of the week containing `now`, as an instant. */
export function dhakaWeekStart(now = new Date()): Date {
  const dayStart = dhakaDayStart(now);
  const dow = new Date(dayStart.getTime() + DHAKA_OFFSET_MS).getUTCDay(); // 0 = Sunday
  return new Date(dayStart.getTime() - ((dow + 6) % 7) * DAY_MS);
}

/** "2026-W49": the ISO year and week of the Dhaka date. Used to name a week. */
export function dhakaWeekKey(now = new Date()): string {
  const monday = new Date(dhakaWeekStart(now).getTime() + DHAKA_OFFSET_MS);
  const thursday = new Date(monday.getTime() + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week1Monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY_MS);
  const week = 1 + Math.round((monday.getTime() - week1Monday.getTime()) / (7 * DAY_MS));
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** The latest deadline a task can have, one year from today. Without a limit, a slip of the finger (the year 20277) is one too. */
export function lastDeadline(now = new Date()): string {
  return dhakaDateKey(new Date(now.getTime() + 365 * DAY_MS));
}

/**
 * The last moment of a deadline. "24 December" reads as "until the end of that day", so a plain date (`YYYY-MM-DD`)
 * ends at midnight in Dhaka. A full timestamp is taken as it is.
 */
export function deadlineEnd(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const start = dayStart(value).getTime();
  return Number.isNaN(start) ? value : new Date(start + DAY_MS - 1).toISOString();
}
