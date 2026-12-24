import mongoose, { Schema, Model } from "mongoose";

/**
 * What the web app remembers between two runs of the background jobs when there is no worker process
 * (src/lib/jobs/runner.ts). One document per runner; the only one is `sweep`.
 */
export interface IJobStateDoc {
  _id: string;
  /** No run starts before this. */
  nextRunAt: Date;
  /** The run holding the lease, and until when. A run that dies leaves it behind; it simply expires. */
  leaseOwner?: string;
  leaseUntil: Date;
  /** Where the next run starts: the first step the last run did not reach. Missing means the first step. */
  nextStep?: string;
  lastStartedAt?: Date;
  lastFinishedAt?: Date;
  /** What the last finished run did, for a person reading the database. */
  lastRun?: {
    trigger: string;
    ms: number;
    steps: Array<{ name: string; ok: boolean; ms: number; error?: string }>;
    notReached: string[];
  };
}

const JobStateSchema = new Schema<IJobStateDoc>(
  {
    _id: { type: String, required: true },
    nextRunAt: { type: Date, required: true },
    leaseOwner: { type: String },
    leaseUntil: { type: Date, required: true },
    nextStep: { type: String },
    lastStartedAt: { type: Date },
    lastFinishedAt: { type: Date },
    lastRun: { type: Schema.Types.Mixed },
  },
  { collection: "job_state", versionKey: false },
);

const JobState: Model<IJobStateDoc> = mongoose.models.JobState || mongoose.model<IJobStateDoc>("JobState", JobStateSchema);
export default JobState;
