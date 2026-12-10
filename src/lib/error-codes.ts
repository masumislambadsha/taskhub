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
  "INVALID_JSON",
  "INVALID_TOKEN",
  "EMAIL_TAKEN",
  "ACCOUNT_SUSPENDED",
  "INVALID_CREDENTIALS",
  "EMAIL_REQUIRED",
  "RESET_TOKEN_INVALID",
  "CURRENT_PASSWORD_INCORRECT",
  "NO_PASSWORD_SET",
  "NAME_REQUIRED",
  "TRUST_WORKERS_ONLY",
  "ESCROW_OUT_OF_BALANCE",
  "TASK_NOT_DELETABLE",
  "SEARCH_TOO_SHORT",
  "AI_UNAVAILABLE",
  "AI_FAILED",
  "DAILY_CAP",
  "TOO_FAST",
  "TASK_NOT_AVAILABLE",
  "SUBMISSION_PENDING",
  "TASK_FULL",
  "INVALID_ACTION",
  "WORKER_MISSING",
  "BUYER_MISSING",
  "APPEAL_WINDOW_CLOSED",
  "ALREADY_APPEALED",
  "APPEAL_TOO_SHORT",
  "TOO_MANY_APPEALS",
  "INVALID_EVIDENCE",
  "REPLY_WINDOW_CLOSED",
  "ALREADY_REPLIED",
  "REPLY_TOO_SHORT",
  "BELOW_MINIMUM",
  "WEEKLY_LIMIT_REACHED",
  "EMAIL_SEND_FAILED",
  "TRANSACTION_ID_REQUIRED",
  "CANNOT_CANCEL",
  "WORKER_INSUFFICIENT_COINS",
  "REASON_REQUIRED",
  "ALREADY_DECIDED",
  "APPLICATION_INCOMPLETE",
  "TOO_MANY_ATTEMPTS",
  "APPLICATION_NOT_SUBMITTABLE",
  "APPLICATION_NOT_EDITABLE",
  "FILE_REQUIRED",
  "IMAGE_TOO_LARGE",
  "IMAGE_TYPE_NOT_ALLOWED",
  "UPLOAD_FAILED",
  "DEMO_READ_ONLY",
  "INVALID_PACKAGE",
  "INVALID_GATEWAY",
  "PAYMENT_NOT_VERIFIED",
  "MESSAGE_REQUIRED",
  "REJECTION_FINAL",
  "WORKER_NOT_APPROVED",
  "SERVICE_UNAVAILABLE",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * The English sentence an API client still gets in `error` for each code (the body also carries `code`).
 * A few codes (`INSUFFICIENT_COINS` ...) were always sent as the `error` value itself and still are.
 */
