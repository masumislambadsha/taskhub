import mongoose, { Schema, Document, Model } from "mongoose";

export const FRAUD_FLAG_TYPES = ["duplicate_proof", "shared_device", "self_dealing", "task_policy"] as const;

export interface IFraudFlagDoc extends Document {
  userId: mongoose.Types.ObjectId;
  /** Set for proof flags; account-level flags (shared device, self-dealing) have none. */
  submissionId?: mongoose.Types.ObjectId;
  /** True for flags about accounts (shared device, self-dealing) rather than one submission. */
  accountLevel?: boolean;
  /** Set for task policy flags (roadmap 3.6): the posted task the AI policy check flagged. */
  taskId?: mongoose.Types.ObjectId;
  type: (typeof FRAUD_FLAG_TYPES)[number];
  severity: "low" | "medium" | "high";
  evidence: {
    otherSubmissionId?: mongoose.Types.ObjectId;
    otherUserId?: mongoose.Types.ObjectId;
    /** Differing bits between the two screenshots' dHashes (0 for byte-identical files). */
    distance?: number;
    sameWorker?: boolean;
    /** Account-level flags: how many accounts share the signal. */
    accounts?: number;
    /** "copy" is the later submission, "original" the earlier one it matches. */
    role?: "copy" | "original";
    /** Duplicate flags: the two screenshots show different usernames (read by the AI proof check), so they may be honest look-alikes. */
    usernamesDiffer?: boolean;
    /** Task policy flags: which rule the model says the task breaks, its reason, and its confidence. */
    policyCategory?: string;
    policyReason?: string;
    confidence?: number;
  };
  status: "open" | "dismissed" | "confirmed";
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
}

const FraudFlagSchema = new Schema<IFraudFlagDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    submissionId: { type: Schema.Types.ObjectId, ref: "Submission" },
    accountLevel: { type: Boolean },
    taskId: { type: Schema.Types.ObjectId, ref: "Task" },
    type: { type: String, enum: FRAUD_FLAG_TYPES, required: true },
    severity: { type: String, enum: ["low", "medium", "high"], required: true },
    evidence: {
      otherSubmissionId: { type: Schema.Types.ObjectId, ref: "Submission" },
      otherUserId: { type: Schema.Types.ObjectId, ref: "User" },
      distance: { type: Number },
      sameWorker: { type: Boolean },
      accounts: { type: Number },
      role: { type: String, enum: ["copy", "original"] },
      usernamesDiffer: { type: Boolean },
      policyCategory: { type: String },
      policyReason: { type: String },
      confidence: { type: Number },
    },
    status: { type: String, enum: ["open", "dismissed", "confirmed"], default: "open" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "fraud_flags", versionKey: false },
);

// One flag per submission and pair, so re-running the check never duplicates, and a dismissed pair never fires again.
FraudFlagSchema.index(
  { submissionId: 1, type: 1, "evidence.otherSubmissionId": 1 },
  { unique: true, partialFilterExpression: { submissionId: { $exists: true } } },
);
// Task policy flags: one per task, so a re-run never duplicates and a dismissed task is not flagged again.
FraudFlagSchema.index({ taskId: 1, type: 1 }, { unique: true, partialFilterExpression: { taskId: { $exists: true } } });
// Account-level flags: one per pair and type. `userId` is the younger account (`flagPairs`), so the pair has one order.
FraudFlagSchema.index(
  { userId: 1, type: 1, "evidence.otherUserId": 1 },
  { unique: true, partialFilterExpression: { accountLevel: true } },
);
// Such a flag is on both accounts (`flagsOn`), so it is also looked up by the other one.
FraudFlagSchema.index({ "evidence.otherUserId": 1 }, { partialFilterExpression: { accountLevel: true } });
FraudFlagSchema.index({ status: 1, createdAt: 1 });
FraudFlagSchema.index({ userId: 1, status: 1 });

const FraudFlag: Model<IFraudFlagDoc> =
  mongoose.models.FraudFlag || mongoose.model<IFraudFlagDoc>("FraudFlag", FraudFlagSchema);

export default FraudFlag;
