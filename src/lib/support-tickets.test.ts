import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import SupportTicket, { MAX_FOLLOW_UPS } from "@/models/SupportTicket";
import { startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import User from "@/models/User";
import Outbox from "@/models/Outbox";
import { notificationText } from "@/lib/notification-text";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { GET as listGet } from "@/app/api/v1/help/ticket/route";
import { GET as oneGet } from "@/app/api/v1/help/ticket/[id]/route";
import { POST as readPost } from "@/app/api/v1/help/ticket/[id]/read/route";
import { POST as replyPost } from "@/app/api/v1/help/ticket/[id]/reply/route";
import { GET as adminOneGet } from "@/app/api/v1/admin/support/tickets/[id]/route";
import { ticketForUser, unreadReplies } from "@/lib/support-tickets";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_support_tickets_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await SupportTicket.deleteMany({});
  await Outbox.deleteMany({});
  await User.deleteMany({});
  resetMemoryLimits();
});

const me = new mongoose.Types.ObjectId();
const them = new mongoose.Types.ObjectId();
const adminId = new mongoose.Types.ObjectId();
const asUser = (id: unknown) => authMock.mockResolvedValue({ user: { id: String(id), role: "worker" } });
const ctx = (id: unknown) => ({ params: Promise.resolve({ id: String(id) }) });
const post = (path: string, body?: unknown) => new NextRequest(`https://app.test/api/v1/help/ticket/${path}`, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
const reply = (id: unknown, message: unknown) => replyPost(post(`${id}/reply`, { message }), ctx(id));
const seed = (over: Record<string, unknown> = {}) => SupportTicket.create({ userId: me, email: "me@example.test", message: "my first message", ...over });
const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m));

describe("unread replies", () => {
  it("counts replies newer than userSeenAt; all of them when it was never set", () => {
    const replies = [{ message: "a", createdAt: at(1) }, { message: "b", createdAt: at(5) }];
    expect(unreadReplies({ replies, userSeenAt: undefined })).toBe(2);
    expect(unreadReplies({ replies, userSeenAt: at(3) })).toBe(1);
    expect(unreadReplies({ replies, userSeenAt: at(9) })).toBe(0);
    expect(unreadReplies({ replies: [], userSeenAt: undefined })).toBe(0);
  });

  it("builds one thread in time order and never exposes the admin or the chat", () => {
    const t = ticketForUser({
      _id: new mongoose.Types.ObjectId(),
      message: "first",
      status: "open",
      createdAt: at(0),
      replies: [{ message: "support 1", createdAt: at(2) }, { message: "support 2", createdAt: at(6) }],
      followUps: [{ message: "me 1", createdAt: at(4) }],
    });
    expect(t.thread.map((m) => `${m.from}:${m.message}`)).toEqual(["support:support 1", "user:me 1", "support:support 2"]);
    expect(t.unread).toBe(2);
    expect(t.canReply).toBe(true);
  });
});

