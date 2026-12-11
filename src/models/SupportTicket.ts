import mongoose, { Schema, Model } from "mongoose";

export interface ISupportTicketDoc {
  userId: mongoose.Types.ObjectId;
  email: string;
  message: string;
  /** The help chat the user had, attached so support does not have to ask again. */
  conversation: Array<{ role: "user" | "assistant"; text: string }>;
  /** Admin answers, oldest first. Each one is also sent to the user as a notification. */
  replies: Array<{ adminId: mongoose.Types.ObjectId; message: string; createdAt: Date }>;
  status: "open" | "closed";
  createdAt: Date;
}
const SupportTicketSchema = new Schema<ISupportTicketDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    email: { type: String, required: true },
    message: { type: String, required: true, maxlength: 2000 },
    conversation: { type: [new Schema({ role: { type: String, enum: ["user", "assistant"] }, text: { type: String, maxlength: 4000 } }, { _id: false })], default: [] },
    replies: { type: [new Schema({ adminId: { type: Schema.Types.ObjectId, required: true }, message: { type: String, required: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }, { _id: false })], default: [] },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "support_tickets", versionKey: false },
);
SupportTicketSchema.index({ status: 1, createdAt: 1 });
const SupportTicket: Model<ISupportTicketDoc> = mongoose.models.SupportTicket || mongoose.model<ISupportTicketDoc>("SupportTicket", SupportTicketSchema);
export default SupportTicket;
