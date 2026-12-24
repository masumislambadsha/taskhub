import mongoose, { Schema, Model } from "mongoose";

/**
 * What background work remembers between two runs, one document each (src/lib/jobs/lease.ts):
 * - `sweep`: the run of the web app when there is no worker process (src/lib/jobs/runner.ts).
 * - `demo-tasks`: the optional job that keeps the public demo supplied with tasks (src/lib/jobs/demo-tasks.ts).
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
