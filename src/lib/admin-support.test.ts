import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog";
import SupportTicket from "@/models/SupportTicket";
import HelpFeedback from "@/models/HelpFeedback";
import { DECLINE_TEXT, DECLINE_TEXT_BN } from "@/lib/help/answer";
import { startTestDb } from "@/lib/payments/test-utils";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
const mailed = vi.hoisted(() => [] as Array<{ to: string; subject: string; html: string }>);
vi.mock("@/lib/email", () => ({ sendRawEmail: async (m: { to: string; subject: string; html: string }) => void mailed.push(m) }));

import { GET as ticketsGet } from "@/app/api/v1/admin/support/tickets/route";
import { GET as ticketGet, PATCH as ticketPatch } from "@/app/api/v1/admin/support/tickets/[id]/route";
import { POST as replyPost } from "@/app/api/v1/admin/support/tickets/[id]/reply/route";
import Outbox from "@/models/Outbox";
import { GET as myTicketsGet } from "@/app/api/v1/help/ticket/route";
import User from "@/models/User";
import { GET as feedbackGet } from "@/app/api/v1/admin/support/feedback/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_admin_support_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([SupportTicket.deleteMany({}), HelpFeedback.deleteMany({})]);
});

const as = (role: string | null) => authMock.mockResolvedValue(role ? { user: { id: "6b0000000000000000000a01", role } } : null);
const uid = new mongoose.Types.ObjectId();
const url = (p: string) => `https://app.test/api/v1/admin/support/${p}`;
const tickets = (qs = "") => ticketsGet(new NextRequest(url(`tickets${qs}`)));
const feedback = (qs = "") => feedbackGet(new NextRequest(url(`feedback${qs}`)));
const ctx = (id: unknown) => ({ params: Promise.resolve({ id: String(id) }) });
const patch = (id: unknown, body: unknown) =>
  ticketPatch(new NextRequest(url("tickets/x"), { method: "PATCH", body: JSON.stringify(body) }), ctx(id));

async function seedTickets(n: number) {
  for (let i = 0; i < n; i++) {
    await SupportTicket.create({
      userId: uid,
      email: `person${i}@example.test`,
      message: `message ${i}`,
      status: i % 2 === 0 ? "open" : "closed",
      conversation: [{ role: "user", text: "how do I withdraw?" }],
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    });
  }
}

describe("admin support tickets", () => {
  it("is for admins; anonymous gets 401", async () => {
    as(null);
    expect((await tickets()).status).toBe(401);
    as("worker");
    expect((await tickets()).status).toBe(401);
  });

  it("lists newest first, 20 a page, with counts, and filters by status", async () => {
    await seedTickets(25);
    as("admin");
    const body = await (await tickets()).json();
    expect(body.total).toBe(25);
    expect(body.pages).toBe(2);
    expect(body.tickets).toHaveLength(20);
    expect(body.tickets[0].message).toBe("message 24");
    expect(body.tickets[0].conversation).toBeUndefined();
    expect(body.counts).toEqual({ open: 13, closed: 12 });
    const page2 = await (await tickets("?page=2")).json();
    expect(page2.tickets.map((t: { message: string }) => t.message)).toEqual(["message 4", "message 3", "message 2", "message 1", "message 0"]);
    const closed = await (await tickets("?status=closed")).json();
    expect(closed.total).toBe(12);
    expect(closed.tickets.every((t: { status: string }) => t.status === "closed")).toBe(true);
  });

  it("shows emails to an admin and masks them for the demo admin, list and detail", async () => {
    await seedTickets(1);
    const [row] = await SupportTicket.find().lean();
    as("admin");
    expect((await (await tickets()).json()).tickets[0].email).toBe("person0@example.test");
    as("demo_admin");
    expect((await (await tickets()).json()).tickets[0].email).toBe("p•••@example.test");
    const detail = await (await ticketGet(new NextRequest(url("tickets/x")), ctx(row._id))).json();
    expect(detail.ticket.email).toBe("p•••@example.test");
    expect(detail.ticket.conversation).toHaveLength(1);
  });

  it("returns 404 for an unknown or malformed ticket id", async () => {
    as("admin");
    expect((await ticketGet(new NextRequest(url("tickets/x")), ctx(new mongoose.Types.ObjectId()))).status).toBe(404);
    expect((await ticketGet(new NextRequest(url("tickets/x")), ctx("nope"))).status).toBe(404);
    expect((await patch("nope", { status: "closed" })).status).toBe(404);
  });

  it("marks a ticket resolved and open again, each change audit-logged with before and after", async () => {
    await seedTickets(1);
    const [row] = await SupportTicket.find().lean();
    as("admin");
    expect((await patch(row._id, { status: "closed" })).status).toBe(200);
    expect((await SupportTicket.findById(row._id).lean())?.status).toBe("closed");
    expect((await patch(row._id, { status: "open" })).status).toBe(200);
    expect((await SupportTicket.findById(row._id).lean())?.status).toBe("open");
    const logs = await AuditLog.find({ action: "support.ticket_status" }).sort("createdAt").lean();
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ targetType: "support_ticket", targetId: String(row._id), before: { status: "open" }, after: { status: "closed" } });
  });

  it("refuses the demo admin, bad bodies, and leaves no audit entry", async () => {
    await seedTickets(1);
    const [row] = await SupportTicket.find().lean();
    as("demo_admin");
    expect((await patch(row._id, { status: "closed" })).status).toBe(403);
    as("admin");
    expect((await patch(row._id, { status: "deleted" })).status).toBe(400);
    expect((await SupportTicket.findById(row._id).lean())?.status).toBe("open");
    expect(await AuditLog.countDocuments()).toBe(0);
  });
});

