import mongoose from "mongoose";
import SupportTicket from "@/models/SupportTicket";
import HelpFeedback from "@/models/HelpFeedback";
import { DECLINE_TEXT, DECLINE_TEXT_BN } from "@/lib/help/answer";
import { maskEmailFields } from "@/lib/privacy";

export const PAGE_SIZE = 20;
type Viewer = Parameters<typeof maskEmailFields>[2];

const page = (v: string | null) => Math.max(1, parseInt(v ?? "1") || 1);

/** Support tickets, newest first. Filter: `status` = open | closed. Emails are masked for a demo admin. */
export async function listTickets(params: URLSearchParams, viewer: Viewer) {
  const p = page(params.get("page"));
  const status = params.get("status");
  const filter: { status?: "open" | "closed" } = status === "open" || status === "closed" ? { status } : {};
  const [rows, total, counts] = await Promise.all([
    SupportTicket.find(filter, { conversation: 0 }).sort({ createdAt: -1, _id: -1 }).skip((p - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    SupportTicket.countDocuments(filter),
    SupportTicket.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  return {
    tickets: maskEmailFields(rows, ["email"], viewer),
    total,
    page: p,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: { open: counts.find((c) => c._id === "open")?.n ?? 0, closed: counts.find((c) => c._id === "closed")?.n ?? 0 },
  };
}

/** One ticket with the attached help chat, or null. */
export async function getTicket(id: string, viewer: Viewer) {
  if (!mongoose.isValidObjectId(id)) return null;
  const row = await SupportTicket.findById(id).lean();
  if (!row) return null;
  return maskEmailFields([row], ["email"], viewer)[0];
}

/**
 * Help-bot feedback, newest first. Filters: `helpful` = yes | no, `answered` = answered | declined.
 * The bot's refusal is stored as the fixed decline sentence, so "declined" means the answer is exactly that text.
 */
export async function listFeedback(params: URLSearchParams) {
  const p = page(params.get("page"));
  const filter: Record<string, unknown> = {};
  const helpful = params.get("helpful");
  if (helpful === "yes") filter.helpful = true;
  if (helpful === "no") filter.helpful = false;
  const answered = params.get("answered");
  if (answered === "declined") filter.answer = { $in: [DECLINE_TEXT, DECLINE_TEXT_BN] };
  if (answered === "answered") filter.answer = { $nin: [DECLINE_TEXT, DECLINE_TEXT_BN] };
  const [rows, total, up, down] = await Promise.all([
    HelpFeedback.find(filter).sort({ createdAt: -1, _id: -1 }).skip((p - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    HelpFeedback.countDocuments(filter),
    HelpFeedback.countDocuments({ helpful: true }),
    HelpFeedback.countDocuments({ helpful: false }),
  ]);
  const feedback = rows.map((r) => ({ ...r, declined: r.answer === DECLINE_TEXT || r.answer === DECLINE_TEXT_BN }));
  return { feedback, total, page: p, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), counts: { helpful: up, notHelpful: down } };
}

/** Sets a ticket open or closed. Returns the before and after status, or null when there is no such ticket. */
export async function setTicketStatus(id: string, status: "open" | "closed") {
  if (!mongoose.isValidObjectId(id)) return null;
  const before = await SupportTicket.findOneAndUpdate({ _id: id }, { $set: { status } }, { returnDocument: "before", projection: { status: 1 } }).lean();
  if (!before) return null;
  return { before: before.status, after: status };
}
