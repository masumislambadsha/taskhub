import mongoose, { Schema, Model } from "mongoose";

export const REFERRAL_STATUSES = ["pending", "qualified", "paid", "blocked"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export interface IReferralDoc {
  _id: mongoose.Types.ObjectId;
  referrerId: mongoose.Types.ObjectId;
  /** One referral per referred account, ever: it is set at sign-up and cannot be changed. */
  referredId: mongoose.Types.ObjectId;
  referredRole: "worker" | "buyer";
  status: ReferralStatus;
  /** Why it will never pay (shared device, flagged account, monthly cap...). Never shown to the users. */
  blockReason?: string;
  qualifiedAt?: Date;
  /** The reward is paid no earlier than this (a 7-day hold after qualifying). */
  payableAt?: Date;
  paidAt?: Date;
  /** Coins each side received. */
  rewardCoins?: number;
  createdAt: Date;
}

const ReferralSchema = new Schema<IReferralDoc>(
  {
    referrerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    referredId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    referredRole: { type: String, enum: ["worker", "buyer"], required: true },
    status: { type: String, enum: REFERRAL_STATUSES, default: "pending" },
    blockReason: { type: String },
    qualifiedAt: { type: Date },
    payableAt: { type: Date },
    paidAt: { type: Date },
    rewardCoins: { type: Number },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { collection: "referrals", versionKey: false },
);
ReferralSchema.index({ status: 1, payableAt: 1 });
ReferralSchema.index({ referrerId: 1, createdAt: -1 });

const Referral: Model<IReferralDoc> = mongoose.models.Referral || mongoose.model<IReferralDoc>("Referral", ReferralSchema);
export default Referral;