describe("admin help feedback", () => {
  async function seed() {
    const q = (answer: string, helpful: boolean, minute: number, question = "q") =>
      HelpFeedback.create({ userId: uid, question, answer, helpful, createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)) });
    await q("Withdrawals take 3 days.", true, 1, "first");
    await q(DECLINE_TEXT, false, 2, "second");
    await q(DECLINE_TEXT_BN, false, 3, "third");
    await q("Levels need 10 approvals.", false, 4, "fourth");
  }

  it("lists newest first with counts, and the declined flag", async () => {
    await seed();
    as("demo_admin");
    const body = await (await feedback()).json();
    expect(body.feedback.map((f: { question: string }) => f.question)).toEqual(["fourth", "third", "second", "first"]);
    expect(body.feedback.map((f: { declined: boolean }) => f.declined)).toEqual([false, true, true, false]);
    expect(body.counts).toEqual({ helpful: 1, notHelpful: 3 });
  });

  it("filters by helpful and by answered or declined, alone and together", async () => {
    await seed();
    as("admin");
    const qs = async (s: string) => (await (await feedback(s)).json()).feedback.map((f: { question: string }) => f.question);
    expect(await qs("?helpful=yes")).toEqual(["first"]);
    expect(await qs("?helpful=no")).toEqual(["fourth", "third", "second"]);
    expect(await qs("?answered=declined")).toEqual(["third", "second"]);
    expect(await qs("?answered=answered")).toEqual(["fourth", "first"]);
    expect(await qs("?answered=answered&helpful=no")).toEqual(["fourth"]);
  });

  it("is for admins only", async () => {
    as(null);
    expect((await feedback()).status).toBe(401);
  });
});

