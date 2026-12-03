import mongoose, { Schema, Model } from "mongoose";

export interface IUserBadgeDoc {
  userId: mongoose.Types.ObjectId;
  badge: string;
  awardedAt: Date;
}
const UserBadgeSchema = new Schema<IUserBadgeDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    badge: { type: String, required: true },
    awardedAt: { type: Date, required: true, default: Date.now },
  },
  { collection: "user_badges", versionKey: false },
);
// One of each badge per user, so evaluating again never awards twice.
UserBadgeSchema.index({ userId: 1, badge: 1 }, { unique: true });
const UserBadge: Model<IUserBadgeDoc> = mongoose.models.UserBadge || mongoose.model<IUserBadgeDoc>("UserBadge", UserBadgeSchema);
export default UserBadge;
