import mongoose, { type Model } from "mongoose";

export interface AppCacheRecord {
  key: string;
  day: string;
  fingerprint: string;
  value: unknown;
}

const AppCacheSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    day: { type: String, required: true, index: true },
    fingerprint: { type: String, default: "" },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true, collection: "app_cache" }
);

type AppCacheModel = Model<AppCacheRecord>;

export const AppCache = (mongoose.models.AppCache ||
  mongoose.model("AppCache", AppCacheSchema)) as AppCacheModel;
