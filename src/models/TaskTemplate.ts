import mongoose, { Schema, Document, Model } from "mongoose";

/** A task a buyer saved to reuse. Only the form fields; no money, dates or counts. */
export interface ITaskTemplateDoc extends Document {
  ownerId: mongoose.Types.ObjectId;
  name: string;
  data: {
    title: string;
    details: string;
    category?: string;
    submissionInfo: string;
    payableAmount?: number;
    requiredWorkers?: number;
    minLevel?: number;
    devices?: Array<"mobile" | "desktop">;
  };
  createdAt: Date;
}

const TaskTemplateSchema = new Schema<ITaskTemplateDoc>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, maxlength: 80 },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { collection: "task_templates", timestamps: { createdAt: true, updatedAt: false } },
);
TaskTemplateSchema.index({ ownerId: 1, createdAt: -1 });

const TaskTemplate: Model<ITaskTemplateDoc> =
  mongoose.models.TaskTemplate || mongoose.model<ITaskTemplateDoc>("TaskTemplate", TaskTemplateSchema);
export default TaskTemplate;
