import mongoose, { Schema, Model } from "mongoose";

export interface IWebhookDeliveryDoc {
  _id: mongoose.Types.ObjectId;
  endpointId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  event: string;
  /** What caused it (for example the submission ID and the event), so the same event is queued once per endpoint. */
  eventKey: string;
  payload: Record<string, unknown>;
  /** "delivered" after a 2xx answer; "failed" after a failed attempt (it is retried until the attempts run out). */
  status: "pending" | "delivered" | "failed";
  attempts: number;
  redeliveries: number;
  lastStatus?: number;
  lastError?: string;
  lastAttemptAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
}
const WebhookDeliverySchema = new Schema<IWebhookDeliveryDoc>(
  {
    endpointId: { type: Schema.Types.ObjectId, ref: "WebhookEndpoint", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    event: { type: String, required: true },
    eventKey: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ["pending", "delivered", "failed"], default: "pending" },
    attempts: { type: Number, default: 0 },
    redeliveries: { type: Number, default: 0 },
    lastStatus: { type: Number },
    lastError: { type: String, maxlength: 300 },
    lastAttemptAt: { type: Date },
    deliveredAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "webhook_deliveries", versionKey: false },
);
WebhookDeliverySchema.index({ endpointId: 1, eventKey: 1 }, { unique: true });
WebhookDeliverySchema.index({ userId: 1, createdAt: -1 });
// The log is kept for 30 days.
WebhookDeliverySchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
const WebhookDelivery: Model<IWebhookDeliveryDoc> = mongoose.models.WebhookDelivery || mongoose.model<IWebhookDeliveryDoc>("WebhookDelivery", WebhookDeliverySchema);
export default WebhookDelivery;
