import { defaultEconomy } from "./app-settings";
import type { TrustLevel } from "./trust";

/**
 * The most a worker of this level may have earned or have waiting for review in
 * one Dhaka day, in coins. `caps` are the levels 0 to 3 in force (the admin's saved settings, see
 * `getEconomySettings`); without them the defaults apply: `DAILY_EARNING_CAP`, or the `EARNING_CAPS=100,300,800,2000` env.
 */
export function dailyCapFor(level: TrustLevel | number, caps: readonly number[] = defaultEconomy().dailyEarningCaps): number {
  return caps[Math.min(3, Math.max(0, level))];
}

export const DAILY_CAP_MESSAGE = "Daily limit reached. It resets at midnight, Dhaka time.";
