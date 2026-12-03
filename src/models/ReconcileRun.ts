import mongoose, { Schema, Model } from "mongoose";

/** One nightly ledger reconciliation (roadmap 1.3). Account IDs and amounts only. */
export interface IReconcileRunDoc {
  _id: mongoose.Types.ObjectId;
  checkedAt: Date;
  ok: boolean;
  /** Balance, escrow, negative-balance and payouts mismatches, plus 1 if a global sum is not 0. */
  mismatches: number;
  counts: { journalTransactions: number; userAccounts: number; ledgerAccounts: number; escrowAccounts: number };
  /** The first few offending account IDs, so the alert points somewhere. */
  sample: string[];
  ms: number;
}

const ReconcileRunSchema = new Schema<IReconcileRunDoc>(
  {
    checkedAt: { type: Date, required: true },
    ok: { type: Boolean, required: true },
    mismatches: { type: Number, required: true },
    counts: { type: Schema.Types.Mixed, required: true },
    sample: { type: [String], default: [] },
    ms: { type: Number, required: true },
  },
  { collection: "reconcile_runs", versionKey: false },
);
ReconcileRunSchema.index({ checkedAt: -1 });

const ReconcileRun: Model<IReconcileRunDoc> =
  mongoose.models.ReconcileRun || mongoose.model<IReconcileRunDoc>("ReconcileRun", ReconcileRunSchema);
export default ReconcileRun;
