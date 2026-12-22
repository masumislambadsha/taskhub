import mongoose, { Schema, Model } from "mongoose";

/** One editable setting group, keyed by name (`economy`). `version` counts saves, so two admins cannot overwrite each other unseen. */
export interface IAppSettingDoc {
  _id: string;
  value: Record<string, unknown>;
  version: number;
  updatedBy: mongoose.Types.ObjectId;
  updatedAt: Date;
}

const AppSettingSchema = new Schema<IAppSettingDoc>(
  {
    _id: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    version: { type: Number, required: true, default: 1 },
    updatedBy: { type: Schema.Types.ObjectId, required: true },
    updatedAt: { type: Date, required: true, default: Date.now },
  },
  { collection: "app_settings", versionKey: false },
);

const AppSetting: Model<IAppSettingDoc> = mongoose.models.AppSetting || mongoose.model<IAppSettingDoc>("AppSetting", AppSettingSchema);
export default AppSetting;
