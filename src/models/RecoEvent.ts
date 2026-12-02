import mongoose, { Schema, Model } from "mongoose";

export interface IRecoEventDoc {
  userId: mongoose.Types.ObjectId;
  /** Which list the task was shown in. */
  list: "recommended" | "latest";
  taskId: mongoose.Types.ObjectId;
  type: "impression" | "click";
  createdAt: Date;
}

const RecoEventSchema = new Schema<IRecoEventDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    list: { type: String, enum: ["recommended", "latest"], required: true },
    taskId: { type: Schema.Types.ObjectId, required: true },
    type: { type: String, enum: ["impression", "click"], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "reco_events", versionKey: false },
);
RecoEventSchema.index({ list: 1, type: 1, createdAt: -1 });
// Kept for 90 days: enough to compare the two lists.
RecoEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

const RecoEvent: Model<IRecoEventDoc> = mongoose.models.RecoEvent || mongoose.model<IRecoEventDoc>("RecoEvent", RecoEventSchema);
export default RecoEvent;
