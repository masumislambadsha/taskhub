import mongoose from "mongoose";
import SupportTicket, { MAX_FOLLOW_UPS } from "@/models/SupportTicket";
import User from "@/models/User";
import { queueNotification, queueOutbox } from "@/lib/outbox";
import { emailTranslator, localeOfUser } from "@/lib/notification-text";

type Row = {
  _id: mongoose.Types.ObjectId;
  message: string;
  status: "open" | "closed";
  createdAt: Date;
  replies?: Array<{ message: string; createdAt: Date }>;
  followUps?: Array<{ message: string; createdAt: Date }>;
  userSeenAt?: Date | null;
};

/** Replies from support that arrived after the user last opened the ticket. */
export function unreadReplies(row: Pick<Row, "replies" | "userSeenAt">): number {
  const seen = row.userSeenAt ? new Date(row.userSeenAt).getTime() : 0;
  return (row.replies ?? []).filter((r) => new Date(r.createdAt).getTime() > seen).length;
}

/**
 * The shape the user's own pages get. Never the attached chat, never who replied. `thread` is the first
 * message, the user's follow-ups and the replies from support in time order (a follow-up and a reply made in the same
 * millisecond keep the user's first).
 */
export function ticketForUser(row: Row) {
  const replies = (row.replies ?? []).map((r) => ({ message: r.message, createdAt: r.createdAt }));
  const followUps = (row.followUps ?? []).map((f) => ({ message: f.message, createdAt: f.createdAt }));
  const thread = [
    ...followUps.map((m) => ({ from: "user" as const, ...m })),
    ...replies.map((m) => ({ from: "support" as const, ...m })),
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || (a.from === "user" ? -1 : 1));
  return {
    id: String(row._id),
    message: row.message,
    status: row.status,
    createdAt: row.createdAt,
    replies,
    followUps,
    thread,
    unread: unreadReplies(row),
    canReply: row.status === "open" && followUps.length < MAX_FOLLOW_UPS,
  };
}

/** The user's own ticket, or null for a bad id, a missing ticket or someone else's. The attached chat is not loaded. */
export async function findOwnTicket(id: string, userId: string) {
  if (!mongoose.isValidObjectId(id)) return null;
  return SupportTicket.findOne({ _id: id, userId }, { conversation: 0 }).lean();
}

/** Marks every reply on the ticket as read. Returns false when the ticket is not the user's. */
export async function markTicketRead(id: string, userId: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(id)) return false;
  const r = await SupportTicket.updateOne({ _id: id, userId }, { $set: { userSeenAt: new Date() } });
  return r.matchedCount === 1;
}

export type FollowUpResult = { ok: true } | { ok: false; reason: "not_found" | "closed" | "limit" };

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The email an admin gets about a user's follow-up, in the admin's language. The message is escaped; line breaks are kept. */
export function followUpAdminEmail(locale: Parameters<typeof emailTranslator>[0], to: string, ticketId: string, message: string) {
  const t = emailTranslator(locale);
  return {
    to,
    subject: t("supportFollowUp.subject"),
    html: `
      <div style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px;color:#004030;">
        <h1 style="font-size:22px;margin:0 0 12px;">${t("supportFollowUp.title")}</h1>
        <p style="font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(message.slice(0, 500))}</p>
        <p style="font-size:13px;color:rgba(0,64,48,0.6);line-height:1.6;">${t("supportFollowUp.footer", { id: ticketId })}</p>
      </div>`,
  };
}

/**
 * Adds the user's follow-up to their own open ticket. One conditional update checks the owner, the open state and
 * the cap together, so two requests cannot go past the cap. Sending also counts as having read the replies.
 * In the same transaction every active admin gets an in-app notice, and an email for the first follow-up since
 * support last answered (so a user typing five messages in a row sends one email, not five).
 */
export async function addFollowUp(id: string, userId: string, message: string): Promise<FollowUpResult> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };
  const now = new Date();
  const admins = await User.find({ role: "admin", status: { $ne: "suspended" } }, { email: 1 }).lean();
  const adminLocales = await Promise.all(admins.map((a) => localeOfUser(String(a._id))));
  const session = await mongoose.startSession();
  try {
    let done = false;
    await session.withTransaction(async () => {
      done = false;
      const before = await SupportTicket.findOneAndUpdate(
        { _id: id, userId, status: "open", [`followUps.${MAX_FOLLOW_UPS - 1}`]: { $exists: false } },
        { $push: { followUps: { message, createdAt: now } }, $set: { userSeenAt: now } },
        { returnDocument: "before", projection: { replies: 1, followUps: 1, createdAt: 1 }, session },
      ).lean();
      if (!before) return;
      done = true;
      const lastReply = Math.max(0, ...(before.replies ?? []).map((r) => new Date(r.createdAt).getTime()));
      const lastFollowUp = Math.max(0, ...(before.followUps ?? []).map((f) => new Date(f.createdAt).getTime()));
      const emailThis = lastFollowUp <= lastReply;
      for (const [i, admin] of admins.entries()) {
        const key = `support-followup:${id}:${now.getTime()}:${admin._id}`;
        await queueNotification(
          {
            toUserId: String(admin._id),
            toEmail: admin.email,
            message: `A user added a follow-up to a support ticket: ${message.slice(0, 120)}`,
            key: "supportFollowUp",
            params: { message: message.slice(0, 120) },
            actionRoute: "/admin/support",
            type: "info",
          },
          key,
          session,
        );
        if (emailThis) await queueOutbox({ type: "email", payload: followUpAdminEmail(adminLocales[i], admin.email, id, message), idempotencyKey: `support-followup-email:${id}:${now.getTime()}:${admin._id}` }, session);
      }
    });
    if (done) return { ok: true };
  } finally {
    await session.endSession();
  }
  const row = await SupportTicket.findOne({ _id: id, userId }, { status: 1 }).lean();
  if (!row) return { ok: false, reason: "not_found" };
  return { ok: false, reason: row.status === "open" ? "limit" : "closed" };
}
