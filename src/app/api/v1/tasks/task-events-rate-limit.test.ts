// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { authMock, insertMany, updateOne, exists } = vi.hoisted(() => ({
  authMock: vi.fn(),
  insertMany: vi.fn(async () => []),
  updateOne: vi.fn(async () => ({})),
  exists: vi.fn(async () => ({ _id: "x" })),
}));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/db", () => ({ connectDB: async () => undefined }));
vi.mock("@/models/RecoEvent", () => ({ default: { insertMany } }));
vi.mock("@/models/TaskView", () => ({ default: { updateOne } }));
vi.mock("@/models/Task", () => ({ default: { exists } }));

import { LIMITS } from "@/lib/rate-limit-config";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { POST as recoPost } from "./reco-events/route";
import { POST as viewPost } from "./[id]/view/route";

const TASK = "65f0000000000000000000c3";
const reco = () =>
  recoPost(new NextRequest("https://app.test/api/v1/tasks/reco-events", { method: "POST", body: JSON.stringify({ list: "latest", type: "click", taskIds: [TASK] }) }));
const view = () => viewPost(new Request("https://app.test/x", { method: "POST" }), { params: Promise.resolve({ id: TASK }) });

beforeEach(() => {
  resetMemoryLimits();
  insertMany.mockClear();
  updateOne.mockClear();
  authMock.mockResolvedValue({ user: { id: "65f0000000000000000000a1", role: "worker" } });
});

describe("worker task events are rate limited per worker", () => {
  it("reco-events stops writing rows after the limit and answers 429 with Retry-After", async () => {
    for (let i = 0; i < LIMITS.task_events.points; i++) expect((await reco()).status).toBe(200);
    const res = await reco();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(insertMany).toHaveBeenCalledTimes(LIMITS.task_events.points);
  });

  it("task view stops writing after the limit", async () => {
    for (let i = 0; i < LIMITS.task_events.points; i++) expect((await view()).status).toBe(200);
    expect((await view()).status).toBe(429);
    expect(updateOne).toHaveBeenCalledTimes(LIMITS.task_events.points);
  });

  it("a different worker is not affected", async () => {
    for (let i = 0; i <= LIMITS.task_events.points; i++) await reco();
    authMock.mockResolvedValue({ user: { id: "65f0000000000000000000a2", role: "worker" } });
    expect((await reco()).status).toBe(200);
  });
});
