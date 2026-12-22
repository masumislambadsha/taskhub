import mongoose, { Schema, Model } from "mongoose";

/**
 * One document per week that has been settled (`_id` is the week key, for example `2026-W51`). It is written in the same
 * transaction as the prize payments, so a week is decided exactly once: a second run finds it and pays nothing.
 */
export interface IWeeklyPrizeRunDoc {
  _id: string;
  awards: { userId: mongoose.Types.ObjectId; rank: number; coins: number; weekCoins: number }[];
  totalCoins: number;
  /** The settings in force when the week was settled, kept for the record. */
  settings: { prizes: number[]; minWeeklyCoins: number };
  createdAt: Date;
}

const WeeklyPrizeRunSchema = new Schema<IWeeklyPrizeRunDoc>(
  {
    _id: { type: String, required: true },
    awards: [{ _id: false, userId: { type: Schema.Types.ObjectId, required: true }, rank: Number, coins: Number, weekCoins: Number }],
    totalCoins: { type: Number, required: true },
    settings: { type: Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "weekly_prize_runs", versionKey: false },
);

const WeeklyPrizeRun: Model<IWeeklyPrizeRunDoc> = mongoose.models.WeeklyPrizeRun || mongoose.model<IWeeklyPrizeRunDoc>("WeeklyPrizeRun", WeeklyPrizeRunSchema);
export default WeeklyPrizeRun;
