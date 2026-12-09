// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { cachedJson, setCacheClientForTests, type CacheClient } from "@/lib/response-cache";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { GET as listGet } from "@/app/api/v1/tasks/route";

/** A stand-in for Redis: remembers values, ignores expiry, counts calls. */
function fakeClient() {
  const store = new Map<string, string>();
  const calls = { get: 0, set: 0 };
  const client: CacheClient = {
    async get(k) {
      calls.get++;
      return store.get(k) ?? null;
    },
    async set(k, v) {
      calls.set++;
      store.set(k, v);
      return "OK";
    },
  };
  return { client, store, calls };
}

afterEach(() => {
  setCacheClientForTests(undefined);
  delete process.env.TASK_LIST_CACHE_SECONDS;
});

describe("cachedJson", () => {
  it("runs the producer once for the same key, and returns the same thing on a hit and a miss", async () => {
    const { client, calls } = fakeClient();
    setCacheClientForTests(client);
    const produce = vi.fn(async () => ({ at: new Date("2026-01-02T03:04:05Z"), n: 1 }));
    const first = await cachedJson("k", 15, produce);
    const second = await cachedJson("k", 15, produce);
    expect(produce).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(first.at).toBe("2026-01-02T03:04:05.000Z"); // a Date comes back as its JSON form both times
    expect(calls.set).toBe(1);
  });

  it("uses a different entry per key", async () => {
    setCacheClientForTests(fakeClient().client);
    const produce = vi.fn(async () => 1);
    await cachedJson("a", 15, produce);
    await cachedJson("b", 15, produce);
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it("is off with a ttl of 0 or with no Redis, and fails open when Redis errors", async () => {
    const { client, calls } = fakeClient();
    setCacheClientForTests(client);
    const produce = vi.fn(async () => "v");
    await cachedJson("k", 0, produce);
    await cachedJson("k", 0, produce);
    expect(produce).toHaveBeenCalledTimes(2);
    expect(calls.get + calls.set).toBe(0);

    setCacheClientForTests(null);
    await cachedJson("k", 15, produce);
    expect(produce).toHaveBeenCalledTimes(3);

    setCacheClientForTests({
      get: async () => {
        throw new Error("down");
      },
      set: async () => {
        throw new Error("down");
      },
    });
    await expect(cachedJson("k", 15, produce)).resolves.toBe("v");
    expect(produce).toHaveBeenCalledTimes(4);
  });
});

describe("task list cache", () => {
  let db: Awaited<ReturnType<typeof startTestDb>>;
  beforeAll(async () => {
    db = await startTestDb("taskhub_response_cache_test");
  }, 180_000);
  afterAll(async () => {
    await db?.stop();
  });
  beforeEach(async () => {
    await db.reset();
    authMock.mockResolvedValue(null);
  });

  async function post() {
    const buyer = await createUser(1000);
    const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: taskInput({ requiredWorkers: 2, payableAmount: 5 }) });
    if (!res.ok) throw new Error("setup");
    return String(res.task._id);
  }
  const list = async (qs = "") => (await listGet(new NextRequest(`https://app.test/api/v1/tasks${qs}`))).json() as Promise<{ tasks: Array<{ _id: string }>; total: number }>;

  it("serves the same page for a few seconds and shows a new task once the entry is gone", async () => {
    const { client, store } = fakeClient();
    setCacheClientForTests(client);
    const first = await post();
    expect((await list()).total).toBe(1);
    const second = await post();
    const cached = await list();
    expect(cached.total).toBe(1); // still the cached page
    expect(cached.tasks.map((t) => t._id)).toEqual([first]);
    store.clear(); // what the 15-second expiry does
    const fresh = await list();
    expect(fresh.tasks.map((t) => t._id).sort()).toEqual([first, second].sort());
  });

  it("keeps different filters apart, and is off when TASK_LIST_CACHE_SECONDS is 0", async () => {
    const { client, store } = fakeClient();
    setCacheClientForTests(client);
    await post();
    await list("?page=1");
    await list("?page=2");
    await list("?search=zzz");
    expect(store.size).toBe(3);

    store.clear();
    process.env.TASK_LIST_CACHE_SECONDS = "0";
    await list();
    expect(store.size).toBe(0);
  });

  it("never caches a buyer's own list", async () => {
    const { client, store } = fakeClient();
    setCacheClientForTests(client);
    const buyer = await createUser(1000);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer", name: "B", email: buyer.email } });
    await list("?buyerOnly=1");
    expect(store.size).toBe(0);
  });
});
