import mongoose, { Schema, Model } from "mongoose";

/** The random value one passkey ceremony has to sign. Used once, gone after five minutes. */
export interface IPasskeyChallengeDoc {
  userId: string;
  sid: string;
  purpose: "add" | "verify";
  challenge: string;
  createdAt: Date;
}

export const CHALLENGE_TTL_SECONDS = 5 * 60;

const PasskeyChallengeSchema = new Schema<IPasskeyChallengeDoc>(
  {
    userId: { type: String, required: true },
    sid: { type: String, default: "" },
    purpose: { type: String, required: true },
    challenge: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "passkey_challenges", versionKey: false },
);
PasskeyChallengeSchema.index({ userId: 1, sid: 1, purpose: 1 }, { unique: true });
PasskeyChallengeSchema.index({ createdAt: 1 }, { expireAfterSeconds: CHALLENGE_TTL_SECONDS });

const PasskeyChallenge: Model<IPasskeyChallengeDoc> =
  mongoose.models.PasskeyChallenge || mongoose.model<IPasskeyChallengeDoc>("PasskeyChallenge", PasskeyChallengeSchema);
export default PasskeyChallenge;
