import mongoose, { Schema, Model } from "mongoose";

export interface IHelpFeedbackDoc {
  userId: mongoose.Types.ObjectId;
  question: string;
  answer: string;
  helpful: boolean;
  createdAt: Date;
}
const HelpFeedbackSchema = new Schema<IHelpFeedbackDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    question: { type: String, required: true, maxlength: 600 },
    answer: { type: String, required: true, maxlength: 4000 },
    helpful: { type: Boolean, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "help_feedback", versionKey: false },
);
HelpFeedbackSchema.index({ helpful: 1, createdAt: -1 });
const HelpFeedback: Model<IHelpFeedbackDoc> = mongoose.models.HelpFeedback || mongoose.model<IHelpFeedbackDoc>("HelpFeedback", HelpFeedbackSchema);
export default HelpFeedback;