export const ERROR_SENTENCES: Record<ErrorCode, string> = {
  BATCH_INVALID: "BATCH_INVALID",
  INSUFFICIENT_COINS: "INSUFFICIENT_COINS",
  DAILY_LIMIT_REACHED: "DAILY_LIMIT_REACHED",
  DEVICE_NOT_ALLOWED: "DEVICE_NOT_ALLOWED",
  UNAUTHORIZED: "Unauthorized",
  FORBIDDEN: "Forbidden",
  NOT_FOUND: "Not found",
  RATE_LIMITED: "Too many requests",
  VALIDATION_FAILED: "Invalid request",
  UNKNOWN: "Internal server error",
  LEVEL_TOO_LOW: "Your level is too low for this task.",
  INVALID_JSON: "Invalid JSON body",
  INVALID_TOKEN: "Invalid token",
  EMAIL_TAKEN: "Email already registered",
  ACCOUNT_SUSPENDED: "Account suspended",
  INVALID_CREDENTIALS: "Invalid email or password",
  EMAIL_REQUIRED: "Email is required",
  RESET_TOKEN_INVALID: "Token is invalid or has expired",
  CURRENT_PASSWORD_INCORRECT: "Current password is incorrect",
  NO_PASSWORD_SET: "No password set on this account",
  NAME_REQUIRED: "Name is required",
  TRUST_WORKERS_ONLY: "Only workers have a trust level",
  ESCROW_OUT_OF_BALANCE: "Task escrow is out of balance; contact support",
  TASK_NOT_DELETABLE: "Not found or not deletable",
  SEARCH_TOO_SHORT: "Type at least 2 characters",
  AI_UNAVAILABLE: "The AI writer is not available right now. You can fill in the form yourself.",
  AI_FAILED: "The AI could not write a draft this time. Please try again or fill in the form yourself.",
  DAILY_CAP: "Daily limit reached. It resets at midnight, Dhaka time.",
  TOO_FAST: "Spend a little more time on this task first.",
  TASK_NOT_AVAILABLE: "Task not available",
  SUBMISSION_PENDING: "Submission already pending review",
  TASK_FULL: "Task is full",
  INVALID_ACTION: "Invalid action",
  WORKER_MISSING: "The worker's account no longer exists",
  BUYER_MISSING: "The buyer's account no longer exists",
  APPEAL_WINDOW_CLOSED: "The time to appeal this rejection has ended",
  ALREADY_APPEALED: "This rejection has already been appealed",
  APPEAL_TOO_SHORT: "Explain why the rejection is unfair (at least 30 characters)",
  TOO_MANY_APPEALS: "You can have at most 3 appeals open at once",
  INVALID_EVIDENCE: "Evidence must be up to 5 image links",
  REPLY_WINDOW_CLOSED: "The 48 hours to reply have ended",
  ALREADY_REPLIED: "You have already replied",
  REPLY_TOO_SHORT: "Write at least 30 characters",
  BELOW_MINIMUM: "Minimum 200 coins required",
  WEEKLY_LIMIT_REACHED: "This is over the weekly withdrawal limit",
  EMAIL_SEND_FAILED: "Could not send the email. Try again.",
  TRANSACTION_ID_REQUIRED: "Enter the bKash, Nagad or bank transaction ID",
  CANNOT_CANCEL: "This request can no longer be cancelled",
  WORKER_INSUFFICIENT_COINS: "Worker has insufficient coins",
  REASON_REQUIRED: "A reason of at least 5 characters is required",
  ALREADY_DECIDED: "Already decided.",
  APPLICATION_INCOMPLETE: "Your application is missing some details.",
  TOO_MANY_ATTEMPTS: "You have used all 3 attempts. Contact support.",
  APPLICATION_NOT_SUBMITTABLE: "Your application cannot be submitted right now.",
  APPLICATION_NOT_EDITABLE: "Your application cannot be edited right now.",
  FILE_REQUIRED: "Attach a file",
  IMAGE_TOO_LARGE: "Image must be under 5MB",
  IMAGE_TYPE_NOT_ALLOWED: "Only JPEG, PNG, GIF or WebP images are allowed",
  UPLOAD_FAILED: "Upload failed",
  DEMO_READ_ONLY: "Demo admin is read-only",
  INVALID_PACKAGE: "Invalid package",
  INVALID_GATEWAY: "Invalid gateway",
  PAYMENT_NOT_VERIFIED: "Could not verify payment with Stripe",
  MESSAGE_REQUIRED: "Write a short message for support",
  REJECTION_FINAL: "This rejection is already final",
  WORKER_NOT_APPROVED: "Finish your verification to start earning.",
  SERVICE_UNAVAILABLE: "The service is temporarily unavailable. Please try again in a moment.",
};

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
const STATUS_CODES: Record<number, ErrorCode> = { 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 429: "RATE_LIMITED", 503: "SERVICE_UNAVAILABLE" };

/**
 * The text to show for an error from the API: the translation of the body's `code` (or of an `error` that is a code,
 * or a well-known older sentence), else the route's own text as it is, else a message for the HTTP status, else the
 * generic message. `params` fills placeholders such as `{seconds}`.
 */
export function describeApiError(
  t: (key: string, values?: Record<string, string | number>) => string,
  raw: unknown,
  status?: number,
  code?: unknown,
  params?: Record<string, string | number>,
): string {
  if (isErrorCode(code)) return t(code, params);
  if (isErrorCode(raw)) return t(raw, params);
  if (typeof raw === "string" && raw.trim()) {
    const legacy = LEGACY_SENTENCES[raw.trim().toLowerCase().replace(/\.$/, "")];
    return legacy ? t(legacy) : raw;
  }
  const byStatus = status ? STATUS_CODES[status] : undefined;
  return t(byStatus ?? "UNKNOWN");
}