describe("admin reply to a support ticket", () => {
  const reply = (id: unknown, body: unknown) => replyPost(new NextRequest(url("tickets/x/reply"), { method: "POST", body: JSON.stringify(body) }), ctx(id));
  const open = () => SupportTicket.create({ userId: uid, email: "person@example.test", message: "help me", status: "open" });

  it("stores the reply, notifies the user once and writes an audit entry without the text", async () => {
    await Outbox.deleteMany({});
    await AuditLog.collection.deleteMany({});
    const t = await open();
    as("admin");
    const res = await reply(t._id, { message: "  We fixed it.  " });
    expect(res.status).toBe(200);
    const stored = await SupportTicket.findById(t._id).lean();
    expect(stored?.replies).toHaveLength(1);
    expect(stored?.replies[0].message).toBe("We fixed it.");
    const rows = await Outbox.find({ type: "notification" }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].payload).toMatchObject({ toUserId: String(uid), toEmail: "person@example.test", key: "supportReply", params: { reply: "We fixed it." } });
    // The reply is also emailed once, in the user's language (English here), with the text escaped.
    const emails = await Outbox.find({ type: "email" }).lean();
    expect(emails).toHaveLength(1);
    expect(emails[0].payload).toMatchObject({ to: "person@example.test", subject: "We replied to your TaskHub support request" });
    expect(mailed).toHaveLength(1);
    expect(mailed[0]).toMatchObject({ to: "person@example.test" });
    expect(mailed[0].html).toContain("We fixed it.");
    const audit = await AuditLog.findOne({ action: "support.ticket_reply", targetId: String(t._id) }).lean();
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit)).not.toContain("We fixed it.");
  });

  it("emails in Bangla for a Bangla user and escapes HTML in the reply", async () => {
    mailed.length = 0;
    const bn = await User.create({ name: "বাংলা", email: "bn@example.test", role: "worker", locale: "bn" });
    const t = await SupportTicket.create({ userId: bn._id, email: "bn@example.test", message: "সাহায্য", status: "open" });
    as("admin");
    expect((await reply(t._id, { message: "<b>hi</b> & bye" })).status).toBe(200);
    expect(mailed).toHaveLength(1);
    expect(mailed[0].subject).toBe("আপনার TaskHub সাপোর্ট অনুরোধের উত্তর দেওয়া হয়েছে");
    expect(mailed[0].html).toContain("&lt;b&gt;hi&lt;/b&gt; &amp; bye");
    expect(mailed[0].html).not.toContain("<b>hi</b>");
  });

  it("refuses non-admins, the demo admin, bad text, closed and missing tickets", async () => {
    await Outbox.deleteMany({});
    const t = await open();
    as("worker");
    expect((await reply(t._id, { message: "hello" })).status).toBe(401);
    as("demo_admin");
    expect((await reply(t._id, { message: "hello" })).status).toBe(403);
    as("admin");
    const short = await reply(t._id, { message: " a " });
    expect(short.status).toBe(400);
    expect((await short.json()).code).toBe("SUPPORT_REPLY_INVALID");
    expect((await reply(t._id, { message: "x".repeat(2001) })).status).toBe(400);
    expect((await reply(t._id, null)).status).toBe(400);
    expect((await reply(new mongoose.Types.ObjectId(), { message: "hello" })).status).toBe(404);
    expect((await reply("nope", { message: "hello" })).status).toBe(404);
    await SupportTicket.updateOne({ _id: t._id }, { status: "closed" });
    const closed = await reply(t._id, { message: "hello" });
    expect(closed.status).toBe(409);
    expect((await closed.json()).code).toBe("TICKET_CLOSED");
    expect((await SupportTicket.findById(t._id).lean())?.replies).toHaveLength(0);
    expect(await Outbox.countDocuments({})).toBe(0);
  });
});

describe("the user's own support requests (GET /api/v1/help/ticket)", () => {
  const mine = () => myTicketsGet();
  const asUser = (id: unknown) => authMock.mockResolvedValue({ user: { id: String(id), role: "worker" } });

  it("lists only the caller's tickets, newest first, with replies and without the chat or the admin", async () => {
    const other = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    await SupportTicket.create({ userId: uid, email: "a@example.test", message: "older", conversation: [{ role: "user", text: "secret chat" }], createdAt: new Date(Date.UTC(2026, 0, 1)) });
    await SupportTicket.create({ userId: uid, email: "a@example.test", message: "newer", status: "closed", replies: [{ adminId, message: "Done.", createdAt: new Date(Date.UTC(2026, 0, 3)) }], createdAt: new Date(Date.UTC(2026, 0, 2)) });
    await SupportTicket.create({ userId: other, email: "b@example.test", message: "not yours", replies: [{ adminId, message: "private", createdAt: new Date() }] });
    asUser(uid);
    const res = await mine();
    expect(res.status).toBe(200);
    const { tickets: rows } = await res.json();
    expect(rows.map((r: { message: string }) => r.message)).toEqual(["newer", "older"]);
    expect(rows[0].status).toBe("closed");
    expect(rows[0].replies).toEqual([{ message: "Done.", createdAt: "2026-01-03T00:00:00.000Z" }]);
    expect(rows[1].replies).toEqual([]);
    const text = JSON.stringify(rows);
    expect(text).not.toContain("secret chat");
    expect(text).not.toContain("private");
    expect(text).not.toContain(String(adminId));
  });

  it("needs a session", async () => {
    authMock.mockResolvedValue(null);
    expect((await mine()).status).toBe(401);
  });
});
