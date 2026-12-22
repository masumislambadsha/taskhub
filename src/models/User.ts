import mongoose, { Schema, Document, Model } from "mongoose";

export interface IUserDoc extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  photoUrl?: string;
  about?: string;
  role: "worker" | "buyer" | "admin" | "demo_admin";
  /**
   * Cached balance of the ledger account `user:<id>`. Only
   * `postTransaction` (src/lib/ledger) may change it.
   */
  coins: number;
  /**
   * Set when the user's account was opened in the ledger (an opening entry
   * posted for any coins held before the ledger existed). New users get it at
   * creation.
   */
  ledgerOpenedAt?: Date;
  /** Last time the user was seen online (written by the realtime server). */
  lastSeenAt?: Date;
  /** When true, other people see whether the user is online but never when they were last seen. */
  hideLastSeen?: boolean;
  /** Email with Gmail dots and +tags removed, to catch one inbox signing up twice. */
  emailNormalized?: string;
  /** The code in this user's referral link (roadmap 5.3), made on first use. */
  referralCode?: string;
  /** Who referred this user. Set once at sign-up, never changed. */
  referredBy?: mongoose.Types.ObjectId;
  /** Preferred language ("en" or "bn"); the NEXT_LOCALE cookie follows it. */
  locale?: "en" | "bn";
  /** Which kinds of push notification the user wants (roadmap 5.2). Missing means the defaults. */
  notificationPrefs?: { chat?: boolean; approvals?: boolean; payouts?: boolean; promotions?: boolean };
  /** The worker's taste vector for "Recommended for you" (roadmap 4.1). */
  /** Days (Asia/Dhaka) in a row with an approved submission (roadmap 5.4). */
  streak?: { current: number; longest: number; lastActiveDate: string; computedAt: Date };
  recoProfile?: { vector: number[]; model: string; computedAt: Date };
  /**
   * Worker verification (roadmap 3.7). Only meaningful for workers. A worker with no value
   * (an account from before verification existed) counts as approved; new worker sign-ups
   * start "unverified".
   */
  workerStatus?: "unverified" | "pending" | "approved" | "rejected";
  workerReviewedBy?: string;
  workerReviewedAt?: Date;
  workerRejectionReason?: string;
  /** Written on every submission so two of a worker's submissions at once conflict and the daily cap is exact. */
  lastSubmitAt?: Date;
  /** Set when the owner proved the address (a reset link they received, or a Google sign-in). Sign-up does not check it. */
  emailProvedAt?: Date;
  /**
   * When the owner clicked the emailed link (or Google or a reset link proved the address). Until then an account made
   * with a password cannot earn, withdraw or top up and has not received its sign-up bonus (src/lib/email-verification.ts).
   */
  emailVerifiedAt?: Date;
  /**
   * Set at password sign-up from the day verification shipped. An account without this flag and without `emailVerifiedAt`
   * is older than verification and counts as verified, so a deploy never locks anyone out before the backfill has run.
   */
  emailVerificationRequired?: boolean;
  /** Sessions and mobile tokens issued before this moment are no longer accepted. */
  tokensInvalidBefore?: Date;
  /** Written by every withdrawal request so two requests from one worker cannot both pass the daily and weekly limits. */
  lastWithdrawRequestAt?: Date;
  /** The worker trust score (roadmap 3.4), recomputed by `ensureTrust` and the nightly sweep. */
  trust?: { score: number; level: 0 | 1 | 2 | 3; components: Record<string, number>; capped: boolean; computedAt: Date };
  /** One entry per day at most, for the chart; the newest 90 are kept. */
  trustHistory?: Array<{ score: number; level: number; at: Date }>;
  status: "active" | "suspended";
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDoc>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String },
    photoUrl: { type: String },
    about: { type: String },
    role: {
      type: String,
      enum: ["worker", "buyer", "admin", "demo_admin"],
      default: "worker",
    },
    coins: { type: Number, default: 0 },
    ledgerOpenedAt: { type: Date },
    lastSeenAt: { type: Date },
    hideLastSeen: { type: Boolean, default: false },
    emailNormalized: { type: String },
    referralCode: { type: String },
    referredBy: { type: Schema.Types.ObjectId, ref: "User" },
    locale: { type: String, enum: ["en", "bn"] },
    notificationPrefs: {
      type: new Schema({ chat: Boolean, approvals: Boolean, payouts: Boolean, promotions: Boolean }, { _id: false }),
    },
    recoProfile: { type: Schema.Types.Mixed, select: false },
    streak: { type: Schema.Types.Mixed },
    workerStatus: { type: String, enum: ["unverified", "pending", "approved", "rejected"] },
    workerReviewedBy: { type: String },
    workerReviewedAt: { type: Date },
    workerRejectionReason: { type: String },
    lastSubmitAt: { type: Date },
    emailProvedAt: { type: Date },
    emailVerifiedAt: { type: Date },
    emailVerificationRequired: { type: Boolean },
    tokensInvalidBefore: { type: Date },
    lastWithdrawRequestAt: { type: Date },
    trust: {
      type: new Schema(
        {
          score: { type: Number, required: true },
          level: { type: Number, enum: [0, 1, 2, 3], required: true },
          components: { type: Schema.Types.Mixed },
          capped: { type: Boolean, default: false },
          computedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
    },
    trustHistory: [{ _id: false, score: Number, level: Number, at: Date }],
    status: { type: String, enum: ["active", "suspended"], default: "active" },
  },
  { timestamps: true },
);

// The leaderboard: active workers by coins, highest first.
UserSchema.index({ role: 1, status: 1, coins: -1 });
// A referral code identifies one user. Only users that have one take part.
UserSchema.index({ referralCode: 1 }, { unique: true, partialFilterExpression: { referralCode: { $type: "string" } } });
// The nightly trust recompute: workers whose score is oldest or missing.
UserSchema.index({ role: 1, status: 1, "trust.computedAt": 1 });
// One account per inbox. Only accounts that have the field take part, so older accounts are unaffected.
UserSchema.index({ emailNormalized: 1 }, { unique: true, partialFilterExpression: { emailNormalized: { $type: "string" } } });

const User: Model<IUserDoc> =
  mongoose.models.User || mongoose.model<IUserDoc>("User", UserSchema);

export default User;
