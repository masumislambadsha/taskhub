import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { API_SCOPES, type ApiScope } from "@/lib/developer-options";
import ApiKey from "@/models/ApiKey";
import User from "@/models/User";
import { consumeApiKey } from "@/lib/ratelimit";
import { problem } from "@/lib/problem";

export const KEY_PREFIX = "th_live_";
export const MAX_ACTIVE_KEYS = 5;
const LAST_USED_EVERY_MS = 60_000;

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** `th_live_` plus 32 random bytes in hex. */
export function generateKey(): string {
  return `${KEY_PREFIX}${randomBytes(32).toString("hex")}`;
}

export type CreateKeyResult =
  | { ok: true; id: string; key: string; prefix: string; scopes: ApiScope[] }
  | { ok: false; code: "API_KEY_LIMIT" | "API_KEY_SCOPES" | "API_KEY_NAME" };

/** Makes a key for a buyer. The full key is returned here and nowhere else: only its hash is stored. */
export async function createApiKey(userId: string, name: string, scopes: string[]): Promise<CreateKeyResult> {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 60) return { ok: false, code: "API_KEY_NAME" };
  const uniq = [...new Set(scopes)];
  if (uniq.length === 0 || !uniq.every((s): s is ApiScope => (API_SCOPES as readonly string[]).includes(s))) return { ok: false, code: "API_KEY_SCOPES" };
  if ((await ApiKey.countDocuments({ userId, revokedAt: { $exists: false } })) >= MAX_ACTIVE_KEYS) return { ok: false, code: "API_KEY_LIMIT" };
  const key = generateKey();
  const prefix = key.slice(0, KEY_PREFIX.length + 4);
  const doc = await ApiKey.create({ userId, name: trimmed, prefix, keyHash: hashKey(key), scopes: uniq });
  return { ok: true, id: String(doc._id), key, prefix, scopes: uniq };
}

export interface ApiContext {
  userId: string;
  keyId: string;
  /** The start of the key ("th_live_ab12"), for the audit log. */
  prefix: string;
  scopes: ApiScope[];
}

/**
 * Authenticates an API request with `Authorization: Bearer th_live_...`, checks the scope, and
 * rate-limits per key (60 a minute). `scope` null skips the scope check (the MCP endpoint checks each tool's scope itself). Returns the caller, or the problem response to send.
 * A revoked key, a suspended user and a non-buyer are all refused.
 */
export async function authenticateApiKey(req: NextRequest, scope: ApiScope | null): Promise<{ ok: true; ctx: ApiContext } | { ok: false; response: NextResponse }> {
  const header = req.headers.get("authorization") ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!key.startsWith(KEY_PREFIX) || key.length > 200) {
    return { ok: false, response: problem(401, "unauthorized", "Unauthorized", "Send your API key as `Authorization: Bearer th_live_...`.", {}, { "www-authenticate": "Bearer" }) };
  }
  const record = await ApiKey.findOne({ keyHash: hashKey(key) }).lean();
  if (!record || record.revokedAt) {
    return { ok: false, response: problem(401, "invalid_key", "Invalid API key", "The key is unknown or has been revoked.", {}, { "www-authenticate": "Bearer" }) };
  }
  const user = await User.findById(record.userId).select("role status").lean();
  if (!user || user.status !== "active" || user.role !== "buyer") {
    return { ok: false, response: problem(403, "forbidden", "Forbidden", "This key's account cannot use the API.") };
  }
  if (scope && !record.scopes.includes(scope)) {
    return { ok: false, response: problem(403, "insufficient_scope", "Insufficient scope", `This key does not have the "${scope}" scope.`, { requiredScope: scope }) };
  }
  const limit = await consumeApiKey(String(record._id), "free");
  if (!limit.ok) {
    return { ok: false, response: problem(429, "rate_limited", "Too many requests", `Slow down. Try again in ${limit.retryAfterSeconds} seconds.`, { retryAfterSeconds: limit.retryAfterSeconds }, { "retry-after": String(limit.retryAfterSeconds) }) };
  }
  // "Last used", written at most once a minute per key so a busy client does not write on every call.
  if (!record.lastUsedAt || Date.now() - record.lastUsedAt.getTime() > LAST_USED_EVERY_MS) {
    await ApiKey.updateOne({ _id: record._id }, { $set: { lastUsedAt: new Date() } });
  }
  return { ok: true, ctx: { userId: String(record.userId), keyId: String(record._id), prefix: record.prefix, scopes: record.scopes } };
}
