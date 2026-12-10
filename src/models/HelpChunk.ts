import mongoose, { Schema, Model } from "mongoose";

export interface IHelpChunkDoc {
  docSlug: string;
  /** The language of the article this chunk came from: content/help/<slug>.md is "en", content/help/bn/<slug>.md is "bn". */
  lang: "en" | "bn";
  docTitle: string;
  heading: string;
  text: string;
  embedding: number[];
  embeddingModel: string;
  /** SHA-256 of the article this chunk came from, so only changed articles are re-embedded. */
  version: string;
  position: number;
}

const HelpChunkSchema = new Schema<IHelpChunkDoc>(
  {
    docSlug: { type: String, required: true },
    lang: { type: String, enum: ["en", "bn"], default: "en", required: true },
    docTitle: { type: String, required: true },
    heading: { type: String, required: true },
    text: { type: String, required: true },
    embedding: { type: [Number], select: false },
    embeddingModel: { type: String, required: true },
    version: { type: String, required: true },
    position: { type: Number, required: true },
  },
  { collection: "help_chunks", versionKey: false },
);
HelpChunkSchema.index({ docSlug: 1, lang: 1, position: 1 }, { unique: true });

const HelpChunk: Model<IHelpChunkDoc> = mongoose.models.HelpChunk || mongoose.model<IHelpChunkDoc>("HelpChunk", HelpChunkSchema);
export default HelpChunk;
