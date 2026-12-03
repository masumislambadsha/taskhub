/**
 * "Auto-approves in 2d 5h" style text for the time left until `target`.
 * Shows the two largest units, and "any moment now" once the time has passed.
 */
export function autoApproveCountdown(target: string | Date | undefined, now: number = Date.now()): string {
  if (!target) return "";
  const ms = new Date(target).getTime() - now;
  if (!Number.isFinite(ms)) return "";
  if (ms <= 60_000) return "Auto-approves any moment now";

  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;

  const text =
    days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  return `Auto-approves in ${text}`;
}

export type CountdownParts =
  | { kind: "soon" }
  | { kind: "days"; days: number; hours: number }
  | { kind: "hours"; hours: number; mins: number }
  | { kind: "mins"; mins: number };

/** The same calculation as `autoApproveCountdown`, as numbers, so a page can word it in any language. */
export function autoApproveCountdownParts(target: string | Date | undefined, now: number = Date.now()): CountdownParts | null {
  if (!target) return null;
  const ms = new Date(target).getTime() - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 60_000) return { kind: "soon" };
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return { kind: "days", days, hours };
  if (hours > 0) return { kind: "hours", hours, mins };
  return { kind: "mins", mins };
}

/** The countdown in the reader's language: `t` is the `countdown` namespace, `n` formats a number (Bangla digits for `bn`). */
export function countdownMessage(
  t: (key: string, values?: Record<string, string>) => string,
  parts: CountdownParts | null,
  n: (v: number) => string,
): string {
  if (!parts) return "";
  switch (parts.kind) {
    case "soon":
      return t("soon");
    case "days":
      return t("days", { days: n(parts.days), hours: n(parts.hours) });
    case "hours":
      return t("hours", { hours: n(parts.hours), mins: n(parts.mins) });
    default:
      return t("mins", { mins: n(parts.mins) });
  }
}
