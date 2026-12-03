import mongoose, { Schema, Model } from "mongoose";

export const API_SCOPES = ["tasks:read", "tasks:write", "submissions:read", "submissions:review"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export interface IApiKeyDoc {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  /** The start of the key, for the list: "th_live_ab12". The rest is never stored. */
  prefix: string;
  /** SHA-256 of the whole key. The key itself is shown once, when it is made, and cannot be recovered. */
  keyHash: string;
  scopes: ApiScope[];
  lastUsedAt?: Date;
  revokedAt?: Date;
  createdAt: Date;
}
const ApiKeySchema = new Schema<IApiKeyDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, maxlength: 60 },
    prefix: { type: String, required: true },
    keyHash: { type: String, required: true, unique: true },
    scopes: { type: [String], enum: API_SCOPES, required: true },
    lastUsedAt: { type: Date },
    revokedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "api_keys", versionKey: false },
);
ApiKeySchema.index({ userId: 1, createdAt: -1 });
const ApiKey: Model<IApiKeyDoc> = mongoose.models.ApiKey || mongoose.model<IApiKeyDoc>("ApiKey", ApiKeySchema);
export default ApiKey;
