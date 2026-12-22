import mongoose from "mongoose";
import SupportTicket, { MAX_FOLLOW_UPS } from "@/models/SupportTicket";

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

/**
 * Adds the user's follow-up to their own open ticket. One conditional update checks the owner, the open state and
 * the cap together, so two requests cannot go past the cap. Sending also counts as having read the replies.
 */
export async function addFollowUp(id: string, userId: string, message: string): Promise<FollowUpResult> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };
  const now = new Date();
  const done = await SupportTicket.updateOne(
    { _id: id, userId, status: "open", [`followUps.${MAX_FOLLOW_UPS - 1}`]: { $exists: false } },
    { $push: { followUps: { message, createdAt: now } }, $set: { userSeenAt: now } },
  );
  if (done.modifiedCount === 1) return { ok: true };
  const row = await SupportTicket.findOne({ _id: id, userId }, { status: 1 }).lean();
  if (!row) return { ok: false, reason: "not_found" };
  return { ok: false, reason: row.status === "open" ? "limit" : "closed" };
}
