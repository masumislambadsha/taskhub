// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import AuditLog from "@/models/AuditLog";
import FraudFlag from "@/models/FraudFlag";
import Outbox from "@/models/Outbox";
import { startTestDb } from "@/lib/payments/test-utils";

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { GET } from "./route";
import { PATCH } from "./[id]/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_fraud_routes_test");
  await FraudFlag.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await AuditLog.collection.deleteMany({});
  session.current = { user: { id: new mongoose.Types.ObjectId().toString(), role: "admin" } };
});

const oid = () => new mongoose.Types.ObjectId();
const patch = (id: string, body: unknown) =>
  PATCH(new NextRequest("http://x/api", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });

async function flag(severity: "high" | "medium" = "medium") {
  return FraudFlag.create({
    userId: oid(),
    submissionId: oid(),
    type: "duplicate_proof",
    severity,
    evidence: { otherSubmissionId: oid(), otherUserId: oid(), distance: 2, role: "copy" },
  });
}

describe("fraud flag routes", () => {
  it("only admins can read or review", async () => {
    session.current = { user: { id: oid().toString(), role: "buyer" } };
    expect((await GET(new NextRequest("http://x/api"))).status).toBe(401);
    const f = await flag();
    expect((await patch(String(f._id), { status: "dismissed" })).status).toBe(401);
    session.current = null;
    expect((await GET(new NextRequest("http://x/api"))).status).toBe(401);
    // The read-only demo admin can look but not decide.
    session.current = { user: { id: oid().toString(), role: "demo_admin" } };
    expect((await GET(new NextRequest("http://x/api"))).status).toBe(200);
    expect((await patch(String(f._id), { status: "dismissed" })).status).toBe(403);
    expect((await FraudFlag.findById(f._id).lean())?.status).toBe("open");
  });

  it("lists open flags with the high severity first", async () => {
    await flag("medium");
    await flag("high");
    const body = await (await GET(new NextRequest("http://x/api"))).json();
    expect(body.flags.map((f: { severity: string }) => f.severity)).toEqual(["high", "medium"]);
  });

  it("dismisses once, with an audit entry, and refuses a second review", async () => {
    const f = await flag();
    expect((await patch(String(f._id), { status: "bogus" })).status).toBe(400);
    expect((await patch(String(f._id), { status: "dismissed" })).status).toBe(200);
    const stored = await FraudFlag.findById(f._id).lean();
    expect(stored?.status).toBe("dismissed");
    expect(stored?.reviewedBy).toBeTruthy();
    expect(await AuditLog.countDocuments({ action: "fraud_flag.dismissed", targetId: String(f._id) })).toBe(1);

    expect((await patch(String(f._id), { status: "confirmed" })).status).toBe(404);
    expect((await FraudFlag.findById(f._id).lean())?.status).toBe("dismissed");
    expect(await AuditLog.countDocuments({ targetType: "fraud_flag" })).toBe(1);
    expect((await patch("not-an-id", { status: "dismissed" })).status).toBe(404);
    // A dismissed flag leaves the open queue.
    expect((await (await GET(new NextRequest("http://x/api"))).json()).flags).toHaveLength(0);
  });

  it("a confirmed flag can be taken back, but only by an admin who saw that it was confirmed", async () => {
    const [f, other] = [await flag(), await flag()];
    const id = String(f._id);
    for (const x of [f, other]) expect((await patch(String(x._id), { status: "confirmed" })).status).toBe(200);
    expect((await patch(id, { status: "dismissed" })).status).toBe(404); // looked at the flag while it was open
    for (const body of [{ status: "confirmed", from: "confirmed" }, { status: "confirmed", from: "dismissed" }, { status: "open", from: "confirmed" }]) {
      expect((await patch(id, body)).status).toBe(400);
    }
    expect((await patch(id, { status: "dismissed", from: "confirmed" })).status).toBe(200);
    expect((await AuditLog.findOne({ action: "fraud_flag.dismissed", targetId: id }).lean())?.before).toEqual({ status: "confirmed" });
    const listed = async (status: string) => (await (await GET(new NextRequest(`http://x/api?status=${status}`))).json()).flags.map((x: { _id: string }) => x._id);
    expect([await listed("confirmed"), await listed("dismissed")]).toEqual([[String(other._id)], [id]]);
  });

  it("shows the newest decision first among the reviewed flags", async () => {
    const [first, second] = [await flag("medium"), await flag("high")];
    for (const f of [second, first]) await patch(String(f._id), { status: "confirmed" });
    const { flags } = await (await GET(new NextRequest("http://x/api?status=confirmed"))).json();
    expect(flags.map((f: { _id: string }) => f._id)).toEqual([String(first._id), String(second._id)]);
  });

  it("reviewing the same flag at the same moment records one decision", async () => {
    const f = await flag();
    const results = await Promise.all([patch(String(f._id), { status: "confirmed" }), patch(String(f._id), { status: "dismissed" })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
    expect(await AuditLog.countDocuments({ targetType: "fraud_flag" })).toBe(1);
  });

  it("lists a task policy flag with the task title, the category and the reason", async () => {
    const Task = (await import("@/models/Task")).default;
    const task = await Task.create({
      title: "Five star review please",
      details: "Write a fake review for my shop",
      buyerId: oid(),
      buyerName: "B",
      buyerEmail: "b@x.test",
      requiredWorkers: 1,
      payableAmount: 5,
      completionDate: new Date(),
      submissionInfo: "Screenshot of the review",
    });
    await FraudFlag.create({
      userId: task.buyerId,
      taskId: task._id,
      type: "task_policy",
      severity: "medium",
      evidence: { policyCategory: "fake_reviews", policyReason: "Asks for a fake review.", confidence: 0.8 },
    });
    const body = await (await GET(new NextRequest("http://x/api"))).json();
    expect(body.flags).toHaveLength(1);
    expect(body.flags[0]).toMatchObject({ type: "task_policy", taskTitle: "Five star review please", submission: null, evidence: { policyCategory: "fake_reviews" } });
    const id = body.flags[0]._id;
    expect((await patch(id, { status: "dismissed" })).status).toBe(200);
  });

  it("confirming a task policy flag notifies the buyer once; dismissing or other types do not", async () => {
    const Task = (await import("@/models/Task")).default;
    const mk = async (title: string) => {
      const task = await Task.create({
        title, details: "d", buyerId: oid(), buyerName: "B", buyerEmail: "b@x.test", requiredWorkers: 1,
        payableAmount: 5, completionDate: new Date(), submissionInfo: "s",
      });
      const f = await FraudFlag.create({ userId: task.buyerId, taskId: task._id, type: "task_policy", severity: "medium", evidence: { policyCategory: "fake_reviews", confidence: 0.8 } });
      return { task, f };
    };
    const dismissed = await mk("Dismissed one");
    expect((await patch(String(dismissed.f._id), { status: "dismissed" })).status).toBe(200);
    expect(await Outbox.countDocuments({})).toBe(0);

    const { task, f } = await mk("Fake reviews");
    expect((await patch(String(f._id), { status: "confirmed" })).status).toBe(200);
    expect((await patch(String(f._id), { status: "confirmed" })).status).toBe(404);
    const rows = await Outbox.find({ type: "notification" }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].payload).toMatchObject({ toUserId: String(task.buyerId), toEmail: "b@x.test", key: "taskPolicyConfirmed", params: { task: "Fake reviews" }, type: "warning" });

    await Outbox.deleteMany({});
    const other = await flag();
    expect((await patch(String(other._id), { status: "confirmed" })).status).toBe(200);
    expect(await Outbox.countDocuments({})).toBe(0);
  });
});
