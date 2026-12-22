// @vitest-environment node
import http from "node:http";
import type { AddressInfo } from "node:net";
import axios from "axios";
import { afterEach, describe, expect, it } from "vitest";
import { backoffDelay, DEFAULT_RETRY, installRetry, isSafeToRepeat, isTransientFailure, nextRetryDelay, parseRetryAfter } from "./client-retry";

describe("which requests may be repeated", () => {
  it("repeats reads, and writes only with an Idempotency-Key", () => {
    expect(isSafeToRepeat("get", {})).toBe(true);
    expect(isSafeToRepeat("HEAD", {})).toBe(true);
    expect(isSafeToRepeat(undefined, {})).toBe(true);
    for (const m of ["post", "patch", "put", "delete"]) {
      expect(isSafeToRepeat(m, {}), m).toBe(false);
      expect(isSafeToRepeat(m, { "Idempotency-Key": "abc12345" }), m).toBe(true);
      expect(isSafeToRepeat(m, { "idempotency-key": "abc12345" }), m).toBe(true);
      expect(isSafeToRepeat(m, { "Idempotency-Key": "" }), m).toBe(false);
    }
  });
  it("retries network errors and 502/503/504 only", () => {
    expect(isTransientFailure({ code: "ERR_NETWORK" })).toBe(true);
    expect(isTransientFailure({ code: "ECONNABORTED" })).toBe(true);
    expect(isTransientFailure({ code: "ERR_CANCELED" })).toBe(false);
    for (const s of [502, 503, 504]) expect(isTransientFailure({ response: { status: s } }), String(s)).toBe(true);
    for (const s of [400, 401, 403, 404, 409, 422, 429, 500, 501]) expect(isTransientFailure({ response: { status: s } }), String(s)).toBe(false);
  });
});

describe("timing", () => {
  it("uses full jitter under an exponential ceiling that stops at the maximum", () => {
    const o = { baseDelayMs: 300, maxDelayMs: 4000 };
    expect(backoffDelay(0, o, () => 0.999999)).toBe(299);
    expect(backoffDelay(1, o, () => 0.999999)).toBe(599);
    expect(backoffDelay(3, o, () => 0.999999)).toBe(2399);
    expect(backoffDelay(10, o, () => 0.999999)).toBe(3999);
    expect(backoffDelay(5, o, () => 0)).toBe(0);
  });
  it("reads Retry-After as seconds or a date, and ignores garbage", () => {
    expect(parseRetryAfter("5")).toBe(5000);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter("Thu, 01 Jan 1970 00:00:10 GMT", 4000)).toBe(6000);
    expect(parseRetryAfter("soon")).toBeUndefined();
    expect(parseRetryAfter(undefined)).toBeUndefined();
  });
  it("honours a 503 Retry-After but caps it", () => {
    const err = (ra: string) => ({ response: { status: 503, headers: { "retry-after": ra } }, config: { method: "get" } });
    expect(nextRetryDelay(err("2"), 0, DEFAULT_RETRY, () => 0)).toBe(2000);
    expect(nextRetryDelay(err("120"), 0, DEFAULT_RETRY, () => 0)).toBe(DEFAULT_RETRY.maxRetryAfterMs);
  });
  it("gives up after the retries, and when the request opts out", () => {
    const base = { code: "ERR_NETWORK", config: { method: "get" } };
    expect(nextRetryDelay(base, 2)).not.toBeNull();
    expect(nextRetryDelay(base, 3)).toBeNull();
    expect(nextRetryDelay({ ...base, config: { method: "get", retry: false } }, 0)).toBeNull();
    expect(nextRetryDelay({ ...base, config: { method: "get", retry: 1 } }, 1)).toBeNull();
  });
});

describe("with a real server that fails and recovers", () => {
  const servers: http.Server[] = [];
  afterEach(() => {
    for (const s of servers.splice(0)) s.close();
  });
  /** Answers each request with the next entry of `script`: a status, or "reset" to drop the connection. */
  async function flaky(script: Array<number | "reset">) {
    const seen: Array<{ method?: string; key?: string }> = [];
    const server = http.createServer((req, res) => {
      seen.push({ method: req.method, key: req.headers["idempotency-key"] as string | undefined });
      const step = script[Math.min(seen.length - 1, script.length - 1)];
      req.resume();
      if (step === "reset") return void req.socket.destroy();
      res.statusCode = step;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ ok: step < 400 }));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    servers.push(server);
    return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
  }
  const client = () => {
    const instance = axios.create();
    const slept: number[] = [];
    installRetry(instance, DEFAULT_RETRY, async (ms) => void slept.push(ms), () => 0.5);
    return { instance, slept };
  };

  it("retries a GET through a dropped connection and a 503 until it works", async () => {
    const s = await flaky(["reset", 503, 200]);
    const { instance, slept } = client();
    const res = await instance.get(`${s.url}/x`);
    expect(res.status).toBe(200);
    expect(s.seen).toHaveLength(3);
    expect(slept).toHaveLength(2);
  });

  it("retries a keyed POST with the same key on every attempt", async () => {
    const s = await flaky([502, 504, 201]);
    const { instance } = client();
    const res = await instance.post(`${s.url}/pay`, { a: 1 }, { headers: { "Idempotency-Key": "key-12345678" } });
    expect(res.status).toBe(201);
    expect(s.seen.map((x) => x.key)).toEqual(["key-12345678", "key-12345678", "key-12345678"]);
  });

  it("never repeats a POST without a key, even for a 503 or a dropped connection", async () => {
    for (const step of [503, "reset"] as const) {
      const s = await flaky([step, 200]);
      const { instance, slept } = client();
      await expect(instance.post(`${s.url}/pay`, {})).rejects.toBeTruthy();
      expect(s.seen).toHaveLength(1);
      expect(slept).toHaveLength(0);
    }
  });

  it("does not retry a 4xx or a 500, keyed or not", async () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429, 500]) {
      const s = await flaky([status, 200]);
      const { instance } = client();
      await expect(instance.post(`${s.url}/x`, {}, { headers: { "Idempotency-Key": "key-12345678" } })).rejects.toMatchObject({ response: { status } });
      expect(s.seen, String(status)).toHaveLength(1);
    }
  });

  it("stops after 3 retries and reports the last failure", async () => {
    const s = await flaky([503]);
    const { instance } = client();
    await expect(instance.get(`${s.url}/x`)).rejects.toMatchObject({ response: { status: 503 } });
    expect(s.seen).toHaveLength(4);
  });

  it("honours retry: false per request, and installing twice does not double the retries", async () => {
    const s = await flaky([503, 200]);
    const instance = axios.create();
    installRetry(instance, DEFAULT_RETRY, async () => undefined);
    installRetry(instance, DEFAULT_RETRY, async () => undefined);
    await expect(instance.get(`${s.url}/x`, { retry: false })).rejects.toBeTruthy();
    expect(s.seen).toHaveLength(1);
    const s2 = await flaky([503]);
    await expect(instance.get(`${s2.url}/x`)).rejects.toBeTruthy();
    expect(s2.seen).toHaveLength(4);
  });
});
