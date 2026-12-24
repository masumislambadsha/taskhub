// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import ReconcileRun from "@/models/ReconcileRun";
import { startTestDb } from "@/lib/payments/test-utils";
import { metrics } from "@/lib/metrics";
import { reconcile, type ReconcileReport } from "./reconcile";
import { booksWarning, checkBooks, countMismatches, RECONCILE_EVERY_MS, refreshReconcileMetrics, runNightlyReconcile } from "./nightly-reconcile";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_nightly_reconcile_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await ReconcileRun.deleteMany({});
  await AuditLog.collection.deleteMany({});
});

const clean: ReconcileReport = {
  ok: true, checkedAt: "x", counts: { journalTransactions: 3, userAccounts: 1, ledgerAccounts: 1, escrowAccounts: 0 },
  globalJournalSum: 0, globalCachedSum: 0, balanceMismatches: [], negativeBalances: [], escrowMismatches: [], payoutsMismatch: null, unopened: { users: 0, tasksWithoutEscrow: 0 },
};
const broken: ReconcileReport = { ...clean, ok: false, balanceMismatches: [{ accountId: "user:1", cached: 5, journal: 4 }], escrowMismatches: [{ accountId: "escrow:t1", taskId: "t1", balance: 1, expected: 2 }] };

describe("nightly reconciliation", () => {
  it("counts every kind of mismatch", () => {
    expect(countMismatches(clean)).toBe(0);
    expect(countMismatches(broken)).toBe(2);
    expect(countMismatches({ ...clean, payoutsMismatch: { balance: 1, expected: 2 }, globalJournalSum: 1 })).toBe(2);
  });

  it("runs once a day, stores the result and stays quiet when the books balance", async () => {
    const t0 = new Date("2026-12-03T02:00:00Z");
    const fn = vi.fn(async () => clean);
    expect(await runNightlyReconcile({ now: t0, reconcileFn: fn })).toEqual({ status: "ran", ok: true, mismatches: 0 });
    expect(await runNightlyReconcile({ now: new Date(t0.getTime() + 15 * 60 * 1000), reconcileFn: fn })).toEqual({ status: "skipped" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(await runNightlyReconcile({ now: new Date(t0.getTime() + RECONCILE_EVERY_MS), reconcileFn: fn })).toMatchObject({ status: "ran" });
    expect(await ReconcileRun.countDocuments()).toBe(2);
    expect(await AuditLog.countDocuments({ action: "ledger.reconcile_mismatch" })).toBe(0);
  });

  it("a mismatch is stored, audit-logged and shown by the gauges; nothing is changed", async () => {
    const res = await runNightlyReconcile({ reconcileFn: async () => broken });
    expect(res).toEqual({ status: "ran", ok: false, mismatches: 2 });
    const run = await ReconcileRun.findOne().lean();
    expect(run?.ok).toBe(false);
    expect(run?.sample).toEqual(["user:1", "escrow:t1"]);
    expect(await AuditLog.countDocuments({ action: "ledger.reconcile_mismatch", actorId: "system" })).toBe(1);
    await refreshReconcileMetrics();
    const text = await metrics().registry.metrics();
    expect(text).toMatch(/taskhub_ledger_reconcile_mismatches\{service="web"\} 2/);
    expect(text).toMatch(/taskhub_ledger_reconcile_last_run_timestamp_seconds\{service="web"\} \d{9,}/);
  });

  it("a check that somebody asks for always runs, and the daily one then waits for its day", async () => {
    const t0 = new Date("2026-12-03T02:00:00Z");
    const later = new Date(t0.getTime() + 60_000);
    expect(await runNightlyReconcile({ now: t0, reconcileFn: async () => clean })).toMatchObject({ status: "ran" });
    expect(await checkBooks({ now: later, reconcileFn: async () => clean })).toEqual({ ok: true, mismatches: 0 });
    expect(await ReconcileRun.countDocuments()).toBe(2);
    expect(await runNightlyReconcile({ now: new Date(later.getTime() + 60_000), reconcileFn: async () => clean })).toEqual({ status: "skipped" });
  });

  it("the admin dashboard warns about a mismatch until a check is clean, and when no check ran for two days", async () => {
    const t0 = new Date("2026-12-03T02:00:00Z");
    const hours = (n: number) => new Date(t0.getTime() + n * 3_600_000);
    expect(await booksWarning(t0)).toBeNull();
    await checkBooks({ now: t0, reconcileFn: async () => broken });
    expect(await booksWarning(hours(1))).toEqual({ kind: "mismatch", mismatches: 2, checkedAt: t0 });
    await checkBooks({ now: hours(2), reconcileFn: async () => clean });
    expect(await booksWarning(hours(3))).toBeNull();
    expect(await booksWarning(hours(49))).toBeNull();
    expect(await booksWarning(hours(51))).toMatchObject({ kind: "stale", checkedAt: hours(2) });
  });

  it("runs the real reconciliation on an empty database and reads zero before any run", async () => {
    await refreshReconcileMetrics();
    expect(await metrics().registry.metrics()).toMatch(/taskhub_ledger_reconcile_last_run_timestamp_seconds\{service="web"\} 0/);
    const res = await runNightlyReconcile({ reconcileFn: () => reconcile({ consistent: false }) });
    expect(res).toMatchObject({ status: "ran", ok: true });
  });
});
