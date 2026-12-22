// @vitest-environment node
/**
 * Security review 3 (docs/security-review-3.md): one exploit test per confirmed finding. Each of these failed on `main`
 * at 7aed3b2 and passes with the fix.
 */
import { EventEmitter } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import User from "@/models/User";
import AppSetting from "@/models/AppSetting";
import { startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { setCacheClientForTests } from "@/lib/response-cache";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/email", () => ({ sendEmailVerificationEmail: vi.fn(async () => {}), sendAlreadyRegisteredEmail: vi.fn(async () => {}), sendWithdrawalConfirmationEmail: vi.fn() }));

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { GET as searchGet } from "@/app/api/v1/tasks/search/route";
import { ensureGoogleUser } from "@/lib/google-signin";
import { attachMongoTracing } from "@/lib/otel/mongo";
import { initTracing } from "@/lib/otel";
import { defaultEconomy, readEconomyState, saveEconomySettings } from "@/lib/app-settings";
import { defaultPrizes, readPrizeState, savePrizeSettings } from "@/lib/gamification/prizes";
import { trace } from "@opentelemetry/api";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  process.env.NEXTAUTH_URL = "https://app.test";
  db = await startTestDb("taskhub_security_review_3_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await AppSetting.deleteMany({});
  resetMemoryLimits();
});

let n = 0;
const signUp = (email: string) => {
  n += 1;
  return registerPost(
    new NextRequest("https://app.test/api/v1/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `198.51.100.${n}`, "x-device-id": `device-${n}-aaaaaaaa` },
      body: JSON.stringify({ name: "Some One", email, password: "secret-pass-1", confirmPassword: "secret-pass-1", role: "worker" }),
    }),
  );
};

describe("finding 1: a Google account and a dotted or +tagged sign-up of the same inbox are two accounts", () => {
  it("a password sign-up for the same inbox as a Google account is treated as taken", async () => {
    await ensureGoogleUser({ email: "someone@gmail.com", name: "Google Person" });
    expect(await signUp("some.one+farm@gmail.com")).toHaveProperty("status", 201);
    expect(await User.exists({ email: "some.one+farm@gmail.com" })).toBeNull(); // one inbox, one account
  });

  it("a Google sign-in for an inbox that already has a verified password account gets no second sign-up bonus", async () => {
    await signUp("some.one@gmail.com");
    await User.updateOne({ email: "some.one@gmail.com" }, { $set: { emailVerifiedAt: new Date() } });
    await ensureGoogleUser({ email: "someone@gmail.com", name: "Google Person" });
    const google = await User.findOne({ email: "someone@gmail.com" }).lean();
    expect(google).toBeTruthy(); // the owner can still sign in with Google
    expect(google!.coins).toBe(0); // but the inbox's bonus is not paid twice
  });

  it("an unverified password account (anyone can register an address they do not own) does not cost the real owner their bonus", async () => {
    await signUp("some.one@gmail.com");
    await ensureGoogleUser({ email: "someone@gmail.com", name: "Google Person" });
    expect((await User.findOne({ email: "someone@gmail.com" }).lean())!.coins).toBeGreaterThan(0);
  });
});