describe("GET /api/v1/help/ticket and /[id]", () => {
  it("shows the unread count per ticket and in total, and the thread", async () => {
    await seed({ replies: [{ adminId, message: "r1", createdAt: at(1) }, { adminId, message: "r2", createdAt: at(2) }] });
    await seed({ message: "read one", replies: [{ adminId, message: "old", createdAt: at(1) }], userSeenAt: at(5) });
    asUser(me);
    const body = await (await listGet()).json();
    expect(body.unread).toBe(2);
    expect(body.tickets.map((t: { unread: number }) => t.unread).sort()).toEqual([0, 2]);
    expect(JSON.stringify(body)).not.toContain(String(adminId));
  });

  it("another user's ticket is a 404 (same as a missing one) and a bad id is a 404", async () => {
    const t = await seed();
    asUser(them);
    expect((await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).status).toBe(404);
    expect((await oneGet(new NextRequest("https://app.test/x"), ctx("nope"))).status).toBe(404);
    expect((await readPost(post(`${t._id}/read`), ctx(t._id))).status).toBe(404);
    expect((await reply(t._id, "hello there")).status).toBe(404);
    expect((await SupportTicket.findById(t._id).lean())?.followUps).toEqual([]);
    authMock.mockResolvedValue(null);
    expect((await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).status).toBe(401);
    expect((await reply(t._id, "hello there")).status).toBe(401);
  });

  it("reading does not mark it read; the read call does, and a newer reply is unread again", async () => {
    const t = await seed({ replies: [{ adminId, message: "r1", createdAt: at(1) }] });
    asUser(me);
    expect((await (await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json()).ticket.unread).toBe(1);
    expect((await (await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json()).ticket.unread).toBe(1);
    expect((await readPost(post(`${t._id}/read`), ctx(t._id))).status).toBe(200);
    expect((await (await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json()).ticket.unread).toBe(0);
    await SupportTicket.updateOne({ _id: t._id }, { $push: { replies: { adminId, message: "r2", createdAt: new Date(Date.now() + 60_000) } } });
    expect((await (await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json()).ticket.unread).toBe(1);
  });
});

describe("admin notice of a follow-up", () => {
  const mkAdmins = async () => {
    const a1 = await User.create({ name: "a1", email: "a1@example.test", role: "admin" });
    const a2 = await User.create({ name: "a2", email: "a2@example.test", role: "admin", locale: "bn" });
    await User.create({ name: "gone", email: "gone@example.test", role: "admin", status: "suspended" });
    await User.create({ name: "w", email: "w@example.test", role: "worker" });
    return [a1, a2];
  };

  it("notifies every active admin in-app and emails them in their language, escaped, and nobody else", async () => {
    const [a1, a2] = await mkAdmins();
    const t = await seed();
    asUser(me);
    expect((await reply(t._id, "Still <b>broken</b>")).status).toBe(201);
    const notes = await Outbox.find({ type: "notification" }).lean();
    expect(notes.map((n) => String(n.payload.toUserId)).sort()).toEqual([String(a1._id), String(a2._id)].sort());
    expect(notes[0].payload).toMatchObject({ key: "supportFollowUp", actionRoute: "/admin/support" });
    const emails = await Outbox.find({ type: "email" }).lean();
    expect(emails).toHaveLength(2);
    const bySubject = Object.fromEntries(emails.map((e) => [(e.payload as { to: string }).to, e.payload as { subject: string; html: string }]));
    expect(bySubject["a1@example.test"].subject).toBe("A user followed up on a support ticket");
    expect(bySubject["a2@example.test"].subject).toContain("ফলো-আপ");
    expect(bySubject["a1@example.test"].html).toContain("&lt;b&gt;broken&lt;/b&gt;");
    expect(bySubject["a1@example.test"].html).not.toContain("<b>broken");
  });

  it("emails only the first follow-up since support last answered, but notifies on every one", async () => {
    await mkAdmins();
    const t = await seed({ replies: [{ adminId, message: "r1", createdAt: at(1) }] });
    asUser(me);
    await reply(t._id, "first follow-up");
    await new Promise((r) => setTimeout(r, 5));
    await reply(t._id, "second follow-up");
    expect(await Outbox.countDocuments({ type: "notification" })).toBe(4);
    expect(await Outbox.countDocuments({ type: "email" })).toBe(2);
    // A new support reply starts a new round: the next follow-up is emailed again.
    await SupportTicket.updateOne({ _id: t._id }, { $push: { replies: { adminId, message: "r2", createdAt: new Date(Date.now() + 1000) } } });
    await new Promise((r) => setTimeout(r, 5));
    await reply(t._id, "third follow-up");
    expect(await Outbox.countDocuments({ type: "email" })).toBe(4);
  });

  it("queues nothing for a refused follow-up, and works with no admins", async () => {
    await mkAdmins();
    const t = await seed({ status: "closed" });
    asUser(me);
    expect((await reply(t._id, "too late")).status).toBe(409);
    expect(await Outbox.countDocuments({})).toBe(0);
    await User.deleteMany({});
    const open = await seed();
    expect((await reply(open._id, "hello")).status).toBe(201);
    expect(await Outbox.countDocuments({})).toBe(0);
  });

  it("has the notice text in English and Bangla", () => {
    for (const locale of ["en", "bn"] as const) {
      const out = notificationText(locale, "supportFollowUp", { message: "hi" }, "FALLBACK");
      expect(out).not.toBe("FALLBACK");
      expect(out).toContain("hi");
    }
  });
});

describe("POST /api/v1/help/ticket/[id]/reply", () => {
  it("stores the follow-up, trims it, marks the replies read, and the admin sees it", async () => {
    const t = await seed({ replies: [{ adminId, message: "r1", createdAt: at(1) }] });
    asUser(me);
    const res = await reply(t._id, "  It is still stuck.  ");
    expect(res.status).toBe(201);
    const row = await SupportTicket.findById(t._id).lean();
    expect(row?.followUps).toHaveLength(1);
    expect(row?.followUps[0].message).toBe("It is still stuck.");
    expect(row?.userSeenAt).toBeTruthy();
    expect((await (await oneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json()).ticket.unread).toBe(0);
    authMock.mockResolvedValue({ user: { id: String(adminId), role: "admin" } });
    const seen = await (await adminOneGet(new NextRequest("https://app.test/x"), ctx(t._id))).json();
    expect(seen.ticket.followUps).toHaveLength(1);
  });

  it("refuses bad text, a resolved ticket and a full one", async () => {
    const t = await seed();
    asUser(me);
    expect((await reply(t._id, "x")).status).toBe(400);
    expect((await reply(t._id, "y".repeat(2001))).status).toBe(400);
    expect((await replyPost(new NextRequest("https://app.test/x", { method: "POST", body: "{" }), ctx(t._id))).status).toBe(400);
    await SupportTicket.updateOne({ _id: t._id }, { $set: { status: "closed" } });
    const closed = await reply(t._id, "one more thing");
    expect(closed.status).toBe(409);
    expect((await closed.json()).code).toBe("TICKET_CLOSED_FOR_USER");
    await SupportTicket.updateOne({ _id: t._id }, { $set: { status: "open", followUps: Array.from({ length: MAX_FOLLOW_UPS }, (_, i) => ({ message: `m${i}`, createdAt: at(i) })) } });
    const full = await reply(t._id, "one more thing");
    expect(full.status).toBe(409);
    expect((await full.json()).code).toBe("TICKET_FOLLOW_UP_LIMIT");
    expect((await SupportTicket.findById(t._id).lean())?.followUps).toHaveLength(MAX_FOLLOW_UPS);
    expect(ticketForUser((await SupportTicket.findById(t._id).lean())!).canReply).toBe(false);
  });

  it("never goes past the cap when requests arrive together", async () => {
    const t = await seed({ followUps: Array.from({ length: MAX_FOLLOW_UPS - 2 }, (_, i) => ({ message: `m${i}`, createdAt: at(i) })) });
    asUser(me);
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => reply(t._id, `parallel ${i}`)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    expect((await SupportTicket.findById(t._id).lean())?.followUps).toHaveLength(MAX_FOLLOW_UPS);
  });

  it("is limited to 20 follow-up messages an hour per user", async () => {
    const tickets = await Promise.all(Array.from({ length: 2 }, () => seed()));
    asUser(me);
    let ok = 0;
    let limited = 0;
    for (let i = 0; i < 22; i++) {
      const r = await reply(tickets[i % 2]._id, `message number ${i}`);
      if (r.status === 201) ok++;
      if (r.status === 429) limited++;
    }
    expect(ok).toBe(20);
    expect(limited).toBe(2);
  });
});
