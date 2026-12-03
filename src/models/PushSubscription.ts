import mongoose, { Schema, Model } from "mongoose";

export interface IPushSubscriptionDoc {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  /** The push service URL for one browser on one device. Unique. */
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
  createdAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscriptionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { type: new Schema({ p256dh: { type: String, required: true }, auth: { type: String, required: true } }, { _id: false }), required: true },
    userAgent: { type: String, maxlength: 300 },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "push_subscriptions", versionKey: false },
);

const PushSubscription: Model<IPushSubscriptionDoc> =
  mongoose.models.PushSubscription || mongoose.model<IPushSubscriptionDoc>("PushSubscription", PushSubscriptionSchema);
export default PushSubscription;
