/**
 * How often a queued message is tried before it stops and waits for an admin. The wait doubles from 30 seconds up to
 * `maxWaitMs`. Safe to import in the browser: the pages that explain it show these numbers.
 */
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const FIRST_WAIT_MS = 30 * 1000;

export const RETRIES = {
  // A notice or an email is soon pointless: about an hour.
  notification: { attempts: 8, maxWaitMs: HOUR },
  email: { attempts: 8, maxWaitMs: HOUR },
  // The server of a buyer can be down for most of a day: about 20 hours.
  webhook: { attempts: 13, maxWaitMs: 6 * HOUR },
} as const;

/** The wait after the given number of failed attempts: 30 s, 1 min, 2 min, 4 min and so on. */
export function backoffMs(type: keyof typeof RETRIES, attempts: number): number {
  return Math.min(FIRST_WAIT_MS * 2 ** Math.max(0, attempts - 1), RETRIES[type].maxWaitMs);
}

/** From the first attempt to the last one, when every attempt fails. */
export function retryWindowMs(type: keyof typeof RETRIES): number {
  let total = 0;
  for (let n = 1; n < RETRIES[type].attempts; n++) total += backoffMs(type, n);
  return total;
}
