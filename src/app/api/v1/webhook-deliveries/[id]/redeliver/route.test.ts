// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { LIMITS } from "@/lib/rate-limit-config";

const { authMock, redeliverMock } = vi.hoisted(() => ({ authMock: vi.fn(), redeliverMock: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/db", () => ({ connectDB: async () => undefined }));
vi.mock("@/lib/webhooks", () => ({ redeliver: redeliverMock }));

import { POST } from "./route";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const call = () => POST(new Request("https://app.test/x", { method: "POST" }), { params: Promise.resolve({ id: ID }) });

beforeEach(() => {
  resetMemoryLimits();
  authMock.mockReset();
  redeliverMock.mockReset().mockResolvedValue({ status: "delivered", lastStatus: 200 });
  authMock.mockResolvedValue({ user: { id: "buyer1", role: "buyer" } });
});

describe("webhook redeliver rate limit", () => {
  it("is a fail-closed limit", () => {
    expect(LIMITS.webhook_redeliver.failMode).toBe("closed");
  });

  it("says how the first try ended", async () => {
    expect(await (await call()).json()).toEqual({ ok: true, status: "delivered", lastStatus: 200 });
    redeliverMock.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it("answers 429 after the limit and stops sending", async () => {
    const max = LIMITS.webhook_redeliver.points;
    for (let i = 0; i < max; i++) expect((await call()).status).toBe(200);
    const res = await call();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(redeliverMock).toHaveBeenCalledTimes(max);
  });

  it("counts per buyer, not globally", async () => {
    for (let i = 0; i < LIMITS.webhook_redeliver.points; i++) await call();
    authMock.mockResolvedValue({ user: { id: "buyer2", role: "buyer" } });
    expect((await call()).status).toBe(200);
  });

  it("still refuses a non-buyer before counting", async () => {
    authMock.mockResolvedValue({ user: { id: "w1", role: "worker" } });
    expect((await call()).status).toBe(401);
  });
});
