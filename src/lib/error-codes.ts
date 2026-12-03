/**
 * API errors are codes, never sentences. The client looks the code up in
 * `errors.*` in messages/{en,bn}.json. An error that is not one of these codes
 * (older routes that still send a sentence, or text from a validator) is shown as it is.
 */
export const ERROR_CODES = [
  "INSUFFICIENT_COINS",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "RATE_LIMITED",
  "VALIDATION_FAILED",
  "DAILY_LIMIT_REACHED",
  "DEVICE_NOT_ALLOWED",
  "LEVEL_TOO_LOW",
  "BATCH_INVALID",
  "UNKNOWN",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(v: unknown): v is ErrorCode {
  return typeof v === "string" && (ERROR_CODES as readonly string[]).includes(v);
}

/** The text to show for an error from the API: the translation of its code, else the text itself, else the generic message. */
export function describeApiError(t: (key: string) => string, raw: unknown): string {
  if (isErrorCode(raw)) return t(raw);
  if (typeof raw === "string" && raw.trim()) return raw;
  return t("UNKNOWN");
}
