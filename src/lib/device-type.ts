export type DeviceType = "mobile" | "desktop";

/** Phones and tablets count as mobile; everything else (and a missing header) as desktop. */
export function deviceFromUserAgent(ua: string | null | undefined): DeviceType {
  return /Android|iPhone|iPad|iPod|Mobile|Windows Phone|Opera Mini/i.test(ua ?? "") ? "mobile" : "desktop";
}
