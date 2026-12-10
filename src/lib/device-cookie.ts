import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * The server-issued device cookie (roadmap 3.2).
 *
 * The proxy gives every visitor who has none a random device ID in an httpOnly cookie. Page
 * scripts cannot read it. The server reads it for the fraud signals and prefers it to the
 * `x-device-id` header, so a client cannot change its ID by sending a different header while the
 * cookie is there. The header stays as a fallback for clients that keep no cookies (mobile, API).
 *
 * The cookie value is `<uuid>.<HMAC>`: a client cannot invent an ID and have it accepted as a
 * cookie ID, only keep or drop one the server issued. Dropping it gets a new random ID (nothing
 * can stop that on the web); the signup limit and the IP signals still apply.
 */
export const DEVICE_COOKIE = "th_device";
/** The old script-readable cookie; the proxy removes it. */
export const LEGACY_DEVICE_COOKIE = "th_did";
/** 400 days, the longest a browser keeps a cookie. */
export const DEVICE_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 3600;

const ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

function secret(): string | null {
  const s = process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (s) return s;
  return process.env.NODE_ENV === "production" ? null : "dev-only-device-salt";
}

function sign(id: string, key: string): string {
  return createHmac("sha256", `device-cookie:${key}`).update(id).digest("base64url").slice(0, 22);
}

/** A device ID in a form that is safe to store and compare, or null. */
export function cleanDeviceId(raw: string | null | undefined): string | null {
  const id = raw?.trim() ?? "";
  return ID_PATTERN.test(id) ? id : null;
}

/** A new random ID and the cookie value that carries it; null if there is no secret to sign with. */
export function newDeviceCookie(): { id: string; value: string } | null {
  const key = secret();
  if (!key) return null;
  const id = randomUUID();
  return { id, value: `${id}.${sign(id, key)}` };
}

/** The ID inside a cookie value, if the signature is ours. */
export function verifyDeviceCookieValue(value: string | null | undefined): string | null {
  const key = secret();
  if (!key || !value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 0) return null;
  const id = cleanDeviceId(value.slice(0, dot));
  if (!id) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(id, key));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

/** The verified device ID from a `Cookie` header, or null (absent, forged or malformed). */
export function readDeviceCookie(cookieHeader: string | null | undefined): string | null {
  const m = new RegExp(`(?:^|;\\s*)${DEVICE_COOKIE}=([^;]+)`).exec(cookieHeader ?? "");
  return verifyDeviceCookieValue(m?.[1]);
}

/**
 * The device ID for a request. A valid cookie wins; the `x-device-id` header is only used when
 * there is no valid cookie, so it cannot replace an ID the server already issued.
 */
export function deviceIdFromHeaders(headers: Headers): string | null {
  return readDeviceCookie(headers.get("cookie")) ?? cleanDeviceId(headers.get("x-device-id"));
}

export function deviceCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE_SECONDS,
  };
}