describe("finding 2: the settings version is reusable after a reset (lost update)", () => {
  const admin = { actorId: String(new mongoose.Types.ObjectId()), actorRole: "admin", actorEmail: "a@example.test" } as never;
  it("economy: a form opened before a reset and a new save cannot overwrite the new save", async () => {
    const base = defaultEconomy();
    const x = { ...base, withdrawalDailyLimit: 2500 };
    const y = { ...base, withdrawalDailyLimit: 3000 };
    expect((await saveEconomySettings({ settings: x, expectedVersion: 0, reason: "set X", audit: admin })).ok).toBe(true);
    const seenByA = (await readEconomyState()).version; // admin A opens the form: version of X
    expect((await saveEconomySettings({ settings: null, expectedVersion: seenByA, reason: "reset it", audit: admin })).ok).toBe(true);
    const afterReset = (await readEconomyState()).version;
    expect((await saveEconomySettings({ settings: y, expectedVersion: afterReset, reason: "set Y", audit: admin })).ok).toBe(true);
    // Admin A saves from the form they opened when X was in force: Y was never seen by them.
    const stale = await saveEconomySettings({ settings: { ...base, withdrawalDailyLimit: 9000 }, expectedVersion: seenByA, reason: "stale save", audit: admin });
    expect(stale.ok).toBe(false);
    expect((await readEconomyState()).settings.withdrawalDailyLimit).toBe(3000);
  });
  it("prizes: same", async () => {
    const base = defaultPrizes();
    const x = { ...base, enabled: true, prizes: [40, 20] };
    expect((await savePrizeSettings({ settings: x, expectedVersion: 0, reason: "set X", audit: admin })).ok).toBe(true);
    const seenByA = (await readPrizeState()).version;
    expect((await savePrizeSettings({ settings: null, expectedVersion: seenByA, reason: "reset it", audit: admin })).ok).toBe(true);
    const afterReset = (await readPrizeState()).version;
    expect((await savePrizeSettings({ settings: { ...base, enabled: true, prizes: [90] }, expectedVersion: afterReset, reason: "set Y", audit: admin })).ok).toBe(true);
    const stale = await savePrizeSettings({ settings: { ...base, enabled: true, prizes: [10] }, expectedVersion: seenByA, reason: "stale save", audit: admin });
    expect(stale.ok).toBe(false);
    expect((await readPrizeState()).settings.prizes).toEqual([90]);
  });
});

describe("finding 3: smart search had no rate limit, and each new query is a paid embeddings call", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    setCacheClientForTests(undefined);
  });
  it("a worker is limited to 30 searches a minute; the 31st answers 429 and makes no embeddings call", async () => {
    const w = await User.create({ name: "W", email: "w-search@example.test", role: "worker", workerStatus: "approved", coins: 0 });
    authMock.mockResolvedValue({ user: { id: String(w._id), role: "worker" } });
    vi.stubEnv("VOYAGE_API_KEY", "test-key");
    vi.stubEnv("EMBEDDING_MODEL", "voyage-test");
    vi.stubEnv("EMBEDDING_DIMENSIONS", "4");
    setCacheClientForTests(null);
    const fetchStub = vi.fn(async () => new Response(JSON.stringify({ data: [{ embedding: [1, 0, 0, 0] }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchStub);
    const statuses: number[] = [];
    for (let i = 0; i < 40; i++) statuses.push((await searchGet(new NextRequest(`https://app.test/api/v1/tasks/search?q=unique%20query%20${i}`))).status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(30);
    expect(statuses.filter((s) => s === 429)).toHaveLength(10);
    expect(fetchStub).toHaveBeenCalledTimes(30);
  });
});

describe("finding 4: a failing MongoDB command put the database's error text, which holds values, into the trace", () => {
  const servers: http.Server[] = [];
  afterEach(() => {
    for (const s of servers.splice(0)) s.close();
  });
  it("a duplicate-key failure exports neither the e-mail address nor the key value", async () => {
    // The real message from the real driver for a duplicate e-mail.
    await User.create({ name: "A", email: "alice.private@example.test", role: "buyer" });
    const real = await User.create({ name: "B", email: "alice.private@example.test", role: "buyer" }).catch((e: Error) => e);
    expect(real).toBeInstanceOf(Error);
    expect((real as Error).message).toContain("alice.private@example.test"); // the driver does put the value in the message

    const bodies: string[] = [];
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        bodies.push(Buffer.concat(chunks).toString("utf8"));
        res.setHeader("content-type", "application/json");
        res.end("{}");
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    servers.push(server);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const handle = await initTracing("taskhub-test", { OTEL_EXPORTER_OTLP_ENDPOINT: url, OTEL_TRACES_SAMPLER_ARG: "1" });
    const mongo = new EventEmitter();
    attachMongoTracing(mongo as never);
    await trace.getTracer("t").startActiveSpan("POST /api/v1/auth/register", async (root) => {
      mongo.emit("commandStarted", { requestId: 1, commandName: "insert", databaseName: "taskhub", command: { insert: "users" } });
      mongo.emit("commandFailed", { requestId: 1, failure: real });
      root.end();
    });
    await handle.shutdown();
    const exported = bodies.join("\n");
    expect(exported).toContain("insert taskhub.users"); // the span is there
    expect(exported).not.toContain("alice.private");
    expect(exported).not.toContain("dup key");
  });
});
