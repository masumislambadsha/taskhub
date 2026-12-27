import mongoose, { Schema, Model } from "mongoose";

/**
 * One counter of the rate limiter on a deployment without Redis (src/lib/rate-limit-database.ts). `_id` is the name of
 * the limit and a hash of whose attempts it counts, so no email or IP address is kept. MongoDB deletes a counter within
 * about a minute after its window ends.
 */
export interface IRateLimitDoc {
  _id: string;
  count: number;
  resetAt: Date;
}

const RateLimitSchema = new Schema<IRateLimitDoc>(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    resetAt: { type: Date, required: true },
  },
  { collection: "rate_limits", versionKey: false },
);

RateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

const RateLimit: Model<IRateLimitDoc> = mongoose.models.RateLimit || mongoose.model<IRateLimitDoc>("RateLimit", RateLimitSchema);

export default RateLimit;
