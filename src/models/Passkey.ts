import mongoose, { Schema, Model } from "mongoose";

/** A passkey an admin added next to the authenticator app (roadmap 1.6). Only the public key is here. */
export interface IPasskeyDoc {
  _id: mongoose.Types.ObjectId;
  userId: string;
  credentialId: string;
  publicKey: Buffer;
  counter: number;
  transports: string[];
  name: string;
  createdAt: Date;
  lastUsedAt?: Date;
}

const PasskeySchema = new Schema<IPasskeyDoc>(
  {
    userId: { type: String, required: true },
    credentialId: { type: String, required: true },
    publicKey: { type: Buffer, required: true },
    counter: { type: Number, required: true },
    transports: { type: [String], default: [] },
    name: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    lastUsedAt: Date,
  },
  { collection: "passkeys", versionKey: false },
);
PasskeySchema.index({ credentialId: 1 }, { unique: true });
PasskeySchema.index({ userId: 1 });

const Passkey: Model<IPasskeyDoc> = mongoose.models.Passkey || mongoose.model<IPasskeyDoc>("Passkey", PasskeySchema);
export default Passkey;
