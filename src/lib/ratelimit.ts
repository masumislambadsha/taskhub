import { createHash } from "node:crypto";
import Redis from "ioredis";
import { NextResponse } from "next/server";
import { API_PLAN_LIMITS, LIMITS, MEMORY_IS_ENOUGH, type LimitName } from "@/lib/rate-limit-config";
import { countInDatabase, forgetInDatabase, forgetRefusedKeys } from "@/lib/rate-limit-database";
import { forgetMemoryKey, rateLimit as memoryLimit, resetRateLimits as resetMemory } from "@/lib/rate-limit-memory";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { logger } from "@/lib/logger";
import { traceRedis } from "@/lib/otel/redis";

export interface LimitResult {
  ok: boolean;
  retryAfterSeconds: number;
  remaining: number;
  /** True when the answer came from the fail-open or fail-closed rule because the counters were unreachable. */
  degraded?: boolean;
}

/**
 * Counts one attempt (or `cost` attempts) and says whether it is allowed.
 * Atomic in Redis (one script: add, and start the window on the first hit), so
 * two instances can never both think they are under the limit.
 */
const SCRIPT = `
local c = redis.call('INCRBY', KEYS[1], ARGV[1])
if c == tonumber(ARGV[1]) then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then redis.call('EXPIRE', KEYS[1], ARGV[2]); ttl = tonumber(ARGV[2]) end
return {c, ttl}
`;

let client: Redis | null = null;
let clientUrl: string | undefined;

function redis(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!client || clientUrl !== url) {
    client?.disconnect();
    // Fail fast: a request must never hang on the limiter. The offline queue stays
    // on so the first command after start waits for the connection (a refused
    // first request would fail closed); `commandTimeout` bounds that wait.
    client = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
      commandTimeout: 1000,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });
    client.on("error", () => {});
    traceRedis(client);
    clientUrl = url;
  }
  return client;
}

/** Closes the Redis connection. For tests and shutdown. */
export async function closeRateLimiter(): Promise<void> {
  const c = client;
  client = null;
  clientUrl = undefined;
  c?.disconnect();
}

/** Forgets everything this process remembers. For tests. */
export function resetMemoryLimits(): void {
  resetMemory();
  forgetRefusedKeys();
}

/**
 * Where the attempts are counted when there is no Redis. A single server (local development) counts in its memory.
 * Vercel runs several copies of the app, stops them after minutes and starts new ones, so a counter in memory would
 * begin at zero again and again: there the database counts. RATE_LIMIT_STORE overrides the choice.
 */
function countsInDatabase(name: string): boolean {
  if (MEMORY_IS_ENOUGH.has(name)) return false;
  const chosen = process.env.RATE_LIMIT_STORE;
  return chosen ? chosen === "database" : Boolean(process.env.VERCEL);
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 16);

type Spec = { points: number; windowSec: number; failMode?: "open" | "closed" };

async function countInRedis(r: Redis, name: string, key: string, cost: number, windowSec: number) {
  const [count, secondsLeft] = (await r.eval(SCRIPT, 1, `rl:${name}:${key}`, cost, windowSec)) as [number, number];
  return { count, secondsLeft };
}

async function consumeSpec(
  prefix: string,
  spec: Spec,
  key: string,
  cost = 1,
): Promise<LimitResult> {
  const failMode = spec.failMode ?? "closed";
  const r = redis();
  if (!r && !countsInDatabase(prefix)) {
    const res = memoryLimit(`${prefix}:${key}`, spec.points, spec.windowSec * 1000);
    return { ok: res.ok, retryAfterSeconds: res.retryAfterSeconds, remaining: res.ok ? 1 : 0 };
  }
  try {
    const { count, secondsLeft } = r ? await countInRedis(r, prefix, key, cost, spec.windowSec) : await countInDatabase(prefix, key, cost, spec.points, spec.windowSec);
    return {
      ok: count <= spec.points,
      retryAfterSeconds: count <= spec.points ? 0 : Math.max(1, secondsLeft),
      remaining: Math.max(0, spec.points - count),
    };
  } catch (err) {
    // Redis (or the database) did not answer.
    logger.warn({ limit: prefix, failMode, err: err instanceof Error ? err.message : String(err) }, "rate limiter unavailable");
    return failMode === "open"
      ? { ok: true, retryAfterSeconds: 0, remaining: 0, degraded: true }
      : { ok: false, retryAfterSeconds: 5, remaining: 0, degraded: true };
  }
}

/** Counts one attempt against a named limit from the config. Blocks are logged. */
export async function consume(name: LimitName, key: string, cost = 1): Promise<LimitResult> {
  const res = await consumeSpec(name, LIMITS[name], key, cost);
  if (!res.ok && !res.degraded) {
    // The key can hold an email address, so only a hash is logged.
    logger.warn({ limit: name, key: hash(key), retryAfterSeconds: res.retryAfterSeconds }, "rate limit hit");
  }
  return res;
}

/** The AI limit is per user (`allowanceOf`) and feature. */
export function consumeAi(feature: string, allowance: string): Promise<LimitResult> {
  return consume("ai", `${feature}:${allowance}`);
}

/** The public API limit is per key, set by plan. */
export async function consumeApiKey(keyId: string, plan: keyof typeof API_PLAN_LIMITS): Promise<LimitResult> {
  const res = await consumeSpec("api", { ...API_PLAN_LIMITS[plan], failMode: "closed" }, keyId);
  if (!res.ok && !res.degraded) logger.warn({ limit: "api", key: hash(keyId), plan }, "rate limit hit");
  return res;
}

/** Clears one key, for example an account's failed-login count after a successful login. */
export async function resetLimit(name: LimitName, key: string): Promise<void> {
  const r = redis();
  if (!r && !countsInDatabase(name)) {
    forgetMemoryKey(`${name}:${key}`);
    return;
  }
  try {
    if (r) await r.del(`rl:${name}:${key}`);
    else await forgetInDatabase(name, key);
  } catch {
    // The window will run out by itself.
  }
}

/**
 * The client's IP. Behind our own Nginx only `X-Real-IP` is trusted: Nginx sets
 * it from the connection and overwrites anything the client sent. A client can
 * send any `X-Forwarded-For` it likes, so that header is used only on Vercel,
 * whose edge writes it. With neither, requests share one bucket named
 * "unknown", which is safe (strict) rather than open.
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  if (process.env.VERCEL) {
    const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/**
 * Whose allowance a signed-in request uses. Many visitors share a demo account at the same time, so there each address
 * has an allowance of its own: one visitor's 20 questions to the help assistant are not everybody's 20.
 */
export function allowanceOf(user: { id: string; email?: string | null }, headers: Headers): string {
  return isSharedDemoEmail(user.email) ? `${user.id}:${clientIp(headers)}` : user.id;
}

/** The 429 answer, with `Retry-After` and text the UI can show as is. */
export function rateLimitedResponse(retryAfterSeconds: number): NextResponse {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  const wait = retryAfterSeconds < 60 ? `${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}` : `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return NextResponse.json(
    { error: `Too many requests. Try again in ${wait}.`, code: "RATE_LIMITED", retryAfterSeconds },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
