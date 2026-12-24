import { latinDigits } from "./digits";

/** How a worker can be paid. An admin sends the money by hand and enters the transaction ID. */
export const PAYOUT_METHODS = ["bkash", "nagad", "bank"] as const;

/** Payment gateways that the withdrawal form offered by mistake. Old records have them, and older app builds may still send them. */
export const OLD_PAYOUT_METHODS = ["stripe", "sslcommerz"] as const;

const MOBILE = /^(?:88)?(01[3-9]\d{8})$/;

/** The 11-digit Bangladeshi mobile number in `raw` ("+880 1712-345678" and "০১৭১২৩৪৫৬৭৮" are 01712345678), or null. */
export function mobileNumber(raw: string): string | null {
  return MOBILE.exec(latinDigits(raw).replace(/\D/g, ""))?.[1] ?? null;
}

/** bKash and Nagad accounts are mobile numbers. */
export const isMobileWallet = (method: string) => method === "bkash" || method === "nagad";

/** The name to show. `t` reads the `payoutMethods` messages; an unknown value of an old record is shown as it is. */
export function payoutMethodName(t: { (key: string): string; has(key: string): boolean }, method: string): string {
  return t.has(method) ? t(method) : method;
}
