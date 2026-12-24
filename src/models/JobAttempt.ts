import mongoose, { Schema, Model } from "mongoose";

/**
 * How often the web app has tried an AI check on one item without a queue (src/lib/jobs/ai.ts). BullMQ counts attempts
 * itself; without it an item whose check always fails would be sent to the model again on every run. The document goes
 * away when the check succeeds, and MongoDB removes the rest after a few days.
 */
export interface IJobAttemptDoc {
  /** "<job>:<item id>", for example "ai-proof-check:66f0...". */
  _id: string;
  attempts: number;
  lastAt: Date;
  expireAt: Date;
}

const JobAttemptSchema = new Schema<IJobAttemptDoc>(
  {
    _id: { type: String, required: true },
    attempts: { type: Number, required: true },
    lastAt: { type: Date, required: true },
    expireAt: { type: Date, required: true },
  },
  { collection: "job_attempts", versionKey: false },
);
JobAttemptSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

const JobAttempt: Model<IJobAttemptDoc> = mongoose.models.JobAttempt || mongoose.model<IJobAttemptDoc>("JobAttempt", JobAttemptSchema);
export default JobAttempt;
