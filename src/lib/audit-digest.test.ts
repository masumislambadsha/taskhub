// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import AuditDigest from "@/models/AuditDigest";
import AuditLog from "@/models/AuditLog";
import { startTestDb } from "@/lib/payments/test-utils";
import { sealAuditDays, verifyAuditLog } from "./audit-digest";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { GET as verifyGet } from "@/app/api/v1/admin/audit/verify/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_audit_digest_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  // The model refuses deletes, so the collections are emptied underneath it.
  await AuditLog.collection.deleteMany({});
  await AuditDigest.collection.deleteMany({});
});

const entry = (at: string, action = "user.suspend") =>
  AuditLog.create({ actorId: "a1", actorRole: "admin", action, targetType: "user", targetId: "u1", after: { status: "suspended", n: 1 }, createdAt: new Date(at) });
// Noon in Dhaka on 25 December.
const NOW = new Date("2026-12-25T06:00:00Z");

async function threeDays() {
  await entry("2026-12-22T10:00:00Z");
  await entry("2026-12-24T10:00:00Z");
  await entry("2026-12-24T11:00:00Z", "withdrawal.approve");
  await entry("2026-12-25T05:00:00Z"); // today: not sealed yet
  return sealAuditDays(NOW);
}

describe("fingerprints of the audit log", () => {
  it("seals each ended Dhaka day once, the quiet one too, and finds nothing changed", async () => {
    expect(await threeDays()).toEqual({ sealed: 3 });
    expect((await AuditDigest.find().sort({ date: 1 }).lean()).map((d) => [d.date, d.count])).toEqual([["2026-12-22", 1], ["2026-12-23", 0], ["2026-12-24", 2]]);
    expect(await sealAuditDays(NOW)).toEqual({ sealed: 0 });
    expect(await verifyAuditLog()).toMatchObject({ days: 3, from: "2026-12-22", to: "2026-12-24", changed: [], olderThanFirst: 0 });
  });

  it("waits an hour after midnight before it seals the day", async () => {
    await entry("2026-12-24T10:00:00Z");
    expect(await sealAuditDays(new Date("2026-12-24T18:30:00Z"))).toEqual({ sealed: 0 });
    expect(await sealAuditDays(new Date("2026-12-24T19:00:00Z"))).toEqual({ sealed: 1 });
  });

  it("shows an edited, a removed and a slipped-in entry, and a fingerprint that is gone", async () => {
    await threeDays();
    await AuditLog.collection.updateOne({ action: "withdrawal.approve" }, { $set: { "after.n": 2 } });
    expect((await verifyAuditLog()).changed).toEqual([{ date: "2026-12-24", sealed: 2, now: 2 }]);

    await AuditLog.collection.deleteOne({ createdAt: new Date("2026-12-22T10:00:00Z") });
    await entry("2026-12-23T10:00:00Z");
    await entry("2026-12-01T10:00:00Z");
    const found = await verifyAuditLog();
    expect(found.changed.map((c) => [c.date, c.sealed, c.now])).toEqual([["2026-12-22", 1, 0], ["2026-12-23", 0, 1], ["2026-12-24", 2, 2]]);
    expect(found.olderThanFirst).toBe(1);

    await AuditDigest.collection.deleteOne({ date: "2026-12-23" });
    expect((await verifyAuditLog()).changed).toContainEqual({ date: "2026-12-23", sealed: null, now: 1 });
  });

  it("is refused to the demo admin, like the log", async () => {
    authMock.mockResolvedValue({ user: { id: "665000000000000000000001", role: "demo_admin" } });
    expect((await verifyGet()).status).toBe(403);
    authMock.mockResolvedValue({ user: { id: "665000000000000000000002", role: "admin" } });
    expect((await verifyGet()).status).toBe(200);
  });
});
