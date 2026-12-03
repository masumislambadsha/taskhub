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

/** Older routes still send these exact sentences; they are shown through the matching code so they can be translated. */
const LEGACY_SENTENCES: Record<string, ErrorCode> = {
  "unauthorized": "UNAUTHORIZED",
  "forbidden": "FORBIDDEN",
  "not found": "NOT_FOUND",
  "not found or not deletable": "NOT_FOUND",
  "invalid request": "VALIDATION_FAILED",
  "invalid json body": "VALIDATION_FAILED",
  "internal server error": "UNKNOWN",
};

/** What an HTTP status means when the body has no usable error. */
const STATUS_CODES: Record<number, ErrorCode> = { 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 429: "RATE_LIMITED" };

/**
 * The text to show for an error from the API: the translation of its code (or of a well-known older sentence),
 * else the route's own text as it is, else a message for the HTTP status, else the generic message.
 */
export function describeApiError(t: (key: string) => string, raw: unknown, status?: number): string {
  if (isErrorCode(raw)) return t(raw);
  if (typeof raw === "string" && raw.trim()) {
    const legacy = LEGACY_SENTENCES[raw.trim().toLowerCase().replace(/\.$/, "")];
    return legacy ? t(legacy) : raw;
  }
  const byStatus = status ? STATUS_CODES[status] : undefined;
  return t(byStatus ?? "UNKNOWN");
}
