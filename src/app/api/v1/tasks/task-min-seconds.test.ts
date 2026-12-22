// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import Task from "@/models/Task";
import { createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { submitWork } from "@/lib/ledger/flows/submissions";
import User from "@/models/User";
import { resetMemoryLimits } from "@/lib/ratelimit";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { GET, PUT } from "./[id]/route";
import { taskSchema } from "@/lib/validators/task";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_task_min_seconds_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  resetMemoryLimits();
});

const ctx = (id: unknown) => ({ params: Promise.resolve({ id: String(id) }) });
const put = (id: unknown, body: unknown) => PUT(new NextRequest("https://app.test/x", { method: "PUT", body: JSON.stringify(body) }), ctx(id));

async function setup(minSeconds?: number) {
  const buyer = await createUser(10_000);
  authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer" } });
  const made = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: { ...taskInput({ requiredWorkers: 2, payableAmount: 10 }), minSeconds } });
  if (!made.ok) throw new Error("setup");
  const id = String(made.task._id);
  /** What the edit form sends: the whole form, with the minimum as typed. */
  const edit = (over: Record<string, unknown> = {}) => ({ ...taskInput({ requiredWorkers: 2, payableAmount: 10 }), ...over });
  return { id, edit };
}

describe("PUT /api/v1/tasks/[id] and minSeconds", () => {
  it("the edit form's schema is the create form's schema: the same limits for the same field", () => {
    for (const ok of [undefined, 0, 1, 120, 3600]) expect(taskSchema.safeParse({ ...taskInput(), minSeconds: ok }).success, String(ok)).toBe(true);
    for (const bad of [-1, 3601, 1.5, "60", null]) expect(taskSchema.safeParse({ ...taskInput(), minSeconds: bad }).success, String(bad)).toBe(false);
  });

  it("stores a new minimum, shows it on GET, and an empty box (0) removes it", async () => {
    const { id, edit } = await setup();
    expect((await Task.findById(id).lean())?.minSeconds).toBe(0);
    expect((await put(id, edit({ minSeconds: 120 }))).status).toBe(200);
    expect((await Task.findById(id).lean())?.minSeconds).toBe(120);
    const shown = await (await GET(new NextRequest("https://app.test/x"), ctx(id))).json();
    expect(shown.minSeconds).toBe(120);
    expect((await put(id, edit({ minSeconds: 0 }))).status).toBe(200);
    expect((await Task.findById(id).lean())?.minSeconds).toBe(0);
  });

  it("a minimum added by an edit is enforced on submissions, and removing it lifts it", async () => {
    const { id, edit } = await setup();
    const worker = await createUser(0);
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
    const submit = () => submitWork({ taskId: id, worker: { id: String(worker._id), name: "W", email: worker.email }, data: { details: "Done, here are the details.", proofLinks: ["https://example.com/p"] } });
    await put(id, edit({ minSeconds: 120 }));
    expect(await submit()).toMatchObject({ ok: false, reason: "too_fast" });
    await put(id, edit({ minSeconds: 0 }));
    expect((await submit()).ok).toBe(true);
  });

  it("leaves the minimum alone when the request does not mention it", async () => {
    const { id, edit } = await setup(90);
    expect((await put(id, edit({ title: "A new title here" }))).status).toBe(200);
    const row = await Task.findById(id).lean();
    expect(row?.title).toBe("A new title here");
    expect(row?.minSeconds).toBe(90);
  });

  it("refuses values outside 0 to 3600 or not whole, with the field named, and changes nothing", async () => {
    const { id, edit } = await setup(45);
    for (const bad of [-5, 3601, 12.5, "abc"]) {
      const res = await put(id, edit({ minSeconds: bad }));
      expect(res.status, String(bad)).toBe(400);
      expect(Object.keys((await res.json()).error.fieldErrors)).toEqual(["minSeconds"]);
    }
    expect((await Task.findById(id).lean())?.minSeconds).toBe(45);
  });

  it("only the buyer's own task can be edited", async () => {
    const { id, edit } = await setup();
    const other = await createUser(10);
    authMock.mockResolvedValue({ user: { id: String(other._id), role: "buyer" } });
    expect((await put(id, edit({ minSeconds: 30 }))).status).toBe(404);
    expect((await Task.findById(id).lean())?.minSeconds).toBe(0);
  });
});
