import mongoose, { Schema, Model } from "mongoose";

/** The fingerprint of one Dhaka day of the audit log, taken once after the day ended (roadmap 1.5). */
export interface IAuditDigestDoc {
  _id: mongoose.Types.ObjectId;
  /** The day, as YYYY-MM-DD in Dhaka. */
  date: string;
  count: number;
  /** SHA-256 over the day's entries in order. */
  digest: string;
  createdAt: Date;
}

const AuditDigestSchema = new Schema<IAuditDigestDoc>(
  {
    date: { type: String, required: true },
    count: { type: Number, required: true },
    digest: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { collection: "audit_digests", versionKey: false },
);
AuditDigestSchema.index({ date: 1 }, { unique: true });

const AuditDigest: Model<IAuditDigestDoc> =
  mongoose.models.AuditDigest || mongoose.model<IAuditDigestDoc>("AuditDigest", AuditDigestSchema);
export default AuditDigest;
