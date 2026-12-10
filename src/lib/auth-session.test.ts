import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import type { JWT } from "next-auth/jwt";
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import User from "@/models/User";
import { startTestDb } from "@/lib/payments/test-utils";
import {
  AuthUnavailableError,
  applyTokenToSession,
  assertSessionVerified,
  refreshToken,
  resolveBearerUser,
} from "@/lib/auth-session";
import { isDatabaseError, serviceUnavailableResponse, withAuthGuard } from "@/lib/auth-unavailable";
import { withRequestLogging } from "@/lib/with-request-logging";
import { describeApiError } from "@/lib/error-codes";

let db: Awaited<ReturnType<typeof startTestDb>>;

beforeAll(async () => {
  db = await startTestDb("taskhub_auth_session_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
});

const makeUser = (extra: Record<string, unknown> = {}) =>
  User.create({
    name: "Wendy Worker",
    email: `w${Math.random().toString(36).slice(2)}@example.test`,
    role: "worker",
    coins: 10,
    ...extra,
  });

describe("refreshToken", () => {
  it("ignores a role sent by the client for an existing worker", async () => {
    const user = await makeUser();
    const token = await refreshToken(
      { id: user._id.toString(), role: "worker" } as JWT,
      { trigger: "update", session: { role: "admin", coins: 999 } },
    );
    expect(token?.role).toBe("worker");
    expect(token?.coins).toBe(10);
  });

  it("invalidates the session of a deleted user instead of keeping a client-sent admin role", async () => {
    const user = await makeUser();
    const id = user._id.toString();
    await User.deleteOne({ _id: user._id });
    const token = await refreshToken(
      { id, role: "worker" } as JWT,
      { trigger: "update", session: { role: "admin", coins: 999 } },
    );
    expect(token).toBeNull();
  });

  it("invalidates the token of a suspended user", async () => {
    const user = await makeUser({ status: "suspended" });
    const token = await refreshToken({
      id: user._id.toString(),
      role: "worker",
    } as JWT);
    expect(token).toBeNull();
  });

  it("invalidates a token whose id is not a valid user id", async () => {
    expect(await refreshToken({ id: "not-an-id" } as JWT)).toBeNull();
    expect(await refreshToken({} as JWT)).toBeNull();
  });

  it("shows role, coins and profile changes from the database for an active user", async () => {
    const user = await makeUser();
    const id = user._id.toString();
    await User.updateOne(
      { _id: user._id },
      { role: "buyer", coins: 77, name: "New Name", photoUrl: "https://x.test/p.png" },
    );
    const token = await refreshToken({ id, role: "worker", coins: 10 } as JWT);
    expect(token?.role).toBe("buyer");
    expect(token?.coins).toBe(77);
    expect(token?.name).toBe("New Name");
    expect(token?.picture).toBe("https://x.test/p.png");
  });
});

describe("resolveBearerUser", () => {
  it("resolves an active user from the database", async () => {
    const user = await makeUser({ role: "buyer", coins: 5 });
    const resolved = await resolveBearerUser({ id: user._id.toString() });
    expect(resolved).toMatchObject({
      id: user._id.toString(),
      role: "buyer",
      coins: 5,
    });
  });

  it("resolves a suspended user to no user", async () => {
    const user = await makeUser({ status: "suspended" });
    expect(await resolveBearerUser({ id: user._id.toString() })).toBeNull();
  });

  it("resolves a deleted user to no user", async () => {
    const user = await makeUser();
    const id = user._id.toString();
    await User.deleteOne({ _id: user._id });
    expect(await resolveBearerUser({ id })).toBeNull();
  });

  it("resolves a missing or malformed token to no user", async () => {
    expect(await resolveBearerUser(null)).toBeNull();
    expect(await resolveBearerUser({})).toBeNull();
    expect(await resolveBearerUser({ id: "nope" })).toBeNull();
  });
});

describe("database failure in the session check (fail closed, 503 not 401)", () => {
  const failDb = () =>
    vi.spyOn(User, "findById").mockImplementation((() => {
      throw Object.assign(new Error("Not primary"), { name: "MongoServerError" });
    }) as never);
  afterEach(() => vi.restoreAllMocks());

  it("marks the token unavailable instead of returning null, and a flagged session is never accepted", async () => {
    const user = await makeUser();
    failDb();
    const token = await refreshToken({ id: user._id.toString(), role: "admin" } as JWT);
    expect(token).not.toBeNull();
    expect((token as Record<string, unknown>).authUnavailable).toBe(true);
    const session = applyTokenToSession({ user: {} as Record<string, unknown> }, token);
    expect(session.authUnavailable).toBe(true);
    expect(() => assertSessionVerified(session)).toThrow(AuthUnavailableError);
  });

  it("a verified session passes, and the flag is cleared by the next successful check", async () => {
    const user = await makeUser();
    const flagged = { id: user._id.toString(), authUnavailable: true } as unknown as JWT;
    const token = await refreshToken(flagged);
    expect((token as Record<string, unknown>).authUnavailable).toBeUndefined();
    const session = applyTokenToSession({ user: {} as Record<string, unknown> }, token);
    expect(assertSessionVerified(session)).toBe(session);
  });

  it("an invalid, forged or deleted session stays null (401), even while the database is down or up", async () => {
    expect(await refreshToken({} as JWT)).toBeNull();
    expect(await refreshToken({ id: "not-an-object-id" } as JWT)).toBeNull();
    failDb();
    expect(await refreshToken({ id: "nope" } as JWT)).toBeNull();
    vi.restoreAllMocks();
    expect(await refreshToken({ id: new mongoose.Types.ObjectId().toString() } as JWT)).toBeNull();
    const suspended = await makeUser({ status: "suspended" });
    expect(await refreshToken({ id: suspended._id.toString() } as JWT)).toBeNull();
  });

  it("a Bearer token: database error throws AuthUnavailableError and never returns a user; a bad token is null", async () => {
    const user = await makeUser();
    failDb();
    await expect(resolveBearerUser({ id: user._id.toString() })).rejects.toBeInstanceOf(AuthUnavailableError);
    expect(await resolveBearerUser(null)).toBeNull();
    expect(await resolveBearerUser({})).toBeNull();
    expect(await resolveBearerUser({ id: "x" })).toBeNull();
  });

  it("the route guard answers 503 with Retry-After and SERVICE_UNAVAILABLE, and rethrows other errors", async () => {
    const guarded = withAuthGuard(async () => {
      throw new AuthUnavailableError();
    });
    const res = await guarded();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("5");
    expect(await res.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    await expect(withAuthGuard(async () => { throw new Error("boom"); })()).rejects.toThrow("boom");
    const ok = await withAuthGuard(async () => new Response("fine", { status: 200 }))();
    expect(ok.status).toBe(200);
    expect(serviceUnavailableResponse(9).headers.get("Retry-After")).toBe("9");
  });

  it("withRequestLogging maps it the same way", async () => {
    const route = withRequestLogging("/api/x", async () => {
      throw new AuthUnavailableError();
    });
    const res = await route({ headers: new Headers(), method: "GET" } as never, undefined);
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("5");
  });

  it("recognises driver errors, and the client message for 503 does not say unauthorized", () => {
    expect(isDatabaseError(Object.assign(new Error("x"), { name: "MongoNotConnectedError" }))).toBe(true);
    expect(isDatabaseError(new Error("x"))).toBe(false);
    const t = (k: string) => `T(${k})`;
    expect(describeApiError(t, undefined, 503)).toBe("T(SERVICE_UNAVAILABLE)");
    expect(describeApiError(t, "x", 503, "SERVICE_UNAVAILABLE")).toBe("T(SERVICE_UNAVAILABLE)");
  });
});
