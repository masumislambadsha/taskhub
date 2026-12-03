// Checks a TaskHub webhook. Copy this into your receiver; it uses only Node's standard library.
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * @param {string} secret  the whsec_... secret shown once when you added the endpoint
 * @param {string} header  the TaskHub-Signature header: "t=<unix seconds>,v1=<hex>"
 * @param {string} rawBody the request body exactly as received (do not parse and re-serialize it)
 * @param {number} toleranceSeconds reject anything older than this (a captured request cannot be replayed later)
 */
export function verifyTaskHubSignature(secret, header, rawBody, toleranceSeconds = 300) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=")));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || typeof parts.v1 !== "string") return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
