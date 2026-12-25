import mongoose, { Schema, Document, Model } from "mongoose";

export interface ITaskDoc extends Document {
  title: string;
  details: string;
  category?: string;
  minLevel?: number;
  /** Where the task may be done: empty or missing means any device. */
  devices?: Array<"mobile" | "desktop">;
  /** Seconds a worker must have had the task open before submitting (0 = no minimum). */
  minSeconds?: number;
  buyerId: mongoose.Types.ObjectId;
  buyerName: string;
  buyerEmail: string;
  requiredWorkers: number;
  filledWorkers: number;
  payableAmount: number;
  completionDate: Date;
  submissionInfo: string;
  imageUrl?: string;
  /** The buyer started from an AI-written draft (internal; the buyer still reviewed and posted it). */
  draftedWithAI?: boolean;
  /** Machine translations of the three texts, kept per language (`translateTask`). Not selected by default. */
  translations?: Partial<Record<"en" | "bn", { hash: string; title: string; details: string; submissionInfo: string }>>;
  /** Semantic search (roadmap 4.1): the vector, the model that made it, and when. */
  embedding?: number[];
  embeddingModel?: string;
  embeddedAt?: Date;
  status: "open" | "closed" | "blocked" | "archived";
  /**
   * Set when the buyer deleted the task and the coins for its unfilled slots
   * were refunded from escrow (or, for tasks archived before the ledger, when
   * the ledger assumed they were). From then on the task's open slots are no
   * longer backed by escrow.
   */
  escrowReleasedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITaskDoc>(
  {
    title: { type: String, required: true },
    details: { type: String, required: true },
    category: { type: String },
    /** The lowest worker trust level that may take the task (0 = anyone). */
    minLevel: { type: Number, enum: [0, 1, 2, 3], default: 0 },
    devices: { type: [String], enum: ["mobile", "desktop"], default: undefined },
    minSeconds: { type: Number, min: 0, max: 3600, default: 0 },
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    buyerName: { type: String, required: true },
    buyerEmail: { type: String, required: true },
    requiredWorkers: { type: Number, required: true, min: 1 },
    filledWorkers: { type: Number, default: 0 },
    payableAmount: { type: Number, required: true, min: 1 },
    completionDate: { type: Date, required: true },
    submissionInfo: { type: String, required: true },
    imageUrl: { type: String },
    draftedWithAI: { type: Boolean },
    translations: { type: Schema.Types.Mixed, select: false },
    embedding: { type: [Number], select: false },
    embeddingModel: { type: String },
    embeddedAt: { type: Date },
    status: {
      type: String,
      enum: ["open", "closed", "blocked", "archived"],
      default: "open",
    },
    escrowReleasedAt: { type: Date },
  },
  { timestamps: true },
);

// The public task list filters on status (and often category) and sorts newest
// first; a buyer's own list filters on buyerId. Measured in docs/performance.md.
TaskSchema.index({ status: 1, createdAt: -1 });
TaskSchema.index({ status: 1, category: 1, createdAt: -1 });
TaskSchema.index({ buyerId: 1, createdAt: -1 });

const Task: Model<ITaskDoc> =
  mongoose.models.Task || mongoose.model<ITaskDoc>("Task", TaskSchema);

export default Task;
