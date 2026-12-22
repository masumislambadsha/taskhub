import Redis from "ioredis";
import { logger } from "@/lib/logger";
import { traceRedis } from "@/lib/otel/redis";

/** The two Redis commands the cache uses, so a test can pass a stand-in. */
export interface CacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: "EX", seconds: number): Promise<unknown>;
}

let client: CacheClient | null = null;
let clientUrl: string | undefined;
let override: CacheClient | null | undefined;

function redis(): CacheClient | null {
  if (override !== undefined) return override;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!client || clientUrl !== url) {
    // Fail fast: a cache must never make a request slower than the database would have.
    const r = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 1000, commandTimeout: 500, retryStrategy: (n) => Math.min(n * 500, 5000) });
    r.on("error", () => {});
    traceRedis(r);
    client = r as unknown as CacheClient;
    clientUrl = url;
  }
  return client;
}

/** For tests: use this client (or `null` for no cache) instead of the one built from REDIS_URL. `undefined` restores the default. */
export function setCacheClientForTests(c: CacheClient | null | undefined): void {
  override = c;
}

/**
 * Runs `produce` at most once per `ttlSeconds` for the same `key`, sharing the answer between every web instance
 * through Redis. The value goes through JSON on a miss too, so a hit and a miss return exactly the same thing.
 * Fails open: with no Redis, a Redis error or a value that will not parse, `produce` just runs. A `ttlSeconds` of
 * 0 or less switches the cache off.
 */
export async function cachedJson<T>(key: string, ttlSeconds: number, produce: () => Promise<T>): Promise<T> {
  const r = ttlSeconds > 0 ? redis() : null;
  if (!r) return produce();
  try {
    const hit = await r.get(`cache:${key}`);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "response cache read failed");
  }
  const value = await produce();
  try {
    await r.set(`cache:${key}`, JSON.stringify(value), "EX", ttlSeconds);
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "response cache write failed");
  }
  return JSON.parse(JSON.stringify(value)) as T;
}
