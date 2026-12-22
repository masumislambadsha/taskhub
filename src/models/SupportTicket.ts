import mongoose, { Schema, Model } from "mongoose";

export interface ISupportTicketDoc {
  userId: mongoose.Types.ObjectId;
  email: string;
  message: string;
  /** The help chat the user had, attached so support does not have to ask again. */
  conversation: Array<{ role: "user" | "assistant"; text: string }>;
  /** Admin answers, oldest first. Each one is also sent to the user as a notification. */
  replies: Array<{ adminId: mongoose.Types.ObjectId; message: string; createdAt: Date }>;
  /** The user's own later messages on this ticket, oldest first (at most `MAX_FOLLOW_UPS`). */
  followUps: Array<{ message: string; createdAt: Date }>;
  /** When the user last opened the ticket. A reply newer than this is unread. Missing means never. */
  userSeenAt?: Date;
  status: "open" | "closed";
  createdAt: Date;
}

/** Follow-ups one user can add to one ticket. A longer talk is a new ticket. */
export const MAX_FOLLOW_UPS = 20;
const SupportTicketSchema = new Schema<ISupportTicketDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    email: { type: String, required: true },
    message: { type: String, required: true, maxlength: 2000 },
    conversation: { type: [new Schema({ role: { type: String, enum: ["user", "assistant"] }, text: { type: String, maxlength: 4000 } }, { _id: false })], default: [] },
    replies: { type: [new Schema({ adminId: { type: Schema.Types.ObjectId, required: true }, message: { type: String, required: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }, { _id: false })], default: [] },
    followUps: { type: [new Schema({ message: { type: String, required: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }, { _id: false })], default: [] },
    userSeenAt: { type: Date },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "support_tickets", versionKey: false },
);
SupportTicketSchema.index({ status: 1, createdAt: 1 });
const SupportTicket: Model<ISupportTicketDoc> = mongoose.models.SupportTicket || mongoose.model<ISupportTicketDoc>("SupportTicket", SupportTicketSchema);
export default SupportTicket;
