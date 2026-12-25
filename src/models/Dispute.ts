import mongoose, { Schema, Model } from "mongoose";

export const DISPUTE_STATUSES = [
  "open",
  "under_review",
  "resolved_worker",
  "resolved_buyer",
  "withdrawn",
] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];
export const ACTIVE_DISPUTE_STATUSES: DisputeStatus[] = ["open", "under_review"];

/**
 * The appeals of workers, without the checks the platform started by itself. Only these count for or against a worker.
 * (`openedBy` is missing on appeals from before it existed.)
 */
export const OPENED_BY_WORKER = { openedBy: { $ne: "system" as const } };

export interface IDisputeDoc {
  _id: mongoose.Types.ObjectId;
  submissionId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  workerId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  status: DisputeStatus;
  /** `system`: an admin checks the rejection without an appeal, because many earlier ones of this buyer were overturned. */
  openedBy?: "worker" | "system";
  /** Empty while the worker has not added their side to a check that the system opened. */
  workerStatement: string;
  /** When the worker added their side to such a check. */
  workerStatementAt?: Date;
  /** Extra screenshots the worker adds to the appeal (image URLs). */
  workerEvidence: string[];
  buyerStatement?: string;
  buyerStatementAt?: Date;
  adminId?: string;
  adminNote?: string;
  /** Set once admins have been told this dispute is older than 48 hours. */
  slaNotifiedAt?: Date;
  createdAt: Date;
  resolvedAt?: Date;
}

const DisputeSchema = new Schema<IDisputeDoc>(
  {
    // One dispute per submission, ever.
    submissionId: { type: Schema.Types.ObjectId, ref: "Submission", required: true, unique: true },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
    workerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: DISPUTE_STATUSES, default: "open" },
    openedBy: { type: String, enum: ["worker", "system"], default: "worker" },
    workerStatement: { type: String, default: "", required: function (this: IDisputeDoc) { return this.openedBy !== "system"; } },
    workerStatementAt: { type: Date },
    workerEvidence: { type: [String], default: [] },
    buyerStatement: { type: String },
    buyerStatementAt: { type: Date },
    adminId: { type: String },
    adminNote: { type: String },
    slaNotifiedAt: { type: Date },
    createdAt: { type: Date, default: Date.now, immutable: true },
    resolvedAt: { type: Date },
  },
  { versionKey: false },
);

DisputeSchema.index({ status: 1, createdAt: 1 });
DisputeSchema.index({ workerId: 1, status: 1 });
DisputeSchema.index({ buyerId: 1, status: 1 });

const Dispute: Model<IDisputeDoc> =
  mongoose.models.Dispute || mongoose.model<IDisputeDoc>("Dispute", DisputeSchema);

export default Dispute;
