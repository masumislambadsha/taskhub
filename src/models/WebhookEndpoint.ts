import mongoose, { Schema, Model } from "mongoose";

/** The events that are sent. `task.completed` is sent once, when every slot of a task is taken and every submission on it has been decided. */
export const WEBHOOK_EVENTS = ["submission.created", "submission.approved", "submission.rejected", "task.completed"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface IWebhookEndpointDoc {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  url: string;
  /** The signing secret, encrypted at rest (AES-256-GCM). It is shown once when the endpoint is made. */
  secret: { iv: string; tag: string; data: string };
  events: WebhookEvent[];
  active: boolean;
  createdAt: Date;
}
const WebhookEndpointSchema = new Schema<IWebhookEndpointDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    url: { type: String, required: true, maxlength: 500 },
    secret: { type: new Schema({ iv: String, tag: String, data: String }, { _id: false }), required: true, select: false },
    events: { type: [String], enum: WEBHOOK_EVENTS, required: true },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "webhook_endpoints", versionKey: false },
);
WebhookEndpointSchema.index({ userId: 1, active: 1 });
const WebhookEndpoint: Model<IWebhookEndpointDoc> = mongoose.models.WebhookEndpoint || mongoose.model<IWebhookEndpointDoc>("WebhookEndpoint", WebhookEndpointSchema);
export default WebhookEndpoint;
