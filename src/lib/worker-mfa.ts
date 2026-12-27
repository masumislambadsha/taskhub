import { apiError } from "@/lib/api-errors";
import { verifyMfa } from "@/lib/mfa";
import { mfaConfigError } from "@/lib/mfa-route";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import MfaCredential from "@/models/MfaCredential";

/**
 * Two-step codes a worker may switch on for withdrawals (roadmap 1.6). The same authenticator
 * records as the admins', but nothing is remembered for the login: each withdrawal asks again.
 */
export const MFA_CODE_HEADER = "x-mfa-code";

export async function withdrawalCodeOn(userId: string): Promise<boolean> {
  return Boolean(await MfaCredential.exists({ userId, enabledAt: { $exists: true } }));
}

/** Null when the code is right; otherwise the answer to send. Five wrong codes lock it for 15 minutes. */
export async function workerCodeProblem(userId: string, code: string | null | undefined): Promise<Response | null> {
  if (!code?.trim() || code.length > 32) return apiError("MFA_REQUIRED", 403);
  const limit = await consume("mfa", userId);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  let res;
  try {
    res = await verifyMfa(userId, undefined, code);
  } catch (err) {
    const configured = mfaConfigError(err);
    if (configured) return configured;
    throw err;
  }
  if (res.ok) return null;
  if (res.reason === "locked") {
    const locked = apiError("MFA_LOCKED", 429, { retryAfterSeconds: res.retryAfterSeconds });
    locked.headers.set("Retry-After", String(res.retryAfterSeconds ?? 900));
    return locked;
  }
  // 400, not 401: the session is fine, the code is not.
  return apiError(res.reason === "not_enrolled" ? "MFA_NOT_SET_UP" : "MFA_CODE_WRONG", 400);
}
