import { NextResponse } from "next/server";
import { ERROR_SENTENCES } from "./error-codes";
import { AuthUnavailableError } from "./auth-session";

/** Seconds a client is told to wait before retrying. */
export const RETRY_AFTER_SECONDS = 5;

/** 503 with Retry-After and the code SERVICE_UNAVAILABLE. The session is not judged: the client must not sign out. */
export function serviceUnavailableResponse(retryAfterSeconds = RETRY_AFTER_SECONDS): NextResponse {
  return NextResponse.json(
    { error: ERROR_SENTENCES.SERVICE_UNAVAILABLE, code: "SERVICE_UNAVAILABLE" },
    { status: 503, headers: { "Retry-After": String(retryAfterSeconds), "Cache-Control": "no-store" } },
  );
}

/** True for errors from the MongoDB driver or Mongoose (no primary, timeout, network): the database, not the request. */
export function isDatabaseError(err: unknown): boolean {
  const name = err instanceof Error ? err.name : "";
  return /^Mongo/.test(name) || name === "MongooseError" || name === "MongooseServerSelectionError";
}

/**
 * Wraps a route handler: when the session check could not reach the database (`auth()` throws AuthUnavailableError)
 * the answer is 503, not a 500 and never a 401. Every other error is rethrown unchanged.
 */
export function withAuthGuard<A extends unknown[]>(
  handler: (...args: A) => Response | Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (err) {
      if (err instanceof AuthUnavailableError) return serviceUnavailableResponse();
      throw err;
    }
  };
}
