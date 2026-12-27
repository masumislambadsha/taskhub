// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import Task from "@/models/Task";
import { createPreLedgerTask, createUser, startTestDb } from "@/lib/payments/test-utils";
import { computeOpenTaskStats, openTaskStats, resetOpenTaskStatsCache } from "./open-tasks";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_open_tasks_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  resetOpenTaskStatsCache();
});

describe("numbers about open tasks", () => {
  it("counts open tasks and the places nobody has taken", async () => {
    const buyer = await createUser();
    await createPreLedgerTask(buyer._id, { requiredWorkers: 5, filledWorkers: 2, payableAmount: 7 });
    await createPreLedgerTask(buyer._id, { requiredWorkers: 3, filledWorkers: 0, payableAmount: 9 });
    for (const status of ["closed", "blocked", "archived"] as const) await createPreLedgerTask(buyer._id, { requiredWorkers: 50, payableAmount: 99, status });
    expect(await computeOpenTaskStats()).toEqual({ open: 2, places: 6, newest: [9, 7] });
  });

  it("gives the rewards of the six newest tasks", async () => {
    const buyer = await createUser();
    for (let i = 1; i <= 8; i++) {
      const t = await createPreLedgerTask(buyer._id, { payableAmount: i });
      await Task.collection.updateOne({ _id: t._id }, { $set: { createdAt: new Date(Date.UTC(2026, 0, i)) } });
    }
    expect((await computeOpenTaskStats()).newest).toEqual([8, 7, 6, 5, 4, 3]);
  });

  it("is zero without tasks, and keeps an answer for a minute", async () => {
    expect(await openTaskStats(0)).toEqual({ open: 0, places: 0, newest: [] });
    const buyer = await createUser();
    await createPreLedgerTask(buyer._id, {});
    expect((await openTaskStats(59_999)).open).toBe(0);
    expect((await openTaskStats(60_000)).open).toBe(1);
  });
});
